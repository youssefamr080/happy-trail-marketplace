/** Server-only helpers shared by every AI feature. Load with `await import()` inside handlers. */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  generateResponse,
  GatewayError,
  PaymentRequiredError,
  RateLimitError,
  PermissionDeniedError,
} from "@lovable.dev/ai-gateway";

export const TEXT_MODEL = "openai/gpt-6-astra" as const;

type Db = SupabaseClient<Database>;

/** Turns any AI failure into a short Egyptian-Arabic message safe to show the user. */
export function aiErrorMessage(err: unknown): string {
  console.error("AI call failed", err);
  if (err instanceof PaymentRequiredError) return "رصيد الذكاء الاصطناعي خلص — اشحن الرصيد وجرّب تاني";
  if (err instanceof RateLimitError) return "طلبات كتير في نفس الوقت — استنى شوية وجرّب تاني";
  if (err instanceof PermissionDeniedError) return "الذكاء الاصطناعي مش متاح دلوقتي";
  if (err instanceof GatewayError) return "الذكاء الاصطناعي ماردّش، جرّب تاني بعد شوية";
  return err instanceof Error ? err.message : "حصل خطأ غير متوقع";
}

/** Collects the text the model wrote from a Responses API result. */
export function responseText(res: unknown): string {
  const out = (res as { output?: unknown[] })?.output ?? [];
  const parts: string[] = [];
  for (const item of out) {
    const content = (item as { type?: string; content?: unknown[] }).content;
    if ((item as { type?: string }).type !== "message" || !Array.isArray(content)) continue;
    for (const c of content) {
      if ((c as { type?: string }).type === "output_text") parts.push(String((c as { text?: unknown }).text ?? ""));
    }
  }
  return parts.join("").trim();
}

export type InputContent =
  | { type: "input_text"; text: string }
  | { type: "input_image"; image_url: string; detail: "auto" | "high" | "low" }
  | { type: "input_file"; file_data: string; filename: string };

/** One-shot JSON answer that must follow `schema` (strict). */
export async function askJson<T>(opts: {
  instructions: string;
  content: InputContent[];
  schemaName: string;
  schema: Record<string, unknown>;
}): Promise<T> {
  const res = await generateResponse({
    model: TEXT_MODEL,
    instructions: opts.instructions,
    input: [{ role: "user", content: opts.content }],
    text: { format: { type: "json_schema", name: opts.schemaName, schema: opts.schema, strict: true } },
  });
  const text = responseText(res);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error("ماقدرناش نفهم رد الذكاء الاصطناعي، جرّب تاني");
  }
}

/** One-shot plain-text answer. */
export async function askText(instructions: string, prompt: string): Promise<string> {
  const res = await generateResponse({
    model: TEXT_MODEL,
    instructions,
    input: [{ role: "user", content: [{ type: "input_text", text: prompt }] }],
  });
  return responseText(res);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

/** Builds the model input part for an uploaded image or PDF given as base64. */
export function fileContent(base64: string, mimeType: string, filename: string): InputContent {
  if (mimeType === "application/pdf") {
    return { type: "input_file", file_data: `data:application/pdf;base64,${base64}`, filename: filename || "file.pdf" };
  }
  return { type: "input_image", image_url: `data:${mimeType};base64,${base64}`, detail: "high" };
}

const today = () => new Date().toISOString().slice(0, 10);

export type SnapshotResult = { text: string; truncated: string[] };

/**
 * A compact, current text snapshot of the warehouse and certificates, read with the caller's own
 * permissions (RLS). Used as grounding for the assistant and the daily summary.
 */
export async function warehouseSnapshot(supabase: Db): Promise<SnapshotResult> {
  const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const [parts, certs, orders, moves, settings] = await Promise.all([
    supabase
      .from("parts_view")
      .select("id, name, part_number, quantity, unit, stock_status, effective_reorder_level, source_type, supplier_name, warehouse, shelf, lead_time_days, category", { count: "exact" })
      .order("name")
      .limit(600),
    supabase
      .from("certificates_view")
      .select("employee_name, type_name, expiry_date, days_left, status, certificate_number", { count: "exact" })
      .order("expiry_date")
      .limit(600),
    supabase
      .from("purchase_orders")
      .select("order_number, part_id, quantity, status, supplier, created_at", { count: "exact" })
      .neq("status", "received")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("stock_movements")
      .select("part_id, movement_type, quantity_change, movement_date, reference", { count: "exact" })
      .gte("movement_date", since)
      .order("movement_date", { ascending: false })
      .limit(1500),
    supabase.from("app_settings").select("cert_warning_days").eq("id", 1).maybeSingle(),
  ]);
  for (const r of [parts, certs, orders, moves]) if (r.error) throw new Error(r.error.message);

  const truncated: string[] = [];
  if ((parts.count ?? 0) > (parts.data?.length ?? 0)) truncated.push(`قطع الغيار (${parts.data?.length} من ${parts.count})`);
  if ((certs.count ?? 0) > (certs.data?.length ?? 0)) truncated.push(`الشهادات (${certs.data?.length} من ${certs.count})`);
  if ((orders.count ?? 0) > (orders.data?.length ?? 0)) truncated.push(`طلبات الشراء (${orders.data?.length} من ${orders.count})`);
  if ((moves.count ?? 0) > (moves.data?.length ?? 0)) truncated.push(`حركات آخر 30 يوم (${moves.data?.length} من ${moves.count})`);

  const nameOf = new Map((parts.data ?? []).map((p) => [p.id, p.name]));
  const usage = new Map<string, { issued: number; received: number }>();
  for (const m of moves.data ?? []) {
    const u = usage.get(m.part_id) ?? { issued: 0, received: 0 };
    if (m.movement_type === "issue") u.issued += Math.abs(m.quantity_change);
    if (m.movement_type === "receive") u.received += m.quantity_change;
    usage.set(m.part_id, u);
  }
  const statusAr: Record<string, string> = { ok: "متوفر", low: "تحت حد الطلب", out: "نفدت", valid: "سارية", expiring: "قربت تنتهي", expired: "منتهية" };

  const lines: string[] = [];
  lines.push(`تاريخ النهارده: ${today()}`);
  lines.push(`الشهادة تعتبر "قربت تنتهي" لو فاضل عليها ${settings.data?.cert_warning_days ?? 60} يوم أو أقل.`);
  if (truncated.length > 0) {
    lines.push(`تنبيه: البيانات التالية جزئية لتجاوز الحد: ${truncated.join("، ")}.`);
  }
  lines.push("");
  lines.push(`## قطع الغيار (${parts.data?.length ?? 0})`);
  lines.push("الاسم | الكود | الرصيد | الحالة | حد الطلب | محلي/مستورد | المورد | المكان | مدة التوريد بالأيام | المصروف آخر 30 يوم | المستلم آخر 30 يوم");
  for (const p of parts.data ?? []) {
    const u = usage.get(p.id ?? "") ?? { issued: 0, received: 0 };
    lines.push(
      [
        p.name,
        p.part_number,
        `${p.quantity} ${p.unit}`,
        statusAr[p.stock_status ?? ""] ?? p.stock_status,
        p.effective_reorder_level,
        p.source_type === "imported" ? "مستورد" : "محلي",
        p.supplier_name ?? "-",
        [p.warehouse, p.shelf].filter(Boolean).join(" / ") || "-",
        p.lead_time_days ?? "-",
        u.issued,
        u.received,
      ].join(" | "),
    );
  }
  lines.push("");
  lines.push(`## شهادات الموظفين (${certs.data?.length ?? 0})`);
  lines.push("الموظف | الشهادة | تاريخ الانتهاء | الأيام المتبقية | الحالة");
  for (const c of certs.data ?? []) {
    lines.push([c.employee_name, c.type_name, c.expiry_date, c.days_left, statusAr[c.status ?? ""] ?? c.status].join(" | "));
  }
  lines.push("");
  lines.push(`## طلبات الشراء المفتوحة (${orders.data?.length ?? 0})`);
  for (const o of orders.data ?? []) {
    lines.push(`#${o.order_number} | ${nameOf.get(o.part_id) ?? "-"} | ${o.quantity} | ${o.status === "ordered" ? "تم الطلب" : "مطلوب"} | ${o.supplier ?? "-"} | ${o.created_at.slice(0, 10)}`);
  }
  return { text: lines.join("\n"), truncated };
}
