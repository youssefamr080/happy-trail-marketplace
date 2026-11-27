import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { round2 } from "@/lib/sales-math";

const lineSchema = z.object({
  part_id: z.string().uuid(),
  quantity: z.number().finite().positive(),
  unit_price: z.number().finite().min(0),
  discount_percent: z.number().finite().min(0).max(100).default(0),
});

const inputSchema = z.object({
  customer_name: z.string().max(200).default(""),
  customer_phone: z.string().max(50).default(""),
  vat_percent: z.number().finite().min(0).max(100),
  discount_percent: z.number().finite().min(0).max(100),
  note: z.string().max(500).default(""),
  lines: z.array(lineSchema).min(1).max(200),
});

export type CreateSaleResult = { id: string; invoice_number: number; total: number };

/**
 * Saves a sales invoice and, for every line, records an `issue` stock movement through
 * `create_sale_invoice`. Stock is deducted by the existing ledger trigger, so the same
 * over-issue guard applies and the whole thing is atomic: if one line can't be issued,
 * the invoice is not created. Totals are computed in SQL, not trusted from the client.
 */
export const createSaleInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(async ({ data, context }): Promise<CreateSaleResult> => {
    const { supabase, userId } = context;

    const { data: allowed, error: roleErr } = await supabase.rpc("can_manage_stock", { _user_id: userId });
    if (roleErr || !allowed) throw new Error("إنشاء الفواتير للمدير وأمين المخزن بس");

    const { data: res, error } = await supabase.rpc("create_sale_invoice", {
      p_customer_name: data.customer_name,
      p_customer_phone: data.customer_phone,
      p_vat_percent: round2(data.vat_percent),
      p_discount_percent: round2(data.discount_percent),
      p_note: data.note,
      p_lines: data.lines.map((l) => ({
        part_id: l.part_id,
        quantity: round2(l.quantity),
        unit_price: round2(l.unit_price),
        discount_percent: round2(l.discount_percent),
      })),
    });
    if (error) throw new Error(error.message);

    return res as unknown as CreateSaleResult;
  });
