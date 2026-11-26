import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Loader2, ShoppingCart, TrendingDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Panel, EmptyState } from "@/components/app/ui-bits";
import { PartPhoto } from "@/components/app/part-photo";
import { PurchaseOrderDialog } from "@/components/app/purchase-order-dialog";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { getReorderSuggestions } from "@/lib/ai.functions";
import { errorMessage, fmtNum } from "@/lib/format";

type Result = Awaited<ReturnType<typeof getReorderSuggestions>>;

const URGENCY = {
  now: { label: "نفدت — اطلب فورًا", variant: "danger" },
  high: { label: "مستعجل", variant: "warning" },
  normal: { label: "قريب", variant: "info" },
} as const;

/** On-demand AI purchase suggestions based on the last 90 days of issues. */
export function ReorderSuggestions({ canOrder }: { canOrder: boolean }) {
  const run = useServerFn(getReorderSuggestions);
  const [data, setData] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setBusy(true);
    setError(null);
    try {
      setData(await run());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel className="mb-6 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <TrendingDown className="size-4 text-primary" /> اقتراحات الشراء الذكية
          </h2>
          <p className="text-xs text-muted-foreground">بيحسب الاستهلاك آخر 3 شهور ومدة التوريد، ويقترح تطلب إيه وكام</p>
        </div>
        <Button size="sm" onClick={load} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <TrendingDown />}
          {data ? "احسب تاني" : "اقترح كميات الشراء"}
        </Button>
      </div>

      {busy && !data && <div className="px-4 py-4 text-sm"><Shimmer>بيحلل الاستهلاك...</Shimmer></div>}
      {error && <p className="px-4 py-3 text-sm text-destructive">{error}</p>}
      {data && (
        <div>
          {data.truncated && (
            <p className="border-b bg-warning-soft px-4 py-2 text-xs text-warning-foreground">
              تنبيه: حركات الصرف آخر 3 شهور أكتر من 10,000 حركة، فالحساب اعتمد على أحدث 10,000 حركة بس.
            </p>
          )}
          {data.summary && <p className="border-b bg-muted/40 px-4 py-3 text-sm leading-relaxed">{data.summary}</p>}
          {data.error && <p className="border-b px-4 py-2 text-xs text-muted-foreground">الكميات محسوبة، بس الشرح مش متاح: {data.error}</p>}
          {data.suggestions.length === 0 ? (
            <EmptyState title="مفيش حاجة محتاجة تتطلب دلوقتي" hint="الأرصدة والطلبات المفتوحة مغطية الاستهلاك المتوقع." />
          ) : (
            <div className="divide-y">
              {data.suggestions.map((s) => (
                <div key={s.partId} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <PartPhoto path={s.imagePath} alt={s.name} className="size-12" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link to="/parts/$partId" params={{ partId: s.partId }} className="font-semibold hover:underline">
                          {s.name}
                        </Link>
                        <Badge variant={URGENCY[s.urgency].variant}>{URGENCY[s.urgency].label}</Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        الرصيد <span className="num font-medium text-foreground">{fmtNum(s.quantity)} {s.unit}</span>
                        {s.openPoQty > 0 && <> · في الطريق <span className="num">{fmtNum(s.openPoQty)}</span></>}
                        {" · "}استهلاك يومي <span className="num">{fmtNum(s.dailyUsage)}</span>
                        {s.daysLeft !== null && <> · يكفي <span className="num">{fmtNum(s.daysLeft)}</span> يوم</>}
                        {" · "}التوريد <span className="num">{fmtNum(s.leadDays)}</span> يوم
                      </p>
                      {data.notes[s.partId] && <p className="mt-1 text-sm">{data.notes[s.partId]}</p>}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="text-center">
                      <p className="text-xs text-muted-foreground">اطلب</p>
                      <p className="num font-display text-xl font-bold">{fmtNum(s.suggestedQty)}</p>
                    </div>
                    {canOrder && (
                      <PurchaseOrderDialog
                        part={{ id: s.partId, name: s.name, quantity: s.quantity, unit: s.unit, threshold: s.threshold, supplier: s.supplier, imagePath: s.imagePath }}
                        defaultQty={s.suggestedQty}
                        defaultNotes="كمية مقترحة من اقتراحات الشراء الذكية"
                        trigger={<Button size="sm"><ShoppingCart /> اطلب</Button>}
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
