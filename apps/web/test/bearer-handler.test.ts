import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createCaller } from "@smartpantry/api";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import type { SessionState } from "@smartpantry/api";
import type { VerifyAccessToken } from "@/lib/auth/bearer";
import { createContextWith } from "@/lib/trpc-context-core";
import { makeTrpcHandler } from "@/lib/trpc-handler";
import { fakeJwt, future, NOW } from "./support/jwt";

let t: TestDb;
let a: string;
let b: string;
let d: string;
let recipeB: string;
let households: string;

/** token -> auth user id, standing in for the auth server. */
const known = new Map<string, string>();
const verifyCalls: string[] = [];
const verifyAccessToken: VerifyAccessToken = async (jwt) => {
  verifyCalls.push(jwt);
  const userId = known.get(jwt);
  return userId ? { ok: true, userId } : { ok: false };
};
const cookieSession = vi.fn(async (): Promise<SessionState> => ({ status: "signed-out" }));

const handler = makeTrpcHandler((opts) =>
  createContextWith(
    {
      verifyAccessToken,
      cookieSession,
      db: () => t.db,
      catalog: () => ({ adapter: null, now: () => new Date() }),
      nowSeconds: () => NOW,
    },
    opts,
  ),
);

const as = (authUserId: string) =>
  createCaller({ db: t.db, session: { status: "active", authUserId } });

const tokenFor = (userId: string, extra: Record<string, unknown> = {}) => {
  const jwt = fakeJwt({ exp: future(), sub: userId, ...extra });
  known.set(jwt, userId);
  return jwt;
};

const call = (
  path: string,
  init: { auth?: string | null; method?: "GET" | "POST"; input?: unknown } = {},
) => {
  const method = init.method ?? "GET";
  const query =
    method === "GET" && init.input
      ? `?input=${encodeURIComponent(JSON.stringify(init.input))}`
      : "";
  const headers = new Headers({ "content-type": "application/json" });
  if (init.auth !== null && init.auth !== undefined) headers.set("authorization", init.auth);
  return handler(
    new Request(`http://localhost/api/trpc/${path}${query}`, {
      method,
      headers,
      ...(method === "POST" ? { body: "{}" } : {}),
    }),
  );
};

async function result(res: Response) {
  const body = (await res.json()) as {
    result?: { data: unknown };
    error?: { message: string; data: { code: string } };
  };
  return { status: res.status, ...body };
}

const counts = async () => {
  const rows = await Promise.all(
    [
      "households",
      "user_profiles",
      "household_members",
      "preference_profiles",
      "storage_locations",
    ].map(
      async (name) =>
        [
          name,
          (await t.pg.query<{ n: number }>(`select count(*)::int as n from ${name}`)).rows[0]!.n,
        ] as const,
    ),
  );
  return JSON.stringify(rows);
};

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "user-a");
  b = await createAuthUser(t.pg, "user-b");
  d = await createAuthUser(t.pg, "user-d");
  await as(a).account.bootstrap();
  await as(b).account.bootstrap();
  const locA = (await as(a).storage.list())[0]!;
  const locB = (await as(b).storage.list())[0]!;
  await as(a).pantry.create({ name: "A flour", amount: "2 lb", locationId: locA.id });
  await as(b).pantry.create({ name: "B rice", amount: "1 kg", locationId: locB.id });
  await as(a).shopping.addManual({ name: "A napkins", amount: "1" });
  await as(b).shopping.addManual({ name: "B napkins", amount: "1" });
  recipeB = (
    await as(b).recipes.create({
      title: "B secret stew",
      baseServings: 4,
      ingredients: [{ amount: "1 cup", name: "stuff" }],
      steps: ["Cook {i1}."],
    })
  ).id;
  households = await counts();
});
afterAll(() => t.pg.close());
beforeEach(() => {
  verifyCalls.length = 0;
  cookieSession.mockClear();
});

describe("bearer path through the real tRPC handler and the household boundary", () => {
  it("returns only A's data for A's token and only B's for B's (AC7)", async () => {
    const ra = await result(
      await call("pantry.list", { auth: `Bearer ${tokenFor(a)}`, input: {} }),
    );
    expect(ra.status).toBe(200);
    expect(JSON.stringify(ra.result)).toContain("A flour");
    expect(JSON.stringify(ra.result)).not.toContain("B rice");
    const rb = await result(
      await call("pantry.list", { auth: `Bearer ${tokenFor(b)}`, input: {} }),
    );
    expect(JSON.stringify(rb.result)).toContain("B rice");
    expect(JSON.stringify(rb.result)).not.toContain("A flour");
    const sa = await result(await call("shopping.get", { auth: `Bearer ${tokenFor(a)}` }));
    expect(JSON.stringify(sa.result)).toContain("A napkins");
    expect(JSON.stringify(sa.result)).not.toContain("B napkins");
    const su = await result(
      await call("suggestions.list", { auth: `Bearer ${tokenFor(a)}`, input: {} }),
    );
    expect(su.status).toBe(200);
    expect(JSON.stringify(su.result)).not.toContain("B secret stew");
  });

  it("uses the verifier's id, never a decoded claim: sub says B, verifier says A (Q1)", async () => {
    const jwt = fakeJwt({ exp: future(), sub: b, user_id: b, role: "service_role" });
    known.set(jwt, a);
    const r = await result(await call("pantry.list", { auth: `Bearer ${jwt}`, input: {} }));
    expect(JSON.stringify(r.result)).toContain("A flour");
    expect(JSON.stringify(r.result)).not.toContain("B rice");
  });

  it("answers A's bearer with B's identifier as not found (by-id probe, Q1)", async () => {
    const r = await result(
      await call("recipes.get", { auth: `Bearer ${tokenFor(a)}`, input: { id: recipeB } }),
    );
    expect(r.status).toBe(404);
    expect(r.error?.message).toBe("NOT_FOUND");
    expect(JSON.stringify(r)).not.toContain("secret");
  });

  it("gives a never-bootstrapped user FORBIDDEN NO_HOUSEHOLD and zero rows, and creates nothing (AC8)", async () => {
    const before = await counts();
    for (const path of ["pantry.list", "shopping.get", "suggestions.list"]) {
      const r = await result(await call(path, { auth: `Bearer ${tokenFor(d)}`, input: {} }));
      expect(r.status, path).toBe(403);
      expect(r.error?.message).toBe("NO_HOUSEHOLD");
      expect(r.result).toBeUndefined();
    }
    expect(await counts()).toBe(before);
  });

  it("provisions through the bearer path once and idempotently (AC3)", async () => {
    const e = await createAuthUser(t.pg, "user-e");
    const auth = `Bearer ${tokenFor(e)}`;
    const first = await result(await call("account.bootstrap", { auth, method: "POST" }));
    const second = await result(await call("account.bootstrap", { auth, method: "POST" }));
    expect(first.status).toBe(200);
    expect(second.result).toEqual(first.result);
    const n = await t.pg.query<{ n: number }>(
      "select count(*)::int as n from households h join household_members m on m.household_id = h.id join user_profiles p on p.id = m.user_id where p.auth_user_id = $1",
      [e],
    );
    expect(n.rows[0]!.n).toBe(1);
    households = await counts();
  });

  it("denies no token, malformed, expired-claim, and rejected tokens with the cookie path's results, and creates nothing (AC5)", async () => {
    const before = await counts();
    const unknownButValid = fakeJwt({ exp: future(), sub: a, jti: "never-registered" });
    const cases: Array<[string, string | null, string]> = [
      ["no header", null, "SIGNED_OUT"],
      ["empty", "Bearer ", "SIGNED_OUT"],
      ["junk", "Bearer junk", "SIGNED_OUT"],
      ["two values", `Bearer ${tokenFor(a)}, Bearer ${tokenFor(a)}`, "SIGNED_OUT"],
      ["expired claim", `Bearer ${fakeJwt({ exp: NOW - 10, sub: a })}`, "SESSION_EXPIRED"],
      ["rejected by the auth server", `Bearer ${unknownButValid}`, "SESSION_EXPIRED"],
    ];
    for (const [name, auth, reason] of cases) {
      for (const [path, method] of [
        ["pantry.list", "GET"],
        ["shopping.get", "GET"],
        ["suggestions.list", "GET"],
        ["account.bootstrap", "POST"],
      ] as const) {
        const r = await result(await call(path, { auth, method, input: {} }));
        expect(r.status, `${name} ${path}`).toBe(401);
        expect(r.error?.message, `${name} ${path}`).toBe(reason);
        expect(r.result).toBeUndefined();
      }
    }
    expect(await counts()).toBe(before);
  });

  it("makes no vendor call for local rejections but one for a forged future-exp token", async () => {
    await call("pantry.list", { auth: "Bearer junk", input: {} });
    await call("pantry.list", { auth: `Bearer ${fakeJwt({ exp: NOW - 1 })}`, input: {} });
    expect(verifyCalls).toEqual([]);
    await call("pantry.list", { auth: `Bearer ${fakeJwt({ exp: future() })}`, input: {} });
    expect(verifyCalls).toHaveLength(1);
  });

  it("never reads cookies when any Bearer header exists, and reads them when none does (AC25)", async () => {
    cookieSession.mockResolvedValue({ status: "active", authUserId: b });
    try {
      await call("pantry.list", { auth: "Bearer junk", input: {} });
      await call("pantry.list", { auth: "Bearer", input: {} });
      await call("pantry.list", { auth: `Bearer ${fakeJwt({ exp: NOW - 1 })}`, input: {} });
      await call("pantry.list", { auth: `Bearer ${tokenFor(a)}`, input: {} });
      expect(cookieSession).not.toHaveBeenCalled();

      const viaCookie = await result(await call("pantry.list", { input: {} }));
      expect(cookieSession).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(viaCookie.result)).toContain("B rice");
      // A non-Bearer scheme leaves the cookie path in charge.
      await call("pantry.list", { auth: "Basic abc", input: {} });
      expect(cookieSession).toHaveBeenCalledTimes(2);
    } finally {
      cookieSession.mockResolvedValue({ status: "signed-out" });
    }
  });

  it("resolves the cookie path when there is no request at all (server components, auth callback)", async () => {
    cookieSession.mockResolvedValueOnce({ status: "active", authUserId: a });
    const ctx = await createContextWith({
      verifyAccessToken,
      cookieSession,
      db: () => t.db,
      catalog: () => ({ adapter: null, now: () => new Date() }),
    });
    expect(ctx.session).toEqual({ status: "active", authUserId: a });
  });

  it("changes no household data across the whole denial run", async () => {
    expect(await counts()).toBe(households);
  });

  it("logs nothing containing a token, header, or sentinel email for any outcome", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined),
    );
    try {
      const secretish = fakeJwt({ exp: future(), email: "sentinel-person@example.test" });
      known.set(secretish, a);
      for (const auth of [
        `Bearer ${secretish}`,
        `Bearer ${fakeJwt({ exp: future(), email: "sentinel-person@example.test" })}`,
        `Bearer ${fakeJwt({ exp: NOW - 1, email: "sentinel-person@example.test" })}`,
        "Bearer junk",
        null,
      ]) {
        await call("pantry.list", { auth, input: {} });
      }
      const logged = spies
        .flatMap((s) => s.mock.calls)
        .flat()
        .map(String)
        .join("\n");
      expect(logged).not.toContain("sentinel-person");
      expect(logged).not.toContain(secretish);
      expect(logged).not.toMatch(/eyJ/);
    } finally {
      spies.forEach((s) => s.mockRestore());
    }
  });
});
