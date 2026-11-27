import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  BadgeAlert,
  Boxes,
  CalendarClock,
  CircleSlash,
  ChevronLeft,
  CheckCircle2,
  ShoppingCart,
  StickyNote,
} from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageHeader, Panel, EmptyState } from "@/components/app/ui-bits";
import { PurchaseOrderDialog } from "@/components/app/purchase-order-dialog";
import { DailyBrief } from "@/components/app/daily-brief";
import { certificatesQuery, notesQuery, partsQuery, purchaseOrdersQuery } from "@/lib/queries";
import { buildAlerts } from "@/lib/alerts";
import { formatArabicDayAndDate, noteReminderStatus } from "@/lib/notes";
import { errorMessage, fmtDate, fmtNum, todayISO } from "@/lib/format";
import { useCurrentUser } from "@/hooks/use-current-user";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "لوحة التحكم — E-store" },
      {
        name: "description",
        content: "ملخص المخزون والتنبيهات الحالية لقطع الغيار وشهادات الموظفين.",
      },
      { property: "og:title", content: "لوحة التحكم — E-store" },
      {
        property: "og:description",
        content: "ملخص المخزون والتنبيهات الحالية لقطع الغيار وشهادات الموظفين.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context: { queryClient } }) =>
    Promise.all([
      queryClient.ensureQueryData(partsQuery),
      queryClient.ensureQueryData(certificatesQuery),
      queryClient.ensureQueryData(purchaseOrdersQuery),
      queryClient.ensureQueryData(notesQuery),
    ]),
  component: Dashboard,
});

function Stat({
  label,
  value,
  icon,
  tone,
  to,
}: {
  label: string;
  value: number;
  icon: ReactNode;
  tone: "neutral" | "warning" | "danger";
  to: string;
}) {
  return (
    <Link
      to={to}
      className={cn(
        "group relative overflow-hidden rounded-xl border bg-card p-4 shadow-card transition-transform hover:-translate-y-0.5",
      )}
    >
      <div
        className={cn(
          "absolute inset-y-0 start-0 w-1",
          tone === "danger" ? "bg-destructive" : tone === "warning" ? "bg-warning" : "bg-primary",
        )}
      />
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</p>
        <span
          className={cn(
            "[&_svg]:size-4",
            tone === "danger"
              ? "text-destructive"
              : tone === "warning"
                ? "text-warning-foreground"
                : "text-primary",
          )}
        >
          {icon}
        </span>
      </div>
      <p className="num mt-2 font-display text-3xl font-bold text-foreground">{fmtNum(value)}</p>
    </Link>
  );
}

function Dashboard() {
  const { data: parts } = useSuspenseQuery(partsQuery);
  const { data: certs } = useSuspenseQuery(certificatesQuery);
  const { data: orders } = useSuspenseQuery(purchaseOrdersQuery);
  const { data: notes } = useSuspenseQuery(notesQuery);
  const qc = useQueryClient();
  const { canManageStock, profile, user } = useCurrentUser();
  const today = todayISO();

  const low = parts.filter((p) => p.stock_status === "low").length;
  const out = parts.filter((p) => p.stock_status === "out").length;
  const expiring = certs.filter((c) => c.status === "expiring").length;
  const expired = certs.filter((c) => c.status === "expired").length;
  const alerts = buildAlerts(parts, certs);
  const dueNotes = notes.filter((n) => {
    const st = noteReminderStatus(n.reminder_date, n.is_done, today);
    return st === "overdue" || st === "today";
  });
  const openOrderParts = new Set<string | null>(
    orders.filter((o) => o.status !== "received").map((o) => o.part_id),
  );

  async function markNoteDone(id: string) {
    const { error } = await supabase.from("notes").update({ is_done: true }).eq("id", id);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    qc.invalidateQueries({ queryKey: ["notes"] });
  }

  return (
    <div>
      <PageHeader
        title={`أهلاً${profile?.full_name ? ` ${profile.full_name}` : ""}`}
        subtitle={`ملخص النهارده — ${fmtDate(todayISO())}`}
      />

      {user && <DailyBrief userId={user.id} />}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label="عدد القطع" value={parts.length} icon={<Boxes />} tone="neutral" to="/parts" />
        <Stat
          label="تحت حد الطلب"
          value={low}
          icon={<AlertTriangle />}
          tone="warning"
          to="/parts"
        />
        <Stat label="قطع نفدت" value={out} icon={<CircleSlash />} tone="danger" to="/parts" />
        <Stat
          label="شهادات قربت تنتهي"
          value={expiring}
          icon={<CalendarClock />}
          tone="warning"
          to="/employees"
        />
        <Stat
          label="شهادات منتهية"
          value={expired}
          icon={<BadgeAlert />}
          tone="danger"
          to="/employees"
        />
      </div>

      {dueNotes.length > 0 && (
        <div className="mt-6">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <StickyNote className="size-4 text-primary" /> تذكيرات النوتة
            </h2>
            <Link to="/notes" className="text-sm text-primary hover:underline">
              فتح النوتة
            </Link>
          </div>
          <Panel className="mt-2 divide-y">
            {dueNotes.slice(0, 5).map((n) => {
              const st = noteReminderStatus(n.reminder_date, n.is_done, today);
              return (
                <div key={n.id} className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium">{n.title}</p>
                      <Badge variant={st === "overdue" ? "danger" : "warning"}>
                        {st === "overdue" ? "متأخرة" : "اليوم"} · {formatArabicDayAndDate(n.reminder_date)}
                      </Badge>
                    </div>
                    {n.content && <p className="mt-0.5 truncate text-xs text-muted-foreground">{n.content}</p>}
                  </div>
                  <Button size="sm" variant="outline" onClick={() => markNoteDone(n.id)}>
                    تم
                  </Button>
                </div>
              );
            })}
          </Panel>
        </div>
      )}

      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-lg font-bold">التنبيهات الحالية</h2>
        <Badge variant={alerts.length ? "danger" : "success"}>{fmtNum(alerts.length)} تنبيه</Badge>
      </div>

      <Panel className="mt-3 divide-y">
        {alerts.length === 0 && (
          <EmptyState
            icon={<CheckCircle2 />}
            title="كله تمام"
            hint="مفيش قطع ناقصة ولا شهادات قربت تنتهي."
          />
        )}
        {alerts.map((a) => {
          const part = a.kind === "part" ? parts.find((p) => p.id === a.targetId) : undefined;
          return (
            <div key={a.key} className="flex gap-3 p-4">
              <div
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-full",
                  a.severity === "danger"
                    ? "bg-danger-soft text-destructive"
                    : "bg-warning-soft text-warning-foreground",
                )}
              >
                {a.kind === "part" ? (
                  <Boxes className="size-4" />
                ) : (
                  <CalendarClock className="size-4" />
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={a.severity === "danger" ? "danger" : "warning"}>
                      {a.title}
                    </Badge>
                    {part && openOrderParts.has(part.id) && (
                      <Badge variant="info">عليها طلب شراء مفتوح</Badge>
                    )}
                  </div>
                  <p
                    className={cn(
                      "mt-1.5 text-sm leading-relaxed",
                      a.severity === "danger" ? "font-medium text-destructive" : "text-foreground",
                    )}
                  >
                    {a.message}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  {part && canManageStock && !openOrderParts.has(part.id) && (
                    <PurchaseOrderDialog
                      part={{
                        id: part.id!,
                        name: part.name ?? "",
                        quantity: part.quantity ?? 0,
                        unit: part.unit ?? "",
                        threshold: part.effective_reorder_level ?? 1,
                        supplier: part.supplier_name,
                      }}
                      trigger={
                        <Button
                          size="sm"
                          variant={a.severity === "danger" ? "destructive" : "default"}
                        >
                          <ShoppingCart /> إنشاء طلب شراء
                        </Button>
                      }
                    />
                  )}
                  <Button size="sm" variant="outline" asChild>
                    {a.kind === "part" ? (
                      <Link to="/parts/$partId" params={{ partId: a.targetId }}>
                        فتح <ChevronLeft />
                      </Link>
                    ) : (
                      <Link to="/employees/$employeeId" params={{ employeeId: a.targetId }}>
                        فتح <ChevronLeft />
                      </Link>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
      </Panel>
    </div>
  );
}
