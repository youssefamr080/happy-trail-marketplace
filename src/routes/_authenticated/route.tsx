import { createFileRoute, Link, Outlet, redirect, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Boxes,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  MessagesSquare,
  Receipt,
  ScanBarcode,
  Settings,
  StickyNote,
  Users,
  Warehouse,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ScanDialog } from "@/components/app/scan-dialog";
import { meQuery } from "@/lib/queries";
import { ROLE_LABEL } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      throw redirect({ to: "/auth", search: { redirect: location.pathname } });
    }
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(meQuery),
  component: AppShell,
});

const NAV = [
  { to: "/dashboard", label: "لوحة التحكم", short: "الرئيسية", icon: LayoutDashboard },
  { to: "/parts", label: "قطع الغيار", short: "القطع", icon: Boxes },
  { to: "/orders", label: "طلبات الشراء", short: "الطلبات", icon: ClipboardList },
  { to: "/sales", label: "فواتير البيع", short: "البيع", icon: Receipt },
  { to: "/assistant", label: "المساعد الذكي", short: "المساعد", icon: MessagesSquare },
  { to: "/employees", label: "الموظفين والشهادات", short: "الموظفين", icon: Users },
  { to: "/notes", label: "النوتة والتذكيرات", short: "النوتة", icon: StickyNote },
  { to: "/settings", label: "الإعدادات", short: "الإعدادات", icon: Settings },
] as const;

function AppShell() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { data: me } = useQuery(meQuery);
  const role = me?.roles[0];

  const isActive = (to: string) => pathname === to || pathname.startsWith(`${to}/`);

  return (
    <div className="min-h-screen bg-background lg:flex">
      {/* Desktop side rail (right side in RTL) */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground lg:flex">
        <div className="hazard-stripes h-1.5" />
        <div className="flex items-center gap-3 px-5 py-6">
          <div className="grid size-10 place-items-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
            <Warehouse className="size-5" />
          </div>
          <div>
            <p className="font-display text-lg font-bold leading-tight">E-store</p>
            <p className="text-xs text-ink-muted">قطع الغيار والشهادات</p>
          </div>
        </div>
        <div className="px-3 pb-4">
          <ScanDialog
            trigger={
              <button className="flex w-full items-center justify-center gap-2 rounded-lg bg-sidebar-primary px-3 py-2.5 text-sm font-semibold text-sidebar-primary-foreground transition-opacity hover:opacity-90">
                <ScanBarcode className="size-4" /> مسح باركود
              </button>
            }
          />
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive(item.to)
                  ? "bg-sidebar-accent text-sidebar-foreground"
                  : "text-ink-muted hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
              )}
            >
              <item.icon className={cn("size-4", isActive(item.to) && "text-sidebar-primary")} />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-sidebar-border p-4">
          <p className="truncate text-sm font-medium">{me?.profile?.full_name ?? me?.user?.email}</p>
          <p className="text-xs text-ink-muted">{role ? ROLE_LABEL[role] : "—"}</p>
          <button
            onClick={() => supabase.auth.signOut()}
            className="mt-3 flex items-center gap-2 text-xs text-ink-muted transition-colors hover:text-sidebar-foreground"
          >
            <LogOut className="size-3.5" /> تسجيل الخروج
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 bg-ink text-ink-foreground lg:hidden">
          <div className="hazard-stripes h-1" />
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2">
              <Warehouse className="size-5 text-warning" />
              <span className="font-display text-base font-bold">E-store</span>
            </div>
            <div className="flex items-center gap-3">
              <ScanDialog
                trigger={
                  <button
                    aria-label="مسح باركود"
                    className="flex items-center gap-1.5 rounded-full bg-warning px-3 py-1.5 text-xs font-semibold text-warning-foreground"
                  >
                    <ScanBarcode className="size-4" /> مسح
                  </button>
                }
              />
              <span className="text-xs text-ink-muted">{role ? ROLE_LABEL[role] : ""}</span>
              <button
                onClick={() => supabase.auth.signOut()}
                aria-label="تسجيل الخروج"
                className="text-ink-muted hover:text-ink-foreground"
              >
                <LogOut className="size-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-10 lg:pt-8">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t bg-card lg:hidden">
        <div className="flex overflow-x-auto">
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "flex min-w-[60px] flex-1 shrink-0 flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors",
                isActive(item.to) ? "text-primary" : "text-muted-foreground",
              )}
            >
              <item.icon className="size-5" />
              {item.short}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
