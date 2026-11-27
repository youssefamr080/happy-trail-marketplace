import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizePhone } from "@/lib/phone";

const roleSchema = z.enum(["admin", "storekeeper", "viewer"]);

/** Throws unless the signed-in caller holds the admin role (checked as the caller, not with admin keys). */
async function assertAdmin(context: { supabase: SupabaseClient<Database>; userId: string }) {
  const { data, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (error || !data) throw new Error("الصلاحية دي للمدير بس");
}

async function getOwnerUserId(supabaseAdmin: SupabaseClient<Database>): Promise<string | null> {
  const { data } = await supabaseAdmin.from("app_settings").select("owner_user_id").eq("id", 1).maybeSingle();
  return data?.owner_user_id ?? null;
}

export const createAppUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        full_name: z.string().trim().min(1).max(100),
        email: z.string().trim().email().max(255).optional().or(z.literal("")),
        phone: z.string().trim().max(30).optional().or(z.literal("")),
        password: z.string().min(6).max(72).optional().or(z.literal("")),
        role: roleSchema,
      })
      .refine((v) => !!v.email || !!v.phone, { message: "لازم إيميل أو رقم تليفون" })
      .refine((v) => !v.email || !!v.password, { message: "لازم باسورد للدخول بالإيميل" })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const phone = data.phone ? normalizePhone(data.phone) : null;
    if (data.phone && !phone) throw new Error("رقم التليفون مش صحيح");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      ...(data.email ? { email: data.email, email_confirm: true } : {}),
      ...(phone ? { phone: phone.replace(/^\+/, ""), phone_confirm: true } : {}),
      ...(data.password ? { password: data.password } : {}),
      user_metadata: { full_name: data.full_name },
    });
    if (error || !created.user) {
      const msg = error?.message ?? "";
      if (/already/i.test(msg)) throw new Error("الإيميل أو الرقم ده متسجل لمستخدم تاني");
      throw new Error(msg || "ماقدرناش نضيف المستخدم");
    }
    const userId = created.user.id;
    try {
      // The signup trigger gives a default role; replace it with the chosen one.
      const { error: delRoleErr } = await supabaseAdmin.from("user_roles").delete().eq("user_id", userId);
      if (delRoleErr) throw new Error(delRoleErr.message);
      const { error: roleErr } = await supabaseAdmin.from("user_roles").insert({ user_id: userId, role: data.role });
      if (roleErr) throw new Error(roleErr.message);
      const { error: profErr } = await supabaseAdmin
        .from("profiles")
        .update({ full_name: data.full_name, phone })
        .eq("id", userId);
      if (profErr) throw new Error(profErr.message);
      return { id: userId };
    } catch (setupErr) {
      // Roll back the auth user so a failed setup never leaves an orphan or incomplete account.
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw setupErr;
    }
  });

export const deleteAppUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ userId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (data.userId === context.userId) throw new Error("مينفعش تمسح حسابك انت");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ownerId = await getOwnerUserId(supabaseAdmin);
    if (ownerId && data.userId === ownerId) {
      throw new Error("حساب مالك النظام محمي ولا يمكن حذفه");
    }
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setUserPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ userId: z.string().uuid(), password: z.string().min(6).max(72) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ownerId = await getOwnerUserId(supabaseAdmin);
    if (ownerId && data.userId === ownerId && context.userId !== ownerId) {
      throw new Error("لا يمكن لأي مستخدم آخر تغيير كلمة مرور مالك النظام");
    }
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, { password: data.password });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
