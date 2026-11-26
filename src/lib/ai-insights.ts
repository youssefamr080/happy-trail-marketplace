/** Pure rules behind the AI features (reorder suggestions, invoice matching). Shared by server, UI and tests. */

/** Days of consumption history used to measure usage. */
export const HISTORY_DAYS = 90;
/** A suggested order should cover the lead time plus this many days of use. */
export const COVERAGE_DAYS = 30;
/** Lead time assumed when a part has none recorded. */
export const DEFAULT_LEAD_DAYS = { local: 7, imported: 30 } as const;

export type ReorderPart = {
  id: string;
  name: string;
  part_number: string;
  unit: string;
  quantity: number;
  threshold: number;
  lead_time_days: number | null;
  source_type: string;
  expected_monthly_consumption: number;
  supplier_name: string | null;
  image_path: string | null;
};

export type ReorderSuggestion = {
  partId: string;
  name: string;
  part_number: string;
  unit: string;
  quantity: number;
  threshold: number;
  supplier: string | null;
  imagePath: string | null;
  openPoQty: number;
  dailyUsage: number;
  /** Days until the current stock runs out at the measured usage; null when there is no usage. */
  daysLeft: number | null;
  leadDays: number;
  suggestedQty: number;
  urgency: "now" | "high" | "normal";
};

/** Average daily use: the higher of the real issues over the history window and the planned monthly consumption. */
export function dailyUsage(issuedInHistory: number, expectedMonthly: number) {
  return Math.max(Math.max(0, issuedInHistory) / HISTORY_DAYS, Math.max(0, expectedMonthly) / 30);
}

/**
 * Suggests how much of a part to order, or null when it doesn't need ordering yet.
 * Needs ordering when stock + open orders is at/below the reorder threshold, or when stock runs out
 * within the lead time + 7 days. Target = usage over (lead time + 30 days) + threshold, at least 2× threshold.
 */
export function suggestReorder(part: ReorderPart, issuedInHistory: number, openPoQty: number): ReorderSuggestion | null {
  const daily = dailyUsage(issuedInHistory, part.expected_monthly_consumption);
  const leadDays = part.lead_time_days ?? (part.source_type === "imported" ? DEFAULT_LEAD_DAYS.imported : DEFAULT_LEAD_DAYS.local);
  const threshold = Math.max(0, part.threshold);
  const available = part.quantity + openPoQty;
  const daysLeft = daily > 0 ? part.quantity / daily : null;

  const needsOrder = available <= threshold || (daysLeft !== null && daysLeft <= leadDays + 7);
  if (!needsOrder) return null;

  const target = Math.max(Math.ceil(daily * (leadDays + COVERAGE_DAYS)) + threshold, threshold * 2);
  const suggestedQty = Math.ceil(target - available);
  if (suggestedQty <= 0) return null;

  const urgency = part.quantity <= 0 ? "now" : daysLeft !== null && daysLeft <= leadDays ? "high" : available <= threshold ? "high" : "normal";
  return {
    partId: part.id,
    name: part.name,
    part_number: part.part_number,
    unit: part.unit,
    quantity: part.quantity,
    threshold,
    supplier: part.supplier_name,
    imagePath: part.image_path,
    openPoQty,
    dailyUsage: Math.round(daily * 100) / 100,
    daysLeft: daysLeft === null ? null : Math.floor(daysLeft),
    leadDays,
    suggestedQty,
    urgency,
  };
}

const URGENCY_RANK = { now: 0, high: 1, normal: 2 } as const;

export function sortSuggestions(list: ReorderSuggestion[]) {
  return [...list].sort(
    (a, b) => URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency] || (a.daysLeft ?? 1e9) - (b.daysLeft ?? 1e9),
  );
}

function normCode(s: string | null | undefined) {
  return (s ?? "").toLowerCase().replace(/[\s\-_./]/g, "");
}

function normText(s: string | null | undefined) {
  return (s ?? "")
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export type MatchablePart = { id: string; name: string; part_number: string; barcode?: string | null };

/** Finds the part an invoice line refers to: exact code/barcode, then code inside the description, then name. */
export function matchInvoiceLine<T extends MatchablePart>(
  line: { part_number?: string | null; description?: string | null },
  parts: T[],
): T | null {
  const code = normCode(line.part_number);
  if (code) {
    const byCode = parts.find((p) => normCode(p.part_number) === code || (p.barcode && normCode(p.barcode) === code));
    if (byCode) return byCode;
  }
  const descCode = normCode(line.description);
  if (descCode) {
    const inDesc = parts.find((p) => normCode(p.part_number).length >= 4 && descCode.includes(normCode(p.part_number)));
    if (inDesc) return inDesc;
  }
  const desc = normText(line.description);
  if (!desc) return null;
  return (
    parts.find((p) => normText(p.name) === desc) ??
    parts.find((p) => {
      const n = normText(p.name);
      return n.length >= 3 && (desc.includes(n) || n.includes(desc));
    }) ??
    null
  );
}

/** Cleans a quantity read by AI ("12", "١٢", "12.0 pcs") into a positive number, or null. */
export function parseQty(raw: unknown): number | null {
  if (typeof raw === "number") return raw > 0 && Number.isFinite(raw) ? raw : null;
  if (typeof raw !== "string") return null;
  const latin = raw.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/٫/g, ".");
  const m = latin.match(/\d+(?:[.,]\d+)?/);
  if (!m) return null;
  const n = Number(m[0].replace(",", "."));
  return n > 0 ? n : null;
}

export type OpenPurchaseOrder = {
  id: string;
  order_number: number;
  part_id: string;
  quantity: number;
};

export type RawInvoiceLine = {
  description: string;
  part_number: string;
  quantity: string | number;
  unit: string;
};

/**
 * Matches each extracted supplier invoice line to a part and at most one open purchase order.
 * Each open PO is consumed at most once so multiple lines for the same part never update the same PO twice.
 */
export function matchInvoiceLinesToOrders<T extends MatchablePart>(
  rawLines: RawInvoiceLine[],
  parts: T[],
  orders: OpenPurchaseOrder[],
) {
  const usedOrderIds = new Set<string>();
  return rawLines.map((l, i) => {
    const part = matchInvoiceLine(l, parts);
    const po = part ? orders.find((o) => o.part_id === part.id && !usedOrderIds.has(o.id)) : undefined;
    if (po) usedOrderIds.add(po.id);
    return {
      key: String(i),
      description: l.description,
      part_number: l.part_number,
      quantity: parseQty(l.quantity),
      unit: l.unit,
      partId: part?.id ?? null,
      openOrder: po ? { id: po.id, order_number: po.order_number, quantity: po.quantity } : null,
    };
  });
}
