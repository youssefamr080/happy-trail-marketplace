const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function bytesToBase64url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64urlToBytes(b64u: string): Uint8Array {
  const pad = b64u.length % 4 === 0 ? "" : "=".repeat(4 - (b64u.length % 4));
  const b64 = b64u.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export function randomChallenge(byteLen = 32): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return bytesToBase64url(bytes);
}

function toArrayBuffer(u8: Uint8Array): ArrayBuffer {
  return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
}

export async function sha256(data: Uint8Array): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", toArrayBuffer(data));
  return new Uint8Array(digest);
}

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

export function parseAuthenticatorData(authData: Uint8Array) {
  if (authData.length < 37) {
    throw new Error("بيانات التحقق غير مكتملة");
  }
  const rpIdHash = authData.slice(0, 32);
  const flags = authData[32] ?? 0;
  const view = new DataView(authData.buffer, authData.byteOffset + 33, 4);
  const signCount = view.getUint32(0, false);
  return {
    rpIdHash,
    flags,
    userPresent: (flags & 0x01) !== 0,
    userVerified: (flags & 0x04) !== 0,
    signCount,
  };
}

/** Converts an ASN.1 DER ECDSA signature (WebAuthn format) to IEEE P1363 (Web Crypto format). */
export function derToP1363(der: Uint8Array, partLen = 32): Uint8Array {
  if (der.length < 8 || der[0] !== 0x30) {
    throw new Error("صيغة التوقيع غير صالحة");
  }
  let offset = 2;
  if ((der[1] ?? 0) & 0x80) {
    const lenBytes = (der[1] ?? 0) & 0x7f;
    offset = 2 + lenBytes;
  }
  if (der[offset] !== 0x02) throw new Error("صيغة التوقيع غير صالحة");
  const rLen = der[offset + 1] ?? 0;
  const rStart = offset + 2;
  const rRaw = der.slice(rStart, rStart + rLen);
  offset = rStart + rLen;
  if (der[offset] !== 0x02) throw new Error("صيغة التوقيع غير صالحة");
  const sLen = der[offset + 1] ?? 0;
  const sStart = offset + 2;
  const sRaw = der.slice(sStart, sStart + sLen);

  const out = new Uint8Array(partLen * 2);
  const fit = (raw: Uint8Array, destOffset: number) => {
    let start = 0;
    while (start < raw.length && raw[start] === 0 && raw.length - start > partLen) {
      start++;
    }
    const trimmed = raw.slice(start);
    if (trimmed.length > partLen) throw new Error("طول التوقيع غير صالح");
    out.set(trimmed, destOffset + (partLen - trimmed.length));
  };
  fit(rRaw, 0);
  fit(sRaw, partLen);
  return out;
}

export function verifyClientData(
  clientDataBytes: Uint8Array,
  expectedType: "webauthn.create" | "webauthn.get",
  expectedChallenge: string,
  expectedOrigin: string,
) {
  let parsed: { type?: unknown; challenge?: unknown; origin?: unknown; crossOrigin?: unknown };
  try {
    parsed = JSON.parse(textDecoder.decode(clientDataBytes)) as {
      type?: unknown;
      challenge?: unknown;
      origin?: unknown;
      crossOrigin?: unknown;
    };
  } catch {
    throw new Error("بيانات المتصفح غير صالحة");
  }
  if (!parsed || typeof parsed !== "object") throw new Error("بيانات المتصفح غير صالحة");
  if (parsed.crossOrigin !== undefined && parsed.crossOrigin !== false) {
    throw new Error("افتح البرنامج مباشرة لتأكيد الهوية بأمان");
  }
  if (parsed.type !== expectedType) throw new Error("نوع عملية التحقق غير متطابق");
  if (parsed.challenge !== expectedChallenge) throw new Error("رمز التحقق غير متطابق أو منتهي");
  if (parsed.origin !== expectedOrigin) throw new Error("مصدر الطلب غير متطابق");
}

export async function verifyAssertion(params: {
  clientDataJSON: string;
  authenticatorData: string;
  signature: string;
  publicKeySpki: string;
  algorithm: number;
  expectedChallenge: string;
  expectedOrigin: string;
  expectedRpId: string;
  storedCounter: number;
}) {
  const clientDataBytes = base64urlToBytes(params.clientDataJSON);
  verifyClientData(clientDataBytes, "webauthn.get", params.expectedChallenge, params.expectedOrigin);

  const authDataBytes = base64urlToBytes(params.authenticatorData);
  const authData = parseAuthenticatorData(authDataBytes);

  const expectedRpHash = await sha256(textEncoder.encode(params.expectedRpId));
  if (!bytesEqual(authData.rpIdHash, expectedRpHash)) {
    throw new Error("نطاق الموقع غير متطابق");
  }
  if (!authData.userPresent || !authData.userVerified) {
    throw new Error("يجب تأكيد الهوية بالبصمة أو الوجه");
  }
  if (
    (params.storedCounter > 0 || authData.signCount > 0) &&
    authData.signCount <= params.storedCounter
  ) {
    throw new Error("تم رفض محاولة دخول مكررة");
  }

  const clientDataHash = await sha256(clientDataBytes);
  const signedData = new Uint8Array(authDataBytes.length + clientDataHash.length);
  signedData.set(authDataBytes, 0);
  signedData.set(clientDataHash, authDataBytes.length);

  const spkiBytes = base64urlToBytes(params.publicKeySpki);
  const sigBytes = base64urlToBytes(params.signature);

  let valid = false;
  if (params.algorithm === -7) {
    const key = await crypto.subtle.importKey(
      "spki",
      toArrayBuffer(spkiBytes),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const p1363 = derToP1363(sigBytes, 32);
    valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      toArrayBuffer(p1363),
      toArrayBuffer(signedData),
    );
  } else if (params.algorithm === -257) {
    const key = await crypto.subtle.importKey(
      "spki",
      toArrayBuffer(spkiBytes),
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      toArrayBuffer(sigBytes),
      toArrayBuffer(signedData),
    );
  } else {
    throw new Error("خوارزمية مفتاح الجهاز غير مدعومة");
  }

  if (!valid) {
    throw new Error("فشل التحقق من توقيع البصمة أو الوجه");
  }
  return { newCounter: authData.signCount };
}