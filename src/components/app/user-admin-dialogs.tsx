import { useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, NativeSelect } from "@/components/app/ui-bits";
import { createAppUser, setUserPassword } from "@/lib/admin-users.functions";
import { errorMessage, ROLE_LABEL } from "@/lib/format";

function cleanError(e: unknown) {
  const msg = errorMessage(e);
  try {
    const parsed = JSON.parse(msg) as Array<{ message?: string }>;
    if (Array.isArray(parsed) && parsed[0]?.message) return parsed[0].message;
  } catch {
    /* not a validation error list */
  }
  return msg;
}

export function AddUserDialog({ trigger }: { trigger: ReactNode }) {
  const qc = useQueryClient();
  const create = useServerFn(createAppUser);
  const init = {
    full_name: "",
    email: "",
    phone: "",
    password: "",
    role: "viewer" as "admin" | "storekeeper" | "viewer",
  };
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(init);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!f.email && !f.phone) {
      toast.error("اكتب إيميل أو رقم تليفون");
      return;
    }
    setBusy(true);
    try {
      await create({ data: f });
      toast.success("تمت إضافة المستخدم");
      setOpen(false);
      setF(init);
      qc.invalidateQueries({ queryKey: ["profiles"] });
      qc.invalidateQueries({ queryKey: ["user_roles"] });
    } catch (err) {
      toast.error(cleanError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>إضافة مستخدم</DialogTitle>
          <DialogDescription>
            الحساب بيبقى جاهز على طول من غير تأكيد. ادّي المستخدم بيانات الدخول.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4">
          <Field label="الاسم" htmlFor="un">
            <Input
              id="un"
              required
              value={f.full_name}
              onChange={(e) => setF({ ...f, full_name: e.target.value })}
              className="h-10"
            />
          </Field>
          <Field label="الإيميل" htmlFor="ue">
            <Input
              id="ue"
              type="email"
              dir="ltr"
              value={f.email}
              onChange={(e) => setF({ ...f, email: e.target.value })}
              className="h-10 text-start"
            />
          </Field>
          <Field label="الباسورد" htmlFor="up" hint="مطلوب لو هيدخل بالإيميل، 6 حروف على الأقل">
            <Input
              id="up"
              type="text"
              dir="ltr"
              minLength={6}
              required={!!f.email}
              value={f.password}
              onChange={(e) => setF({ ...f, password: e.target.value })}
              className="h-10 text-start"
            />
          </Field>
          <Field label="رقم التليفون (اختياري)" htmlFor="uph" hint="عشان يقدر يدخل بكود SMS">
            <Input
              id="uph"
              type="tel"
              dir="ltr"
              placeholder="01001234567"
              value={f.phone}
              onChange={(e) => setF({ ...f, phone: e.target.value })}
              className="h-10 text-start"
            />
          </Field>
          <Field label="الصلاحية" htmlFor="ur">
            <NativeSelect
              id="ur"
              value={f.role}
              onChange={(e) => setF({ ...f, role: e.target.value as typeof f.role })}
            >
              {(["admin", "storekeeper", "viewer"] as const).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "جاري الإضافة..." : "إضافة"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SetPasswordDialog({
  userId,
  name,
  trigger,
}: {
  userId: string;
  name: string;
  trigger: ReactNode;
}) {
  const setPw = useServerFn(setUserPassword);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await setPw({ data: { userId, password } });
      toast.success("تم تغيير الباسورد");
      setOpen(false);
      setPassword("");
    } catch (err) {
      toast.error(cleanError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>باسورد جديد لـ {name}</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4">
          <Field label="الباسورد الجديد" htmlFor="npw">
            <Input
              id="npw"
              type="text"
              dir="ltr"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10 text-start"
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "جاري الحفظ..." : "حفظ"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
