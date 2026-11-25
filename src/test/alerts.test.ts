import { describe, expect, it } from "vitest";
import { buildAlerts, certStatus, effectiveReorderLevel, partAlertMessage, stockStatus } from "@/lib/alerts";

describe("stock alert rules", () => {
  it("flags a part as low when quantity equals the reorder level", () => {
    expect(stockStatus(1, 1)).toBe("low");
  });

  it("flags a part as out of stock at zero", () => {
    expect(stockStatus(0, 1)).toBe("out");
  });

  it("keeps a part ok above the reorder level", () => {
    expect(stockStatus(2, 1)).toBe("ok");
  });

  it("raises the threshold of imported parts to consumption during the lead time", () => {
    // 3 per month, 60 days lead time => 6 units needed while waiting
    expect(
      effectiveReorderLevel({ source_type: "imported", auto_reorder: true, reorder_level: 1, expected_monthly_consumption: 3, lead_time_days: 60 }),
    ).toBe(6);
  });

  it("uses the manual reorder level for imported parts when auto is off", () => {
    expect(
      effectiveReorderLevel({ source_type: "imported", auto_reorder: false, reorder_level: 2, expected_monthly_consumption: 3, lead_time_days: 60 }),
    ).toBe(2);
  });

  it("ignores lead time for local parts", () => {
    expect(
      effectiveReorderLevel({ source_type: "local", auto_reorder: true, reorder_level: 1, expected_monthly_consumption: 30, lead_time_days: 30 }),
    ).toBe(1);
  });

  it("uses the requested low-stock wording", () => {
    expect(
      partAlertMessage({ id: "1", name: "سير B52", part_number: "B52", quantity: 3, unit: "قطعة", stock_status: "low", source_type: "local" }),
    ).toContain("خلي بالك، قطعة الغيار سير B52 موجود منها");
  });
});

describe("certificate rules", () => {
  it("marks a certificate expiring within the 60-day window", () => {
    expect(certStatus(60, 60)).toBe("expiring");
  });

  it("marks a certificate valid beyond the window", () => {
    expect(certStatus(61, 60)).toBe("valid");
  });

  it("marks a certificate expired once its date passed", () => {
    expect(certStatus(-1, 60)).toBe("expired");
  });
});

describe("alert ordering", () => {
  it("puts out-of-stock parts and expired certificates before warnings", () => {
    const alerts = buildAlerts(
      [
        { id: "p1", name: "A", part_number: "A", quantity: 2, unit: "قطعة", stock_status: "low", source_type: "local" },
        { id: "p2", name: "B", part_number: "B", quantity: 0, unit: "قطعة", stock_status: "out", source_type: "local" },
      ],
      [
        { id: "c1", employee_id: "e1", employee_name: "منى", type_name: "كهرباء", expiry_date: "2026-01-01", days_left: -5, status: "expired" },
      ],
    );
    expect(alerts.map((a) => a.key)).toEqual(["part-p2", "cert-c1", "part-p1"]);
  });
});

import { findPartByCode } from "@/lib/barcode";

describe("barcode lookup", () => {
  const parts = [
    { id: "a", barcode: "6221234567890", part_number: "BRG-6205" },
    { id: "b", barcode: null, part_number: "BLT-B52" },
  ];

  it("finds a part by its barcode", () => {
    expect(findPartByCode(parts, "6221234567890")?.id).toBe("a");
  });

  it("falls back to the part number when the part has no barcode", () => {
    expect(findPartByCode(parts, " blt-b52 ")?.id).toBe("b");
  });

  it("returns nothing for an unknown code", () => {
    expect(findPartByCode(parts, "999")).toBeUndefined();
  });
});

import { normalizePhone } from "@/lib/phone";

describe("phone numbers for SMS sign-in", () => {
  it("adds the Egypt code to a local mobile number", () => {
    expect(normalizePhone("01001234567")).toBe("+201001234567");
  });

  it("keeps an international number as is", () => {
    expect(normalizePhone("+966 50 123 4567")).toBe("+966501234567");
  });

  it("accepts Arabic-Indic digits", () => {
    expect(normalizePhone("٠١٠٠١٢٣٤٥٦٧")).toBe("+201001234567");
  });

  it("rejects text that is not a phone number", () => {
    expect(normalizePhone("abc")).toBeNull();
  });
});
