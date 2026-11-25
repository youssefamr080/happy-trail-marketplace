import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Download, PackageSearch, Plus, ScanBarcode, Search } from "lucide-react";
import { ScanDialog } from "@/components/app/scan-dialog";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState, NativeSelect, PageHeader, Panel, StockBadge } from "@/components/app/ui-bits";
import { PartFormDialog } from "@/components/app/part-form-dialog";
import { partsQuery } from "@/lib/queries";
import { fmtNum, SOURCE_LABEL, STOCK_STATUS_LABEL, todayISO } from "@/lib/format";
import { useCurrentUser } from "@/hooks/use-current-user";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/parts/")({
  head: () => ({
    meta: [
      { title: "قطع الغيار — E-store" },
      { name: "description", content: "قائمة قطع الغيار مع البحث والفلترة وحالة المخزون وتصدير Excel." },
      { property: "og:title", content: "قطع الغيار — E-store" },
      { property: "og:description", content: "قائمة قطع الغيار مع البحث والفلترة وحالة المخزون وتصدير Excel." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(partsQuery),
  component: PartsPage,
});

function PartsPage() {
  const { data: parts } = useSuspenseQuery(partsQuery);
  const { canManageStock } = useCurrentUser();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [source, setSource] = useState("");
  const [status, setStatus] = useState("");

  const categories = useMemo(
    () => Array.from(new Set(parts.map((p) => p.category).filter(Boolean) as string[])).sort(),
    [parts],
  );

  const filtered = parts.filter((p) => {
    const s = q.trim().toLowerCase();
    if (
      s &&
      !(p.name ?? "").toLowerCase().includes(s) &&
      !(p.part_number ?? "").toLowerCase().includes(s) &&
      !(p.barcode ?? "").toLowerCase().includes(s)
    )
      return false;
    if (category && p.category !== category) return false;
    if (source && p.source_type !== source) return false;
    if (status && p.stock_status !== status) return false;
    return true;
  });

  async function exportExcel() {
    try {
      const XLSX = await import("xlsx");
      const rows = filtered.map((p) => ({
        "الكود": p.part_number,
        "الاسم": p.name,
        "الباركود": p.barcode ?? "",
        "الوصف": p.description ?? "",
        "الفئة": p.category ?? "",
        "الوحدة": p.unit,
        "الكمية": p.quantity,
        "حد الطلب": p.reorder_level,
        "حد الطلب الفعلي": p.effective_reorder_level,
        "الحالة": STOCK_STATUS_LABEL[p.stock_status ?? "ok"],
        "المصدر": SOURCE_LABEL[p.source_type ?? "local"],
        "المورد": p.supplier_name ?? "",
        "تليفون المورد": p.supplier_phone ?? "",
        "بلد المنشأ": p.origin_country ?? "",
        "مدة التوريد (يوم)": p.lead_time_days ?? "",
        "السعر": p.foreign_price ?? "",
        "العملة": p.currency ?? "",
        "المخزن": p.warehouse ?? "",
        "الرف": p.shelf ?? "",
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      ws["!cols"] = Object.keys(rows[0] ?? {}).map(() => ({ wch: 18 }));
      const wb = XLSX.utils.book_new();
      wb.Workbook = { Views: [{ RTL: true }] };
      XLSX.utils.book_append_sheet(wb, ws, "قطع الغيار");
      XLSX.writeFile(wb, `قطع-الغيار-${todayISO()}.xlsx`);
    } catch {
      toast.error("ماقدرناش نصدّر الملف، جرّب تاني");
    }
  }

  return (
    <div>
      <PageHeader
        title="قطع الغيار"
        subtitle={`${fmtNum(parts.length)} قطعة مسجلة`}
        actions={
          <>
            <ScanDialog trigger={<Button variant="secondary"><ScanBarcode /> مسح باركود</Button>} />
            <Button variant="outline" onClick={exportExcel} disabled={filtered.length === 0}>
              <Download /> تصدير Excel
            </Button>
            {canManageStock && (
              <PartFormDialog categories={categories} trigger={<Button><Plus /> إضافة قطعة</Button>} />
            )}
          </>
        }
      />

      <Panel className="mb-4 p-3">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="ابحث بالكود أو الاسم أو الباركود"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="h-10 ps-9"
            />
          </div>
          <NativeSelect value={category} onChange={(e) => setCategory(e.target.value)} aria-label="الفئة">
            <option value="">كل الفئات</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </NativeSelect>
          <NativeSelect value={source} onChange={(e) => setSource(e.target.value)} aria-label="المصدر">
            <option value="">كل المصادر</option>
            <option value="local">محلي</option>
            <option value="imported">مستورد</option>
          </NativeSelect>
          <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)} aria-label="حالة المخزون">
            <option value="">كل الحالات</option>
            <option value="ok">متوفر</option>
            <option value="low">تحت حد الطلب</option>
            <option value="out">نفدت</option>
          </NativeSelect>
        </div>
      </Panel>

      {filtered.length === 0 ? (
        <Panel>
          <EmptyState icon={<PackageSearch />} title="مفيش قطع مطابقة" hint="غيّر البحث أو الفلاتر" />
        </Panel>
      ) : (
        <>
          {/* Mobile cards */}
          <div className="grid gap-2 md:hidden">
            {filtered.map((p) => (
              <Link
                key={p.id}
                to="/parts/$partId"
                params={{ partId: p.id! }}
                className={cn(
                  "relative overflow-hidden rounded-xl border bg-card p-4 shadow-card",
                )}
              >
                <div className={cn("absolute inset-y-0 start-0 w-1", p.stock_status === "out" ? "bg-destructive" : p.stock_status === "low" ? "bg-warning" : "bg-transparent")} />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{p.name}</p>
                    <p className="mt-0.5 font-mono text-xs text-muted-foreground" dir="ltr">{p.part_number}</p>
                  </div>
                  <div className="text-end">
                    <p className="num font-display text-xl font-bold">{fmtNum(p.quantity)}</p>
                    <p className="text-xs text-muted-foreground">{p.unit}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <StockBadge status={p.stock_status} />
                  <Badge variant="muted">{SOURCE_LABEL[p.source_type ?? "local"]}</Badge>
                  {p.category && <Badge variant="outline">{p.category}</Badge>}
                </div>
              </Link>
            ))}
          </div>

          {/* Desktop table */}
          <Panel className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 text-start font-medium">الكود</th>
                  <th className="px-4 py-3 text-start font-medium">الاسم</th>
                  <th className="px-4 py-3 text-start font-medium">الفئة</th>
                  <th className="px-4 py-3 text-start font-medium">المصدر</th>
                  <th className="px-4 py-3 text-start font-medium">المكان</th>
                  <th className="px-4 py-3 text-end font-medium">الكمية</th>
                  <th className="px-4 py-3 text-end font-medium">حد الطلب</th>
                  <th className="px-4 py-3 text-start font-medium">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((p) => (
                  <tr key={p.id} className="transition-colors hover:bg-muted/40">
                    <td className="px-4 py-3 font-mono text-xs" dir="ltr">
                      <Link to="/parts/$partId" params={{ partId: p.id! }} className="text-primary hover:underline">{p.part_number}</Link>
                    </td>
                    <td className="px-4 py-3 font-medium">
                      <Link to="/parts/$partId" params={{ partId: p.id! }} className="hover:underline">{p.name}</Link>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{p.category ?? "—"}</td>
                    <td className="px-4 py-3">{SOURCE_LABEL[p.source_type ?? "local"]}</td>
                    <td className="px-4 py-3 text-muted-foreground">{[p.warehouse, p.shelf].filter(Boolean).join(" / ") || "—"}</td>
                    <td className="num px-4 py-3 text-end font-semibold">{fmtNum(p.quantity)} <span className="text-xs font-normal text-muted-foreground">{p.unit}</span></td>
                    <td className="num px-4 py-3 text-end text-muted-foreground">{fmtNum(p.effective_reorder_level)}</td>
                    <td className="px-4 py-3"><StockBadge status={p.stock_status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </>
      )}
    </div>
  );
}
