import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/** DELETE ... RETURNING claims a live challenge exactly once, even under concurrent requests. */
export async function consumePasskeyChallenge(
  client: SupabaseClient<Database>,
  challenge: string,
  flow: "login" | "register",
  userId?: string,
) {
  let query = client.from("passkey_challenges").delete()
    .eq("challenge", challenge).eq("flow", flow)
    .gt("expires_at", new Date().toISOString());
  query = userId ? query.eq("user_id", userId) : query.is("user_id", null);
  const { data, error } = await query.select("id").maybeSingle();
  if (error || !data) throw new Error("انتهت مهلة التحقق أو استُخدم الرمز، أعد المحاولة");
}