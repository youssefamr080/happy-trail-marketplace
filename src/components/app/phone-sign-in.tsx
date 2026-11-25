import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/app/ui-bits";
import { normalizePhone } from "@/lib/phone";
import { errorMessage } from "@/lib/format";

function friendly(msg: string) {
  if (/phone.*(disabled|not enabled)|unsupported phone provider|sms provider/i.test(msg))
    return "الدخول برقم التليفون لسه مش متفعّل. لازم المدير يفعّله ويربط حساب الرسائل الأول.";
  if (/expired|invalid/i.test(msg) && /otp|token/i.test(msg)) return "الكود غلط أو انتهت صلاحيته، اطلب كود جديد";
  if (/rate limit|too many|security purposes/i.test(msg)) return "استنى شوية قبل ما تطلب كود تاني";
  return msg;
}

/** Phone number → SMS code → signed in. New numbers create an account (viewer by default). */
export function PhoneSignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    const normalized = normalizePhone(phoneInput);
    if (!normalized) {
      toast.error("اكتب رقم تليفون صحيح، مثلاً 01001234567");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({
      phone: normalized,
      options: fullName.trim() ? { data: { full_name: fullName.trim() } } : {},
    });
    setBusy(false);
    if (error) {
      toast.error(friendly(errorMessage(error)));
      return;
    }
    setPhone(normalized);
    setStep("code");
    toast.success("بعتنا كود على رقمك");
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ phone, token: code.trim(), type: "sms" });
    setBusy(false);
    if (error) {
      toast.error(friendly(errorMessage(error)));
      return;
    }
    onSignedIn();
  }

  if (step === "code") {
    return (
      <form onSubmit={verify} className="grid gap-4">
        <p className="text-sm text-muted-foreground">
          اكتب الكود اللي وصلك في رسالة على <span className="font-mono text-foreground" dir="ltr">{phone}</span>
        </p>
        <Field label="كود التأكيد" htmlFor="otp">
          <Input
            id="otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            dir="ltr"
            required
            minLength={4}
            maxLength={8}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            className="h-12 text-center font-mono text-xl tracking-[0.5em]"
          />
        </Field>
        <Button type="submit" size="lg" disabled={busy}>{busy ? "لحظة..." : "تأكيد ودخول"}</Button>
        <div className="flex justify-between text-sm">
          <button type="button" className="text-muted-foreground hover:underline" onClick={() => { setStep("phone"); setCode(""); }}>
            غيّر الرقم
          </button>
          <button type="button" className="text-primary hover:underline" disabled={busy} onClick={() => sendCode()}>
            ابعت الكود تاني
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={sendCode} className="grid gap-4">
      <Field label="رقم التليفون" htmlFor="phone">
        <Input
          id="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          required
          placeholder="01001234567"
          value={phoneInput}
          onChange={(e) => setPhoneInput(e.target.value)}
          className="h-10 text-start"
        />
      </Field>
      <Field label="الاسم (لأول مرة بس)" htmlFor="pname">
        <Input id="pname" value={fullName} onChange={(e) => setFullName(e.target.value)} className="h-10" />
      </Field>
      <Button type="submit" size="lg" disabled={busy}>{busy ? "لحظة..." : "ابعت كود التأكيد"}</Button>
    </form>
  );
}
