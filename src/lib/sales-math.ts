export type SaleLineInput = { quantity: number; unit_price: number };

export type SaleTotals = {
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
 *   line_total = round2(round2(quantity) × round2(unit_price))
 *   subtotal   = Σ line_total
 *   discount   = subtotal × round2(discount%)
 *   taxable    = subtotal − discount
 *   VAT        = taxable × round2(vat%)   (VAT applies after the discount)
 *   total      = taxable + VAT
 */
export function computeLineTotal(quantity: number, unitPrice: number): number {
  const q = Number.isFinite(quantity) ? round2(quantity) : 0;
  const p = Number.isFinite(unitPrice) ? round2(unitPrice) : 0;
  return round2(q * p);
}

export function computeSaleTotals(
  lines: SaleLineInput[],
  vatPercent: number,
  discountPercent: number,
): SaleTotals {
  const vatPct = Number.isFinite(vatPercent) ? round2(vatPercent) : 0;
  const discPct = Number.isFinite(discountPercent) ? round2(discountPercent) : 0;
  const subtotal = round2(
    lines.reduce((sum, l) => sum + computeLineTotal(l.quantity || 0, l.unit_price || 0), 0),
  );
  const discount_amount = round2((subtotal * discPct) / 100);
  const taxable = round2(subtotal - discount_amount);
  const vat_amount = round2((taxable * vatPct) / 100);
  const total = round2(taxable + vat_amount);
  return { subtotal, discount_amount, taxable, vat_amount, total };
}

export type SaleValidationLine = {
  part_id: string;
  quantity: number;
  unit_price: number;
  stock: number;
  unit: string;
};

export type SaleValidationResult = {
  valid: boolean;
  lineErrors: Record<string, { quantity?: string; unit_price?: string }>;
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
  const lineErrors: Record<string, { quantity?: string; unit_price?: string }> = {};
  for (const l of input.lines) {
    const err: { quantity?: string; unit_price?: string } = {};
    if (!Number.isFinite(l.quantity) || round2(l.quantity) <= 0) {
      err.quantity = "الكمية لازم تكون أكبر من صفر";
    } else if (round2(l.quantity) > l.stock) {
      err.quantity = `الكمية أكبر من المتاح (${l.stock} ${l.unit})`;
    }
    if (!Number.isFinite(l.unit_price) || l.unit_price < 0) {
      err.unit_price = "سعر الوحدة لازم يكون صفر أو أكبر";
    }
    if (err.quantity || err.unit_price) lineErrors[l.part_id] = err;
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
