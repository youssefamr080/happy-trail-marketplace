const numberFmt = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 });
const dateFmt = new Intl.DateTimeFormat("ar-EG", { year: "numeric", month: "long", day: "numeric" });
const shortDateFmt = new Intl.DateTimeFormat("ar-EG", { year: "numeric", month: "2-digit", day: "2-digit" });

export function fmtNum(n: number | null | undefined) {
  return numberFmt.format(Number(n ?? 0));
}

/** Parses a plain YYYY-MM-DD as a local date so it never shifts a day across time zones. */
export function parseDate(value: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(value);
}

export function fmtDate(value: string | null | undefined) {
  if (!value) return "—";
  return dateFmt.format(parseDate(value));
}

export function fmtShortDate(value: string | null | undefined) {
  if (!value) return "—";
  return shortDateFmt.format(parseDate(value));
}

export function todayISO() {
  const d = new Date();
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const SOURCE_LABEL: Record<string, string> = { local: "محلي", imported: "مستورد" };
export const STOCK_STATUS_LABEL: Record<string, string> = { ok: "متوفر", low: "تحت حد الطلب", out: "نفدت" };
export const MOVEMENT_LABEL: Record<string, string> = { receive: "استلام", issue: "صرف", adjust: "تسوية جرد" };
export const PO_STATUS_LABEL: Record<string, string> = {
  requested: "مطلوب",
  ordered: "تم الطلب",
  received: "تم الاستلام",
};
export const CERT_STATUS_LABEL: Record<string, string> = {
  valid: "سارية",
  expiring: "قربت تنتهي",
  expired: "منتهية",
};
export const ROLE_LABEL: Record<string, string> = { admin: "مدير", storekeeper: "أمين مخزن", viewer: "مشاهد" };

export function errorMessage(e: unknown) {
  if (e && typeof e === "object" && "message" in e) return String((e as { message: unknown }).message);
  return "حصل خطأ غير متوقع";
}
