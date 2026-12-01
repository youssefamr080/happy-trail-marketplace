import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type AppRole = Database["public"]["Enums"]["app_role"];

/** Unwraps a list query: throws on error, never returns null. */
async function must<R extends { data: unknown; error: unknown }>(p: PromiseLike<R>): Promise<NonNullable<R["data"]>> {
  const { data, error } = await p;
  if (error) throw error;
  return (data ?? []) as NonNullable<R["data"]>;
}

/** Unwraps a single-row query: throws on error, null when missing. */
async function mustOne<R extends { data: unknown; error: unknown }>(p: PromiseLike<R>): Promise<R["data"]> {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}

export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: async () => {
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user) return { user: null, profile: null, roles: [] as AppRole[] };
    const [profile, roles] = await Promise.all([
      mustOne(supabase.from("profiles").select("*").eq("id", user.id).maybeSingle()),
      must(supabase.from("user_roles").select("role").eq("user_id", user.id)),
    ]);
    return { user, profile, roles: (roles ?? []).map((r) => r.role) };
  },
});

export const partsQuery = queryOptions({
  queryKey: ["parts"],
  queryFn: () => must(supabase.from("parts_view").select("*").order("name")),
});

export const partQuery = (id: string) =>
  queryOptions({
    queryKey: ["parts", id],
    queryFn: () => mustOne(supabase.from("parts_view").select("*").eq("id", id).maybeSingle()),
  });

export const movementsQuery = (partId: string) =>
  queryOptions({
    queryKey: ["movements", partId],
    queryFn: () =>
      must(
        supabase
          .from("stock_movements")
          .select("*")
          .eq("part_id", partId)
          .order("created_at", { ascending: false })
          .limit(200),
      ),
  });

export const purchaseOrdersQuery = queryOptions({
  queryKey: ["purchase_orders"],
  queryFn: () =>
    must(
      supabase
        .from("purchase_orders")
        .select("*, part:parts(id, name, part_number, unit, quantity, image_path)")
        .order("created_at", { ascending: false }),
    ),
});

export const employeesQuery = queryOptions({
  queryKey: ["employees"],
  queryFn: () => must(supabase.from("employees").select("*").order("full_name")),
});

export const employeeQuery = (id: string) =>
  queryOptions({
    queryKey: ["employees", id],
    queryFn: () => mustOne(supabase.from("employees").select("*").eq("id", id).maybeSingle()),
  });

export const certificatesQuery = queryOptions({
  queryKey: ["certificates"],
  queryFn: () => must(supabase.from("certificates_view").select("*").order("expiry_date")),
});

export const certTypesQuery = queryOptions({
  queryKey: ["certificate_types"],
  queryFn: () => must(supabase.from("certificate_types").select("*").order("name")),
});

export const settingsQuery = queryOptions({
  queryKey: ["settings"],
  queryFn: () => mustOne(supabase.from("app_settings").select("*").eq("id", 1).maybeSingle()),
});

export const profilesQuery = queryOptions({
  queryKey: ["profiles"],
  queryFn: () => must(supabase.from("profiles").select("*").order("created_at")),
});

export const allRolesQuery = queryOptions({
  queryKey: ["user_roles"],
  queryFn: () => must(supabase.from("user_roles").select("*")),
});

export const passkeysQuery = queryOptions({
  queryKey: ["passkey_credentials"],
  queryFn: () =>
    must(
      supabase
        .from("passkey_credentials")
        .select("id, device_name, created_at, last_used_at")
        .order("created_at", { ascending: false }),
    ),
});

export const salesInvoicesQuery = queryOptions({
  queryKey: ["sales_invoices"],
  queryFn: () => must(supabase.from("sales_invoices").select("*").order("created_at", { ascending: false })),
});

export const notesQuery = queryOptions({
  queryKey: ["notes"],
  queryFn: () => must(supabase.from("notes").select("*").order("created_at", { ascending: false })),
});

export const salesInvoiceQuery = (id: string) =>
  queryOptions({
    queryKey: ["sales_invoices", id],
    queryFn: async () => {
      const invoice = await mustOne(supabase.from("sales_invoices").select("*").eq("id", id).maybeSingle());
      const lines = await must(
        supabase.from("sale_invoice_lines").select("*").eq("invoice_id", id).order("part_name"),
      );
      return { invoice, lines };
    },
  });

export async function downloadAttachment(path: string | null | undefined): Promise<Blob | null> {
  if (!path) return null;
  const { data, error } = await supabase.storage.from("attachments").download(path);
  if (error || !data) return null;
  return data;
}

export async function uploadAttachment(folder: "parts" | "certificates", file: File) {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "bin";
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("attachments").upload(path, file, { upsert: false });
  if (error) throw error;
  return path;
}
