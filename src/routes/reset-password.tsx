import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/app/ui-bits";
import { errorMessage } from "@/lib/format";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "تغيير الباسورد — E-store" },
      { name: "description", content: "اختار باسورد جديد لحسابك في E-store." },
      { property: "og:title", content: "تغيير الباسورد — E-store" },
      { property: "og:description", content: "اختار باسورد جديد لحسابك في E-store." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [isRecovery, setIsRecovery] = useState(false);

  useEffect(() => {
    if (window.location.hash.includes("type=recovery")) setIsRecovery(true);
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setIsRecovery(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success("تم تغيير الباسورد");
    navigate({ to: "/dashboard" });
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-5">
      <div className="w-full max-w-sm rounded-xl border bg-card p-6 shadow-card">
        <h1 className="text-xl font-bold">باسورد جديد</h1>
        {!isRecovery && (
          <p className="mt-2 text-sm text-muted-foreground">افتح الصفحة دي من الرابط اللي وصلك على الإيميل.</p>
        )}
        <form onSubmit={onSubmit} className="mt-5 grid gap-4">
          <Field label="الباسورد الجديد" htmlFor="np">
            <Input id="np" type="password" dir="ltr" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} className="h-10 text-start" />
          </Field>
          <Button type="submit" disabled={busy}>{busy ? "لحظة..." : "حفظ"}</Button>
        </form>
      </div>
    </div>
  );
}
