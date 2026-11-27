export type SaleLineInput = { quantity: number; unit_price: number; discount_percent?: number };

export type SaleTotals = {
  gross_subtotal: number;
  line_discount_total: number;
  subtotal: number;
  discount_amount: number;
  taxable: number;
  vat_amount: number;
  total: number;
};

/** Rounds money to 2 decimals, guarding float drift (0.1 + 0.2). */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Mirrors the totals computed in the `create_sale_invoice` SQL function so the
 * on-screen preview always matches the stored invoice:
 *   line_gross    = round2(round2(quantity) × round2(unit_price))
 *   line_discount = round2(line_gross × round2(line_discount%) / 100)
 *   line_total    = round2(line_gross − line_discount)
 *   subtotal      = Σ line_total
 *   discount      = subtotal × round2(discount%)
 *   taxable       = subtotal − discount
 *   VAT           = taxable × round2(vat%)   (VAT applies after discounts)
 *   total         = taxable + VAT
 */
export function computeLineBreakdown(
  quantity: number,
  unitPrice: number,
  discountPercent = 0,
): { gross: number; discount_amount: number; total: number } {
  const q = Number.isFinite(quantity) ? round2(quantity) : 0;
  const p = Number.isFinite(unitPrice) ? round2(unitPrice) : 0;
  const d = Number.isFinite(discountPercent) ? round2(discountPercent) : 0;
  const gross = round2(q * p);
  const discount_amount = round2((gross * d) / 100);
  const total = round2(gross - discount_amount);
  return { gross, discount_amount, total };
}

export function computeLineTotal(quantity: number, unitPrice: number, discountPercent = 0): number {
  return computeLineBreakdown(quantity, unitPrice, discountPercent).total;
}

export function computeSaleTotals(
  lines: SaleLineInput[],
  vatPercent: number,
  discountPercent: number,
): SaleTotals {
  const vatPct = Number.isFinite(vatPercent) ? round2(vatPercent) : 0;
  const discPct = Number.isFinite(discountPercent) ? round2(discountPercent) : 0;
  let grossSum = 0;
  let lineDiscSum = 0;
  let netSum = 0;
  for (const l of lines) {
    const b = computeLineBreakdown(l.quantity || 0, l.unit_price || 0, l.discount_percent || 0);
    grossSum += b.gross;
    lineDiscSum += b.discount_amount;
    netSum += b.total;
  }
  const gross_subtotal = round2(grossSum);
  const line_discount_total = round2(lineDiscSum);
  const subtotal = round2(netSum);
  const discount_amount = round2((subtotal * discPct) / 100);
  const taxable = round2(subtotal - discount_amount);
  const vat_amount = round2((taxable * vatPct) / 100);
  const total = round2(taxable + vat_amount);
  return { gross_subtotal, line_discount_total, subtotal, discount_amount, taxable, vat_amount, total };
}

export type SaleValidationLine = {
  part_id: string;
  quantity: number;
  unit_price: number;
  discount_percent?: number;
  stock: number;
  unit: string;
};

export type SaleLineError = { quantity?: string; unit_price?: string; discount_percent?: string };

export type SaleValidationResult = {
  valid: boolean;
  lineErrors: Record<string, SaleLineError>;
  vatError: string | null;
  discountError: string | null;
};

/** Client-side validation mirroring server and SQL constraints so errors show next to each field. */
export function validateSaleInvoice(input: {
  lines: SaleValidationLine[];
  vatOn: boolean;
  vatPercent: number;
  discountPercent: number;
}): SaleValidationResult {
  const lineErrors: Record<string, SaleLineError> = {};
  for (const l of input.lines) {
    const err: SaleLineError = {};
    if (!Number.isFinite(l.quantity) || round2(l.quantity) <= 0) {
      err.quantity = "الكمية لازم تكون أكبر من صفر";
    } else if (round2(l.quantity) > l.stock) {
      err.quantity = `الكمية أكبر من المتاح (${l.stock} ${l.unit})`;
    }
    if (!Number.isFinite(l.unit_price) || l.unit_price < 0) {
      err.unit_price = "سعر الوحدة لازم يكون صفر أو أكبر";
    }
    const lineDisc = l.discount_percent ?? 0;
    if (!Number.isFinite(lineDisc) || lineDisc < 0 || lineDisc > 100) {
      err.discount_percent = "نسبة خصم الصنف لازم تكون بين 0 و 100";
    }
    if (err.quantity || err.unit_price || err.discount_percent) lineErrors[l.part_id] = err;
  }

  const vatError =
    input.vatOn && (!Number.isFinite(input.vatPercent) || input.vatPercent < 0 || input.vatPercent > 100)
      ? "نسبة الضريبة لازم تكون بين 0 و 100"
      : null;
  const discountError =
    !Number.isFinite(input.discountPercent) || input.discountPercent < 0 || input.discountPercent > 100
      ? "نسبة الخصم لازم تكون بين 0 و 100"
      : null;

  const valid =
    input.lines.length > 0 &&
    Object.keys(lineErrors).length === 0 &&
    !vatError &&
    !discountError;
  return { valid, lineErrors, vatError, discountError };
}
