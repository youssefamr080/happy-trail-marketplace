import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, Printer, Warehouse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/app/ui-bits";
import { salesInvoiceQuery } from "@/lib/queries";
import { fmtDate, fmtNum } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/sales/$invoiceId")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "فاتورة بيع — E-store" },
      { name: "description", content: "معاينة وطباعة فاتورة البيع: بنود الفاتورة والإجمالي والضريبة." },
      { property: "og:title", content: "فاتورة بيع — E-store" },
      { property: "og:description", content: "معاينة وطباعة فاتورة البيع: بنود الفاتورة والإجمالي والضريبة." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context: { queryClient }, params }) =>
    queryClient.ensureQueryData(salesInvoiceQuery(params.invoiceId)),
  component: InvoiceView,
});

function InvoiceView() {
  const { invoiceId } = Route.useParams();
  const { data } = useSuspenseQuery(salesInvoiceQuery(invoiceId));
  const invoice = data?.invoice;
  const lines = data?.lines ?? [];

  if (!invoice) throw notFound();

  const hasLineDiscounts = lines.some((l) => Number(l.discount_percent) > 0);
  const lineDiscountTotal = lines.reduce((sum, l) => sum + Number(l.discount_amount || 0), 0);
  const grossSubtotal = Number(invoice.subtotal) + lineDiscountTotal;

  return (
    <div>
      <div className="no-print mb-4 flex items-center justify-between gap-2">
        <Link to="/sales" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowRight className="size-4" /> رجوع لفواتير البيع
        </Link>
        <Button onClick={() => window.print()}>
          <Printer /> طباعة / حفظ PDF
        </Button>
      </div>

      <Panel className="print-area mx-auto max-w-2xl p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b pb-4">
          <div className="flex items-center gap-2">
            <Warehouse className="size-6 text-primary" />
            <div>
              <p className="font-display text-xl font-bold">E-store</p>
              <p className="text-xs text-muted-foreground">إدارة قطع الغيار</p>
            </div>
          </div>
          <div className="text-end">
            <p className="font-display text-lg font-bold">فاتورة بيع #{fmtNum(invoice.invoice_number)}</p>
            <p className="text-sm text-muted-foreground">{fmtDate(invoice.sale_date)}</p>
          </div>
        </div>

        {(invoice.customer_name || invoice.customer_phone) && (
          <div className="mt-4 grid gap-1 text-sm">
            {invoice.customer_name && (
              <p>
                <span className="text-muted-foreground">العميل: </span>
                <span className="font-medium">{invoice.customer_name}</span>
              </p>
            )}
            {invoice.customer_phone && (
              <p dir="ltr" className="text-start">
                <span className="text-muted-foreground">التليفون: </span>
                <span className="font-medium">{invoice.customer_phone}</span>
              </p>
            )}
          </div>
        )}

        <table className="mt-5 w-full text-sm">
          <thead>
            <tr className="border-b text-start text-muted-foreground">
              <th className="py-2 text-start font-medium">القطعة</th>
              <th className="py-2 text-center font-medium">الكمية</th>
              <th className="py-2 text-center font-medium">سعر الوحدة</th>
              {hasLineDiscounts && <th className="py-2 text-center font-medium">الخصم</th>}
              <th className="py-2 text-end font-medium">الإجمالي</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id} className="border-b last:border-0">
                <td className="py-2">
                  <p className="font-medium">{l.part_name}</p>
                  {l.part_number && (
                    <p className="font-mono text-xs text-muted-foreground" dir="ltr">
                      {l.part_number}
                    </p>
                  )}
                </td>
                <td className="num py-2 text-center">
                  {fmtNum(l.quantity)} {l.unit ?? ""}
                </td>
                <td className="num py-2 text-center">{fmtNum(l.unit_price)}</td>
                {hasLineDiscounts && (
                  <td className="num py-2 text-center">
                    {Number(l.discount_percent) > 0 ? `${fmtNum(l.discount_percent)}%` : "—"}
                  </td>
                )}
                <td className="num py-2 text-end font-medium">{fmtNum(l.line_total)}</td>
              </tr>
            ))}
            {lines.length === 0 && (
              <tr>
                <td colSpan={hasLineDiscounts ? 5 : 4} className="py-6 text-center text-muted-foreground">
                  مفيش بنود في الفاتورة دي
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <dl className="mt-4 ms-auto grid w-full max-w-xs gap-1.5 text-sm">
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">الإجمالي قبل الخصم</dt>
            <dd className="num">{fmtNum(grossSubtotal)} ج.م</dd>
          </div>
          {lineDiscountTotal > 0 && (
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">خصم الأصناف</dt>
              <dd className="num">− {fmtNum(lineDiscountTotal)} ج.م</dd>
            </div>
          )}
          {Number(invoice.discount_amount) > 0 && (
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">
                خصم الفاتورة ({fmtNum(invoice.discount_percent)}%)
              </dt>
              <dd className="num">− {fmtNum(invoice.discount_amount)} ج.م</dd>
            </div>
          )}
          {Number(invoice.vat_amount) > 0 && (
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">
                الضريبة ({fmtNum(invoice.vat_percent)}%)
              </dt>
              <dd className="num">{fmtNum(invoice.vat_amount)} ج.م</dd>
            </div>
          )}
          <div className="mt-1 flex items-center justify-between border-t pt-2">
            <dt className="font-bold">الإجمالي</dt>
            <dd className="num font-display text-xl font-bold">{fmtNum(invoice.total)} ج.م</dd>
          </div>
        </dl>

        {invoice.note && (
          <p className="mt-5 rounded-md bg-muted/50 p-3 text-sm">
            <span className="text-muted-foreground">ملاحظة: </span>
            {invoice.note}
          </p>
        )}

        <p className="mt-6 border-t pt-3 text-center text-xs text-muted-foreground">
          شكراً لتعاملكم مع E-store
        </p>
      </Panel>
    </div>
  );
}
