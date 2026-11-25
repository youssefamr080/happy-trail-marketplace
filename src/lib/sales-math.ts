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
 *   subtotal   = Σ (quantity × unit_price)
 *   discount   = subtotal × discount%
 *   taxable    = subtotal − discount
 *   VAT        = taxable × vat%   (VAT applies after the discount)
 *   total      = taxable + VAT
 */
export function computeSaleTotals(
  lines: SaleLineInput[],
  vatPercent: number,
  discountPercent: number,
): SaleTotals {
  const subtotal = round2(
    lines.reduce((sum, l) => sum + round2((l.quantity || 0) * (l.unit_price || 0)), 0),
  );
  const discount_amount = round2((subtotal * (discountPercent || 0)) / 100);
  const taxable = round2(subtotal - discount_amount);
  const vat_amount = round2((taxable * (vatPercent || 0)) / 100);
  const total = round2(taxable + vat_amount);
  return { subtotal, discount_amount, taxable, vat_amount, total };
}
