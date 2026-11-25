import { useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/app/ui-bits";
import { PartPhoto } from "@/components/app/part-photo";
import { errorMessage, fmtNum } from "@/lib/format";

export function PurchaseOrderDialog({
  part,
  trigger,
  defaultQty,
  defaultNotes,
}: {
  part: { id: string; name: string; quantity: number; unit: string; threshold: number; supplier: string | null; imagePath?: string | null };
  trigger: ReactNode;
  /** Prefilled quantity (e.g. an AI suggestion); falls back to 2× threshold minus stock. */
  defaultQty?: number;
  defaultNotes?: string;
}) {
  const qc = useQueryClient();
  const suggested = defaultQty ?? Math.max(1, Math.ceil(part.threshold * 2 - part.quantity));
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState(String(suggested));
  const [supplier, setSupplier] = useState(part.supplier ?? "");
  const [notes, setNotes] = useState(defaultNotes ?? "");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.from("purchase_orders").insert({
      part_id: part.id,
      quantity: Number(qty),
      supplier: supplier || null,
      notes: notes || null,
    });
    setBusy(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success("تم إنشاء طلب الشراء");
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["purchase_orders"] });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader className="flex-row items-center gap-3 space-y-0 text-start">
          <PartPhoto path={part.imagePath} alt={part.name} className="size-16" />
          <div className="min-w-0 space-y-1.5">
            <DialogTitle>طلب شراء — {part.name}</DialogTitle>
            <DialogDescription>
              الرصيد {fmtNum(part.quantity)} {part.unit} وحد الطلب {fmtNum(part.threshold)}
            </DialogDescription>
          </div>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4">
          <Field label="الكمية المطلوبة" htmlFor="poq">
            <Input id="poq" type="number" min={0.01} step="any" required value={qty} onChange={(e) => setQty(e.target.value)} className="h-10" />
          </Field>
          <Field label="المورد" htmlFor="pos">
            <Input id="pos" value={supplier} onChange={(e) => setSupplier(e.target.value)} className="h-10" />
          </Field>
          <Field label="ملاحظات" htmlFor="pon">
            <Textarea id="pon" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
            <Button type="submit" disabled={busy}>{busy ? "جاري الإنشاء..." : "إنشاء الطلب"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
