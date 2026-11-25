import { useMemo, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Camera, Plus, Receipt, ScanBarcode, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, Field, PageHeader, Panel } from "@/components/app/ui-bits";
import { BarcodeScanner } from "@/components/app/barcode-scanner";
import { PartPhoto } from "@/components/app/part-photo";
import { partsQuery, salesInvoicesQuery } from "@/lib/queries";
import { findPartByCode } from "@/lib/barcode";
import { computeSaleTotals } from "@/lib/sales-math";
import { createSaleInvoice } from "@/lib/sales.functions";
import { errorMessage, fmtDate, fmtNum, todayISO } from "@/lib/format";
import { useCurrentUser } from "@/hooks/use-current-user";
import { cn } from "@/lib/utils";

type CartLine = {
  part_id: string;
  name: string;
  part_number: string;
  unit: string;
  stock: number;
  quantity: number;
  unit_price: number;
  image_path: string | null;
};

export const Route = createFileRoute("/_authenticated/sales/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "فاتورة بيع — E-store" },
      { name: "description", content: "اعمل فاتورة بيع: امسح القطع، حدد العميل والضريبة والخصم، واطبع الفاتورة." },
      { property: "og:title", content: "فاتورة بيع — E-store" },
      { property: "og:description", content: "اعمل فاتورة بيع: امسح القطع، حدد العميل والضريبة والخصم، واطبع الفاتورة." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(partsQuery),
  component: SalesPage,
});

function SalesPage() {
  const { data: parts } = useSuspenseQuery(partsQuery);
  const run = useServerFn(createSaleInvoice);
  const navigate = useNavigate();
  const { canManageStock } = useCurrentUser();

  const [cart, setCart] = useState<CartLine[]>([]);
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [vatOn, setVatOn] = useState(true);
  const [vatPercent, setVatPercent] = useState("14");
  const [discountPercent, setDiscountPercent] = useState("0");
  const [q, setQ] = useState("");
  const [code, setCode] = useState("");
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);

  const vat = vatOn ? Number(vatPercent || 0) : 0;
  const discount = Number(discountPercent || 0);
  const totals = computeSaleTotals(cart, vat, discount);

  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return parts
      .filter((p) => p.id && (p.name?.toLowerCase().includes(s) || p.part_number?.toLowerCase().includes(s)))
      .slice(0, 8);
  }, [parts, q]);

  function addToCart(part: (typeof parts)[number]) {
    if (!part.id) return;
    setCart((prev) => {
      const existing = prev.find((l) => l.part_id === part.id);
      if (existing) return prev.map((l) => (l.part_id === part.id ? { ...l, quantity: l.quantity + 1 } : l));
      return [
        ...prev,
        {
          part_id: part.id!,
          name: part.name ?? "",
          part_number: part.part_number ?? "",
          unit: part.unit ?? "",
          stock: part.quantity ?? 0,
          quantity: 1,
          unit_price: 0,
          image_path: part.image_path ?? null,
        },
      ];
    });
  }

  function updateLine(partId: string, patch: Partial<CartLine>) {
    setCart((prev) => prev.map((l) => (l.part_id === partId ? { ...l, ...patch } : l)));
  }

  function removeLine(partId: string) {
    setCart((prev) => prev.filter((l) => l.part_id !== partId));
  }

  function addByCode(e: FormEvent) {
    e.preventDefault();
    const c = code.trim();
    if (!c) return;
    const part = findPartByCode(parts, c);
    if (part) {
      addToCart(part);
      setCode("");
      setQ("");
    } else {
      toast.error("الكود ده مش متسجل لأي قطعة");
    }
  }

  const shortLine = cart.find((l) => l.quantity <= 0);
  const overLine = cart.find((l) => l.quantity > l.stock);
  const canSave = canManageStock && cart.length > 0 && !shortLine && !overLine && !busy;

  async function save() {
    if (!canSave) return;
    setBusy(true);
    try {
      const res = await run({
        data: {
          customer_name: customer,
          customer_phone: phone,
          note,
          vat_percent: vat,
          discount_percent: discount,
          lines: cart.map((l) => ({ part_id: l.part_id, quantity: l.quantity, unit_price: l.unit_price })),
        },
      });
      toast.success(`تم حفظ الفاتورة #${res.invoice_number}`);
      setCart([]);
      setCustomer("");
      setPhone("");
      setNote("");
      navigate({ to: "/sales/$invoiceId", params: { invoiceId: res.id } });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="فاتورة بيع"
        subtitle={`تاريخ اليوم ${fmtDateSafe(todayISO())} · كل قطعة بتتخصم من المخزن لحظة الحفظ`}
      />

      {!canManageStock && (
        <p className="mb-4 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning-foreground">
          انت مش المدير ولا أمين المخزن — تقدر تشوف الفواتير بس، مش تعملها.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        {/* Cart + add controls */}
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
                      addToCart(part);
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
                      onClick={() => addToCart(p)}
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
              {cart.map((l) => (
                <div key={l.part_id} className="p-3">
                  <div className="flex items-start gap-3">
                    <PartPhoto path={l.image_path} alt={l.name} className="size-11" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{l.name}</p>
                      <p className="font-mono text-xs text-muted-foreground" dir="ltr">
                        {l.part_number} · المتاح {fmtNum(l.stock)} {l.unit}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`مسح ${l.name}`}
                      onClick={() => removeLine(l.part_id)}
                    >
                      <Trash2 className="text-destructive" />
                    </Button>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_auto]">
                    <Field label="الكمية" htmlFor={`q-${l.part_id}`} className="col-span-1">
                      <Input
                        id={`q-${l.part_id}`}
                        type="number"
                        min={0}
                        step="any"
                        value={String(l.quantity)}
                        onChange={(e) => updateLine(l.part_id, { quantity: Number(e.target.value) })}
                        className="h-9"
                      />
                    </Field>
                    <Field label={`سعر الوحدة (${l.unit || "ج.م"})`} htmlFor={`p-${l.part_id}`} className="col-span-1">
                      <Input
                        id={`p-${l.part_id}`}
                        type="number"
                        min={0}
                        step="any"
                        value={String(l.unit_price)}
                        onChange={(e) => updateLine(l.part_id, { unit_price: Number(e.target.value) })}
                        className="h-9"
                      />
                    </Field>
                    <div className="flex flex-col items-end justify-end gap-1 pb-1">
                      <span className="text-xs text-muted-foreground">الإجمالي</span>
                      <span className="num font-semibold">{fmtNum(l.quantity * l.unit_price)} ج.م</span>
                    </div>
                  </div>
                  {l.quantity > l.stock && (
                    <p className="mt-2 rounded-md bg-danger-soft px-3 py-1.5 text-xs font-medium text-destructive">
                      الكمية أكبر من المتاح ({fmtNum(l.stock)} {l.unit}).
                    </p>
                  )}
                </div>
              ))}
            </Panel>
          )}
        </div>

        {/* Summary */}
        <div className="lg:sticky lg:top-24 lg:self-start">
          <Panel className="p-4">
            <h2 className="mb-3 font-display text-lg font-bold">ملخص الفاتورة</h2>

            <div className="grid gap-3">
              <Field label="اسم العميل" htmlFor="cust">
                <Input id="cust" value={customer} onChange={(e) => setCustomer(e.target.value)} className="h-10" placeholder="اختياري" />
              </Field>
              <Field label="تليفون العميل" htmlFor="phone">
                <Input
                  id="phone"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="h-10 text-start"
                  placeholder="اختياري"
                />
              </Field>

              <div className="rounded-lg border p-3">
                <label className="flex items-center justify-between gap-2 text-sm font-medium">
                  <span>ضريبة القيمة المضافة</span>
                  <input
                    type="checkbox"
                    checked={vatOn}
                    onChange={(e) => setVatOn(e.target.checked)}
                    className="size-4 accent-primary"
                    aria-label="تفعيل الضريبة"
                  />
                </label>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Field label="نسبة الضريبة %" htmlFor="vat">
                    <Input
                      id="vat"
                      type="number"
                      min={0}
                      max={100}
                      step="any"
                      disabled={!vatOn}
                      value={vatPercent}
                      onChange={(e) => setVatPercent(e.target.value)}
                      className="h-9 disabled:opacity-50"
                    />
                  </Field>
                  <Field label="الخصم %" htmlFor="disc">
                    <Input
                      id="disc"
                      type="number"
                      min={0}
                      max={100}
                      step="any"
                      value={discountPercent}
                      onChange={(e) => setDiscountPercent(e.target.value)}
                      className="h-9"
                    />
                  </Field>
                </div>
              </div>

              <Field label="ملاحظة" htmlFor="note">
                <Textarea id="note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>

              <dl className="grid gap-1.5 border-t pt-3 text-sm">
                <Row label="الإجمالي قبل الخصم" value={fmtNum(totals.subtotal)} />
                {totals.discount_amount > 0 && <Row label="الخصم" value={`− ${fmtNum(totals.discount_amount)}`} />}
                {vatOn && <Row label={`الضريبة (${fmtNum(vat)}%)`} value={fmtNum(totals.vat_amount)} />}
                <div className="mt-1 flex items-center justify-between border-t pt-2">
                  <dt className="font-bold">الإجمالي</dt>
                  <dd className="num font-display text-xl font-bold">{fmtNum(totals.total)} ج.م</dd>
                </div>
              </dl>

              <Button size="lg" className="w-full" disabled={!canSave} onClick={save}>
                {busy ? "جاري الحفظ..." : "حفظ وطباعة الفاتورة"}
              </Button>
              {overLine && (
                <p className="text-center text-xs text-destructive">
                  فيه كمية أكبر من المتاح — ظبطها الأول.
                </p>
              )}
            </div>
          </Panel>
        </div>
      </div>

      <RecentInvoices />
    </div>
  );
}

function RecentInvoices() {
  const { data: invoices = [] } = useQuery(salesInvoicesQuery);
  if (invoices.length === 0) return null;
  return (
    <Panel className="mt-6 p-4">
      <h2 className="mb-3 font-display text-lg font-bold">الفواتير الأخيرة</h2>
      <div className="divide-y">
        {invoices.slice(0, 10).map((inv) => (
          <Link
            key={inv.id}
            to="/sales/$invoiceId"
            params={{ invoiceId: inv.id }}
            className="flex items-center justify-between gap-3 py-2.5 transition-colors hover:text-primary"
          >
            <div className="min-w-0">
              <p className="font-medium">فاتورة #{fmtNum(inv.invoice_number)}</p>
              <p className="truncate text-xs text-muted-foreground">
                {inv.customer_name || "بدون اسم"} · {fmtDate(inv.sale_date)}
              </p>
            </div>
            <span className="num shrink-0 font-semibold">{fmtNum(inv.total)} ج.م</span>
          </Link>
        ))}
      </div>
    </Panel>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="num font-medium">{value} ج.م</dd>
    </div>
  );
}

function fmtDateSafe(iso: string) {
  try {
    return new Intl.DateTimeFormat("ar-EG", { year: "numeric", month: "long", day: "numeric" }).format(new Date(iso));
  } catch {
    return iso;
  }
}
