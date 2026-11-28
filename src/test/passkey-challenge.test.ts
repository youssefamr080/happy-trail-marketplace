import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { Database } from "@/integrations/supabase/types";
import { consumePasskeyChallenge } from "@/lib/passkey-challenge.server";

function store(flow: "login" | "register", userId: string | null, expiresAt: string) {
  let available = true;
  const client = createClient<Database>("https://example.com", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input, init) => {
      const url = new URL(String(input));
      const owner = userId ? `eq.${userId}` : "is.null";
      const cutoff = url.searchParams.get("expires_at")?.slice(3) ?? "";
      const matches = init?.method === "DELETE" && available
        && url.searchParams.get("challenge") === "eq.test-challenge"
        && url.searchParams.get("flow") === `eq.${flow}`
        && url.searchParams.get("user_id") === owner
        && cutoff !== "" && expiresAt > cutoff;
      if (matches) available = false;
      return Response.json(matches ? [{ id: "challenge-id" }] : []);
    } },
  });
  return client;
}

describe("one-time passkey challenges", () => {
  it("allows only one of two concurrent login attempts", async () => {
    const client = store("login", null, "2099-01-01T00:00:00.000Z");
    const results = await Promise.allSettled([
      consumePasskeyChallenge(client, "test-challenge", "login"),
      consumePasskeyChallenge(client, "test-challenge", "login"),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
  });

  it("rejects expired challenges", async () => {
    await expect(consumePasskeyChallenge(store("login", null, "2000-01-01T00:00:00.000Z"), "test-challenge", "login")).rejects.toThrow(/انتهت/);
  });

  it("binds registration challenges to their user", async () => {
    const client = store("register", "owner", "2099-01-01T00:00:00.000Z");
    await expect(consumePasskeyChallenge(client, "test-challenge", "register", "other-user")).rejects.toThrow();
    await expect(consumePasskeyChallenge(client, "test-challenge", "register", "owner")).resolves.toBeUndefined();
  });

  it("never accepts a registration challenge for login", async () => {
    await expect(consumePasskeyChallenge(store("register", "owner", "2099-01-01T00:00:00.000Z"), "test-challenge", "login")).rejects.toThrow();
  });
});