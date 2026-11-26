import { useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, NativeSelect } from "@/components/app/ui-bits";
import { BarcodeScanner } from "@/components/app/barcode-scanner";
import { ScanBarcode } from "lucide-react";
import { uploadAttachment } from "@/lib/queries";
import { effectiveReorderLevel } from "@/lib/alerts";
import { errorMessage, fmtNum } from "@/lib/format";

type PartRow = Tables<"parts_view">;

const empty = {
  barcode: "",
  part_number: "",
  name: "",
  description: "",
  category: "",
  unit: "قطعة",
  quantity: "0",
  reorder_level: "1",
  warehouse: "",
  shelf: "",
  source_type: "local",
  supplier_name: "",
  supplier_phone: "",
  origin_country: "",
  lead_time_days: "",
  foreign_price: "",
  currency: "USD",
  expected_monthly_consumption: "0",
  auto_reorder: true,
};

function fromPart(p: PartRow) {
  return {
    barcode: p.barcode ?? "",
    part_number: p.part_number ?? "",
    name: p.name ?? "",
    description: p.description ?? "",
    category: p.category ?? "",
    unit: p.unit ?? "قطعة",
    quantity: String(p.quantity ?? 0),
    reorder_level: String(p.reorder_level ?? 1),
    warehouse: p.warehouse ?? "",
    shelf: p.shelf ?? "",
    source_type: p.source_type ?? "local",
    supplier_name: p.supplier_name ?? "",
    supplier_phone: p.supplier_phone ?? "",
    origin_country: p.origin_country ?? "",
    lead_time_days: p.lead_time_days != null ? String(p.lead_time_days) : "",
    foreign_price: p.foreign_price != null ? String(p.foreign_price) : "",
    currency: p.currency ?? "USD",
    expected_monthly_consumption: String(p.expected_monthly_consumption ?? 0),
    auto_reorder: p.auto_reorder ?? true,
  };
}

export function PartFormDialog({
  part,
  categories,
  initialBarcode,
  trigger,
}: {
  part?: PartRow;
  categories: string[];
  initialBarcode?: string | undefined;
  trigger: ReactNode;
}) {
  const qc = useQueryClient();
  const blank = { ...empty, barcode: initialBarcode ?? "" };
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(part ? fromPart(part) : blank);
  const [scanning, setScanning] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  const imported = f.source_type === "imported";
  const num = (v: string) => (v.trim() === "" ? null : Number(v));

  const autoLevel = effectiveReorderLevel({
    source_type: f.source_type,
    auto_reorder: f.auto_reorder,
    reorder_level: Number(f.reorder_level || 0),
    expected_monthly_consumption: Number(f.expected_monthly_consumption || 0),
    lead_time_days: num(f.lead_time_days),
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const image_path = file ? await uploadAttachment("parts", file) : undefined;
      const payload = {
        part_number: f.part_number.trim(),
        barcode: f.barcode.trim() || null,
        name: f.name.trim(),
        description: f.description || null,
        category: f.category || null,
        unit: f.unit || "قطعة",
        reorder_level: Number(f.reorder_level || 1),
        warehouse: f.warehouse || null,
        shelf: f.shelf || null,
        source_type: f.source_type,
        supplier_name: f.supplier_name || null,
        supplier_phone: imported ? null : f.supplier_phone || null,
        origin_country: imported ? f.origin_country || null : null,
        lead_time_days: imported ? num(f.lead_time_days) : null,
        foreign_price: imported ? num(f.foreign_price) : null,
        currency: imported ? f.currency || null : null,
        expected_monthly_consumption: Number(f.expected_monthly_consumption || 0),
        auto_reorder: f.auto_reorder,
        ...(image_path ? { image_path } : {}),
      };
      if (part?.id) {
        const { error } = await supabase.from("parts").update(payload).eq("id", part.id);
        if (error) throw error;
        toast.success("تم حفظ التعديلات");
      } else {
        const opening = Number(f.quantity || 0);
        if (!Number.isFinite(opening) || opening < 0) {
          throw new Error("الكمية الافتتاحية لازم تكون صفر أو أكبر");
        }
        const { error } = await supabase.rpc("create_part_with_opening_balance", {
          p_part_number: payload.part_number,
          p_name: payload.name,
          p_unit: payload.unit,
          p_reorder_level: payload.reorder_level,
          p_source_type: payload.source_type,
          p_expected_monthly_consumption: payload.expected_monthly_consumption,
          p_auto_reorder: payload.auto_reorder,
          p_opening_quantity: opening,
          ...(payload.barcode ? { p_barcode: payload.barcode } : {}),
          ...(payload.description ? { p_description: payload.description } : {}),
          ...(payload.category ? { p_category: payload.category } : {}),
          ...(payload.warehouse ? { p_warehouse: payload.warehouse } : {}),
          ...(payload.shelf ? { p_shelf: payload.shelf } : {}),
          ...(payload.supplier_name ? { p_supplier_name: payload.supplier_name } : {}),
          ...(payload.supplier_phone ? { p_supplier_phone: payload.supplier_phone } : {}),
          ...(payload.origin_country ? { p_origin_country: payload.origin_country } : {}),
          ...(payload.lead_time_days != null ? { p_lead_time_days: payload.lead_time_days } : {}),
          ...(payload.foreign_price != null ? { p_foreign_price: payload.foreign_price } : {}),
          ...(payload.currency ? { p_currency: payload.currency } : {}),
          ...(image_path ? { p_image_path: image_path } : {}),
        });
        if (error) throw error;
        toast.success("تمت إضافة قطعة الغيار");
        setF(blank);
      }
      setFile(null);
      setOpen(false);
      qc.invalidateQueries();
    } catch (err) {
      const msg = errorMessage(err);
      toast.error(
        msg.includes("parts_barcode_unique")
          ? "الباركود ده متسجل لقطعة تانية"
          : msg.includes("duplicate")
            ? "الكود ده مستخدم لقطعة تانية"
            : msg,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setScanning(false); if (o) setF(part ? fromPart(part) : blank); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{part ? "تعديل قطعة الغيار" : "إضافة قطعة غيار"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="الكود (Part Number)" htmlFor="pn">
              <Input id="pn" dir="ltr" required value={f.part_number} onChange={(e) => set("part_number", e.target.value)} className="h-10 text-start" />
            </Field>
            <Field label="الاسم" htmlFor="pname">
              <Input id="pname" required value={f.name} onChange={(e) => set("name", e.target.value)} className="h-10" />
            </Field>
            <Field label="الباركود (اختياري)" htmlFor="bc" hint="لو فاضي، المسح هيدوّر بالكود" className="sm:col-span-2">
              <div className="flex gap-2">
                <Input id="bc" dir="ltr" value={f.barcode} onChange={(e) => set("barcode", e.target.value)} className="h-10 text-start" />
                <Button type="button" variant="secondary" onClick={() => setScanning((s) => !s)}>
                  <ScanBarcode /> {scanning ? "إيقاف" : "مسح"}
                </Button>
              </div>
              {scanning && (
                <div className="mt-2">
                  <BarcodeScanner onDetected={(c) => { set("barcode", c); setScanning(false); }} />
                </div>
              )}
            </Field>
            <Field label="الفئة" htmlFor="cat">
              <Input id="cat" list="cat-list" value={f.category} onChange={(e) => set("category", e.target.value)} className="h-10" />
              <datalist id="cat-list">{categories.map((c) => <option key={c} value={c} />)}</datalist>
            </Field>
            <Field label="الوحدة" htmlFor="unit">
              <Input id="unit" value={f.unit} onChange={(e) => set("unit", e.target.value)} className="h-10" />
            </Field>
            {!part && (
              <Field label="الكمية الافتتاحية" htmlFor="qty" hint="بتتسجل كحركة استلام">
                <Input id="qty" type="number" min={0} step="any" value={f.quantity} onChange={(e) => set("quantity", e.target.value)} className="h-10" />
              </Field>
            )}
            <Field label="حد إعادة الطلب" htmlFor="rl">
              <Input id="rl" type="number" min={0} step="any" required value={f.reorder_level} onChange={(e) => set("reorder_level", e.target.value)} className="h-10" />
            </Field>
            <Field label="المخزن" htmlFor="wh">
              <Input id="wh" value={f.warehouse} onChange={(e) => set("warehouse", e.target.value)} className="h-10" />
            </Field>
            <Field label="الرف" htmlFor="shelf">
              <Input id="shelf" value={f.shelf} onChange={(e) => set("shelf", e.target.value)} className="h-10" />
            </Field>
          </div>
          <Field label="الوصف" htmlFor="desc">
            <Textarea id="desc" rows={2} value={f.description} onChange={(e) => set("description", e.target.value)} />
          </Field>

          <div className="rounded-lg border bg-muted/50 p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="نوع المصدر" htmlFor="src">
                <NativeSelect id="src" value={f.source_type} onChange={(e) => set("source_type", e.target.value)}>
                  <option value="local">محلي</option>
                  <option value="imported">مستورد</option>
                </NativeSelect>
              </Field>
              <Field label="المورد" htmlFor="sup">
                <Input id="sup" value={f.supplier_name} onChange={(e) => set("supplier_name", e.target.value)} className="h-10" />
              </Field>
              {!imported ? (
                <Field label="رقم تليفون المورد" htmlFor="sphone">
                  <Input id="sphone" dir="ltr" type="tel" value={f.supplier_phone} onChange={(e) => set("supplier_phone", e.target.value)} className="h-10 text-start" />
                </Field>
              ) : (
                <>
                  <Field label="بلد المنشأ" htmlFor="oc">
                    <Input id="oc" value={f.origin_country} onChange={(e) => set("origin_country", e.target.value)} className="h-10" />
                  </Field>
                  <Field label="مدة التوريد المتوقعة (بالأيام)" htmlFor="lt">
                    <Input id="lt" type="number" min={0} value={f.lead_time_days} onChange={(e) => set("lead_time_days", e.target.value)} className="h-10" />
                  </Field>
                  <div className="grid grid-cols-3 gap-2">
                    <Field label="السعر" htmlFor="fp" className="col-span-2">
                      <Input id="fp" type="number" min={0} step="any" value={f.foreign_price} onChange={(e) => set("foreign_price", e.target.value)} className="h-10" />
                    </Field>
                    <Field label="العملة" htmlFor="cur">
                      <NativeSelect id="cur" value={f.currency} onChange={(e) => set("currency", e.target.value)}>
                        {["USD", "EUR", "GBP", "CNY", "JPY", "SAR", "AED"].map((c) => <option key={c}>{c}</option>)}
                      </NativeSelect>
                    </Field>
                  </div>
                  <Field label="الاستهلاك المتوقع شهريًا" htmlFor="emc">
                    <Input id="emc" type="number" min={0} step="any" value={f.expected_monthly_consumption} onChange={(e) => set("expected_monthly_consumption", e.target.value)} className="h-10" />
                  </Field>
                  <div className="flex items-center justify-between gap-3 rounded-md border bg-card p-3 sm:col-span-2">
                    <div>
                      <p className="text-sm font-medium">حد طلب تلقائي حسب مدة التوريد</p>
                      <p className="text-xs text-muted-foreground">
                        {f.auto_reorder
                          ? `التنبيه هيبدأ عند ${fmtNum(autoLevel)} ${f.unit} (الاستهلاك خلال مدة التوريد)`
                          : "هيستخدم حد إعادة الطلب اللي كتبته يدويًا"}
                      </p>
                    </div>
                    <Switch checked={f.auto_reorder} onCheckedChange={(v) => set("auto_reorder", v)} />
                  </div>
                </>
              )}
            </div>
          </div>

          <Field label="صورة (اختياري)" htmlFor="img">
            <Input id="img" type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="h-10" />
          </Field>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
            <Button type="submit" disabled={busy}>{busy ? "جاري الحفظ..." : "حفظ"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
