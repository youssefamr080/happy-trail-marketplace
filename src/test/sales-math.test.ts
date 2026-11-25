import { describe, expect, it } from "vitest";
import { computeSaleTotals, round2 } from "@/lib/sales-math";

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
});
