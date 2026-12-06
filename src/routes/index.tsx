import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Boxes,
  FileSearch,
  Fingerprint,
  Receipt,
  ScanLine,
  StickyNote,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "E-store — دفتر مخزون قطع الغيار وشهادات الموظفين" },
      {
        name: "description",
        content:
          "E-store دفتر واحد لمخزون قطع الغيار: حركة الأصناف والباركود، تنبيهات النواقص، فواتير البيع بضريبة وخصم، وشهادات الموظفين مع بحث داخل ملفات PDF وWord.",
      },
      { property: "og:title", content: "E-store — دفتر مخزون قطع الغيار وشهادات الموظفين" },
      {
        property: "og:description",
        content:
          "مخزون القطع، تنبيهات النواقص، فواتير البيع، وشهادات الموظفين مع بحث عميق داخل الملفات — في مكان واحد.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LandingPage,
});

const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Boxes,
    title: "دفتر مخزون لا يخطئ",
    text: "كل وارد ومنصرف يُسجَّل كحركة، والرصيد يتحدّث تلقائيًا مع منع صرف أكثر من المتاح.",
  },
  {
    icon: ScanLine,
    title: "باركود وسرعة",
    text: "امسح الكود تجيب الصنف وتعمل حركة الدخول أو الخروج في نفس الشاشة.",
  },
  {
    icon: AlertTriangle,
    title: "تنبيهات النواقص",
    text: "الأصناف اللي تحت حد الطلب تتقدّم أعلى لوحة التحكم قبل ما تخلص فعلًا.",
  },
  {
    icon: Receipt,
    title: "فاتورة بيع كاشير",
    text: "اختيار الأصناف، نسبة ضريبة وخصم لكل بند وخصم للفاتورة، طباعة أو تنزيل، والخصم من المخزون تلقائيًا.",
  },
  {
    icon: FileSearch,
    title: "شهادات الفريق وبحث عميق",
    text: "ارفع شهادة PDF أو Word وتدوّر على أي كلمة أو كود جوه الملف نفسه، مش اسم الملف بس.",
  },
  {
    icon: StickyNote,
    title: "نوتة وتذكيرات",
    text: "ملاحظة لكل مستخدم بتاريخ أو من غيره، والمتأخر منها يظهر على لوحة التحكم.",
  },
  {
    icon: Bot,
    title: "مساعد ذكي",
    text: "اسأل عن الأصناف والنواقص، وصور فاتورة مورد يقرأها ويقترح طلب الشراء.",
  },
  {
    icon: Fingerprint,
    title: "دخول بالبصمة أو الوجه",
    text: "Passkey بدل كلمة المرور على جهازك، مع حساب مالك محمي لا يتغيّر.",
  },
];

const LEDGER_ROWS: {
  name: string;
  code: string;
  qty: string;
  status: "danger" | "warning" | "success";
  label: string;
}[] = [
  { name: "فيلتر زيت", code: "FLT-204", qty: "4", status: "danger", label: "ناقص" },
  { name: "تيل فرامل أمامي", code: "BRK-118", qty: "9", status: "warning", label: "قرب الحد" },
  { name: "سير مروحة", code: "BLT-072", qty: "26", status: "success", label: "متاح" },
];

/**
 * The call-to-action target differs for a signed-in visitor, so each branch keeps a
 * literal route string instead of a union that TanStack's typed `Link` cannot narrow.
 */
function PrimaryCta({ signedIn, className }: { signedIn: boolean; className?: string }) {
  if (signedIn) {
    return (
      <Button asChild className={className}>
        <Link to="/dashboard">
          الدخول إلى لوحة التحكم
          <ArrowLeft className="size-4" aria-hidden />
        </Link>
      </Button>
    );
  }
  return (
    <Button asChild className={className}>
      <Link to="/auth">
        تسجيل الدخول
        <ArrowLeft className="size-4" aria-hidden />
      </Link>
    </Button>
  );
}

function LandingPage() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setSignedIn(Boolean(data.session));
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-lg bg-ink text-ink-foreground">
              <Warehouse className="size-5" aria-hidden />
            </span>
            <div className="leading-tight">
              <p className="font-display text-lg font-bold">E-store</p>
              <p className="text-xs text-muted-foreground">دفتر المخزون وشهادات الفريق</p>
            </div>
          </div>
          <PrimaryCta signedIn={signedIn} className="h-8 px-3 text-xs" />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <section className="mt-6 overflow-hidden rounded-2xl border border-border bg-ink text-ink-foreground shadow-card">
          <div className="hazard-stripes h-1.5 w-full" aria-hidden />
          <div className="grid gap-8 p-6 sm:p-9 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
            <div className="text-start">
              <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-sidebar-border px-3 py-1 text-xs text-ink-muted">
                <span className="size-1.5 rounded-full bg-warning" aria-hidden />
                للمخازن الصغيرة والمتوسطة
              </p>
              <h1 className="font-display text-3xl font-bold leading-snug sm:text-4xl sm:leading-snug">
                مخزون قطع الغيار وشهادات فريقك
                <span className="block text-warning">في دفتر واحد</span>
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink-muted sm:text-base">
                اكتب الصنف وحركته، وشوف النواقص قبل ما تحصل، واعمل فاتورة بضريبة وخصم، وارفع شهادات
                الموظفين وتدوّر جوه ملفاتها. كل ده بلغة عربية ومن غير ورق.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <PrimaryCta
                  signedIn={signedIn}
                  className="h-10 px-6 text-sm bg-warning text-warning-foreground hover:bg-warning/90"
                />
                <a
                  href="#features"
                  className="inline-flex h-10 items-center rounded-md border border-sidebar-border px-5 text-sm font-medium text-ink-foreground transition-colors hover:bg-sidebar-accent"
                >
                  إيش يسوي البرنامج
                </a>
              </div>
            </div>

            <div className="rounded-xl border border-sidebar-border bg-sidebar-accent p-4">
              <p className="mb-3 text-xs font-medium text-ink-muted">لوحة التحكم — اليوم</p>
              <ul className="space-y-2">
                {LEDGER_ROWS.map((row) => (
                  <li
                    key={row.code}
                    className="flex items-center justify-between gap-3 rounded-lg bg-card px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-card-foreground">{row.name}</p>
                      <p className="num text-xs text-muted-foreground">{row.code}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="num text-sm font-semibold text-foreground">{row.qty}</span>
                      <Badge variant={row.status}>{row.label}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-ink-muted">
                الرصيد يتحدّث من حركة الأصناف نفسها — لا تعديل يدوي للكميات.
              </p>
            </div>
          </div>
        </section>

        <section id="features" className="mt-12 scroll-mt-6">
          <h2 className="font-display text-xl font-bold sm:text-2xl">إيش تلقى داخل E-store</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            ثمانية أشياء تُستخدم كل يوم في المخزن، من غير ورق ولا ملف إكسل.
          </p>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => (
              <li key={feature.title} className="rounded-xl border border-border bg-card p-4 shadow-card">
                <span className="grid size-9 place-items-center rounded-lg bg-accent text-accent-foreground">
                  <feature.icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-3 text-sm font-bold">{feature.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{feature.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-12 rounded-2xl border border-border bg-secondary p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="text-start">
              <h2 className="font-display text-lg font-bold">جاهز تفتح الدفتر؟</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                الدخول بالبريد وكلمة المرور، أو بالبصمة والوجه بعد أول مرة.
              </p>
            </div>
            <PrimaryCta signedIn={signedIn} className="h-10 px-6 text-sm" />
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {["مدير", "أمين مخزن", "مشاهد"].map((role) => (
              <span
                key={role}
                className="rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground"
              >
                صلاحية: {role}
              </span>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-muted-foreground sm:px-6">
          <p>E-store — إدارة قطع الغيار وشهادات الموظفين</p>
          {signedIn ? (
            <Link to="/dashboard" className="underline-offset-4 hover:underline">
              الدخول إلى لوحة التحكم
            </Link>
          ) : (
            <Link to="/auth" className="underline-offset-4 hover:underline">
              تسجيل الدخول
            </Link>
          )}
        </div>
      </footer>
    </div>
  );
}
