import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { FileSearch, Plus, Search, UserRound, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CertBadge, EmptyState, NativeSelect, PageHeader, Panel } from "@/components/app/ui-bits";
import { EmployeeDialog } from "@/components/app/employee-dialogs";
import { certificatesQuery, employeesQuery } from "@/lib/queries";
import { certFileKind, matchCertificateDeep, normalizeSearchText } from "@/lib/certificate-search";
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

  const empById = new Map(employees.map((e) => [e.id, e]));
  const normQ = normalizeSearchText(q);

  const certMatches = certs
    .map((c) => {
      const emp = c.employee_id ? empById.get(c.employee_id) : undefined;
      const extra = [emp?.department, emp?.phone, emp?.email].filter(Boolean).join(" ");
      return { cert: c, match: matchCertificateDeep(c, q, extra) };
    })
    .filter(({ cert, match }) => (!status || cert.status === status) && match.matched);

  const employeeResults = employees
    .map((e) => {
      const mine = certs.filter((c) => c.employee_id === e.id);
      if (!normQ) return { emp: e, mine, insideMatches: [] as typeof certMatches };
      const empText = normalizeSearchText([e.full_name, e.job_title, e.department, e.phone, e.email].filter(Boolean).join(" "));
      const tokens = normQ.split(" ").filter(Boolean);
      const empDirect = tokens.every((t) => empText.includes(t));
      const mineMatches = certMatches.filter((m) => m.cert.employee_id === e.id);
      if (!empDirect && mineMatches.length === 0) return null;
      return { emp: e, mine, insideMatches: mineMatches.filter((m) => m.match.matchedInside) };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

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
          <Input
            placeholder="بحث عميق في الموظفين والشهادات وداخل ملفات PDF و Word..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-10 ps-9"
            aria-label="بحث عميق"
          />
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
        employeeResults.length === 0 ? (
          <Panel><EmptyState icon={<Users />} title="مفيش موظفين" /></Panel>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {employeeResults.map(({ emp: e, mine, insideMatches }) => {
              const expired = mine.filter((c) => c.status === "expired").length;
              const expiring = mine.filter((c) => c.status === "expiring").length;
              const firstSnippet = insideMatches[0];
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
                    {insideMatches.length > 0 && (
                      <Badge variant="outline" className="gap-1">
                        <FileSearch className="size-3" /> تطابق داخل {fmtNum(insideMatches.length)} ملف
                      </Badge>
                    )}
                  </div>
                  {firstSnippet?.match.snippet && (
                    <p className="mt-2 line-clamp-2 rounded-md bg-muted/60 px-2.5 py-1.5 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{firstSnippet.cert.type_name}: </span>
                      {firstSnippet.match.snippet.before}
                      <mark className="rounded bg-warning-soft px-0.5 text-foreground">{firstSnippet.match.snippet.match}</mark>
                      {firstSnippet.match.snippet.after}
                    </p>
                  )}
                </Link>
              );
            })}
          </div>
        )
      ) : (
        <Panel className="divide-y">
          {certMatches.length === 0 && <EmptyState title="مفيش شهادات مطابقة" />}
          {certMatches.map(({ cert: c, match }) => {
            const kind = c.file_path ? certFileKind(c.file_path, c.file_name) : null;
            return (
              <Link
                key={c.id}
                to="/employees/$employeeId"
                params={{ employeeId: c.employee_id! }}
                className="flex flex-col gap-2 p-4 transition-colors hover:bg-muted/40"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-medium">{c.type_name}</p>
                      {kind === "pdf" && <Badge variant="muted">PDF</Badge>}
                      {kind === "word" && <Badge variant="muted">Word</Badge>}
                      {match.matchedInside && (
                        <Badge variant="outline" className="gap-1">
                          <FileSearch className="size-3" /> داخل الملف
                        </Badge>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {c.employee_name} · بتنتهي {fmtDate(c.expiry_date)}
                      {c.file_name ? ` · ${c.file_name}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <CertBadge status={c.status} />
                    <span className="num text-xs text-muted-foreground">
                      {(c.days_left ?? 0) < 0 ? `من ${fmtNum(Math.abs(c.days_left ?? 0))} يوم` : `باقي ${fmtNum(c.days_left)} يوم`}
                    </span>
                  </div>
                </div>
                {match.snippet && (
                  <p className="rounded-md bg-muted/60 px-3 py-1.5 text-xs text-muted-foreground">
                    {match.snippet.before}
                    <mark className="rounded bg-warning-soft px-0.5 text-foreground">{match.snippet.match}</mark>
                    {match.snippet.after}
                  </p>
                )}
              </Link>
            );
          })}
        </Panel>
      )}
    </div>
  );
}
