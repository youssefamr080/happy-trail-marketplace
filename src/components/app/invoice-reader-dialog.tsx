import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, FileScan, Loader2, PackageCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, NativeSelect } from "@/components/app/ui-bits";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { readInvoice } from "@/lib/ai.functions";
import { partsQuery } from "@/lib/queries";
import { fileToAiPayload } from "@/lib/file-to-base64";
import { errorMessage, fmtNum, todayISO } from "@/lib/format";

type ReadResult = Awaited<ReturnType<typeof readInvoice>>;
type Row = ReadResult["lines"][number] & {
  qtyText: string;
  action: "movement" | "order" | "skip";
  saved: boolean;
  error: string | null;
};

/** Photo/PDF of a supplier invoice → AI reads lines → user reviews → stock received. */
export function InvoiceReaderDialog({ trigger }: { trigger: ReactNode }) {
  const qc = useQueryClient();
  const read = useServerFn(readInvoice);
  const { data: parts = [] } = useQuery(partsQuery);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [meta, setMeta] = useState({ supplier: "", invoice_number: "", invoice_date: todayISO() });
  const [rows, setRows] = useState<Row[] | null>(null);

  function reset() {
    setRows(null);
    setMeta({ supplier: "", invoice_number: "", invoice_date: todayISO() });
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setRows(null);
    try {
      const payload = await fileToAiPayload(file);
      const res = await read({ data: payload });
      setMeta({ supplier: res.supplier, invoice_number: res.invoice_number, invoice_date: res.invoice_date ?? todayISO() });
      setRows(
        res.lines.map((l) => ({
          ...l,
          qtyText: l.quantity ? String(l.quantity) : "",
          action: !l.partId ? "skip" : l.openOrder ? "order" : "movement",
          saved: false,
          error: null,
        })),
      );
      if (res.lines.length === 0) toast.error("مالقيناش بنود في الفاتورة دي");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const update = (key: string, patch: Partial<Row>) => setRows((r) => r?.map((x) => (x.key === key ? { ...x, ...patch } : x)) ?? null);
  const toSave = (rows ?? []).filter((r) => !r.saved && r.action !== "skip" && r.partId && Number(r.qtyText) > 0);

  async function confirm() {
    setSaving(true);
    let done = 0;
    const receivedOrderIds = new Set<string>(
      (rows ?? []).filter((r) => r.saved && r.action === "order" && r.openOrder).map((r) => r.openOrder!.id),
    );
    try {
      for (const r of toSave) {
        const qty = Number(r.qtyText);
        try {
          if (r.action === "order" && r.openOrder && !receivedOrderIds.has(r.openOrder.id)) {
            // Receiving the PO records the stock movement via the DB trigger (with the invoice quantity).
            const { error } = await supabase.from("purchase_orders").update({ quantity: qty, status: "received" }).eq("id", r.openOrder.id);
            if (error) throw error;
            receivedOrderIds.add(r.openOrder.id);
          } else {
            const { error } = await supabase.from("stock_movements").insert({
              part_id: r.partId!,
              movement_type: "receive",
              entered_quantity: qty,
              movement_date: meta.invoice_date || todayISO(),
              reference: meta.invoice_number ? `فاتورة ${meta.invoice_number}` : "فاتورة مورد",
              note: [meta.supplier, "قراءة فاتورة بالذكاء الاصطناعي"].filter(Boolean).join(" — "),
            });
            if (error) throw error;
          }
          done++;
          update(r.key, { saved: true, error: null });
        } catch (lineErr) {
          update(r.key, { error: errorMessage(lineErr) });
          throw lineErr;
        }
      }
      toast.success(`تم استلام ${fmtNum(done)} بند في المخزن`);
      setOpen(false);
      reset();
    } catch (e) {
      toast.error(
        `${done ? `اتسجل ${fmtNum(done)} بند، وتقدر تعيد المحاولة للباقي بس بدون تكرار. ` : ""}${errorMessage(e)}`,
      );
    } finally {
      setSaving(false);
      qc.invalidateQueries();
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader className="text-start">
          <DialogTitle className="flex items-center gap-2"><FileScan className="size-5" /> قراءة فاتورة استلام</DialogTitle>
          <DialogDescription>صوّر فاتورة المورد أو ارفع PDF، والذكاء الاصطناعي يطلع البنود. راجعها قبل ما تتضاف للمخزن.</DialogDescription>
        </DialogHeader>

        <Field label="صورة أو PDF الفاتورة" htmlFor="inv-file">
          <Input id="inv-file" type="file" accept="image/*,application/pdf" capture="environment" disabled={busy || saving} onChange={(e) => void onFile(e.target.files?.[0])} className="h-10" />
        </Field>

        {busy && <Shimmer className="text-sm">بيقرا الفاتورة...</Shimmer>}

        {rows && (
          <div className="grid gap-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="المورد" htmlFor="inv-sup"><Input id="inv-sup" value={meta.supplier} onChange={(e) => setMeta({ ...meta, supplier: e.target.value })} className="h-10" /></Field>
              <Field label="رقم الفاتورة" htmlFor="inv-no"><Input id="inv-no" dir="ltr" value={meta.invoice_number} onChange={(e) => setMeta({ ...meta, invoice_number: e.target.value })} className="h-10 text-start" /></Field>
              <Field label="التاريخ" htmlFor="inv-date"><Input id="inv-date" type="date" value={meta.invoice_date} onChange={(e) => setMeta({ ...meta, invoice_date: e.target.value })} className="h-10" /></Field>
            </div>

            <div className="divide-y rounded-lg border">
              {rows.map((r) => (
                <div key={r.key} className="grid gap-2 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium">
                      {r.description || "—"} {r.part_number && <span className="font-mono text-xs text-muted-foreground" dir="ltr">({r.part_number})</span>}
                    </p>
                    {r.saved && (
                      <Badge variant="success" className="shrink-0 gap-1">
                        <CheckCircle2 className="size-3" /> تم الاستلام
                      </Badge>
                    )}
                  </div>
                  <div className="grid grid-cols-[1fr_6rem] gap-2">
                    <NativeSelect
                      aria-label="القطعة"
                      value={r.partId ?? ""}
                      disabled={r.saved || saving}
                      onChange={(e) => update(r.key, { partId: e.target.value || null, openOrder: null, action: e.target.value ? "movement" : "skip", error: null })}
                    >
                      <option value="">— تجاهل البند ده —</option>
                      {parts.map((p) => <option key={p.id} value={p.id ?? ""}>{p.name} ({p.part_number})</option>)}
                    </NativeSelect>
                    <Input aria-label="الكمية" type="number" min={0} step="any" disabled={r.saved || saving} value={r.qtyText} onChange={(e) => update(r.key, { qtyText: e.target.value, error: null })} className="h-10" />
                  </div>
                  {r.openOrder && r.partId && (
                    <label className="flex items-center gap-2 text-xs text-muted-foreground">
                      <input type="checkbox" disabled={r.saved || saving} checked={r.action === "order"} onChange={(e) => update(r.key, { action: e.target.checked ? "order" : "movement", error: null })} />
                      اقفل طلب الشراء #{r.openOrder.order_number} كمستلم (الكمية المطلوبة كانت {fmtNum(r.openOrder.quantity)})
                    </label>
                  )}
                  {r.error && <p className="text-xs text-destructive">{r.error}</p>}
                  {!r.partId && r.action === "skip" && <p className="text-xs text-warning-foreground">مالقيناش القطعة دي في المخزن — اختارها أو سيبها متجاهلة</p>}
                </div>
              ))}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
          <Button type="button" onClick={confirm} disabled={!rows || toSave.length === 0 || saving}>
            {saving ? <Loader2 className="animate-spin" /> : <PackageCheck />}
            استلام {fmtNum(toSave.length)} بند
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
