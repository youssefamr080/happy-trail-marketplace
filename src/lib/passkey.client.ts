import { supabase } from "@/integrations/supabase/client";
import {
  beginPasskeyLogin,
  beginPasskeyRegistration,
  finishPasskeyLogin,
  finishPasskeyRegistration,
} from "@/lib/passkey.functions";

function b64uToBytes(b64u: string): Uint8Array<ArrayBuffer> {
  const pad = b64u.length % 4 === 0 ? "" : "=".repeat(4 - (b64u.length % 4));
  const b64 = b64u.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const bin = atob(b64);
  const buf = new ArrayBuffer(bin.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64u(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i] ?? 0);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function isPasskeySupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined" &&
    !!navigator.credentials
  );
}

export function defaultDeviceLabel(): string {
  if (typeof navigator === "undefined") return "هذا الجهاز";
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return "iPhone (Face ID / Touch ID)";
  if (/iPad/i.test(ua)) return "iPad";
  if (/Android/i.test(ua)) return "هاتف Android (بصمة / وجه)";
  if (/Mac/i.test(ua)) return "Mac (Touch ID)";
  if (/Windows/i.test(ua)) return "Windows Hello";
  return "هذا الجهاز";
}

function friendlyPasskeyError(err: unknown): Error {
  if (err instanceof DOMException) {
    if (err.name === "NotAllowedError") {
      return new Error("تم إلغاء البصمة أو لم يتم التأكيد. افتح الرابط المنشور مباشرة من المتصفح إذا كنت داخل معاينة.");
    }
    if (err.name === "InvalidStateError") {
      return new Error("هذا الجهاز مفعّل بالفعل للدخول بالبصمة.");
    }
    if (err.name === "SecurityError") {
      return new Error("الدخول بالبصمة يعمل فقط عند فتح الرابط المنشور مباشرة من متصفح الهاتف أو الحاسوب.");
    }
  }
  return err instanceof Error ? err : new Error("تعذر إتمام عملية البصمة");
}

export async function registerPasskey(deviceName?: string) {
  if (!isPasskeySupported()) {
    throw new Error("المتصفح أو الجهاز الحالي لا يدعم الدخول بالبصمة أو الوجه");
  }
  try {
    const opts = await beginPasskeyRegistration();
    const userIdBytes = new TextEncoder().encode(opts.user.id);
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: b64uToBytes(opts.challenge),
        rp: { id: opts.rpId, name: opts.rpName },
        user: {
          id: userIdBytes,
          name: opts.user.name,
          displayName: opts.user.displayName,
        },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          residentKey: "required",
          requireResidentKey: true,
          userVerification: "required",
        },
        excludeCredentials: opts.excludeCredentialIds.map((id) => ({
          type: "public-key" as const,
          id: b64uToBytes(id),
        })),
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;

    if (!cred) throw new Error("لم يتم إنشاء مفتاح البصمة");
    const response = cred.response as AuthenticatorAttestationResponse;
    const spki = response.getPublicKey?.();
    if (!spki) {
      throw new Error("متصفحك يحتاج تحديثًا لدعم حفظ البصمة (استخدم Safari أو Chrome الحديث)");
    }
    const algorithm = response.getPublicKeyAlgorithm?.() ?? -7;
    const transports = response.getTransports?.();

    await finishPasskeyRegistration({
      data: {
        challenge: opts.challenge,
        credentialId: cred.id,
        clientDataJSON: bytesToB64u(response.clientDataJSON),
        publicKey: bytesToB64u(spki),
        algorithm,
        deviceName: deviceName?.trim() || defaultDeviceLabel(),
        ...(transports && transports.length > 0 ? { transports } : {}),
      },
    });
  } catch (err) {
    throw friendlyPasskeyError(err);
  }
}

export async function signInWithPasskey() {
  if (!isPasskeySupported()) {
    throw new Error("المتصفح أو الجهاز الحالي لا يدعم الدخول بالبصمة أو الوجه");
  }
  try {
    const opts = await beginPasskeyLogin();
    const cred = (await navigator.credentials.get({
      publicKey: {
        challenge: b64uToBytes(opts.challenge),
        rpId: opts.rpId,
        userVerification: "required",
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;

    if (!cred) throw new Error("تم إلغاء الدخول بالبصمة");
    const response = cred.response as AuthenticatorAssertionResponse;

    const { tokenHash } = await finishPasskeyLogin({
      data: {
        challenge: opts.challenge,
        credentialId: cred.id,
        clientDataJSON: bytesToB64u(response.clientDataJSON),
        authenticatorData: bytesToB64u(response.authenticatorData),
        signature: bytesToB64u(response.signature),
      },
    });

    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: "magiclink",
    });
    if (error) throw error;
  } catch (err) {
    throw friendlyPasskeyError(err);
  }
}