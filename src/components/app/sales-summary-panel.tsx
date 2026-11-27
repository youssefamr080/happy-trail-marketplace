import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, Panel } from "@/components/app/ui-bits";
import { salesInvoicesQuery } from "@/lib/queries";
import type { SaleTotals, SaleValidationResult } from "@/lib/sales-math";
import { fmtDate, fmtNum } from "@/lib/format";

export function SalesSummaryPanel({
  customer,
  phone,
  note,
  vatOn,
  vatPercent,
  discountPercent,
  vat,
  totals,
  validation,
  canSave,
  busy,
  onCustomer,
  onPhone,
  onNote,
  onVatOn,
  onVatPercent,
  onDiscountPercent,
  onSave,
}: {
  customer: string;
  phone: string;
  note: string;
  vatOn: boolean;
  vatPercent: string;
  discountPercent: string;
  vat: number;
  totals: SaleTotals;
  validation: SaleValidationResult;
  canSave: boolean;
  busy: boolean;
  onCustomer: (v: string) => void;
  onPhone: (v: string) => void;
  onNote: (v: string) => void;
  onVatOn: (v: boolean) => void;
  onVatPercent: (v: string) => void;
  onDiscountPercent: (v: string) => void;
  onSave: () => void;
}) {
  const hasErrors = !validation.valid && (Object.keys(validation.lineErrors).length > 0 || validation.vatError || validation.discountError);

  return (
    <div className="lg:sticky lg:top-24 lg:self-start">
      <Panel className="p-4">
        <h2 className="mb-3 font-display text-lg font-bold">ملخص الفاتورة</h2>

        <div className="grid gap-3">
          <Field label="اسم العميل" htmlFor="cust">
            <Input id="cust" value={customer} onChange={(e) => onCustomer(e.target.value)} className="h-10" placeholder="اختياري" />
          </Field>
          <Field label="تليفون العميل" htmlFor="phone">
            <Input
              id="phone"
              dir="ltr"
              value={phone}
              onChange={(e) => onPhone(e.target.value)}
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
                onChange={(e) => onVatOn(e.target.checked)}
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
                  step="0.01"
                  disabled={!vatOn}
                  value={vatPercent}
                  onChange={(e) => onVatPercent(e.target.value)}
                  aria-invalid={Boolean(validation.vatError)}
                  className="h-9 disabled:opacity-50"
                />
              </Field>
              <Field label="خصم الفاتورة %" htmlFor="disc">
                <Input
                  id="disc"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={discountPercent}
                  onChange={(e) => onDiscountPercent(e.target.value)}
                  aria-invalid={Boolean(validation.discountError)}
                  className="h-9"
                />
              </Field>
            </div>
            {validation.vatError && <p className="mt-2 text-xs text-destructive">{validation.vatError}</p>}
            {validation.discountError && <p className="mt-1 text-xs text-destructive">{validation.discountError}</p>}
          </div>

          <Field label="ملاحظة" htmlFor="note">
            <Textarea id="note" rows={2} value={note} onChange={(e) => onNote(e.target.value)} />
          </Field>

          <dl className="grid gap-1.5 border-t pt-3 text-sm">
            <SummaryRow label="الإجمالي قبل الخصم" value={fmtNum(totals.gross_subtotal)} />
            {totals.line_discount_total > 0 && (
              <SummaryRow label="خصم الأصناف" value={`− ${fmtNum(totals.line_discount_total)}`} />
            )}
            {totals.discount_amount > 0 && (
              <SummaryRow label="خصم الفاتورة" value={`− ${fmtNum(totals.discount_amount)}`} />
            )}
            {vatOn && <SummaryRow label={`الضريبة (${fmtNum(vat)}%)`} value={fmtNum(totals.vat_amount)} />}
            <div className="mt-1 flex items-center justify-between border-t pt-2">
              <dt className="font-bold">الإجمالي</dt>
              <dd className="num font-display text-xl font-bold">{fmtNum(totals.total)} ج.م</dd>
            </div>
          </dl>

          <Button size="lg" className="w-full" disabled={!canSave} onClick={onSave}>
            {busy ? "جاري الحفظ..." : "حفظ وطباعة الفاتورة"}
          </Button>
          {hasErrors && (
            <p className="text-center text-xs text-destructive">
              راجع القيم الغير صحيحة فوق قبل الحفظ.
            </p>
          )}
        </div>
      </Panel>
    </div>
  );
}

export function RecentInvoices() {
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

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="num font-medium">{value} ج.م</dd>
    </div>
  );
}