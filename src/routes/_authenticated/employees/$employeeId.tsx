import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, FileText, Mail, Pencil, Phone, Plus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { CertBadge, EmptyState, PageHeader, Panel } from "@/components/app/ui-bits";
import { CertificateDialog, EmployeeDialog } from "@/components/app/employee-dialogs";
import { certificatesQuery, certTypesQuery, employeeQuery, signedUrl } from "@/lib/queries";
import { certAlertMessage } from "@/lib/alerts";
import { errorMessage, fmtDate, fmtNum } from "@/lib/format";
import { useCurrentUser } from "@/hooks/use-current-user";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/employees/$employeeId")({
  head: () => ({
    meta: [
      { title: "ملف الموظف — E-store" },
      { name: "description", content: "بيانات الموظف وكل شهاداته وحالة صلاحيتها." },
      { property: "og:title", content: "ملف الموظف — E-store" },
      { property: "og:description", content: "بيانات الموظف وكل شهاداته وحالة صلاحيتها." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context: { queryClient }, params }) => {
    const [emp] = await Promise.all([
      queryClient.ensureQueryData(employeeQuery(params.employeeId)),
      queryClient.ensureQueryData(certificatesQuery),
      queryClient.ensureQueryData(certTypesQuery),
    ]);
    if (!emp) throw notFound();
  },
  notFoundComponent: () => <Panel><EmptyState title="الموظف ده مش موجود" /></Panel>,
  component: EmployeeProfile,
});

function EmployeeProfile() {
  const { employeeId } = Route.useParams();
  const { data: emp } = useSuspenseQuery(employeeQuery(employeeId));
  const { data: allCerts } = useSuspenseQuery(certificatesQuery);
  const { data: types } = useSuspenseQuery(certTypesQuery);
  const { isAdmin } = useCurrentUser();
  const qc = useQueryClient();
  const navigate = useNavigate();
  if (!emp) return null;
  const certs = allCerts.filter((c) => c.employee_id === employeeId);

  async function openFile(path: string | null) {
    const url = await signedUrl(path);
    if (url) window.open(url, "_blank", "noopener");
    else toast.error("ماقدرناش نفتح الملف");
  }

  async function deleteCert(id: string) {
    if (!confirm("متأكد إنك عايز تمسح الشهادة دي؟")) return;
    const { error } = await supabase.from("certificates").delete().eq("id", id);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success("تم مسح الشهادة");
    qc.invalidateQueries({ queryKey: ["certificates"] });
  }

  async function deleteEmployee() {
    if (!confirm(`متأكد إنك عايز تمسح ${emp!.full_name} وكل شهاداته؟`)) return;
    const { error } = await supabase.from("employees").delete().eq("id", employeeId);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success("تم مسح الموظف");
    qc.invalidateQueries();
    navigate({ to: "/employees" });
  }

  return (
    <div>
      <Link to="/employees" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowRight className="size-4" /> الموظفين
      </Link>
      <PageHeader
        title={emp.full_name}
        subtitle={[emp.job_title, emp.department].filter(Boolean).join(" · ")}
        actions={
          isAdmin && (
            <>
              <EmployeeDialog employee={emp} trigger={<Button variant="outline"><Pencil /> تعديل</Button>} />
              <Button variant="ghost" size="icon" aria-label="مسح الموظف" onClick={deleteEmployee}><Trash2 /></Button>
            </>
          )
        }
      />

      <Panel className="mb-6 flex flex-wrap gap-x-8 gap-y-3 p-4 text-sm">
        <span className="flex items-center gap-2"><Phone className="size-4 text-muted-foreground" /><span dir="ltr">{emp.phone ?? "—"}</span></span>
        <span className="flex items-center gap-2"><Mail className="size-4 text-muted-foreground" /><span dir="ltr">{emp.email ?? "—"}</span></span>
      </Panel>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-bold">الشهادات <span className="num text-sm font-normal text-muted-foreground">({fmtNum(certs.length)})</span></h2>
        {isAdmin && (
          <CertificateDialog employeeId={employeeId} types={types} trigger={<Button size="sm"><Plus /> إضافة شهادة</Button>} />
        )}
      </div>

      {certs.length === 0 ? (
        <Panel><EmptyState icon={<FileText />} title="مفيش شهادات مسجلة" /></Panel>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {certs.map((c) => (
            <Panel key={c.id} className={cn("overflow-hidden", c.status === "expired" && "border-destructive/40")}>
              <div className={cn("h-1", c.status === "expired" ? "bg-destructive" : c.status === "expiring" ? "bg-warning" : "bg-success")} />
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{c.type_name}</p>
                    <p className="mt-0.5 font-mono text-xs text-muted-foreground" dir="ltr">{c.certificate_number ?? ""}</p>
                  </div>
                  <CertBadge status={c.status} />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-xs text-muted-foreground">جهة الإصدار</dt><dd>{c.issuer ?? "—"}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">تاريخ الإصدار</dt><dd>{fmtDate(c.issue_date)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">تاريخ الانتهاء</dt><dd className="font-medium">{fmtDate(c.expiry_date)}</dd></div>
                  <div>
                    <dt className="text-xs text-muted-foreground">المتبقي</dt>
                    <dd className={cn("num font-medium", (c.days_left ?? 0) < 0 && "text-destructive")}>
                      {(c.days_left ?? 0) < 0 ? `منتهية من ${fmtNum(Math.abs(c.days_left ?? 0))} يوم` : `${fmtNum(c.days_left)} يوم`}
                    </dd>
                  </div>
                </dl>
                {c.status !== "valid" && (
                  <p className={cn("mt-3 rounded-md px-3 py-2 text-sm", c.status === "expired" ? "bg-danger-soft font-medium text-destructive" : "bg-warning-soft text-warning-foreground")}>
                    {certAlertMessage(c)}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {c.file_path && (
                    <Button size="sm" variant="outline" onClick={() => openFile(c.file_path)}><FileText /> عرض الملف</Button>
                  )}
                  {isAdmin && (
                    <>
                      <CertificateDialog employeeId={employeeId} certificate={c} types={types} trigger={<Button size="sm" variant="outline"><RefreshCw /> تعديل / تجديد</Button>} />
                      <Button size="sm" variant="ghost" onClick={() => deleteCert(c.id!)} aria-label="مسح الشهادة"><Trash2 /></Button>
                    </>
                  )}
                </div>
              </div>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
