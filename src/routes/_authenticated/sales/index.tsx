import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/ui-bits";
import { SalesCartPanel, type CartLine, type PartViewRow } from "@/components/app/sales-cart-panel";
import { RecentInvoices, SalesSummaryPanel } from "@/components/app/sales-summary-panel";
import { partsQuery } from "@/lib/queries";
import { computeSaleTotals, round2, validateSaleInvoice } from "@/lib/sales-math";
import { createSaleInvoice } from "@/lib/sales.functions";
import { errorMessage, todayISO } from "@/lib/format";
import { useCurrentUser } from "@/hooks/use-current-user";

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
  const [busy, setBusy] = useState(false);

  const vat = vatOn ? (vatPercent.trim() === "" ? 0 : Number(vatPercent)) : 0;
  const discount = discountPercent.trim() === "" ? 0 : Number(discountPercent);
  const validation = validateSaleInvoice({ lines: cart, vatOn, vatPercent: vat, discountPercent: discount });
  const totals = computeSaleTotals(cart, vat, discount);
  const canSave = canManageStock && validation.valid && !busy;

  function addToCart(part: PartViewRow) {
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
          discount_percent: 0,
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

  async function save() {
    if (!canSave) return;
    setBusy(true);
    try {
      const res = await run({
        data: {
          customer_name: customer,
          customer_phone: phone,
          note,
          vat_percent: round2(vat),
          discount_percent: round2(discount),
          lines: cart.map((l) => ({
            part_id: l.part_id,
            quantity: round2(l.quantity),
            unit_price: round2(l.unit_price),
            discount_percent: round2(l.discount_percent),
          })),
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
        <SalesCartPanel
          parts={parts}
          cart={cart}
          lineErrors={validation.lineErrors}
          onAdd={addToCart}
          onUpdate={updateLine}
          onRemove={removeLine}
        />
        <SalesSummaryPanel
          customer={customer}
          phone={phone}
          note={note}
          vatOn={vatOn}
          vatPercent={vatPercent}
          discountPercent={discountPercent}
          vat={vat}
          totals={totals}
          validation={validation}
          canSave={canSave}
          busy={busy}
          onCustomer={setCustomer}
          onPhone={setPhone}
          onNote={setNote}
          onVatOn={setVatOn}
          onVatPercent={setVatPercent}
          onDiscountPercent={setDiscountPercent}
          onSave={save}
        />
      </div>

      <RecentInvoices />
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
