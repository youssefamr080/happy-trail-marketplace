/** Pure helpers for AI-read certificates. Shared by the server function, UI and tests. */

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

function toLatinDigits(s: string): string {
  return s.replace(/[٠-٩۰-۹]/g, (d) => {
    const i = ARABIC_DIGITS.indexOf(d);
    return String(i >= 0 ? i : PERSIAN_DIGITS.indexOf(d));
  });
}

function iso(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900 || y > 2200) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Normalises a date read from a certificate to ISO `YYYY-MM-DD`.
 * Accepts ISO, `YYYY/MM/DD`, and day-first `DD/MM/YYYY` / `DD-MM-YYYY` / `DD.MM.YYYY`
 * (day-first is the Egyptian convention), with Arabic-Indic digits too. Returns null when unclear.
 */
export function normalizeCertDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = toLatinDigits(String(raw)).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return iso(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return iso(Number(m[3]), Number(m[2]), Number(m[1]));
  return null;
}

export type CertStatus = "valid" | "expiring" | "expired";

/** Worst status among an employee's certificates (expired > expiring > valid), null when none. */
export function worstCertStatus(statuses: (string | null | undefined)[]): CertStatus | null {
  if (statuses.includes("expired")) return "expired";
  if (statuses.includes("expiring")) return "expiring";
  if (statuses.includes("valid")) return "valid";
  return null;
}

const STATUS_ORDER: Record<string, number> = { expired: 0, expiring: 1, valid: 2 };

/** Sort certificates for the employee folder: expired first, then expiring, then valid; earliest expiry first. */
export function sortCertsForFolder<T extends { status: string | null; expiry_date: string | null }>(certs: T[]): T[] {
  return [...certs].sort(
    (a, b) =>
      (STATUS_ORDER[a.status ?? "valid"] ?? 3) - (STATUS_ORDER[b.status ?? "valid"] ?? 3) ||
      (a.expiry_date ?? "").localeCompare(b.expiry_date ?? ""),
  );
}

function norm(s: string) {
  return s.toLowerCase().replace(/[\s\-_.()]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
}

/** Finds an existing certificate type matching the AI-read name (loose match), or null. */
export function matchCertType<T extends { id: string; name: string }>(name: string | null | undefined, types: T[]): T | null {
  if (!name?.trim()) return null;
  const n = norm(name);
  return (
    types.find((t) => norm(t.name) === n) ??
    types.find((t) => n.includes(norm(t.name)) || norm(t.name).includes(n)) ??
    null
  );
}
