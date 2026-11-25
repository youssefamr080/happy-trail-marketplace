import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowDownToLine, ArrowRight, ArrowUpFromLine, ClipboardCheck, Pencil, ShoppingCart, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader, Panel, StockBadge, POBadge } from "@/components/app/ui-bits";
import { PartFormDialog } from "@/components/app/part-form-dialog";
import { MovementDialog } from "@/components/app/movement-dialog";
import { PurchaseOrderDialog } from "@/components/app/purchase-order-dialog";
import { movementsQuery, partQuery, partsQuery, profilesQuery, purchaseOrdersQuery } from "@/lib/queries";
import { GeneratePhotoButton, PartPhoto } from "@/components/app/part-photo";
import { partAlertMessage } from "@/lib/alerts";
import { errorMessage, fmtNum, fmtShortDate, MOVEMENT_LABEL, SOURCE_LABEL } from "@/lib/format";
import { useCurrentUser } from "@/hooks/use-current-user";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/parts/$partId")({
  head: () => ({
    meta: [
      { title: "تفاصيل قطعة الغيار — E-store" },
      { name: "description", content: "بيانات قطعة الغيار ورصيدها وسجل حركات المخزون الخاصة بها." },
      { property: "og:title", content: "تفاصيل قطعة الغيار — E-store" },
      { property: "og:description", content: "بيانات قطعة الغيار ورصيدها وسجل حركات المخزون الخاصة بها." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context: { queryClient }, params }) => {
    const [part] = await Promise.all([
      queryClient.ensureQueryData(partQuery(params.partId)),
      queryClient.ensureQueryData(movementsQuery(params.partId)),
      queryClient.ensureQueryData(profilesQuery),
      queryClient.ensureQueryData(purchaseOrdersQuery),
      queryClient.ensureQueryData(partsQuery),
    ]);
    if (!part) throw notFound();
  },
  notFoundComponent: () => (
    <Panel><EmptyState title="قطعة الغيار دي مش موجودة" hint="ممكن تكون اتمسحت" /></Panel>
  ),
  component: PartDetail,
});

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-foreground">{children || "—"}</dd>
    </div>
  );
}

function PartDetail() {
  const { partId } = Route.useParams();
  const { data: part } = useSuspenseQuery(partQuery(partId));
  const { data: movements } = useSuspenseQuery(movementsQuery(partId));
  const { data: profiles } = useSuspenseQuery(profilesQuery);
  const { data: orders } = useSuspenseQuery(purchaseOrdersQuery);
  const { data: allParts } = useSuspenseQuery(partsQuery);
  const { canManageStock, isAdmin } = useCurrentUser();
  const qc = useQueryClient();
  const navigate = useNavigate();

  async function deletePart() {
    if (!part) return;
    if (!confirm(`متأكد إنك عايز تمسح ${part.name}؟ هيتمسح معاها سجل الحركات وطلبات الشراء بتاعتها.`)) return;
    const { error } = await supabase.from("parts").delete().eq("id", partId);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success("تم مسح القطعة");
    qc.invalidateQueries();
    navigate({ to: "/parts" });
  }

  if (!part) return null;
  const categories = Array.from(new Set(allParts.map((p) => p.category).filter(Boolean) as string[]));
  const nameOf = (id: string | null) => profiles.find((p) => p.id === id)?.full_name ?? "—";
  const partOrders = orders.filter((o) => o.part_id === partId);
  const hasOpenOrder = partOrders.some((o) => o.status !== "received");
  const imported = part.source_type === "imported";
  const mPart = { id: part.id!, name: part.name ?? "", quantity: part.quantity ?? 0, unit: part.unit ?? "", imagePath: part.image_path };

  return (
    <div>
      <Link to="/parts" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowRight className="size-4" /> قطع الغيار
      </Link>
      <PageHeader
        title={part.name ?? ""}
        subtitle={<span className="font-mono" dir="ltr">{part.part_number}</span>}
        actions={
          canManageStock && (
            <>
              <PartFormDialog part={part} categories={categories} trigger={<Button variant="outline"><Pencil /> تعديل</Button>} />
              {isAdmin && (
                <Button variant="ghost" size="icon" aria-label="مسح القطعة" onClick={deletePart}>
                  <Trash2 />
                </Button>
              )}
            </>
          )
        }
      />

      {part.stock_status !== "ok" && (
        <div
          className={cn(
            "mb-4 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between",
            part.stock_status === "out" ? "border-destructive/30 bg-danger-soft" : "border-warning/50 bg-warning-soft",
          )}
        >
          <p className={cn("text-sm font-medium", part.stock_status === "out" ? "text-destructive" : "text-warning-foreground")}>
            {partAlertMessage(part)}
          </p>
          {canManageStock && !hasOpenOrder && (
            <PurchaseOrderDialog
              part={{ ...mPart, threshold: part.effective_reorder_level ?? 1, supplier: part.supplier_name }}
              trigger={<Button size="sm" variant={part.stock_status === "out" ? "destructive" : "default"}><ShoppingCart /> إنشاء طلب شراء</Button>}
            />
          )}
          {hasOpenOrder && <Badge variant="info">عليها طلب شراء مفتوح</Badge>}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="p-5 lg:col-span-1">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-xs text-muted-foreground">الرصيد الحالي</p>
              <p className="num font-display text-4xl font-bold">{fmtNum(part.quantity)}</p>
              <p className="text-sm text-muted-foreground">{part.unit}</p>
            </div>
            <StockBadge status={part.stock_status} />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            حد الطلب الفعلي: <span className="num font-semibold text-foreground">{fmtNum(part.effective_reorder_level)}</span>
            {imported && part.auto_reorder && (part.effective_reorder_level ?? 0) > (part.reorder_level ?? 0) && " (محسوب من الاستهلاك خلال مدة التوريد)"}
          </p>
          {canManageStock && (
            <div className="mt-5 grid grid-cols-3 gap-2">
              <MovementDialog part={mPart} type="receive" trigger={<Button variant="secondary" className="h-auto flex-col py-3"><ArrowDownToLine /> استلام</Button>} />
              <MovementDialog part={mPart} type="issue" trigger={<Button variant="secondary" className="h-auto flex-col py-3" disabled={(part.quantity ?? 0) <= 0}><ArrowUpFromLine /> صرف</Button>} />
              <MovementDialog part={mPart} type="adjust" trigger={<Button variant="secondary" className="h-auto flex-col py-3"><ClipboardCheck /> جرد</Button>} />
            </div>
          )}
        </Panel>

        <Panel className="p-5 lg:col-span-2">
          <div className="flex flex-col gap-5 sm:flex-row">
            <div className="flex shrink-0 flex-col items-center gap-2">
              <PartPhoto path={part.image_path} alt={part.name ?? ""} className="size-40 sm:size-44" iconClassName="size-7" />
              {canManageStock && <GeneratePhotoButton partId={part.id!} hasPhoto={!!part.image_path} />}
            </div>
            <dl className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-3">
              <Info label="الباركود"><span className="font-mono" dir="ltr">{part.barcode ?? part.part_number}</span></Info>
              <Info label="الفئة">{part.category}</Info>
              <Info label="المخزن">{part.warehouse}</Info>
              <Info label="الرف">{part.shelf}</Info>
              <Info label="المصدر">{SOURCE_LABEL[part.source_type ?? "local"]}</Info>
              <Info label="المورد">{part.supplier_name}</Info>
              {imported ? (
                <>
                  <Info label="بلد المنشأ">{part.origin_country}</Info>
                  <Info label="مدة التوريد">{part.lead_time_days != null ? `${fmtNum(part.lead_time_days)} يوم` : null}</Info>
                  <Info label="السعر">{part.foreign_price != null ? `${fmtNum(part.foreign_price)} ${part.currency ?? ""}` : null}</Info>
                  <Info label="الاستهلاك الشهري المتوقع">{fmtNum(part.expected_monthly_consumption)}</Info>
                </>
              ) : (
                <Info label="تليفون المورد"><span dir="ltr">{part.supplier_phone}</span></Info>
              )}
            </dl>
          </div>
          {part.description && <p className="mt-4 border-t pt-4 text-sm text-muted-foreground">{part.description}</p>}
        </Panel>
      </div>

      <h2 className="mb-3 mt-8 text-lg font-bold">سجل الحركات</h2>
      <Panel className="divide-y">
        {movements.length === 0 && <EmptyState title="مفيش حركات لسه" />}
        {movements.map((m) => (
          <div key={m.id} className="flex items-start gap-3 p-4">
            <div
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-full",
                m.movement_type === "receive" ? "bg-success-soft text-success" : m.movement_type === "issue" ? "bg-danger-soft text-destructive" : "bg-accent text-accent-foreground",
              )}
            >
              {m.movement_type === "receive" ? <ArrowDownToLine className="size-4" /> : m.movement_type === "issue" ? <ArrowUpFromLine className="size-4" /> : <ClipboardCheck className="size-4" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-medium">{MOVEMENT_LABEL[m.movement_type]}</span>
                <span className={cn("num font-semibold", m.quantity_change > 0 ? "text-success" : m.quantity_change < 0 ? "text-destructive" : "text-muted-foreground")} dir="ltr">
                  {m.quantity_change > 0 ? "+" : ""}{fmtNum(m.quantity_change)}
                </span>
                <span className="text-xs text-muted-foreground">الرصيد بعدها: <span className="num">{fmtNum(m.balance_after)}</span></span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {fmtShortDate(m.movement_date)} · {m.user_id ? nameOf(m.user_id) : "النظام"}
                {m.reference && <> · {m.reference}</>}
              </p>
              {m.note && <p className="mt-1 text-sm text-foreground">{m.note}</p>}
            </div>
          </div>
        ))}
      </Panel>

      {partOrders.length > 0 && (
        <>
          <h2 className="mb-3 mt-8 text-lg font-bold">طلبات الشراء</h2>
          <Panel className="divide-y">
            {partOrders.map((o) => (
              <div key={o.id} className="flex items-center justify-between gap-3 p-4 text-sm">
                <span className="num">طلب #{o.order_number} — {fmtNum(o.quantity)} {part.unit}</span>
                <POBadge status={o.status} />
              </div>
            ))}
          </Panel>
        </>
      )}
    </div>
  );
}
