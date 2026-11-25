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
import { errorMessage, fmtNum, MOVEMENT_LABEL, todayISO } from "@/lib/format";

type MovementType = "receive" | "issue" | "adjust";

export function MovementDialog({
  part,
  type,
  trigger,
}: {
  part: { id: string; name: string; quantity: number; unit: string; imagePath?: string | null };
  type: MovementType;
  trigger: ReactNode;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState("");
  const [date, setDate] = useState(todayISO());
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const n = Number(qty || 0);
  const insufficient = type === "issue" && n > part.quantity;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (insufficient) return;
    setBusy(true);
    const { error } = await supabase.from("stock_movements").insert({
      part_id: part.id,
      movement_type: type,
      entered_quantity: n,
      movement_date: date,
      reference: reference || null,
      note: note || null,
    });
    setBusy(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success(`تم تسجيل ${MOVEMENT_LABEL[type]}`);
    setOpen(false);
    setQty("");
    setReference("");
    setNote("");
    qc.invalidateQueries();
  }

  const refLabel = type === "issue" ? "رقم أمر الشغل / الجهة المستلمة" : type === "receive" ? "رقم إذن الاستلام / المورد" : "رقم محضر الجرد";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader className="flex-row items-center gap-3 space-y-0 text-start">
          <PartPhoto path={part.imagePath} alt={part.name} className="size-16" />
          <div className="min-w-0 space-y-1.5">
            <DialogTitle>{MOVEMENT_LABEL[type]} — {part.name}</DialogTitle>
            <DialogDescription>
              الرصيد الحالي: <span className="num font-semibold text-foreground">{fmtNum(part.quantity)} {part.unit}</span>
            </DialogDescription>
          </div>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label={type === "adjust" ? "الكمية الفعلية بعد الجرد" : "الكمية"} htmlFor="mq">
              <Input id="mq" type="number" min={type === "adjust" ? 0 : 0.01} step="any" required value={qty} onChange={(e) => setQty(e.target.value)} className="h-10" aria-invalid={insufficient} />
            </Field>
            <Field label="التاريخ" htmlFor="md">
              <Input id="md" type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="h-10" />
            </Field>
          </div>
          {insufficient && (
            <p className="rounded-md bg-danger-soft px-3 py-2 text-sm font-medium text-destructive">
              الكمية مش كفاية — المتاح {fmtNum(part.quantity)} {part.unit} بس.
            </p>
          )}
          {type === "adjust" && qty !== "" && (
            <p className="text-sm text-muted-foreground">
              فرق الجرد: <span className="num font-semibold text-foreground">{n - part.quantity > 0 ? "+" : ""}{fmtNum(n - part.quantity)}</span>
            </p>
          )}
          <Field label={refLabel} htmlFor="mr">
            <Input id="mr" required={type === "issue"} value={reference} onChange={(e) => setReference(e.target.value)} className="h-10" />
          </Field>
          <Field label="ملاحظة" htmlFor="mn">
            <Textarea id="mn" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
            <Button type="submit" disabled={busy || insufficient}>{busy ? "جاري التسجيل..." : "تسجيل"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
