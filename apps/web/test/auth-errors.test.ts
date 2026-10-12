import { describe, expect, it } from "vitest";
import { classifyAuthError, sendMagicLink } from "../lib/auth/browser";

describe("classifyAuthError", () => {
  it("separates rate limits from invalid input and other failures", () => {
    expect(classifyAuthError({ status: 429 })).toBe("rate-limited");
    expect(classifyAuthError({ code: "over_email_send_rate_limit" })).toBe("rate-limited");
    expect(classifyAuthError({ status: 400, code: "email_address_invalid" })).toBe("invalid-email");
    expect(classifyAuthError({ status: 500 })).toBe("failed");
    expect(classifyAuthError({})).toBe("failed");
  });
});

describe("sendMagicLink configuration", () => {
  it("reports a safe config failure when env is missing", async () => {
    const saved = { ...process.env };
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    try {
      await expect(sendMagicLink("person@example.test")).resolves.toEqual({
        ok: false,
        reason: "config",
      });
    } finally {
      process.env = saved;
    }
  });
});
