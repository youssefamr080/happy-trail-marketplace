import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function requestOriginAndRpId() {
  const { getRequest } = await import("@tanstack/react-start/server");
  const req = getRequest();
  const origin = req.headers.get("origin") ?? new URL(req.url).origin;
  const rpId = new URL(origin).hostname;
  return { origin, rpId };
}

export const beginPasskeyRegistration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ supabaseAdmin }, { randomChallenge }, { rpId }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
      import("@/lib/webauthn.server"),
      requestOriginAndRpId(),
    ]);

    const challenge = randomChallenge(32);
    const { error: chErr } = await supabaseAdmin.from("passkey_challenges").insert({
      challenge,
      user_id: context.userId,
      flow: "register",
    });
    if (chErr) throw new Error("تعذر بدء تفعيل البصمة، حاول مرة أخرى");

    const [{ data: existing }, { data: profile }] = await Promise.all([
      supabaseAdmin
        .from("passkey_credentials")
        .select("credential_id")
        .eq("user_id", context.userId),
      supabaseAdmin
        .from("profiles")
        .select("full_name, email")
        .eq("id", context.userId)
        .maybeSingle(),
    ]);

    return {
      challenge,
      rpId,
      rpName: "E-store",
      user: {
        id: context.userId,
        name: profile?.email ?? context.userId,
        displayName: profile?.full_name ?? profile?.email ?? "مستخدم E-store",
      },
      excludeCredentialIds: (existing ?? []).map((r) => r.credential_id),
    };
  });

const finishRegSchema = z.object({
  challenge: z.string().min(16).max(200),
  credentialId: z.string().min(8).max(512),
  clientDataJSON: z.string().min(16).max(4096),
  publicKey: z.string().min(32).max(4096),
  algorithm: z.number().int(),
  deviceName: z.string().trim().min(1).max(80).optional(),
  transports: z.array(z.string().max(32)).max(6).optional(),
});

export const finishPasskeyRegistration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => finishRegSchema.parse(input))
  .handler(async ({ data, context }) => {
    const [{ supabaseAdmin }, webauthn, { origin }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
      import("@/lib/webauthn.server"),
      requestOriginAndRpId(),
    ]);

    const { data: chRow } = await supabaseAdmin
      .from("passkey_challenges")
      .select("id, expires_at")
      .eq("challenge", data.challenge)
      .eq("user_id", context.userId)
      .eq("flow", "register")
      .maybeSingle();

    if (!chRow || new Date(chRow.expires_at).getTime() < Date.now()) {
      throw new Error("انتهت مهلة التفعيل، أعد المحاولة");
    }
    await supabaseAdmin.from("passkey_challenges").delete().eq("id", chRow.id);

    const clientDataBytes = webauthn.base64urlToBytes(data.clientDataJSON);
    webauthn.verifyClientData(clientDataBytes, "webauthn.create", data.challenge, origin);

    if (data.algorithm !== -7 && data.algorithm !== -257) {
      throw new Error("نوع مفتاح الجهاز غير مدعوم");
    }
    // Validate that the supplied publicKey is valid SPKI before persisting.
    const spkiBytes = webauthn.base64urlToBytes(data.publicKey);
    const spkiBuf = spkiBytes.buffer.slice(
      spkiBytes.byteOffset,
      spkiBytes.byteOffset + spkiBytes.byteLength,
    ) as ArrayBuffer;
    await crypto.subtle.importKey(
      "spki",
      spkiBuf,
      data.algorithm === -7
        ? { name: "ECDSA", namedCurve: "P-256" }
        : { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );

    const { error: insErr } = await supabaseAdmin.from("passkey_credentials").insert({
      user_id: context.userId,
      credential_id: data.credentialId,
      public_key: data.publicKey,
      algorithm: data.algorithm,
      device_name: data.deviceName || "هذا الجهاز",
      ...(data.transports ? { transports: data.transports } : {}),
    });
    if (insErr) {
      if (/duplicate/i.test(insErr.message)) {
        throw new Error("هذا الجهاز مفعّل بالفعل");
      }
      throw new Error("تعذر حفظ مفتاح البصمة");
    }
    return { ok: true };
  });

export const beginPasskeyLogin = createServerFn({ method: "POST" }).handler(async () => {
  const [{ supabaseAdmin }, { randomChallenge }, { rpId }] = await Promise.all([
    import("@/integrations/supabase/client.server"),
    import("@/lib/webauthn.server"),
    requestOriginAndRpId(),
  ]);

  // Best-effort cleanup of expired challenges.
  await supabaseAdmin
    .from("passkey_challenges")
    .delete()
    .lt("expires_at", new Date().toISOString());

  const challenge = randomChallenge(32);
  const { error } = await supabaseAdmin.from("passkey_challenges").insert({
    challenge,
    flow: "login",
  });
  if (error) throw new Error("تعذر بدء الدخول بالبصمة");

  return { challenge, rpId };
});

const finishLoginSchema = z.object({
  challenge: z.string().min(16).max(200),
  credentialId: z.string().min(8).max(512),
  clientDataJSON: z.string().min(16).max(4096),
  authenticatorData: z.string().min(16).max(4096),
  signature: z.string().min(16).max(2048),
});

export const finishPasskeyLogin = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => finishLoginSchema.parse(input))
  .handler(async ({ data }) => {
    const [{ supabaseAdmin }, webauthn, { origin, rpId }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
      import("@/lib/webauthn.server"),
      requestOriginAndRpId(),
    ]);

    const { data: chRow } = await supabaseAdmin
      .from("passkey_challenges")
      .select("id, expires_at")
      .eq("challenge", data.challenge)
      .eq("flow", "login")
      .maybeSingle();

    if (!chRow || new Date(chRow.expires_at).getTime() < Date.now()) {
      throw new Error("انتهت مهلة التحقق، أعد المحاولة");
    }
    await supabaseAdmin.from("passkey_challenges").delete().eq("id", chRow.id);

    const { data: cred } = await supabaseAdmin
      .from("passkey_credentials")
      .select("id, user_id, public_key, algorithm, counter")
      .eq("credential_id", data.credentialId)
      .maybeSingle();

    if (!cred) {
      throw new Error("هذا الجهاز غير مسجّل للدخول بالبصمة");
    }

    const { newCounter } = await webauthn.verifyAssertion({
      clientDataJSON: data.clientDataJSON,
      authenticatorData: data.authenticatorData,
      signature: data.signature,
      publicKeySpki: cred.public_key,
      algorithm: cred.algorithm,
      expectedChallenge: data.challenge,
      expectedOrigin: origin,
      expectedRpId: rpId,
      storedCounter: Number(cred.counter ?? 0),
    });

    await supabaseAdmin
      .from("passkey_credentials")
      .update({ counter: newCounter, last_used_at: new Date().toISOString() })
      .eq("id", cred.id);

    const { data: userRes, error: userErr } = await supabaseAdmin.auth.admin.getUserById(cred.user_id);
    const email = userRes.user?.email;
    if (userErr || !email) {
      throw new Error("تعذر العثور على الحساب المرتبط بهذا الجهاز");
    }

    const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email,
    });
    const tokenHash = linkData.properties?.hashed_token;
    if (linkErr || !tokenHash) {
      throw new Error("تعذر إنشاء جلسة الدخول، حاول مرة أخرى");
    }

    return { tokenHash, email };
  });