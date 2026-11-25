import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Warehouse, MailCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/app/ui-bits";
import { PhoneSignIn } from "@/components/app/phone-sign-in";
import { errorMessage } from "@/lib/format";

type Search = { redirect?: string | undefined };

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): Search => {
    const r = s["redirect"];
    return {
      redirect: typeof r === "string" && r.startsWith("/") && !r.startsWith("//") ? r : undefined,
    };
  },
  head: () => ({
    meta: [
      { title: "تسجيل الدخول — E-store" },
      { name: "description", content: "سجّل دخولك لمتابعة مخزون قطع الغيار وشهادات الموظفين." },
      { property: "og:title", content: "تسجيل الدخول — E-store" },
      {
        property: "og:description",
        content: "سجّل دخولك لمتابعة مخزون قطع الغيار وشهادات الموظفين.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<null | "confirm" | "reset">(null);
  const [method, setMethod] = useState<"email" | "phone">("email");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: (redirect as "/dashboard") ?? "/dashboard" });
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { full_name: fullName } },
        });
        if (error) throw error;
        if (data.session) navigate({ to: "/dashboard" });
        else setSent("confirm");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setSent("reset");
      }
    } catch (err) {
      const msg = errorMessage(err);
      toast.error(msg.includes("Invalid login") ? "الإيميل أو الباسورد غلط" : msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-ink p-12 text-ink-foreground lg:flex">
        <div className="hazard-stripes absolute inset-x-0 top-0 h-2" />
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-lg bg-warning text-warning-foreground">
            <Warehouse className="size-6" />
          </div>
          <span className="font-display text-2xl font-bold">E-store</span>
        </div>
        <div className="max-w-md">
          <h1 className="text-4xl font-bold leading-tight">
            كل قطعة في مكانها، وكل شهادة في ميعادها.
          </h1>
          <p className="mt-4 text-ink-muted">
            تابع رصيد قطع الغيار، واعرف قبلها بوقت لما قطعة تقرب تخلص أو شهادة تقرب تنتهي.
          </p>
        </div>
        <p className="text-xs text-ink-muted">إدارة المخازن وسلامة الموظفين</p>
      </div>

      <div className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2 lg:hidden">
            <Warehouse className="size-6 text-primary" />
            <span className="font-display text-xl font-bold">E-store</span>
          </div>

          {sent ? (
            <div className="rounded-xl border bg-card p-6 text-center shadow-card">
              <MailCheck className="mx-auto size-10 text-primary" />
              <h2 className="mt-3 text-lg font-bold">راجع الإيميل بتاعك</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {sent === "confirm"
                  ? `بعتنا رابط تأكيد على ${email}. افتح الرابط وبعدها سجّل دخولك.`
                  : `بعتنا رابط تغيير الباسورد على ${email}.`}
              </p>
              <Button
                variant="outline"
                className="mt-5 w-full"
                onClick={() => {
                  setSent(null);
                  setMode("signin");
                }}
              >
                رجوع لتسجيل الدخول
              </Button>
            </div>
          ) : (
            <>
              <h2 className="text-2xl font-bold">
                {mode === "signin"
                  ? "تسجيل الدخول"
                  : mode === "signup"
                    ? "حساب جديد"
                    : "نسيت الباسورد"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {mode === "signin"
                  ? "ادخل بالإيميل والباسورد أو برقم التليفون"
                  : mode === "signup"
                    ? "أول حساب بيتسجّل بيبقى مدير النظام"
                    : "هنبعتلك رابط تغيير الباسورد على الإيميل"}
              </p>
              {mode !== "forgot" && (
                <div className="mt-5 grid grid-cols-2 rounded-lg border bg-card p-1">
                  {(["email", "phone"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMethod(m)}
                      className={
                        method === m
                          ? "rounded-md bg-primary py-1.5 text-sm font-medium text-primary-foreground"
                          : "rounded-md py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
                      }
                    >
                      {m === "email" ? "بالإيميل" : "برقم التليفون"}
                    </button>
                  ))}
                </div>
              )}
              {mode !== "forgot" && method === "phone" ? (
                <div className="mt-6">
                  <PhoneSignIn
                    onSignedIn={() => navigate({ to: (redirect as "/dashboard") ?? "/dashboard" })}
                  />
                </div>
              ) : (
                <form onSubmit={onSubmit} className="mt-6 grid gap-4">
                  {mode === "signup" && (
                    <Field label="الاسم" htmlFor="name">
                      <Input
                        id="name"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="h-10"
                      />
                    </Field>
                  )}
                  <Field label="الإيميل" htmlFor="email">
                    <Input
                      id="email"
                      type="email"
                      dir="ltr"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-10 text-start"
                    />
                  </Field>
                  {mode !== "forgot" && (
                    <Field label="الباسورد" htmlFor="password">
                      <Input
                        id="password"
                        type="password"
                        dir="ltr"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="h-10 text-start"
                      />
                    </Field>
                  )}
                  <Button type="submit" size="lg" disabled={busy} className="w-full">
                    {busy
                      ? "لحظة..."
                      : mode === "signin"
                        ? "دخول"
                        : mode === "signup"
                          ? "إنشاء الحساب"
                          : "ابعت الرابط"}
                  </Button>
                </form>
              )}
              <div className="mt-5 flex flex-col items-center gap-2 text-sm">
                {mode === "signin" && method === "email" && (
                  <>
                    <button
                      className="text-primary hover:underline"
                      onClick={() => setMode("signup")}
                    >
                      معندكش حساب؟ سجّل دلوقتي
                    </button>
                    <button
                      className="text-muted-foreground hover:underline"
                      onClick={() => setMode("forgot")}
                    >
                      نسيت الباسورد؟
                    </button>
                  </>
                )}
                {mode !== "signin" && method === "email" && (
                  <button
                    className="text-primary hover:underline"
                    onClick={() => setMode("signin")}
                  >
                    عندك حساب؟ سجّل دخول
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
