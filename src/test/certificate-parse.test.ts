import { describe, expect, it } from "vitest";
import { matchCertType, normalizeCertDate, sortCertsForFolder, worstCertStatus } from "@/lib/certificate-parse";

describe("normalizeCertDate", () => {
  it("keeps ISO dates", () => expect(normalizeCertDate("2027-03-15")).toBe("2027-03-15"));
  it("reads day-first Egyptian dates", () => expect(normalizeCertDate("15/03/2027")).toBe("2027-03-15"));
  it("reads Arabic-Indic digits", () => expect(normalizeCertDate("١٥/٠٣/٢٠٢٧")).toBe("2027-03-15"));
  it("rejects impossible dates", () => expect(normalizeCertDate("31/02/2027")).toBeNull());
  it("returns null for unclear text", () => expect(normalizeCertDate("March 2027")).toBeNull());
});

describe("worstCertStatus", () => {
  it("expired wins over expiring", () => expect(worstCertStatus(["valid", "expiring", "expired"])).toBe("expired"));
  it("expiring wins over valid", () => expect(worstCertStatus(["valid", "expiring"])).toBe("expiring"));
  it("null with no certificates", () => expect(worstCertStatus([])).toBeNull());
});

describe("sortCertsForFolder", () => {
  it("puts expired first, then expiring, then valid", () => {
    const sorted = sortCertsForFolder([
      { status: "valid", expiry_date: "2028-01-01" },
      { status: "expired", expiry_date: "2025-01-01" },
      { status: "expiring", expiry_date: "2026-12-01" },
    ]);
    expect(sorted.map((c) => c.status)).toEqual(["expired", "expiring", "valid"]);
  });
});

describe("matchCertType", () => {
  const types = [{ id: "1", name: "سلامة وصحة مهنية" }, { id: "2", name: "First Aid" }];
  it("matches ignoring case and spaces", () => expect(matchCertType("first aid", types)?.id).toBe("2"));
  it("returns null when nothing matches", () => expect(matchCertType("لحام", types)).toBeNull());
});
