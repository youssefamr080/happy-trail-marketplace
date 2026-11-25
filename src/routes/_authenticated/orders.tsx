import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ClipboardList, FileScan, PackageCheck, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, Panel, POBadge } from "@/components/app/ui-bits";
import { PartPhoto } from "@/components/app/part-photo";
import { ReorderSuggestions } from "@/components/app/reorder-suggestions";
import { InvoiceReaderDialog } from "@/components/app/invoice-reader-dialog";
import { purchaseOrdersQuery } from "@/lib/queries";
import { errorMessage, fmtNum, fmtShortDate } from "@/lib/format";
import { useCurrentUser } from "@/hooks/use-current-user";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/orders")({
  head: () => ({
    meta: [
      { title: "طلبات الشراء — E-store" },
      { name: "description", content: "متابعة طلبات شراء قطع الغيار: مطلوب، تم الطلب، تم الاستلام." },
      { property: "og:title", content: "طلبات الشراء — E-store" },
      { property: "og:description", content: "متابعة طلبات شراء قطع الغيار: مطلوب، تم الطلب، تم الاستلام." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(purchaseOrdersQuery),
  component: OrdersPage,
});

const TABS = ["open", "requested", "ordered", "received", "all"] as const;
const TAB_LABEL: Record<(typeof TABS)[number], string> = {
  open: "المفتوحة",
  requested: "مطلوب",
  ordered: "تم الطلب",
  received: "تم الاستلام",
  all: "الكل",
};

function OrdersPage() {
  const { data: orders } = useSuspenseQuery(purchaseOrdersQuery);
  const { canManageStock } = useCurrentUser();
  const qc = useQueryClient();
  const [tab, setTab] = useState<(typeof TABS)[number]>("open");
  const [busyId, setBusyId] = useState<string | null>(null);

  const list = orders.filter((o) =>
    tab === "all" ? true : tab === "open" ? o.status !== "received" : o.status === tab,
  );

  async function setStatus(id: string, status: "ordered" | "received") {
    setBusyId(id);
    const { error } = await supabase.from("purchase_orders").update({ status }).eq("id", id);
    setBusyId(null);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success(status === "received" ? "تم الاستلام وإضافة الكمية للمخزن" : "تم تحديث الحالة");
    qc.invalidateQueries();
  }

  async function remove(id: string) {
    if (!confirm("متأكد إنك عايز تلغي الطلب ده؟")) return;
    const { error } = await supabase.from("purchase_orders").delete().eq("id", id);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success("تم إلغاء الطلب");
    qc.invalidateQueries({ queryKey: ["purchase_orders"] });
  }

  return (
    <div>
      <PageHeader
        title="طلبات الشراء"
        subtitle="الطلبات بتتعمل من تنبيهات النواقص أو من صفحة القطعة"
        actions={
          canManageStock && (
            <InvoiceReaderDialog trigger={<Button variant="outline"><FileScan /> قراءة فاتورة استلام</Button>} />
          )
        }
      />

      <ReorderSuggestions canOrder={canManageStock} />

      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {TABS.map((t) => {
          const count = orders.filter((o) => (t === "all" ? true : t === "open" ? o.status !== "received" : o.status === t)).length;
          return (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                tab === t ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {TAB_LABEL[t]} <span className="num opacity-70">({fmtNum(count)})</span>
            </button>
          );
        })}
      </div>

      <Panel className="divide-y">
        {list.length === 0 && <EmptyState icon={<ClipboardList />} title="مفيش طلبات هنا" />}
        {list.map((o) => (
          <div key={o.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-start gap-3">
            <PartPhoto path={o.part?.image_path} alt={o.part?.name ?? ""} className="size-14" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="num text-xs text-muted-foreground">#{o.order_number}</span>
                <POBadge status={o.status} />
              </div>
              <Link to="/parts/$partId" params={{ partId: o.part_id }} className="mt-1 block font-semibold hover:underline">
                {o.part?.name}
              </Link>
              <p className="mt-0.5 text-xs text-muted-foreground">
                الكمية <span className="num font-semibold text-foreground">{fmtNum(o.quantity)} {o.part?.unit}</span>
                {o.supplier && <> · {o.supplier}</>} · اتعمل {fmtShortDate(o.created_at)}
                {o.received_at && <> · اتستلم {fmtShortDate(o.received_at)}</>}
              </p>
              {o.notes && <p className="mt-1 text-sm">{o.notes}</p>}
            </div>
            </div>
            {canManageStock && o.status !== "received" && (
              <div className="flex shrink-0 gap-2">
                {o.status === "requested" && (
                  <Button size="sm" variant="outline" disabled={busyId === o.id} onClick={() => setStatus(o.id, "ordered")}>
                    <Send /> تم الطلب
                  </Button>
                )}
                <Button size="sm" disabled={busyId === o.id} onClick={() => setStatus(o.id, "received")}>
                  <PackageCheck /> تم الاستلام
                </Button>
                <Button size="icon" variant="ghost" aria-label="إلغاء الطلب" onClick={() => remove(o.id)}>
                  <Trash2 />
                </Button>
              </div>
            )}
          </div>
        ))}
      </Panel>
    </div>
  );
}
