import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MAX_TOKEN_LENGTH,
  parseBearer,
  precheckToken,
  resolveBearerSession,
  type VerifyAccessToken,
} from "@/lib/auth/bearer";
import { fakeJwt, future, NOW } from "./support/jwt";

const spyAll = () =>
  (["log", "info", "warn", "error", "debug", "trace"] as const).map((m) =>
    vi.spyOn(console, m).mockImplementation(() => undefined),
  );

afterEach(() => vi.restoreAllMocks());

describe("parseBearer", () => {
  it("treats a missing header and other schemes as absent (cookie path)", () => {
    for (const h of [null, undefined, "", "Basic abc", "Bearerx a", "Token bearer"]) {
      expect(parseBearer(h)).toEqual({ kind: "absent" });
    }
  });
  it("accepts exactly one `Bearer <token>`, scheme case-insensitive", () => {
    expect(parseBearer("Bearer a.b.c")).toEqual({ kind: "token", token: "a.b.c" });
    expect(parseBearer("bearer a.b.c")).toEqual({ kind: "token", token: "a.b.c" });
    expect(parseBearer("BEARER a.b.c")).toEqual({ kind: "token", token: "a.b.c" });
  });
  it("calls every other Bearer shape malformed, including a Bearer line behind another scheme", () => {
    for (const h of [
      "Basic abc, Bearer x.y.z",
      "Basic abc,bearer x.y.z",
      "Bearer",
      "Bearer ",
      "Bearer  a.b.c",
      "Bearer a.b.c ",
      "Bearer a b",
      "Bearer a.b.c, Bearer d.e.f",
      "Bearer a.b.c,",
      "Bearer\ta.b.c",
      "Bearer, a",
    ]) {
      expect(parseBearer(h), h).toEqual({ kind: "malformed" });
    }
  });
});

describe("precheckToken", () => {
  it("rejects empty, oversized, and non-JWT-shaped tokens as signed-out", () => {
    expect(precheckToken("", NOW)).toBe("signed-out");
    expect(precheckToken("x".repeat(MAX_TOKEN_LENGTH + 1), NOW)).toBe("signed-out");
    for (const t of ["abc", "a.b", "a.b.c.d", "a..c", "a.b.c!", "a.b c.c", "a.b+c.d"]) {
      expect(precheckToken(t, NOW), t).toBe("signed-out");
    }
  });
  it("treats an undecodable payload, a non-object payload, and a missing or non-numeric exp as signed-out", () => {
    expect(precheckToken("aaa.bbb.ccc", NOW)).toBe("signed-out");
    const seg = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
    for (const payload of [[], 5, "s", null, {}, { exp: "9999999999" }, { exp: null }]) {
      expect(precheckToken(`h.${seg(payload)}.s`, NOW), JSON.stringify(payload)).toBe("signed-out");
    }
    expect(precheckToken(`h.${Buffer.from("not json").toString("base64url")}.s`, NOW)).toBe(
      "signed-out",
    );
  });
  it("calls a past or equal exp expired and a future exp ok", () => {
    expect(precheckToken(fakeJwt({ exp: NOW - 1 }), NOW)).toBe("expired");
    expect(precheckToken(fakeJwt({ exp: NOW }), NOW)).toBe("expired");
    expect(precheckToken(fakeJwt({ exp: NOW + 1 }), NOW)).toBe("ok");
  });
  it("accepts a token exactly at the size limit if otherwise shaped", () => {
    const pad = "a".repeat(MAX_TOKEN_LENGTH);
    expect(precheckToken(pad, NOW)).toBe("signed-out"); // shape, not size
    const payload = Buffer.from(JSON.stringify({ exp: future() })).toString("base64url");
    const fill = MAX_TOKEN_LENGTH - `h.${payload}.`.length;
    expect(precheckToken(`h.${payload}.${"s".repeat(fill)}`, NOW)).toBe("ok");
    expect(precheckToken(`h.${payload}.${"s".repeat(fill + 1)}`, NOW)).toBe("signed-out");
  });
});

describe("resolveBearerSession resolution table", () => {
  const never: VerifyAccessToken = () => {
    throw new Error("the vendor must not be called");
  };
  const accept =
    (userId: string): VerifyAccessToken =>
    async () => ({ ok: true, userId });
  const reject: VerifyAccessToken = async () => ({ ok: false });

  it("returns null (cookie path) with no header or another scheme, and never calls the verifier", async () => {
    expect(await resolveBearerSession(null, never, NOW)).toBeNull();
    expect(await resolveBearerSession("Basic abc", never, NOW)).toBeNull();
  });
  it("maps empty, oversized, malformed, and shapeless tokens to signed-out without a vendor call", async () => {
    for (const h of ["Bearer", "Bearer ", `Bearer ${"x".repeat(5000)}`, "Bearer junk"]) {
      expect(await resolveBearerSession(h, never, NOW), h).toEqual({ status: "signed-out" });
    }
  });
  it("maps an expired exp claim to expired without a vendor call", async () => {
    const header = `Bearer ${fakeJwt({ exp: NOW - 5 })}`;
    expect(await resolveBearerSession(header, never, NOW)).toEqual({ status: "expired" });
    expect(await resolveBearerSession(`Bearer ${fakeJwt({ exp: NOW })}`, never, NOW)).toEqual({
      status: "expired",
    });
  });
  it("maps a rejection or a verifier failure to expired", async () => {
    const header = `Bearer ${fakeJwt({ exp: future() })}`;
    expect(await resolveBearerSession(header, reject, NOW)).toEqual({ status: "expired" });
    const boom: VerifyAccessToken = async () => {
      throw new Error("network");
    };
    expect(await resolveBearerSession(header, boom, NOW)).toEqual({ status: "expired" });
  });
  it("uses the id the verifier returns, never a decoded claim (Q1)", async () => {
    const header = `Bearer ${fakeJwt({ exp: future(), sub: "user-b", role: "service_role" })}`;
    expect(await resolveBearerSession(header, accept("user-a"), NOW)).toEqual({
      status: "active",
      authUserId: "user-a",
    });
  });
  it("passes the token to the verifier exactly once and nothing else", async () => {
    const token = fakeJwt({ exp: future() });
    const verify = vi.fn<VerifyAccessToken>(async () => ({ ok: true, userId: "u" }));
    await resolveBearerSession(`bearer ${token}`, verify, NOW);
    expect(verify).toHaveBeenCalledExactlyOnceWith(token);
  });
  it("never writes the header, token, or claims to any console method, on any branch", async () => {
    const spies = spyAll();
    const token = fakeJwt({ exp: future(), email: "sentinel-person@example.test" });
    const expiredToken = fakeJwt({ exp: NOW - 1, email: "sentinel-person@example.test" });
    const boom: VerifyAccessToken = async () => {
      throw new Error(`failed for ${token}`);
    };
    for (const [h, v] of [
      [`Bearer ${token}`, accept("u")],
      [`Bearer ${token}`, reject],
      [`Bearer ${token}`, boom],
      [`Bearer ${expiredToken}`, never],
      ["Bearer junk", never],
      ["Bearer", never],
      [`Bearer ${token}, Bearer ${token}`, never],
    ] as const) {
      await resolveBearerSession(h, v, NOW);
    }
    for (const s of spies) expect(s).not.toHaveBeenCalled();
  });
});
