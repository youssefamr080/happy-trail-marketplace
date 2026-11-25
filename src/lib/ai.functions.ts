import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { HISTORY_DAYS, matchInvoiceLine, parseQty, sortSuggestions, suggestReorder, type ReorderSuggestion } from "@/lib/ai-insights";
import { matchCertType, normalizeCertDate } from "@/lib/certificate-parse";

const BRIEF_INSTRUCTIONS = `إنت مساعد مخزن قطع غيار في شركة مصرية. اكتب ملخص النهارده بالعامية المصرية لمدير المخزن من البيانات اللي هتتبعتلك بس.
- من 3 لـ 6 نقط قصيرة (markdown bullets)، الأخطر الأول: القطع اللي نفدت، بعدين الشهادات المنتهية، بعدين القطع تحت حد الطلب (المستورد قبل المحلي)، بعدين الشهادات اللي قربت تنتهي.
- اذكر الأسماء والكميات والتواريخ بالظبط زي ما هي. لو قطعة عليها طلب شراء مفتوح قول كده.
- لو فيه قطع مصروف منها كتير آخر 30 يوم ورصيدها قليل نبّه عليها.
- لو كله تمام قول كده في سطر واحد.
- ماتألفش أي معلومة مش موجودة في البيانات. من غير مقدمة ولا خاتمة.`;

/** Short Egyptian-Arabic summary of today's most urgent stock and certificate issues. */
export const getDailyBrief = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { warehouseSnapshot, askText, aiErrorMessage } = await import("@/lib/ai.server");
    const snapshot = await warehouseSnapshot(context.supabase);
    try {
      const text = await askText(BRIEF_INSTRUCTIONS, snapshot);
      return { text, error: null as string | null, generatedAt: new Date().toISOString() };
    } catch (err) {
      return { text: "", error: aiErrorMessage(err), generatedAt: new Date().toISOString() };
    }
  });

/** Reorder suggestions from real consumption, with a short AI note per part. */
export const getReorderSuggestions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const since = new Date(Date.now() - HISTORY_DAYS * 86400000).toISOString().slice(0, 10);
    const [parts, issues, orders] = await Promise.all([
      supabase
        .from("parts_view")
        .select("id, name, part_number, unit, quantity, effective_reorder_level, lead_time_days, source_type, expected_monthly_consumption, supplier_name, image_path"),
      supabase.from("stock_movements").select("part_id, quantity_change").eq("movement_type", "issue").gte("movement_date", since).limit(10000),
      supabase.from("purchase_orders").select("part_id, quantity").neq("status", "received"),
    ]);
    for (const r of [parts, issues, orders]) if (r.error) throw new Error(r.error.message);

    const issued = new Map<string, number>();
    for (const m of issues.data ?? []) issued.set(m.part_id, (issued.get(m.part_id) ?? 0) + Math.abs(m.quantity_change));
    const open = new Map<string, number>();
    for (const o of orders.data ?? []) open.set(o.part_id, (open.get(o.part_id) ?? 0) + o.quantity);

    const list: ReorderSuggestion[] = [];
    for (const p of parts.data ?? []) {
      if (!p.id) continue;
      const s = suggestReorder(
        {
          id: p.id,
          name: p.name ?? "",
          part_number: p.part_number ?? "",
          unit: p.unit ?? "",
          quantity: p.quantity ?? 0,
          threshold: p.effective_reorder_level ?? 1,
          lead_time_days: p.lead_time_days,
          source_type: p.source_type ?? "local",
          expected_monthly_consumption: p.expected_monthly_consumption ?? 0,
          supplier_name: p.supplier_name,
          image_path: p.image_path,
        },
        issued.get(p.id) ?? 0,
        open.get(p.id) ?? 0,
      );
      if (s) list.push(s);
    }
    const suggestions = sortSuggestions(list);
    if (suggestions.length === 0) return { suggestions, notes: {} as Record<string, string>, summary: "", error: null as string | null };

    const { askJson, aiErrorMessage } = await import("@/lib/ai.server");
    const top = suggestions.slice(0, 40);
    try {
      const ai = await askJson<{ summary: string; notes: { partId: string; note: string }[] }>({
        instructions:
          "إنت خبير مشتريات قطع غيار. لكل قطعة اكتب سبب مختصر جدًا بالعامية المصرية (جملة واحدة) ليه لازم تتطلب بالكمية دي، معتمد على الأرقام المبعوتة بس. وبعدين ملخص من سطرين يقول تبدأ بإيه. ماتغيرش الكميات المقترحة.",
        content: [
          {
            type: "input_text",
            text: JSON.stringify(
              top.map((s) => ({
                partId: s.partId,
                name: s.name,
                stock: s.quantity,
                unit: s.unit,
                reorderLevel: s.threshold,
                openOrders: s.openPoQty,
                dailyUsage: s.dailyUsage,
                daysLeft: s.daysLeft,
                leadDays: s.leadDays,
                suggestedQty: s.suggestedQty,
                urgency: s.urgency,
              })),
            ),
          },
        ],
        schemaName: "reorder_notes",
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["summary", "notes"],
          properties: {
            summary: { type: "string" },
            notes: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["partId", "note"],
                properties: { partId: { type: "string" }, note: { type: "string" } },
              },
            },
          },
        },
      });
      const notes: Record<string, string> = {};
      for (const n of ai.notes ?? []) if (n.partId) notes[n.partId] = n.note;
      return { suggestions, notes, summary: ai.summary ?? "", error: null as string | null };
    } catch (err) {
      return { suggestions, notes: {} as Record<string, string>, summary: "", error: aiErrorMessage(err) };
    }
  });

const fileInput = z.object({
  base64: z.string().min(10).max(14_000_000),
  mimeType: z.string().regex(/^(image\/(jpeg|png|webp)|application\/pdf)$/),
  fileName: z.string().max(200),
});

/** Reads a supplier invoice photo/PDF and returns its lines matched to parts. Never writes stock itself. */
export const readInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => fileInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: allowed, error: roleErr } = await supabase.rpc("can_manage_stock", { _user_id: userId });
    if (roleErr || !allowed) throw new Error("قراءة الفواتير للمدير وأمين المخزن بس");

    const { askJson, fileContent, aiErrorMessage } = await import("@/lib/ai.server");
    type Read = {
      supplier: string;
      invoice_number: string;
      invoice_date: string;
      lines: { description: string; part_number: string; quantity: string; unit: string }[];
    };
    let read: Read;
    try {
      read = await askJson<Read>({
        instructions:
          "اقرا فاتورة المورد دي (قطع غيار) واستخرج كل بند فيها: الوصف زي ما هو مكتوب، كود/رقم القطعة لو موجود، الكمية، والوحدة. اكتب اسم المورد ورقم الفاتورة وتاريخها لو باينين (التاريخ بصيغة YYYY-MM-DD). اللي مش واضح سيبه فاضي \"\". ماتألفش بنود.",
        content: [fileContent(data.base64, data.mimeType, data.fileName), { type: "input_text", text: "استخرج بنود الفاتورة." }],
        schemaName: "invoice",
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["supplier", "invoice_number", "invoice_date", "lines"],
          properties: {
            supplier: { type: "string" },
            invoice_number: { type: "string" },
            invoice_date: { type: "string" },
            lines: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["description", "part_number", "quantity", "unit"],
                properties: {
                  description: { type: "string" },
                  part_number: { type: "string" },
                  quantity: { type: "string" },
                  unit: { type: "string" },
                },
              },
            },
          },
        },
      });
    } catch (err) {
      throw new Error(aiErrorMessage(err));
    }

    const [{ data: parts, error: pErr }, { data: orders, error: oErr }] = await Promise.all([
      supabase.from("parts").select("id, name, part_number, barcode, unit, quantity, image_path"),
      supabase.from("purchase_orders").select("id, order_number, part_id, quantity, status").neq("status", "received"),
    ]);
    if (pErr) throw new Error(pErr.message);
    if (oErr) throw new Error(oErr.message);

    const lines = (read.lines ?? []).map((l, i) => {
      const part = matchInvoiceLine(l, parts ?? []);
      const po = part ? (orders ?? []).find((o) => o.part_id === part.id) : undefined;
      return {
        key: String(i),
        description: l.description,
        part_number: l.part_number,
        quantity: parseQty(l.quantity),
        unit: l.unit,
        partId: part?.id ?? null,
        openOrder: po ? { id: po.id, order_number: po.order_number, quantity: po.quantity } : null,
      };
    });
    return {
      supplier: read.supplier ?? "",
      invoice_number: read.invoice_number ?? "",
      invoice_date: normalizeCertDate(read.invoice_date),
      lines,
    };
  });

/** Reads an uploaded certificate file (already in storage) and prefills its fields. Admin only; never saves. */
export const readCertificate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ path: z.string().regex(/^certificates\/[\w.-]+$/) }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: isAdmin, error: roleErr } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (roleErr || !isAdmin) throw new Error("الصلاحية دي للمدير بس");

    const { data: blob, error: dlErr } = await supabase.storage.from("attachments").download(data.path);
    if (dlErr || !blob) throw new Error("ماقدرناش نفتح ملف الشهادة");
    const ext = data.path.split(".").pop()?.toLowerCase() ?? "";
    const mimeType = ext === "pdf" ? "application/pdf" : ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";

    const { askJson, fileContent, bytesToBase64, aiErrorMessage } = await import("@/lib/ai.server");
    const base64 = bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
    type Read = { type_name: string; certificate_number: string; issuer: string; issue_date: string; expiry_date: string; holder_name: string };
    let read: Read;
    try {
      read = await askJson<Read>({
        instructions:
          "اقرا الشهادة المهنية دي واستخرج: نوع/اسم الشهادة، رقمها، جهة الإصدار، تاريخ الإصدار، تاريخ الانتهاء (YYYY-MM-DD، والتواريخ المكتوبة يوم/شهر/سنة على الطريقة المصرية)، واسم صاحب الشهادة. لو مفيش تاريخ انتهاء مكتوب سيبه فاضي. اللي مش واضح سيبه \"\".",
        content: [fileContent(base64, mimeType, data.path.split("/").pop() ?? "certificate"), { type: "input_text", text: "استخرج بيانات الشهادة." }],
        schemaName: "certificate",
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["type_name", "certificate_number", "issuer", "issue_date", "expiry_date", "holder_name"],
          properties: {
            type_name: { type: "string" },
            certificate_number: { type: "string" },
            issuer: { type: "string" },
            issue_date: { type: "string" },
            expiry_date: { type: "string" },
            holder_name: { type: "string" },
          },
        },
      });
    } catch (err) {
      throw new Error(aiErrorMessage(err));
    }

    const { data: types } = await supabase.from("certificate_types").select("id, name");
    const match = matchCertType(read.type_name, types ?? []);
    return {
      type_name: read.type_name ?? "",
      certificate_type_id: match?.id ?? null,
      certificate_number: read.certificate_number ?? "",
      issuer: read.issuer ?? "",
      issue_date: normalizeCertDate(read.issue_date),
      expiry_date: normalizeCertDate(read.expiry_date),
      holder_name: read.holder_name ?? "",
    };
  });
