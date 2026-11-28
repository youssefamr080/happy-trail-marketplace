import { describe, expect, it } from "vitest";
import {
  bytesToBase64url,
  derToP1363,
  sha256,
  verifyAssertion,
  verifyClientData,
} from "@/lib/webauthn.server";

/** Encodes a raw IEEE P1363 ECDSA P-256 signature (r || s) into ASN.1 DER as browsers return. */
function p1363ToDer(sig: Uint8Array): Uint8Array {
  const encodeInt = (raw: Uint8Array) => {
    let start = 0;
    while (start < raw.length - 1 && raw[start] === 0) start++;
    const trimmed = raw.slice(start);
    const needsPad = (trimmed[0] ?? 0) >= 0x80;
    const out = new Uint8Array(2 + trimmed.length + (needsPad ? 1 : 0));
    out[0] = 0x02;
    out[1] = trimmed.length + (needsPad ? 1 : 0);
    if (needsPad) {
      out[2] = 0x00;
      out.set(trimmed, 3);
    } else {
      out.set(trimmed, 2);
    }
    return out;
  };
  const r = encodeInt(sig.slice(0, 32));
  const s = encodeInt(sig.slice(32, 64));
  const seq = new Uint8Array(2 + r.length + s.length);
  seq[0] = 0x30;
  seq[1] = r.length + s.length;
  seq.set(r, 2);
  seq.set(s, 2 + r.length);
  return seq;
}

async function makeSignedAssertion(opts?: {
  challenge?: string;
  origin?: string;
  rpId?: string;
  flags?: number;
  counter?: number;
}) {
  const challenge = opts?.challenge ?? "test-challenge-1234567890";
  const origin = opts?.origin ?? "https://happy-trail-marketplace.lovable.app";
  const rpId = opts?.rpId ?? "happy-trail-marketplace.lovable.app";
  const flags = opts?.flags ?? 0x05; // UP + UV
  const counter = opts?.counter ?? 1;

  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const spki = new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey));

  const clientDataBytes = new TextEncoder().encode(
    JSON.stringify({ type: "webauthn.get", challenge, origin }),
  );
  const rpHash = await sha256(new TextEncoder().encode(rpId));
  const authData = new Uint8Array(37);
  authData.set(rpHash, 0);
  authData[32] = flags;
  new DataView(authData.buffer).setUint32(33, counter, false);

  const clientHash = await sha256(clientDataBytes);
  const signed = new Uint8Array(authData.length + clientHash.length);
  signed.set(authData, 0);
  signed.set(clientHash, authData.length);

  const rawSig = new Uint8Array(
    await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, signed),
  );
  const derSig = p1363ToDer(rawSig);

  return {
    clientDataJSON: bytesToBase64url(clientDataBytes),
    authenticatorData: bytesToBase64url(authData),
    signature: bytesToBase64url(derSig),
    publicKeySpki: bytesToBase64url(spki),
    algorithm: -7,
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRpId: rpId,
    storedCounter: 0,
  };
}

describe("webauthn assertion verification", () => {
  it("rejects cross-origin biometric requests", () => {
    const data = new TextEncoder().encode(JSON.stringify({
      type: "webauthn.get", challenge: "challenge", origin: "https://example.com", crossOrigin: true,
    }));
    expect(() => verifyClientData(data, "webauthn.get", "challenge", "https://example.com")).toThrow(/مباشرة/);
  });

  it("rejects null browser data with a safe validation error", () => {
    expect(() => verifyClientData(new TextEncoder().encode("null"), "webauthn.get", "challenge", "https://example.com"))
      .toThrow(/غير صالحة/);
  });
  it("round-trips DER to P1363 and verifies a valid biometric assertion", async () => {
    const a = await makeSignedAssertion({ counter: 3 });
    const res = await verifyAssertion(a);
    expect(res.newCounter).toBe(3);
  });

  it("rejects assertions without user verification (biometric/PIN)", async () => {
    const a = await makeSignedAssertion({ flags: 0x01 }); // UP only, no UV
    await expect(verifyAssertion(a)).rejects.toThrow(/بالبصمة أو الوجه/);
  });

  it("rejects mismatched challenge or origin", async () => {
    const a = await makeSignedAssertion();
    await expect(
      verifyAssertion({ ...a, expectedChallenge: "other-challenge" }),
    ).rejects.toThrow(/رمز التحقق/);
    await expect(
      verifyAssertion({ ...a, expectedOrigin: "https://evil.example.com" }),
    ).rejects.toThrow(/مصدر الطلب/);
  });

  it("rejects counter replay when counter does not advance", async () => {
    const a = await makeSignedAssertion({ counter: 5 });
    await expect(verifyAssertion({ ...a, storedCounter: 5 })).rejects.toThrow(/مكررة/);
  });

  it("rejects malformed DER signatures", () => {
    expect(() => derToP1363(new Uint8Array([1, 2, 3]))).toThrow();
  });
});