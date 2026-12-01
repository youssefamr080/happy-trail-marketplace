import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

/** Marks an error line inside the plain-text stream. */
const ERROR_MARK = "\u0000ERR:";

export const assistantRequestSchema = z.object({
  messages: z
    .array(z.object({ role: z.literal("user"), content: z.string().trim().min(1).max(8000) }))
    .min(1)
    .max(60),
});

const INSTRUCTIONS = `إنت "مساعد E-store"، مساعد ذكي لمخزن قطع غيار وشهادات موظفين في شركة مصرية.
- رد بالعامية المصرية، باختصار ووضوح، واستخدم markdown (نقط أو جدول صغير) لما يفيد.
- اعتمد بس على بيانات المخزن الحالية اللي تحت. لو المعلومة مش موجودة قول إنها مش موجودة وماتألفش أرقام.
- اذكر الأسماء والكميات والتواريخ بالظبط. التواريخ اكتبها يوم/شهر/سنة.
- إنت بتقرا بس؛ ماتقدرش تعدل أي حاجة. لو المستخدم عايز يسجل صرف أو استلام أو طلب شراء، قوله يعمله منين في البرنامج (صفحة القطعة، أو زرار مسح الباركود، أو صفحة طلبات الشراء).`;

function userClient(token: string) {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Server is not configured");
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
    global: {
      headers: { Authorization: `Bearer ${token}` },
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

export const Route = createFileRoute("/api/assistant")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
        if (token.split(".").length !== 3) return new Response("Unauthorized", { status: 401 });
        const supabase = userClient(token);
        const { data: claims, error: authErr } = await supabase.auth.getClaims(token);
        if (authErr || !claims?.claims?.sub) return new Response("Unauthorized", { status: 401 });

        const parsed = assistantRequestSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return new Response("Bad request", { status: 400 });

        const { warehouseSnapshot, aiErrorMessage, TEXT_MODEL } = await import("@/lib/ai.server");
        const { streamResponse } = await import("@lovable.dev/ai-gateway");
        const snapshot = await warehouseSnapshot(supabase);
        const encoder = new TextEncoder();

        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            try {
              const events = await streamResponse(
                {
                  model: TEXT_MODEL,
                  instructions: `${INSTRUCTIONS}\n\n# بيانات المخزن الحالية\n${snapshot.text}`,
                  input: parsed.data.messages.map((m) => ({ role: "user" as const, content: m.content })),
                },
                { signal: request.signal },
              );
              for await (const ev of events) {
                if (ev.type === "response.output_text.delta") controller.enqueue(encoder.encode(ev.delta));
              }
            } catch (err) {
              if (!request.signal.aborted) controller.enqueue(encoder.encode(`${ERROR_MARK}${aiErrorMessage(err)}`));
            } finally {
              controller.close();
            }
          },
        });

        return new Response(stream, {
          headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
        });
      },
    },
  },
});
