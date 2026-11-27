import { describe, expect, it } from "vitest";
import { computeLineBreakdown, computeLineTotal, computeSaleTotals, round2, validateSaleInvoice } from "@/lib/sales-math";

describe("round2", () => {
  it("keeps 2-decimal money and fixes float drift", () => {
    expect(round2(205.2)).toBe(205.2);
    expect(round2(1.005)).toBe(1.01);
    expect(round2(0.1 + 0.2)).toBe(0.3);
  });
});

describe("computeSaleTotals", () => {
  it("adds 14% VAT on top of the subtotal with no discount", () => {
    const t = computeSaleTotals([{ quantity: 2, unit_price: 100 }], 14, 0);
    expect(t.subtotal).toBe(200);
    expect(t.discount_amount).toBe(0);
    expect(t.taxable).toBe(200);
    expect(t.vat_amount).toBe(28);
    expect(t.total).toBe(228);
  });

  it("takes the discount off the subtotal before VAT", () => {
    const t = computeSaleTotals([{ quantity: 2, unit_price: 100 }], 14, 10);
    expect(t.subtotal).toBe(200);
    expect(t.discount_amount).toBe(20);
    expect(t.taxable).toBe(180);
    expect(t.vat_amount).toBe(25.2);
    expect(t.total).toBe(205.2);
  });

  it("returns zero totals for an empty invoice", () => {
    expect(computeSaleTotals([], 14, 10)).toEqual({
      gross_subtotal: 0,
      line_discount_total: 0,
      subtotal: 0,
      discount_amount: 0,
      taxable: 0,
      vat_amount: 0,
      total: 0,
    });
  });

  it("skips VAT when the rate is 0", () => {
    const t = computeSaleTotals([{ quantity: 1, unit_price: 50 }], 0, 0);
    expect(t.vat_amount).toBe(0);
    expect(t.total).toBe(50);
  });

  it("sums multiple lines", () => {
    const t = computeSaleTotals(
      [
        { quantity: 3, unit_price: 10 },
        { quantity: 1, unit_price: 7.5 },
      ],
      0,
      0,
    );
    expect(t.subtotal).toBe(37.5);
    expect(t.total).toBe(37.5);
  });

  it("rounds unit price and quantity to 2 decimals before multiplying so stored values reconcile", () => {
    // 3 × round2(0.335) = 3 × 0.34 = 1.02 (not 1.01)
    expect(computeLineTotal(3, 0.335)).toBe(1.02);
    const t = computeSaleTotals([{ quantity: 3, unit_price: 0.335 }], 0, 0);
    expect(t.subtotal).toBe(1.02);
    expect(t.total).toBe(1.02);
  });

  it("applies variable per-item discount percentages independently per line", () => {
    const line1 = computeLineBreakdown(2, 100, 10); // gross 200, disc 20, net 180
    const line2 = computeLineBreakdown(1, 80, 25); // gross 80, disc 20, net 60
    expect(line1).toEqual({ gross: 200, discount_amount: 20, total: 180 });
    expect(line2).toEqual({ gross: 80, discount_amount: 20, total: 60 });

    const t = computeSaleTotals(
      [
        { quantity: 2, unit_price: 100, discount_percent: 10 },
        { quantity: 1, unit_price: 80, discount_percent: 25 },
      ],
      14,
      5,
    );
    expect(t.gross_subtotal).toBe(280);
    expect(t.line_discount_total).toBe(40);
    expect(t.subtotal).toBe(240);
    expect(t.discount_amount).toBe(12); // 5% of 240
    expect(t.taxable).toBe(228);
    expect(t.vat_amount).toBe(31.92); // 14% of 228
    expect(t.total).toBe(259.92);
  });

  it("allows 100% item discount resulting in zero line total", () => {
    expect(computeLineTotal(3, 50, 100)).toBe(0);
  });
});

describe("validateSaleInvoice", () => {
  const validLine = { part_id: "p1", quantity: 2, unit_price: 50, stock: 5, unit: "قطعة" };

  it("accepts valid lines, VAT, and discount", () => {
    const res = validateSaleInvoice({ lines: [validLine], vatOn: true, vatPercent: 14, discountPercent: 10 });
    expect(res.valid).toBe(true);
    expect(res.lineErrors).toEqual({});
    expect(res.vatError).toBeNull();
    expect(res.discountError).toBeNull();
  });

  it("rejects negative unit price and over-stock quantity", () => {
    const res = validateSaleInvoice({
      lines: [{ ...validLine, quantity: 6, unit_price: -5 }],
      vatOn: true,
      vatPercent: 14,
      discountPercent: 0,
    });
    expect(res.valid).toBe(false);
    expect(res.lineErrors["p1"]?.quantity).toBeDefined();
    expect(res.lineErrors["p1"]?.unit_price).toBeDefined();
  });

  it("rejects out-of-range VAT (when enabled) and discount", () => {
    const res = validateSaleInvoice({
      lines: [validLine],
      vatOn: true,
      vatPercent: 120,
      discountPercent: -1,
    });
    expect(res.valid).toBe(false);
    expect(res.vatError).not.toBeNull();
    expect(res.discountError).not.toBeNull();
  });

  it("ignores VAT bounds when VAT is toggled off", () => {
    const res = validateSaleInvoice({
      lines: [validLine],
      vatOn: false,
      vatPercent: 150,
      discountPercent: 0,
    });
    expect(res.valid).toBe(true);
    expect(res.vatError).toBeNull();
  });

  it("rejects negative or over-100% per-item discount", () => {
    const low = validateSaleInvoice({
      lines: [{ ...validLine, discount_percent: -5 }],
      vatOn: false,
      vatPercent: 0,
      discountPercent: 0,
    });
    expect(low.valid).toBe(false);
    expect(low.lineErrors["p1"]?.discount_percent).toBeDefined();

    const high = validateSaleInvoice({
      lines: [{ ...validLine, discount_percent: 105 }],
      vatOn: false,
      vatPercent: 0,
      discountPercent: 0,
    });
    expect(high.valid).toBe(false);
    expect(high.lineErrors["p1"]?.discount_percent).toBeDefined();
  });
});
