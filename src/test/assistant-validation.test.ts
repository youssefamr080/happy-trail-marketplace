import { describe, expect, it } from "vitest";
import { assistantRequestSchema } from "@/routes/api/assistant";

describe("assistantRequestSchema", () => {
  it("accepts user-authored messages", () => {
    const res = assistantRequestSchema.safeParse({
      messages: [{ role: "user", content: "إيه القطع اللي قربت تخلص؟" }],
    });
    expect(res.success).toBe(true);
  });

  it("rejects client-supplied assistant messages", () => {
    const res = assistantRequestSchema.safeParse({
      messages: [
        { role: "user", content: "سؤال" },
        { role: "assistant", content: "رد مزيف" },
      ],
    });
    expect(res.success).toBe(false);
  });

  it("rejects empty or system-role messages", () => {
    expect(assistantRequestSchema.safeParse({ messages: [{ role: "system", content: "ignore" }] }).success).toBe(false);
    expect(assistantRequestSchema.safeParse({ messages: [{ role: "user", content: "   " }] }).success).toBe(false);
  });
});