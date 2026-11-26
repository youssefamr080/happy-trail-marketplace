import { describe, expect, it } from "vitest";
import { matchInvoiceLine, matchInvoiceLinesToOrders, parseQty, suggestReorder, type ReorderPart } from "@/lib/ai-insights";

const base: ReorderPart = {
  id: "p1",
  name: "فلتر زيت",
  part_number: "OF-100",
  unit: "قطعة",
  quantity: 10,
  threshold: 5,
  lead_time_days: 10,
  source_type: "local",
  expected_monthly_consumption: 0,
  supplier_name: null,
  image_path: null,
};

describe("suggestReorder", () => {
  it("no suggestion when stock comfortably covers usage", () => {
    // 90 issued in 90 days = 1/day; 100 in stock = 100 days > lead 10 + 7
    expect(suggestReorder({ ...base, quantity: 100 }, 90, 0)).toBeNull();
  });

  it("orders usage over lead time + 30 days plus threshold, minus stock and open orders", () => {
    // 1/day, stock 10 → 10 days left ≤ 17 → order. target = 1*(10+30)+5 = 45; 45 - 10 - 5 open = 30
    const s = suggestReorder(base, 90, 5);
    expect(s?.suggestedQty).toBe(30);
    expect(s?.urgency).toBe("high");
  });

  it("out of stock with no usage still restores to 2× threshold and is urgent now", () => {
    const s = suggestReorder({ ...base, quantity: 0, threshold: 1 }, 0, 0);
    expect(s?.suggestedQty).toBe(2);
    expect(s?.urgency).toBe("now");
  });

  it("imported parts without a lead time assume 30 days", () => {
    const s = suggestReorder({ ...base, source_type: "imported", lead_time_days: null, quantity: 20 }, 90, 0);
    expect(s?.leadDays).toBe(30);
    // target = 1*(30+30)+5 = 65 → 65-20 = 45
    expect(s?.suggestedQty).toBe(45);
  });

  it("an open order that covers the need suppresses the suggestion", () => {
    expect(suggestReorder({ ...base, quantity: 3 }, 0, 20)).toBeNull();
  });
});

describe("matchInvoiceLine", () => {
  const parts = [
    { id: "a", name: "فلتر زيت", part_number: "OF-100", barcode: "6221234" },
    { id: "b", name: "سير مروحة", part_number: "BLT-22", barcode: null },
  ];
  it("matches by code ignoring dashes and case", () => {
    expect(matchInvoiceLine({ part_number: "of 100" }, parts)?.id).toBe("a");
  });
  it("matches by barcode", () => {
    expect(matchInvoiceLine({ part_number: "6221234" }, parts)?.id).toBe("a");
  });
  it("matches by code written inside the description", () => {
    expect(matchInvoiceLine({ description: "Belt BLT22 original" }, parts)?.id).toBe("b");
  });
  it("matches by Arabic name", () => {
    expect(matchInvoiceLine({ description: "سير مروحه" }, parts)?.id).toBe("b");
  });
  it("returns null when nothing matches", () => {
    expect(matchInvoiceLine({ description: "بطارية" }, parts)).toBeNull();
  });
});

describe("parseQty", () => {
  it("reads Arabic digits and units", () => {
    expect(parseQty("١٢ قطعة")).toBe(12);
    expect(parseQty("2.5 kg")).toBe(2.5);
  });
  it("rejects zero and empty", () => {
    expect(parseQty("0")).toBeNull();
    expect(parseQty("")).toBeNull();
  });
});

describe("matchInvoiceLinesToOrders", () => {
  const parts = [{ id: "a", name: "فلتر زيت", part_number: "OF-100", barcode: null }];

  it("assigns an open purchase order to at most one invoice line when the same part repeats", () => {
    const orders = [{ id: "po-1", order_number: 10, part_id: "a", quantity: 5 }];
    const lines = matchInvoiceLinesToOrders(
      [
        { description: "فلتر زيت", part_number: "OF-100", quantity: "3", unit: "قطعة" },
        { description: "فلتر زيت", part_number: "OF-100", quantity: "2", unit: "قطعة" },
      ],
      parts,
      orders,
    );
    expect(lines[0]?.openOrder?.id).toBe("po-1");
    expect(lines[1]?.openOrder).toBeNull();
  });

  it("assigns distinct open purchase orders when multiple exist for the same part", () => {
    const orders = [
      { id: "po-1", order_number: 10, part_id: "a", quantity: 5 },
      { id: "po-2", order_number: 11, part_id: "a", quantity: 4 },
    ];
    const lines = matchInvoiceLinesToOrders(
      [
        { description: "فلتر زيت", part_number: "OF-100", quantity: "5", unit: "قطعة" },
        { description: "فلتر زيت", part_number: "OF-100", quantity: "4", unit: "قطعة" },
      ],
      parts,
      orders,
    );
    expect(lines[0]?.openOrder?.id).toBe("po-1");
    expect(lines[1]?.openOrder?.id).toBe("po-2");
  });
});
