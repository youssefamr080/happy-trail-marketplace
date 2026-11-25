import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { KeyRound, Plus, Trash2, UserPlus } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { AddUserDialog, SetPasswordDialog } from "@/components/app/user-admin-dialogs";
import { deleteAppUser } from "@/lib/admin-users.functions";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Field, NativeSelect, PageHeader, Panel } from "@/components/app/ui-bits";
import {
  allRolesQuery,
  certTypesQuery,
  profilesQuery,
  settingsQuery,
  type AppRole,
} from "@/lib/queries";
import { errorMessage, ROLE_LABEL } from "@/lib/format";
import { useCurrentUser } from "@/hooks/use-current-user";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "الإعدادات — E-store" },
      { name: "description", content: "إعدادات التنبيهات وأنواع الشهادات وصلاحيات المستخدمين." },
      { property: "og:title", content: "الإعدادات — E-store" },
      {
        property: "og:description",
        content: "إعدادات التنبيهات وأنواع الشهادات وصلاحيات المستخدمين.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context: { queryClient } }) =>
    Promise.all([
      queryClient.ensureQueryData(settingsQuery),
      queryClient.ensureQueryData(certTypesQuery),
    ]),
  component: SettingsPage,
});

function SettingsPage() {
  const { isAdmin } = useCurrentUser();
  return (
    <div className="grid gap-6">
      <PageHeader
        title="الإعدادات"
        subtitle={isAdmin ? undefined : "الإعدادات دي يقدر يعدّلها المدير بس"}
      />
      <AlertSettings isAdmin={isAdmin} />
      <CertTypes isAdmin={isAdmin} />
      {isAdmin && <UsersRoles />}
    </div>
  );
}

function AlertSettings({ isAdmin }: { isAdmin: boolean }) {
  const qc = useQueryClient();
  const { data: settings } = useSuspenseQuery(settingsQuery);
  const [days, setDays] = useState(String(settings?.cert_warning_days ?? 60));
  const [email, setEmail] = useState(settings?.admin_email ?? "");
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase
      .from("app_settings")
      .update({ cert_warning_days: Number(days), admin_email: email || null })
      .eq("id", 1);
    setBusy(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success("تم حفظ الإعدادات");
    qc.invalidateQueries();
  }

  return (
    <Panel className="p-5">
      <h2 className="text-lg font-bold">التنبيهات</h2>
      <form onSubmit={save} className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field
          label="التنبيه المبكر للشهادات (بالأيام)"
          htmlFor="wd"
          hint="الشهادة هتبقى 'قربت تنتهي' لو فاضل لها العدد ده من الأيام أو أقل"
        >
          <Input
            id="wd"
            type="number"
            min={1}
            max={365}
            required
            disabled={!isAdmin}
            value={days}
            onChange={(e) => setDays(e.target.value)}
            className="h-10"
          />
        </Field>
        <Field
          label="إيميل المسؤول"
          htmlFor="ae"
          hint="هيوصله ملخص التنبيهات اليومي (المرحلة الجاية)"
        >
          <Input
            id="ae"
            type="email"
            dir="ltr"
            disabled={!isAdmin}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-10 text-start"
          />
        </Field>
        {isAdmin && (
          <div className="sm:col-span-2">
            <Button type="submit" disabled={busy}>
              {busy ? "جاري الحفظ..." : "حفظ"}
            </Button>
          </div>
        )}
      </form>
    </Panel>
  );
}

function CertTypes({ isAdmin }: { isAdmin: boolean }) {
  const qc = useQueryClient();
  const { data: types } = useSuspenseQuery(certTypesQuery);
  const [name, setName] = useState("");

  async function add(e: FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("certificate_types").insert({ name: name.trim() });
    if (error) {
      toast.error(
        errorMessage(error).includes("duplicate") ? "النوع ده موجود بالفعل" : errorMessage(error),
      );
      return;
    }
    setName("");
    qc.invalidateQueries({ queryKey: ["certificate_types"] });
  }

  async function remove(id: string) {
    const { error } = await supabase.from("certificate_types").delete().eq("id", id);
    if (error) {
      toast.error(
        errorMessage(error).includes("foreign key")
          ? "مينفعش تمسح نوع عليه شهادات مسجلة"
          : errorMessage(error),
      );
      return;
    }
    qc.invalidateQueries({ queryKey: ["certificate_types"] });
  }

  return (
    <Panel className="p-5">
      <h2 className="text-lg font-bold">أنواع الشهادات</h2>
      <div className="mt-4 flex flex-wrap gap-2">
        {types.map((t) => (
          <span
            key={t.id}
            className="inline-flex items-center gap-1 rounded-full border bg-muted/60 py-1 pe-1 ps-3 text-sm"
          >
            {t.name}
            {isAdmin && (
              <button
                onClick={() => remove(t.id)}
                aria-label={`مسح ${t.name}`}
                className="grid size-6 place-items-center rounded-full text-muted-foreground hover:bg-danger-soft hover:text-destructive"
              >
                <Trash2 className="size-3.5" />
              </button>
            )}
          </span>
        ))}
      </div>
      {isAdmin && (
        <form onSubmit={add} className="mt-4 flex gap-2">
          <Input
            placeholder="نوع جديد، مثلاً: تشغيل أوناش"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-10 max-w-xs"
          />
          <Button type="submit" variant="secondary">
            <Plus /> إضافة
          </Button>
        </form>
      )}
    </Panel>
  );
}

function UsersRoles() {
  const qc = useQueryClient();
  const { user } = useCurrentUser();
  const { data: profiles = [] } = useQuery(profilesQuery);
  const { data: roles = [] } = useQuery(allRolesQuery);
  const [pending, setPending] = useState<string | null>(null);
  const deleteUser = useServerFn(deleteAppUser);

  async function changeRole(userId: string, role: AppRole) {
    setPending(userId);
    const { error: delErr } = await supabase.from("user_roles").delete().eq("user_id", userId);
    const { error } = delErr
      ? { error: delErr }
      : await supabase.from("user_roles").insert({ user_id: userId, role });
    setPending(null);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success("تم تغيير الصلاحية");
    qc.invalidateQueries({ queryKey: ["user_roles"] });
  }

  async function removeUser(userId: string, name: string) {
    if (!confirm(`متأكد إنك عايز تمسح حساب ${name}؟ مش هيقدر يدخل تاني.`)) return;
    setPending(userId);
    try {
      await deleteUser({ data: { userId } });
      toast.success("تم مسح المستخدم");
      qc.invalidateQueries({ queryKey: ["profiles"] });
      qc.invalidateQueries({ queryKey: ["user_roles"] });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setPending(null);
    }
  }

  return (
    <Panel className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">المستخدمين والصلاحيات</h2>
        <AddUserDialog
          trigger={
            <Button size="sm">
              <UserPlus /> إضافة مستخدم
            </Button>
          }
        />
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        المدير: كل حاجة، ويضيف ويمسح مستخدمين · أمين المخزن: قطع الغيار والحركات والطلبات · المشاهد:
        قراءة فقط
      </p>
      <div className="mt-4 divide-y rounded-lg border">
        {profiles.map((p) => {
          const role = roles.find((r) => r.user_id === p.id)?.role ?? "viewer";
          const self = p.id === user?.id;
          return (
            <div
              key={p.id}
              className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {p.full_name} {self && <Badge variant="muted">أنت</Badge>}
                </p>
                <p className="truncate text-xs text-muted-foreground" dir="ltr">
                  {[p.email, p.phone].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <NativeSelect
                  value={role}
                  disabled={self || pending === p.id}
                  onChange={(e) => changeRole(p.id, e.target.value as AppRole)}
                  className="sm:w-40"
                  aria-label={`صلاحية ${p.full_name}`}
                >
                  {(["admin", "storekeeper", "viewer"] as const).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </NativeSelect>
                <SetPasswordDialog
                  userId={p.id}
                  name={p.full_name ?? ""}
                  trigger={
                    <Button size="icon" variant="ghost" aria-label={`تغيير باسورد ${p.full_name}`}>
                      <KeyRound />
                    </Button>
                  }
                />
                {!self && (
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`مسح ${p.full_name}`}
                    disabled={pending === p.id}
                    onClick={() => removeUser(p.id, p.full_name ?? "")}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
