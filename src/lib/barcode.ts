/** Normalizes a scanned or typed code: trims, drops inner whitespace, case-insensitive. */
export function normalizeCode(code: string) {
  return code.replace(/\s+/g, "").toLowerCase();
}

/** Finds a part whose barcode matches the code; falls back to the part number when no barcode matches. */
export function findPartByCode<T extends { barcode: string | null; part_number: string | null }>(
  parts: T[],
  code: string,
): T | undefined {
  const c = normalizeCode(code);
  if (!c) return undefined;
  return (
    parts.find((p) => p.barcode && normalizeCode(p.barcode) === c) ??
    parts.find((p) => p.part_number && normalizeCode(p.part_number) === c)
  );
}
