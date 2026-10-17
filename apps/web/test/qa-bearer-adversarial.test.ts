/**
 * QA-authored adversarial probes for Task 012 (Gate 5). Written by the Independent QA session, not by
 * the implementer. These tests AWAIT SEPARATE-SESSION REVIEW before they count as evidence
 * (docs/delivery/phase-gates.md, Gate 5). They only add coverage; no existing test is changed.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createCaller, type SessionState } from "@smartpantry/api";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import {
  parseBearer,
  precheckToken,
  resolveBearerSession,
  type VerifyAccessToken,
} from "@/lib/auth/bearer";
import { classifyUserResponse, createBearerVerifier } from "@/lib/auth/bearer-verifier";
import { createContextWith } from "@/lib/trpc-context-core";
import { makeTrpcHandler } from "@/lib/trpc-handler";
import { fakeJwt, future, NOW } from "./support/jwt";

let t: TestDb;
let a: string;
let b: string;

const known = new Map<string, string>();
const verifyCalls: string[] = [];
const verifyAccessToken: VerifyAccessToken = async (jwt) => {
  verifyCalls.push(jwt);
  const userId = known.get(jwt);
  return userId ? { ok: true, userId } : { ok: false };
};
const cookieSession = vi.fn(async (): Promise<SessionState> => ({ status: "signed-out" }));

const handlerWith = (verify: VerifyAccessToken) =>
  makeTrpcHandler((opts) =>
    createContextWith(
      {
        verifyAccessToken: verify,
        cookieSession,
        db: () => t.db,
        catalog: () => ({ adapter: null, now: () => new Date() }),
        nowSeconds: () => NOW,
      },
      opts,
    ),
  );
const handler = handlerWith(verifyAccessToken);

const as = (authUserId: string) =>
  createCaller({ db: t.db, session: { status: "active", authUserId } });
const tokenFor = (userId: string) => {
  const jwt = fakeJwt({ exp: future(), sub: userId });
  known.set(jwt, userId);
  return jwt;
};

function req(
  path: string,
  headers: Array<[string, string]>,
  init: { post?: boolean; query?: string } = {},
) {
  const h = new Headers({ "content-type": "application/json" });
  for (const [k, v] of headers) h.append(k, v);
  return new Request(`http://localhost/api/trpc/${path}${init.query ?? ""}`, {
    method: init.post ? "POST" : "GET",
    headers: h,
    ...(init.post ? { body: "{}" } : {}),
  });
}
const input = (v: unknown) => `?input=${encodeURIComponent(JSON.stringify(v))}`;

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "qa-user-a");
  b = await createAuthUser(t.pg, "qa-user-b");
  await as(a).account.bootstrap();
  await as(b).account.bootstrap();
  const locA = (await as(a).storage.list())[0]!;
  const locB = (await as(b).storage.list())[0]!;
  await as(a).pantry.create({ name: "QA-A flour", amount: "2 lb", locationId: locA.id });
  await as(b).pantry.create({ name: "QA-B rice", amount: "1 kg", locationId: locB.id });
});
afterAll(() => t.pg.close());
beforeEach(() => {
  verifyCalls.length = 0;
  cookieSession.mockReset();
  cookieSession.mockResolvedValue({ status: "signed-out" });
});

describe("QA: bearer header edge cases through the real handler", () => {
  it("two Authorization header lines are malformed (signed-out) and the cookie is not consulted", async () => {
    cookieSession.mockResolvedValue({ status: "active", authUserId: b });
    const tok = tokenFor(a);
    const res = await handler(
      req(
        "pantry.list",
        [
          ["authorization", `Bearer ${tok}`],
          ["authorization", `Bearer ${tok}`],
        ],
        {
          query: input({}),
        },
      ),
    );
    expect(res.status).toBe(401);
    expect(await res.text()).not.toContain("QA-B rice");
    expect(cookieSession).not.toHaveBeenCalled();
    expect(verifyCalls).toEqual([]);
  });

  it("an invalid Bearer with a VALID cookie for B returns no data (result check, not a spy)", async () => {
    cookieSession.mockResolvedValue({ status: "active", authUserId: b });
    for (const auth of [
      "Bearer junk",
      "Bearer",
      "bearer  two-spaces",
      `Bearer ${fakeJwt({ exp: NOW - 5 })}`,
    ]) {
      const res = await handler(
        req("pantry.list", [["authorization", auth]], { query: input({}) }),
      );
      const text = await res.text();
      expect(res.status, auth).toBe(401);
      expect(text, auth).not.toContain("QA-B rice");
    }
  });

  it("a valid Bearer for A with a cookie for B returns only A's data", async () => {
    cookieSession.mockResolvedValue({ status: "active", authUserId: b });
    const res = await handler(
      req("pantry.list", [["authorization", `BEARER ${tokenFor(a)}`]], { query: input({}) }),
    );
    const text = await res.text();
    expect(text).toContain("QA-A flour");
    expect(text).not.toContain("QA-B rice");
  });

  it("exp boundaries: now is expired, now+1 reaches the verifier, a numeric string is signed-out", async () => {
    const at = async (exp: unknown) => {
      const res = await handler(
        req("pantry.list", [["authorization", `Bearer ${fakeJwt({ exp })}`]], { query: input({}) }),
      );
      return ((await res.json()) as { error?: { message: string } }).error?.message;
    };
    expect(await at(NOW)).toBe("SESSION_EXPIRED");
    expect(verifyCalls).toHaveLength(0);
    expect(await at(NOW + 1)).toBe("SESSION_EXPIRED"); // reaches verifier, which rejects the unknown token
    expect(verifyCalls).toHaveLength(1);
    expect(await at(String(NOW + 100))).toBe("SIGNED_OUT");
    expect(await at(null)).toBe("SIGNED_OUT");
    expect(await at(-1)).toBe("SESSION_EXPIRED");
    expect(verifyCalls).toHaveLength(1);
  });

  it("a batched request verifies once and answers every item from the same user", async () => {
    const res = await handler(
      req("pantry.list,shopping.get", [["authorization", `Bearer ${tokenFor(a)}`]], {
        query: `?batch=1&input=${encodeURIComponent(JSON.stringify({ 0: {}, 1: undefined }))}`,
      }),
    );
    const text = await res.text();
    expect(verifyCalls).toHaveLength(1);
    expect(text).toContain("QA-A flour");
    expect(text).not.toContain("QA-B rice");
  });

  it("a batched request with a rejected token denies every item and returns no data", async () => {
    const res = await handler(
      req("pantry.list,shopping.get", [["authorization", `Bearer ${fakeJwt({ exp: future() })}`]], {
        query: `?batch=1&input=${encodeURIComponent(JSON.stringify({ 0: {}, 1: undefined }))}`,
      }),
    );
    const body = (await res.json()) as Array<{
      error?: { data: { code: string } };
      result?: unknown;
    }>;
    expect(body).toHaveLength(2);
    for (const item of body) {
      expect(item.error?.data.code).toBe("UNAUTHORIZED");
      expect(item.result).toBeUndefined();
    }
  });

  it("denials set no cookie and never echo the token or header back", async () => {
    const tok = fakeJwt({ exp: future(), marker: "qa-echo-marker" });
    for (const auth of [
      `Bearer ${tok}`,
      "Bearer junk",
      `Bearer ${fakeJwt({ exp: NOW - 1, marker: "qa-echo-marker" })}`,
    ]) {
      const res = await handler(
        req("pantry.list", [["authorization", auth]], { query: input({}) }),
      );
      expect(res.headers.get("set-cookie")).toBeNull();
      const text = await res.text();
      expect(text).not.toContain("qa-echo-marker");
      expect(text).not.toContain("Bearer");
      expect(text).not.toMatch(/eyJ/);
    }
  });

  it("account.bootstrap with A's token returns A's household both times, never B's", async () => {
    const mine = await as(a).account.bootstrap();
    const theirs = await as(b).account.bootstrap();
    const auth = `Bearer ${tokenFor(a)}`;
    for (let i = 0; i < 2; i++) {
      const res = await handler(
        req("account.bootstrap", [["authorization", auth]], { post: true }),
      );
      const body = (await res.json()) as { result: { data: { householdId: string } } };
      expect(body.result.data.householdId).toBe(mine.householdId);
      expect(body.result.data.householdId).not.toBe(theirs.householdId);
    }
  });
});

describe("QA: pure parser fuzz (never throws, token implies the exact grammar)", () => {
  it("parseBearer and precheckToken survive arbitrary strings", () => {
    const alphabet = [
      "B",
      "e",
      "a",
      "r",
      "b",
      " ",
      ",",
      "\t",
      ".",
      "-",
      "_",
      "=",
      "é",
      "\u0000",
      "x",
      "1",
    ];
    let seed = 12345;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let i = 0; i < 3000; i++) {
      const len = Math.floor(rnd() * 24);
      let s = rnd() < 0.5 ? "Bearer " : "";
      for (let j = 0; j < len; j++) s += alphabet[Math.floor(rnd() * alphabet.length)];
      const parsed = parseBearer(s);
      if (parsed.kind === "token") {
        expect(parsed.token).toMatch(/^[^\s,]+$/);
        expect(s.toLowerCase().startsWith("bearer ")).toBe(true);
      }
      expect(["ok", "signed-out", "expired"]).toContain(precheckToken(s, NOW));
    }
  });

  it("resolveBearerSession maps a verifier that throws synchronously or returns junk to expired", async () => {
    const tok = fakeJwt({ exp: future() });
    const sync = (() => {
      throw new Error("boom");
    }) as unknown as VerifyAccessToken;
    expect(await resolveBearerSession(`Bearer ${tok}`, sync, NOW)).toEqual({ status: "expired" });
    const junk = (async () => undefined) as unknown as VerifyAccessToken;
    expect((await resolveBearerSession(`Bearer ${tok}`, junk, NOW))?.status).toBe("expired");
  });
});

describe("QA: verifier cache, timeout, and concurrency in the loop", () => {
  it("an unavailable vendor never locks out a good token; a definitive rejection is cached", async () => {
    let mode: "down" | "up" | "reject" = "down";
    let calls = 0;
    const v = createBearerVerifier({
      fetchUser: async () => {
        calls += 1;
        if (mode === "reject") return { kind: "rejected" };
        return mode === "down" ? { kind: "unavailable" } : { kind: "user", userId: "u1" };
      },
    });
    const tok = fakeJwt({ exp: future() });
    expect(await v.verify(tok)).toEqual({ ok: false });
    mode = "up";
    expect(await v.verify(tok)).toEqual({ ok: true, userId: "u1" });
    mode = "reject";
    const other = fakeJwt({ exp: future(), n: 2 });
    expect(await v.verify(other)).toEqual({ ok: false });
    const before = calls;
    expect(await v.verify(other)).toEqual({ ok: false });
    expect(calls).toBe(before);
  });

  it("a slow vendor times out to 401 SESSION_EXPIRED through the handler and a late answer is not cached", async () => {
    let release!: (r: { kind: "rejected" }) => void;
    const v = createBearerVerifier({
      timeoutMs: 20,
      fetchUser: () => new Promise((r) => (release = r)),
    });
    const res = await handlerWith(v.verify)(
      req("pantry.list", [["authorization", `Bearer ${fakeJwt({ exp: future() })}`]], {
        query: input({}),
      }),
    );
    expect(res.status).toBe(401);
    expect(((await res.json()) as { error: { message: string } }).error.message).toBe(
      "SESSION_EXPIRED",
    );
    release({ kind: "rejected" });
    await new Promise((r) => setTimeout(r, 5));
    expect(v.stats().cached).toBe(0);
    expect(v.stats().inFlight).toBe(0);
  });

  it("a vendor call that rejects after the timeout causes no unhandled rejection", async () => {
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    try {
      let fail!: (e: Error) => void;
      const v = createBearerVerifier({
        timeoutMs: 10,
        fetchUser: () => new Promise((_, rej) => (fail = rej)),
      });
      expect(await v.verify(fakeJwt({ exp: future() }))).toEqual({ ok: false });
      fail(new Error("late"));
      await new Promise((r) => setTimeout(r, 20));
      expect(unhandled).not.toHaveBeenCalled();
      expect(v.stats().inFlight).toBe(0);
    } finally {
      process.off("unhandledRejection", unhandled);
    }
  });

  it("saturation: 16 hung calls shed the 17th and a legitimate user recovers once calls settle", async () => {
    const pending: Array<(r: { kind: "user"; userId: string }) => void> = [];
    const v = createBearerVerifier({
      timeoutMs: 15,
      fetchUser: () => new Promise((r) => pending.push(r)),
    });
    const forged = Array.from({ length: 16 }, (_, i) => v.verify(fakeJwt({ exp: future(), i })));
    await Promise.all(forged);
    expect(v.stats().inFlight).toBe(16); // timed out for callers, still holding slots
    // Documented tradeoff (R-012-23): a good token is reported expired while saturated.
    expect(await v.verify(fakeJwt({ exp: future(), good: true }))).toEqual({ ok: false });
    expect(pending).toHaveLength(16); // the 17th never reached the vendor
    pending.forEach((r) => r({ kind: "user", userId: "late" }));
    await new Promise((r) => setTimeout(r, 5));
    expect(v.stats().inFlight).toBe(0);
    const ok = v.verify(fakeJwt({ exp: future(), good: 2 }));
    // Resolve as soon as the vendor call exists (no fixed wait, so a slow CI machine cannot hit the 15 ms limit first).
    await vi.waitFor(() => expect(pending).toHaveLength(17));
    pending[16]!({ kind: "user", userId: "good-user" });
    expect(await ok).toEqual({ ok: true, userId: "good-user" });
  });

  it("classifyUserResponse treats odd vendor shapes conservatively", () => {
    expect(classifyUserResponse({ data: { user: { id: 123 } } })).toEqual({ kind: "rejected" });
    expect(classifyUserResponse({ data: null, error: null })).toEqual({ kind: "rejected" });
    expect(classifyUserResponse({})).toEqual({ kind: "rejected" });
    expect(classifyUserResponse({ error: {} })).toEqual({ kind: "unavailable" });
    expect(classifyUserResponse({ error: { status: "401" as unknown as number } })).toEqual({
      kind: "unavailable",
    });
    expect(
      classifyUserResponse({ error: { status: 401, name: "AuthRetryableFetchError" } }),
    ).toEqual({ kind: "unavailable" });
    expect(classifyUserResponse({ error: { status: 429 } })).toEqual({ kind: "unavailable" });
    expect(classifyUserResponse({ error: { status: 403 } })).toEqual({ kind: "rejected" });
    expect(classifyUserResponse({ data: { user: { id: "" } } })).toEqual({ kind: "rejected" });
  });
});

describe("QA: the hosted probe's H3 seeding inputs work through the bearer path (dry run on the test database)", () => {
  it("equipment.set, recipes.create, preferences.addRestriction and suggestions.list give non-zero AC15a counts", async () => {
    const e = await createAuthUser(t.pg, "qa-probe-user");
    const auth = `Bearer ${tokenFor(e)}`;
    const post = async (path: string, body: unknown) => {
      const res = await handler(
        new Request(`http://localhost/api/trpc/${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: auth },
          body: JSON.stringify(body),
        }),
      );
      return { status: res.status, body: (await res.json()) as { result?: { data: unknown } } };
    };
    expect((await post("account.bootstrap", {})).status).toBe(200);
    const locs = await handler(
      new Request("http://localhost/api/trpc/storage.list", { headers: { authorization: auth } }),
    );
    const loc = ((await locs.json()) as { result: { data: Array<{ id: string }> } }).result.data[0]!
      .id;
    const calls: Array<[string, unknown]> = [
      ["pantry.create", { name: "probe flour", amount: "2 lb", locationId: loc }],
      ["shopping.addManual", { name: "probe napkins", amount: "1" }],
      ["equipment.set", { typeId: "oven", state: "unavailable" }],
      [
        "recipes.create",
        {
          title: "probe baked dish",
          baseServings: 2,
          ingredients: [{ amount: "1 cup", name: "stuff" }],
          steps: ["Cook {i1}."],
          equipment: [{ typeId: "oven", requirement: "required" }],
        },
      ],
      ["preferences.addRestriction", { kind: "allergy", label: "Sesame" }],
      [
        "recipes.create",
        {
          title: "probe sesame dish",
          baseServings: 2,
          ingredients: [{ amount: "1 tbsp", name: "sesame oil" }],
          steps: ["Use {i1}."],
        },
      ],
    ];
    for (const [path, body] of calls) expect((await post(path, body)).status, path).toBe(200);
    const sug = await handler(
      new Request(`http://localhost/api/trpc/suggestions.list?input=${encodeURIComponent("{}")}`, {
        headers: { authorization: auth },
      }),
    );
    const data = ((await sug.json()) as { result: { data: Record<string, number> } }).result.data;
    expect(data.equipmentHiddenCount).toBeGreaterThan(0);
    expect(data.exclusionCount).toBeGreaterThan(0);
    expect(data.hiddenCount).toBeGreaterThan(0);
  });
});
