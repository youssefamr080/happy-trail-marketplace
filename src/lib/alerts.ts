import { fmtDate, fmtNum } from "./format";

export type PartLike = {
  id: string | null;
  name: string | null;
  part_number: string | null;
  quantity: number | null;
  unit: string | null;
  stock_status: string | null;
  source_type: string | null;
};

export type CertLike = {
  id: string | null;
  employee_id: string | null;
  employee_name: string | null;
  type_name: string | null;
  expiry_date: string | null;
  days_left: number | null;
  status: string | null;
};

export type Alert = {
  key: string;
  kind: "part" | "certificate";
  severity: "danger" | "warning";
  /** Lower = more urgent. */
  rank: number;
  title: string;
  message: string;
  targetId: string;
};

/** Effective reorder threshold: imported parts alert earlier, based on consumption during the lead time. */
export function effectiveReorderLevel(p: {
  source_type: string;
  auto_reorder: boolean;
  reorder_level: number;
  expected_monthly_consumption: number;
  lead_time_days: number | null;
}) {
  if (p.source_type === "imported" && p.auto_reorder) {
    const leadTimeNeed = Math.ceil((p.expected_monthly_consumption / 30) * (p.lead_time_days ?? 0));
    return Math.max(p.reorder_level, leadTimeNeed);
  }
  return p.reorder_level;
}

export function stockStatus(quantity: number, threshold: number): "out" | "low" | "ok" {
  if (quantity <= 0) return "out";
  if (quantity <= threshold) return "low";
  return "ok";
}

export function certStatus(daysLeft: number, warningDays: number): "expired" | "expiring" | "valid" {
  if (daysLeft < 0) return "expired";
  if (daysLeft <= warningDays) return "expiring";
  return "valid";
}

export function partAlertMessage(p: PartLike) {
  if (p.stock_status === "out") return `قطعة الغيار ${p.name} نفدت من المخزن، لازم تتطلب فورًا`;
  return `خلي بالك، قطعة الغيار ${p.name} موجود منها ${fmtNum(p.quantity)} ${p.unit ?? ""} فقط، اطلبها تاني`.replace(/\s+/g, " ");
}

export function certAlertMessage(c: CertLike) {
  if (c.status === "expired")
    return `شهادة ${c.type_name} للمهندس/ة ${c.employee_name} انتهت يوم ${fmtDate(c.expiry_date)}، لازم تتجدد فورًا`;
  return `خلي بالك، شهادة ${c.type_name} للمهندس/ة ${c.employee_name} هتنتهي يوم ${fmtDate(c.expiry_date)}، لازم تتجدد`;
}

export function buildAlerts(parts: PartLike[], certs: CertLike[]): Alert[] {
  const alerts: Alert[] = [];
  for (const p of parts) {
    if (!p.id || (p.stock_status !== "out" && p.stock_status !== "low")) continue;
    const out = p.stock_status === "out";
    alerts.push({
      key: `part-${p.id}`,
      kind: "part",
      severity: out ? "danger" : "warning",
      // out-of-stock first; imported low stock before local because restocking takes longer
      rank: out ? 0 : p.source_type === "imported" ? 2 : 3,
      title: out ? "نفدت" : "تحت حد الطلب",
      message: partAlertMessage(p),
      targetId: p.id,
    });
  }
  for (const c of certs) {
    if (!c.id || !c.employee_id || (c.status !== "expired" && c.status !== "expiring")) continue;
    const expired = c.status === "expired";
    alerts.push({
      key: `cert-${c.id}`,
      kind: "certificate",
      severity: expired ? "danger" : "warning",
      rank: expired ? 1 : 2,
      title: expired ? "شهادة منتهية" : "شهادة قربت تنتهي",
      message: certAlertMessage(c),
      targetId: c.employee_id,
    });
  }
  const daysOf = (a: Alert) => {
    if (a.kind !== "certificate") return 0;
    return certs.find((c) => `cert-${c.id}` === a.key)?.days_left ?? 0;
  };
  return alerts.sort((a, b) => a.rank - b.rank || daysOf(a) - daysOf(b));
}
