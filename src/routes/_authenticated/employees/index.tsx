import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Search, UserRound, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CertBadge, EmptyState, NativeSelect, PageHeader, Panel } from "@/components/app/ui-bits";
import { EmployeeDialog } from "@/components/app/employee-dialogs";
import { certificatesQuery, employeesQuery } from "@/lib/queries";
import { fmtDate, fmtNum } from "@/lib/format";
import { useCurrentUser } from "@/hooks/use-current-user";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/employees/")({
  head: () => ({
    meta: [
      { title: "الموظفين والشهادات — E-store" },
      { name: "description", content: "الموظفين وحالة شهاداتهم: سارية، قربت تنتهي، منتهية." },
      { property: "og:title", content: "الموظفين والشهادات — E-store" },
      { property: "og:description", content: "الموظفين وحالة شهاداتهم: سارية، قربت تنتهي، منتهية." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context: { queryClient } }) =>
    Promise.all([queryClient.ensureQueryData(employeesQuery), queryClient.ensureQueryData(certificatesQuery)]),
  component: EmployeesPage,
});

function EmployeesPage() {
  const { data: employees } = useSuspenseQuery(employeesQuery);
  const { data: certs } = useSuspenseQuery(certificatesQuery);
  const { isAdmin } = useCurrentUser();
  const [view, setView] = useState<"employees" | "certs">("employees");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");

  const s = q.trim().toLowerCase();
  const filteredEmployees = employees.filter(
    (e) => !s || e.full_name.toLowerCase().includes(s) || (e.department ?? "").toLowerCase().includes(s),
  );
  const filteredCerts = certs.filter(
    (c) =>
      (!status || c.status === status) &&
      (!s || (c.employee_name ?? "").toLowerCase().includes(s) || (c.type_name ?? "").toLowerCase().includes(s)),
  );

  return (
    <div>
      <PageHeader
        title="الموظفين والشهادات"
        subtitle={`${fmtNum(employees.length)} موظف · ${fmtNum(certs.length)} شهادة`}
        actions={isAdmin && <EmployeeDialog trigger={<Button><Plus /> إضافة موظف</Button>} />}
      />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <div className="inline-flex rounded-lg border bg-card p-1">
          {(["employees", "certs"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={cn(
                "flex-1 rounded-md px-4 py-1.5 text-sm font-medium transition-colors",
                view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {v === "employees" ? "الموظفين" : "كل الشهادات"}
            </button>
          ))}
        </div>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="بحث" value={q} onChange={(e) => setQ(e.target.value)} className="h-10 ps-9" />
        </div>
        {view === "certs" && (
          <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)} className="sm:w-44" aria-label="الحالة">
            <option value="">كل الحالات</option>
            <option value="valid">سارية</option>
            <option value="expiring">قربت تنتهي</option>
            <option value="expired">منتهية</option>
          </NativeSelect>
        )}
      </div>

      {view === "employees" ? (
        filteredEmployees.length === 0 ? (
          <Panel><EmptyState icon={<Users />} title="مفيش موظفين" /></Panel>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredEmployees.map((e) => {
              const mine = certs.filter((c) => c.employee_id === e.id);
              const expired = mine.filter((c) => c.status === "expired").length;
              const expiring = mine.filter((c) => c.status === "expiring").length;
              return (
                <Link
                  key={e.id}
                  to="/employees/$employeeId"
                  params={{ employeeId: e.id }}
                  className="rounded-xl border bg-card p-4 shadow-card transition-transform hover:-translate-y-0.5"
                >
                  <div className="flex items-center gap-3">
                    <div className="grid size-10 place-items-center rounded-full bg-accent text-accent-foreground">
                      <UserRound className="size-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{e.full_name}</p>
                      <p className="truncate text-xs text-muted-foreground">{[e.job_title, e.department].filter(Boolean).join(" · ")}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <Badge variant="muted">{fmtNum(mine.length)} شهادة</Badge>
                    {expired > 0 && <Badge variant="danger">{fmtNum(expired)} منتهية</Badge>}
                    {expiring > 0 && <Badge variant="warning">{fmtNum(expiring)} قربت تنتهي</Badge>}
                    {mine.length > 0 && expired + expiring === 0 && <Badge variant="success">كلها سارية</Badge>}
                  </div>
                </Link>
              );
            })}
          </div>
        )
      ) : (
        <Panel className="divide-y">
          {filteredCerts.length === 0 && <EmptyState title="مفيش شهادات مطابقة" />}
          {filteredCerts.map((c) => (
            <Link
              key={c.id}
              to="/employees/$employeeId"
              params={{ employeeId: c.employee_id! }}
              className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-muted/40"
            >
              <div className="min-w-0">
                <p className="font-medium">{c.type_name}</p>
                <p className="truncate text-xs text-muted-foreground">{c.employee_name} · بتنتهي {fmtDate(c.expiry_date)}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <CertBadge status={c.status} />
                <span className="num text-xs text-muted-foreground">
                  {(c.days_left ?? 0) < 0 ? `من ${fmtNum(Math.abs(c.days_left ?? 0))} يوم` : `باقي ${fmtNum(c.days_left)} يوم`}
                </span>
              </div>
            </Link>
          ))}
        </Panel>
      )}
    </div>
  );
}
