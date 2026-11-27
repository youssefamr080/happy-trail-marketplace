import { useMemo, useState, type FormEvent } from "react";
import { Camera, Plus, Receipt, ScanBarcode, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, Field, Panel } from "@/components/app/ui-bits";
import { BarcodeScanner } from "@/components/app/barcode-scanner";
import { PartPhoto } from "@/components/app/part-photo";
import { findPartByCode } from "@/lib/barcode";
import { computeLineBreakdown, type SaleValidationResult } from "@/lib/sales-math";
import { fmtNum } from "@/lib/format";
import type { Tables } from "@/integrations/supabase/types";

export type PartViewRow = Tables<"parts_view">;

export type CartLine = {
  part_id: string;
  name: string;
  part_number: string;
  unit: string;
  stock: number;
  quantity: number;
  unit_price: number;
  discount_percent: number;
  image_path: string | null;
};

export function SalesCartPanel({
  parts,
  cart,
  lineErrors,
  onAdd,
  onUpdate,
  onRemove,
}: {
  parts: PartViewRow[];
  cart: CartLine[];
  lineErrors: SaleValidationResult["lineErrors"];
  onAdd: (part: PartViewRow) => void;
  onUpdate: (partId: string, patch: Partial<CartLine>) => void;
  onRemove: (partId: string) => void;
}) {
  const [q, setQ] = useState("");
  const [code, setCode] = useState("");
  const [camera, setCamera] = useState(false);

  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return parts
      .filter((p) => p.id && (p.name?.toLowerCase().includes(s) || p.part_number?.toLowerCase().includes(s)))
      .slice(0, 8);
  }, [parts, q]);

  function addByCode(e: FormEvent) {
    e.preventDefault();
    const c = code.trim();
    if (!c) return;
    const part = findPartByCode(parts, c);
    if (part) {
      onAdd(part);
      setCode("");
      setQ("");
    } else {
      toast.error("الكود ده مش متسجل لأي قطعة");
    }
  }

  return (
    <div className="min-w-0 space-y-4">
      <Panel className="p-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <form onSubmit={addByCode} className="flex flex-1 gap-2">
            <div className="relative flex-1">
              <ScanBarcode className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                dir="ltr"
                placeholder="امسح باركود أو اكتب الكود"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="h-10 ps-9 text-start"
                aria-label="الباركود أو الكود"
              />
            </div>
            <Button type="submit" variant="secondary">
              <Plus /> إضافة
            </Button>
          </form>
          <Button variant="outline" onClick={() => setCamera((v) => !v)}>
            <Camera /> {camera ? "إلغاء الكاميرا" : "مسح بالكاميرا"}
          </Button>
        </div>

        {camera && (
          <div className="mt-3">
            <BarcodeScanner
              onDetected={(c) => {
                const part = findPartByCode(parts, c);
                if (part) {
                  onAdd(part);
                  toast.success(`اتضافت ${part.name}`);
                } else {
                  toast.error("الكود ده مش متسجل لأي قطعة");
                }
              }}
            />
          </div>
        )}

        <div className="relative mt-3">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="ابحث باسم القطعة أو الكود"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-10 ps-9"
            aria-label="ابحث عن قطعة"
          />
          {matches.length > 0 && (
            <div className="absolute inset-x-0 top-11 z-20 overflow-hidden rounded-lg border bg-card shadow-card">
              {matches.map((p) => (
                <button
                  key={p.id ?? p.part_number}
                  type="button"
                  onClick={() => onAdd(p)}
                  className="flex w-full items-center gap-2 px-3 py-2 text-start hover:bg-muted/50"
                >
                  <PartPhoto path={p.image_path} alt={p.name ?? ""} className="size-8" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    <span className="block font-mono text-xs text-muted-foreground" dir="ltr">
                      {p.part_number}
                    </span>
                  </span>
                  <span className="num shrink-0 text-xs text-muted-foreground">
                    {fmtNum(p.quantity)} {p.unit}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </Panel>

      {cart.length === 0 ? (
        <Panel>
          <EmptyState
            icon={<Receipt />}
            title="الفاتورة فاضية"
            hint="امسح باركود أو ابحث عن القطعة وضيفها للفاتورة."
          />
        </Panel>
      ) : (
        <Panel className="divide-y">
          {cart.map((l) => {
            const err = lineErrors[l.part_id];
            const lineCalc = computeLineBreakdown(l.quantity, l.unit_price, l.discount_percent);
            return (
              <div key={l.part_id} className="p-3">
                <div className="flex items-start gap-3">
                  <PartPhoto path={l.image_path} alt={l.name} className="size-11" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{l.name}</p>
                    <p className="font-mono text-xs text-muted-foreground" dir="ltr">
                      {l.part_number} · المتاح {fmtNum(l.stock)} {l.unit}
                    </p>
                  </div>
                  <Button variant="ghost" size="icon" aria-label={`مسح ${l.name}`} onClick={() => onRemove(l.part_id)}>
                    <Trash2 className="text-destructive" />
                  </Button>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
                  <Field label="الكمية" htmlFor={`q-${l.part_id}`} className="col-span-1">
                    <Input
                      id={`q-${l.part_id}`}
                      type="number"
                      min={0}
                      step="0.01"
                      value={String(l.quantity)}
                      onChange={(e) => onUpdate(l.part_id, { quantity: Number(e.target.value) })}
                      aria-invalid={Boolean(err?.quantity)}
                      className="h-9"
                    />
                  </Field>
                  <Field label={`سعر الوحدة (${l.unit || "ج.م"})`} htmlFor={`p-${l.part_id}`} className="col-span-1">
                    <Input
                      id={`p-${l.part_id}`}
                      type="number"
                      min={0}
                      step="0.01"
                      value={String(l.unit_price)}
                      onChange={(e) => onUpdate(l.part_id, { unit_price: Number(e.target.value) })}
                      aria-invalid={Boolean(err?.unit_price)}
                      className="h-9"
                    />
                  </Field>
                  <Field label="خصم الصنف %" htmlFor={`d-${l.part_id}`} className="col-span-1">
                    <Input
                      id={`d-${l.part_id}`}
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      value={String(l.discount_percent)}
                      onChange={(e) => onUpdate(l.part_id, { discount_percent: Number(e.target.value) })}
                      aria-invalid={Boolean(err?.discount_percent)}
                      className="h-9"
                    />
                  </Field>
                  <div className="flex flex-col items-end justify-end gap-1 pb-1">
                    <span className="text-xs text-muted-foreground">الإجمالي</span>
                    <span className="num font-semibold">{fmtNum(lineCalc.total)} ج.م</span>
                    {lineCalc.discount_amount > 0 && (
                      <span className="num text-[11px] text-muted-foreground">
                        خصم − {fmtNum(lineCalc.discount_amount)} ج.م
                      </span>
                    )}
                  </div>
                </div>
                {err?.quantity && (
                  <p className="mt-2 rounded-md bg-danger-soft px-3 py-1.5 text-xs font-medium text-destructive">
                    {err.quantity}
                  </p>
                )}
                {err?.unit_price && (
                  <p className="mt-2 rounded-md bg-danger-soft px-3 py-1.5 text-xs font-medium text-destructive">
                    {err.unit_price}
                  </p>
                )}
                {err?.discount_percent && (
                  <p className="mt-2 rounded-md bg-danger-soft px-3 py-1.5 text-xs font-medium text-destructive">
                    {err.discount_percent}
                  </p>
                )}
              </div>
            );
          })}
        </Panel>
      )}
    </div>
  );
}