import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, ExternalLink, Keyboard, Loader2, PackagePlus, RotateCcw, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { StockBadge } from "@/components/app/ui-bits";
import { BarcodeScanner } from "@/components/app/barcode-scanner";
import { PartPhoto } from "@/components/app/part-photo";
import { MovementDialog } from "@/components/app/movement-dialog";
import { PartFormDialog } from "@/components/app/part-form-dialog";
import { partsQuery } from "@/lib/queries";
import { findPartByCode } from "@/lib/barcode";
import { fmtNum } from "@/lib/format";
import { useCurrentUser } from "@/hooks/use-current-user";

/** Scan (camera or USB scanner / typing) → find the part → quick receive / issue / count. */
export function ScanDialog({ trigger }: { trigger: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const { data: parts = [], isPending, isError, refetch } = useQuery({ ...partsQuery, enabled: open });
  const { canManageStock } = useCurrentUser();

  const part = code && !isPending && !isError ? findPartByCode(parts, code) : undefined;
  const categories = Array.from(new Set(parts.map((p) => p.category).filter(Boolean) as string[]));

  function reset() {
    setCode(null);
    setManual("");
  }

  function submitManual(e: FormEvent) {
    e.preventDefault();
    if (manual.trim()) setCode(manual.trim());
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>مسح باركود</DialogTitle>
          <DialogDescription>امسح باركود القطعة بالكاميرا أو بقارئ الباركود، أو اكتب الكود.</DialogDescription>
        </DialogHeader>

        {!code && <BarcodeScanner onDetected={setCode} />}

        {!code && (
          <form onSubmit={submitManual} className="flex gap-2">
            <div className="relative flex-1">
              <Keyboard className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoFocus
                dir="ltr"
                placeholder="الباركود أو الكود"
                value={manual}
                onChange={(e) => setManual(e.target.value)}
                className="h-10 ps-9 text-start"
                aria-label="الباركود أو الكود"
              />
            </div>
            <Button type="submit" variant="secondary">بحث</Button>
          </form>
        )}

        {code && part && (
          <div className="grid gap-4">
            <div className="rounded-lg border bg-muted/40 p-4">
              <div className="flex items-start justify-between gap-3">
                <PartPhoto path={part.image_path} alt={part.name ?? ""} className="size-16" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{part.name}</p>
                  <p className="mt-0.5 font-mono text-xs text-muted-foreground" dir="ltr">{part.part_number}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{[part.warehouse, part.shelf].filter(Boolean).join(" / ")}</p>
                </div>
                <div className="text-end">
                  <p className="num font-display text-2xl font-bold">{fmtNum(part.quantity)}</p>
                  <p className="text-xs text-muted-foreground">{part.unit}</p>
                </div>
              </div>
              <div className="mt-2"><StockBadge status={part.stock_status} /></div>
            </div>

            {canManageStock && (
              <div className="grid grid-cols-3 gap-2">
                {(["receive", "issue", "adjust"] as const).map((t) => (
                  <MovementDialog
                    key={t}
                    part={{ id: part.id!, name: part.name ?? "", quantity: part.quantity ?? 0, unit: part.unit ?? "", imagePath: part.image_path }}
                    type={t}
                    trigger={
                      <Button variant={t === "issue" ? "default" : "secondary"} className="h-auto flex-col py-3" disabled={t === "issue" && (part.quantity ?? 0) <= 0}>
                        {t === "receive" ? <ArrowDownToLine /> : t === "issue" ? <ArrowUpFromLine /> : <ClipboardCheck />}
                        {t === "receive" ? "استلام" : t === "issue" ? "صرف" : "جرد"}
                      </Button>
                    }
                  />
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" asChild>
                <Link to="/parts/$partId" params={{ partId: part.id! }} onClick={() => setOpen(false)}>
                  <ExternalLink /> فتح صفحة القطعة
                </Link>
              </Button>
              <Button variant="ghost" onClick={reset}><RotateCcw /> مسح تاني</Button>
            </div>
          </div>
        )}

        {code && isPending && (
          <div className="flex flex-col items-center gap-2 rounded-lg border p-6 text-center">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
            <p className="text-sm font-medium">جاري تحميل بيانات القطع...</p>
            <p className="font-mono text-xs text-muted-foreground" dir="ltr">{code}</p>
          </div>
        )}

        {code && isError && (
          <div className="grid gap-4 text-center">
            <div className="flex flex-col items-center gap-2 rounded-lg border border-destructive/40 bg-danger-soft/40 p-5">
              <AlertTriangle className="size-7 text-destructive" />
              <p className="font-medium">ماقدرناش نحمّل قائمة القطع</p>
              <p className="text-xs text-muted-foreground">اتأكد من الاتصال وجرّب تاني قبل ما تضيف قطعة جديدة.</p>
            </div>
            <div className="flex gap-2">
              <Button className="flex-1" onClick={() => void refetch()}>إعادة المحاولة</Button>
              <Button variant="outline" className="flex-1" onClick={reset}><RotateCcw /> مسح تاني</Button>
            </div>
          </div>
        )}

        {code && !isPending && !isError && !part && (
          <div className="grid gap-4 text-center">
            <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-5">
              <SearchX className="size-7 text-muted-foreground" />
              <p className="font-medium">الكود ده مش متسجل لأي قطعة</p>
              <p className="font-mono text-sm text-muted-foreground" dir="ltr">{code}</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              {canManageStock && (
                <PartFormDialog
                  categories={categories}
                  initialBarcode={code}
                  trigger={<Button className="flex-1"><PackagePlus /> إضافة قطعة بالباركود ده</Button>}
                />
              )}
              <Button variant="outline" className="flex-1" onClick={reset}><RotateCcw /> مسح تاني</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
