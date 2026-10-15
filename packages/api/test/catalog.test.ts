import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { reserveLookup, storeProduct, tripBreaker } from "@smartpantry/database";
import { PROVIDER_REGISTRY, type CatalogProduct } from "@smartpantry/domain";
import { createCaller, type AdapterResult, type CatalogAdapter, type Context } from "../src";
import { createCallerFactory, router, unscopedProcedure } from "../src/trpc";
import { lookupBarcode, resolveLimits, type LookupDeps } from "../src/catalog/lookup";

// Task 011 lookup flow on PGlite with the real migrations, a spy adapter, and a fake clock.

const UPC = "036000291452"; // GTIN-14 00036000291452
const GTIN = "00036000291452";
const T0 = new Date("2026-10-15T10:30:00Z"); // deliberately not hour-aligned
const HOUR = 3_600_000;
const SENTINEL_KEY = "sentinel-key-for-leak-tests-0000000000";

let t: TestDb;
let a: string;
let b: string;
let hA: string;
let hB: string;
let clock = T0;

function product(over: Partial<CatalogProduct> = {}): CatalogProduct {
  return {
    gtin14: GTIN,
    name: "Test Cereal",
    brand: "Test Brand",
    packageSize: { text: "18 ONZ", value: "510.29141625", unit: "g" },
    source: {
      provider: "usda_fdc",
      sourceId: "123",
      observedAt: clock,
      sourceModifiedOn: "2024-05-06",
    },
    ...over,
  };
}

class SpyAdapter implements CatalogAdapter {
  calls: string[] = [];
  next: AdapterResult | (() => Promise<AdapterResult>) = { kind: "found", product: product() };
  constructor(readonly provider = "usda_fdc") {}
  async lookup(gtin14: string): Promise<AdapterResult> {
    this.calls.push(gtin14);
    const n = this.next;
    if (typeof n === "function") return n();
    return n.kind === "found"
      ? {
          kind: "found",
          product: { ...n.product, gtin14, source: { ...n.product.source, observedAt: clock } },
        }
      : n;
  }
}

let spy: SpyAdapter;
const ctx = (authUserId: string, over: Partial<NonNullable<Context["catalog"]>> = {}): Context => ({
  db: t.db,
  session: { status: "active", authUserId },
  catalog: { adapter: spy, now: () => clock, ...over },
});
const lookup = (user: string, barcode = UPC, over: Partial<NonNullable<Context["catalog"]>> = {}) =>
  createCaller(ctx(user, over)).catalog.lookup({ barcode });
const rows = async (sqlText: string) => (await t.pg.query<Record<string, unknown>>(sqlText)).rows;

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "cat-a");
  b = await createAuthUser(t.pg, "cat-b");
  hA = (
    await createCaller({
      db: t.db,
      session: { status: "active", authUserId: a },
    }).account.bootstrap()
  ).householdId;
  hB = (
    await createCaller({
      db: t.db,
      session: { status: "active", authUserId: b },
    }).account.bootstrap()
  ).householdId;
});
afterAll(() => t.pg.close());

beforeEach(async () => {
  clock = T0;
  spy = new SpyAdapter();
  await t.pg.exec(
    "delete from catalog_products; delete from catalog_household_hours; delete from catalog_budget_hours;",
  );
});

describe("catalog.lookup: success and the DTO (AC1, AC6, AC8, AC14)", () => {
  it("returns a found product with its source, no quantity, and caches it", async () => {
    const r = await lookup(a);
    expect(r).toEqual({
      status: "found",
      cached: false,
      product: {
        gtin14: GTIN,
        name: "Test Cereal",
        brand: "Test Brand",
        packageSize: { text: "18 oz", ounceKind: "mass" },
        source: {
          provider: "usda_fdc",
          label: "USDA FoodData Central",
          citation: "Source: USDA FoodData Central",
          sourceId: "123",
          observedAt: "2026-10-15T10:00:00.000Z",
          sourceModifiedOn: "2024-05-06",
        },
        limitations: ["MANUFACTURER_SUPPLIED", "MAY_BE_STALE", "US_MARKET_ONLY"],
      },
    });
    // No quantity, fullness, amount, price, nutrition, allergen, image, or category field anywhere.
    expect(JSON.stringify(r)).not.toMatch(
      /quantity|fullness|amount|price|nutri|allergen|image|category|ingredient/i,
    );
    expect(spy.calls).toEqual([GTIN]);
    const stored = await rows("select * from catalog_products");
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      gtin14: GTIN,
      status: "found",
      package_text: "18 ONZ",
      package_unit: "g",
    });
  });

  it("serves the same DTO from the cache with cached: true and no provider call or budget use (AC7, AC9)", async () => {
    const first = await lookup(a);
    const second = await lookup(b, "0 36000-291452");
    expect(second).toEqual({ ...first, cached: true });
    expect(spy.calls).toHaveLength(1);
    expect((await rows("select lookups from catalog_budget_hours"))[0]!.lookups).toBe(1);
    // Another household's cache hit also costs the household nothing.
    expect(
      await rows(`select 1 from catalog_household_hours where household_id = '${hB}'`),
    ).toHaveLength(0);
  });

  it("serves an absent package size as null and keeps product text unmodified", async () => {
    spy.next = {
      kind: "found",
      product: product({ packageSize: null, brand: null, name: "MiXeD  Case" }),
    };
    const r = await lookup(a);
    expect(r.status === "found" && r.product).toMatchObject({
      packageSize: null,
      brand: null,
      name: "MiXeD  Case",
    });
  });
});

describe("catalog.lookup: cache lifetimes with an unaligned fake clock (AC7, QA M7)", () => {
  it("serves a found product until trunc(t0)+30 days, then calls the provider exactly once", async () => {
    await lookup(a);
    const expiry = new Date("2026-11-14T10:00:00Z").getTime();
    clock = new Date(expiry - 1);
    const early = await lookup(a);
    expect(early).toMatchObject({ status: "found", cached: true });
    expect(spy.calls).toHaveLength(1);
    clock = new Date(expiry);
    const late = await lookup(a);
    expect(late).toMatchObject({ status: "found", cached: false });
    expect(spy.calls).toHaveLength(2);
  });

  it("returns the same hour-truncated observedAt on the fresh and the cached path", async () => {
    const fresh = await lookup(a);
    const cached = await lookup(a);
    expect(fresh.status === "found" && fresh.product.source.observedAt).toBe(
      "2026-10-15T10:00:00.000Z",
    );
    expect(cached.status === "found" && cached.product.source.observedAt).toBe(
      "2026-10-15T10:00:00.000Z",
    );
  });

  it("remembers a miss for 24 hours from the truncated hour only", async () => {
    spy.next = { kind: "not_found" };
    expect(await lookup(a)).toEqual({ status: "not_found", cached: false });
    clock = new Date("2026-10-16T09:59:59.999Z");
    expect(await lookup(a)).toEqual({ status: "not_found", cached: true });
    expect(spy.calls).toHaveLength(1);
    clock = new Date("2026-10-16T10:00:00Z");
    spy.next = { kind: "found", product: product() };
    expect(await lookup(a)).toMatchObject({ status: "found", cached: false });
    expect(spy.calls).toHaveLength(2);
  });

  it("replaces a stale found answer with a fresh miss", async () => {
    await lookup(a);
    clock = new Date("2026-11-14T10:00:00Z");
    spy.next = { kind: "not_found" };
    expect(await lookup(a)).toEqual({ status: "not_found", cached: false });
    expect((await rows("select status, name from catalog_products"))[0]).toMatchObject({
      status: "not_found",
      name: null,
    });
  });
});

describe("catalog.lookup: failure never blocks entry (AC4, section 8 table)", () => {
  it.each([
    ["timeout", { kind: "unavailable", reason: "timeout" }],
    ["http", { kind: "unavailable", reason: "http" }],
    ["malformed", { kind: "unavailable", reason: "malformed" }],
    ["network", { kind: "unavailable", reason: "network" }],
  ] as const)("%s: unavailable, nothing cached, one budget unit used", async (_n, result) => {
    spy.next = result;
    expect(await lookup(a)).toEqual({ status: "unavailable" });
    expect(await rows("select 1 from catalog_products")).toHaveLength(0);
    expect((await rows("select lookups from catalog_budget_hours"))[0]!.lookups).toBe(1);
    spy.next = { kind: "found", product: product() };
    expect(await lookup(a)).toMatchObject({ status: "found" }); // Try again works
  });

  it("never serves a stale row when the refresh fails or no adapter exists (no stale serving)", async () => {
    await lookup(a);
    clock = new Date("2026-11-14T10:00:00Z"); // the found row has expired
    for (const next of [
      { kind: "unavailable", reason: "timeout" },
      { kind: "rate_limited" },
    ] as const) {
      spy.next = next;
      clock = new Date(clock.getTime() + 2 * HOUR); // clear a tripped breaker between cases
      expect(await lookup(a)).toEqual({ status: "unavailable" });
    }
    expect(await lookup(a, UPC, { adapter: null })).toEqual({ status: "unavailable" });
  });

  it("no adapter or key: unavailable with no budget used", async () => {
    expect(await lookup(a, UPC, { adapter: null })).toEqual({ status: "unavailable" });
    expect(await rows("select 1 from catalog_budget_hours")).toHaveLength(0);
  });

  it("an absent Context.catalog means unavailable too", async () => {
    const r = await createCaller({
      db: t.db,
      session: { status: "active", authUserId: a },
    }).catalog.lookup({ barcode: UPC });
    expect(r).toEqual({ status: "unavailable" });
  });

  it("a provider 429 trips the breaker for one hour, spanning the rest of the hour and the next", async () => {
    spy.next = { kind: "rate_limited" };
    expect(await lookup(a)).toEqual({ status: "unavailable" });
    expect(spy.calls).toHaveLength(1);
    expect((await rows("select lookups from catalog_budget_hours"))[0]!.lookups).toBe(1);
    spy.next = { kind: "found", product: product() };
    clock = new Date("2026-10-15T10:59:00Z");
    expect(await lookup(a)).toEqual({ status: "unavailable" });
    clock = new Date("2026-10-15T11:29:59Z");
    expect(await lookup(a)).toEqual({ status: "unavailable" });
    expect(spy.calls).toHaveLength(1);
    clock = new Date("2026-10-15T11:30:00Z");
    expect(await lookup(a)).toMatchObject({ status: "found" });
    expect(spy.calls).toHaveLength(2);
  });

  it("the per-household cap and the global budget refuse without a provider call (AC9)", async () => {
    const limits = { householdCapPerHour: 2, globalBudgetPerHour: 3 };
    const upcs = ["036000291452", "012000001239", "049000028911", "038000138416"];
    spy.next = { kind: "not_found" };
    expect(await lookup(a, upcs[0], { limits })).toMatchObject({ status: "not_found" });
    expect(await lookup(a, upcs[1], { limits })).toMatchObject({ status: "not_found" });
    expect(await lookup(a, upcs[2], { limits })).toEqual({ status: "unavailable" }); // household cap
    expect(spy.calls).toHaveLength(2);
    expect(await lookup(b, upcs[2], { limits })).toMatchObject({ status: "not_found" }); // 3rd global
    expect(await lookup(b, upcs[3], { limits })).toEqual({ status: "unavailable" }); // global spent
    expect(spy.calls).toHaveLength(3);
    // The refused household slot was given back: B used one, A used two.
    const counts = await rows("select household_id, lookups from catalog_household_hours");
    expect(Object.fromEntries(counts.map((r) => [r.household_id, r.lookups]))).toEqual({
      [hA]: 2,
      [hB]: 1,
    });
    // A cache hit still works when budgets are spent.
    expect(await lookup(a, upcs[0], { limits })).toMatchObject({
      status: "not_found",
      cached: true,
    });
    // The next UTC hour opens a fresh budget.
    clock = new Date("2026-10-15T11:00:00Z");
    expect(await lookup(b, upcs[3], { limits })).toMatchObject({ status: "not_found" });
  });
});

describe("catalog.lookup: input, order, and authorization (AC2, AC11)", () => {
  it.each([
    ["", "BARCODE_EMPTY"],
    ["abc", "BARCODE_NOT_DIGITS"],
    ["12345", "BARCODE_BAD_LENGTH"],
    ["036000291453", "BARCODE_BAD_CHECK_DIGIT"],
    ["0".repeat(41), "BARCODE_BAD_LENGTH"],
    ["036000291452".padEnd(60, " "), "BARCODE_BAD_LENGTH"],
  ])("rejects %j with %s before any I/O", async (barcode, message) => {
    await expect(lookup(a, barcode)).rejects.toMatchObject({ code: "BAD_REQUEST", message });
    expect(spy.calls).toHaveLength(0);
    expect(await rows("select 1 from catalog_budget_hours")).toHaveLength(0);
  });

  it("checks the session first, then the barcode, then the household", async () => {
    const out = createCaller({
      db: t.db,
      session: { status: "signed-out" },
      catalog: { adapter: spy, now: () => clock },
    });
    await expect(out.catalog.lookup({ barcode: "bad" })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "SIGNED_OUT",
    });
    const expired = createCaller({
      db: t.db,
      session: { status: "expired" },
      catalog: { adapter: spy, now: () => clock },
    });
    await expect(expired.catalog.lookup({ barcode: UPC })).rejects.toMatchObject({
      message: "SESSION_EXPIRED",
    });
    const orphan = await createAuthUser(t.pg, "cat-orphan");
    await expect(lookup(orphan, "bad")).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "BARCODE_NOT_DIGITS",
    });
    await expect(lookup(orphan)).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "NO_HOUSEHOLD",
    });
    expect(spy.calls).toHaveLength(0);
    expect(await rows("select 1 from catalog_budget_hours")).toHaveLength(0);
    expect(await rows("select 1 from catalog_products")).toHaveLength(0);
  });

  it("charges the caller's own household even when the input names another one", async () => {
    const caller = createCaller(ctx(a));
    await (caller.catalog.lookup as unknown as (i: unknown) => Promise<unknown>)({
      barcode: UPC,
      householdId: hB,
    });
    const counted = await rows("select household_id from catalog_household_hours");
    expect(counted.map((r) => r.household_id)).toEqual([hA]);
  });

  it("gives the lookup path no raw database connection (db is undefined, only the narrow capabilities exist)", async () => {
    const probe = router({
      probe: unscopedProcedure.query(({ ctx }) => ({
        db: ctx.db as unknown,
        keys: Object.keys(ctx.lookup).sort(),
        storeKeys: Object.keys(ctx.lookup.store).sort(),
      })),
    });
    const r = await createCallerFactory(probe)(ctx(a)).probe();
    expect(r.db).toBeUndefined();
    expect(r.keys).toEqual(["adapter", "limits", "now", "registry", "scoped", "store"]);
    expect(r.storeKeys).toEqual(["reserveLookup", "storeProduct", "tripBreaker"]);
  });
});

describe("catalog.lookup: the provider call is outside every transaction (QA M10)", () => {
  it("lets another query run on the single connection while the provider call is in flight", async () => {
    let probed = false;
    spy.next = async () => {
      const probe = t.pg.query("select 1").then(() => {
        probed = true;
      });
      await Promise.race([probe, new Promise((r) => setTimeout(r, 1500))]);
      return { kind: "not_found" };
    };
    expect(await lookup(a)).toMatchObject({ status: "not_found" });
    expect(probed).toBe(true);
  });
});

describe("catalog.lookup: logs and storage hold no barcode-by-user (AC8, QA L8)", () => {
  it("prints nothing carrying the barcode, GTIN, or key across every failure row", async () => {
    const out: string[] = [];
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      vi
        .spyOn(console, m)
        .mockImplementation((...args: unknown[]) => void out.push(args.map(String).join(" "))),
    );
    try {
      const rowsToTry: AdapterResult[] = [
        { kind: "rate_limited" },
        { kind: "unavailable", reason: "timeout" },
        { kind: "unavailable", reason: "malformed" },
        { kind: "not_found" },
        { kind: "found", product: product() },
      ];
      for (const r of rowsToTry) {
        clock = new Date(clock.getTime() + 2 * HOUR); // clear the breaker between rows
        spy.next = r;
        await lookup(a, `${UPC.slice(0, 3)}-${UPC.slice(3)}`, {
          limits: { householdCapPerHour: 30 },
        });
        await t.pg.exec("delete from catalog_products");
      }
      for (const bad of [UPC.replace(/\d$/, "9"), "x".repeat(50)])
        await lookup(a, bad).catch(() => undefined);
      // Store and reserve failures are logged counts-only, tested at the service level below.
      const text = out.join("\n");
      for (const secret of [UPC, GTIN, UPC.slice(0, 3), SENTINEL_KEY])
        expect(text).not.toContain(secret);
    } finally {
      spies.forEach((s) => s.mockRestore());
    }
  });

  it("shows the GTIN only in catalog_products, anywhere in the database", async () => {
    await lookup(a);
    const tables = (
      await rows(
        "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'",
      )
    ).map((r) => r.table_name as string);
    for (const name of tables) {
      const hit = await rows(
        `select count(*)::int n from public."${name}" t where t::text like '%${GTIN}%' or t::text like '%${UPC}%'`,
      );
      expect(hit[0]!.n, name).toBe(name === "catalog_products" ? 1 : 0);
    }
  });
});

describe("catalog.lookup: provider-neutral contract (AC12)", () => {
  it("stores and serves a second adapter with its own id, label, and citation, with no other change", async () => {
    const fake = new SpyAdapter("fake_off");
    fake.next = {
      kind: "found",
      product: product({
        source: {
          provider: "fake_off",
          sourceId: "x-9",
          observedAt: clock,
          sourceModifiedOn: null,
        },
      }),
    };
    const registry = {
      ...PROVIDER_REGISTRY,
      fake_off: {
        label: "Fake Open Source",
        citation: "Source: Fake Open Source",
        limitations: ["MANUFACTURER_SUPPLIED"] as const,
      },
    };
    const r = await lookup(a, UPC, { adapter: fake, registry });
    expect(r.status === "found" && r.product.source).toMatchObject({
      provider: "fake_off",
      label: "Fake Open Source",
      citation: "Source: Fake Open Source",
    });
    expect(r.status === "found" && r.product.limitations).toEqual(["MANUFACTURER_SUPPLIED"]);
    expect((await rows("select provider from catalog_products"))[0]!.provider).toBe("fake_off");
    const again = await lookup(b, UPC, { adapter: fake, registry });
    expect(again).toMatchObject({ status: "found", cached: true });
    expect(fake.calls).toHaveLength(1);
  });
});

describe("lookupBarcode: store failures (section 8 table)", () => {
  const deps = (over: Partial<LookupDeps>): LookupDeps => ({
    scoped: (fn) =>
      import("@smartpantry/database").then(({ withUserScope }) => withUserScope(t.db, a, fn)),
    store: {
      reserveLookup: (args) => reserveLookup(t.db, args),
      tripBreaker: (now) => tripBreaker(t.db, now),
      storeProduct: (input) => storeProduct(t.db, input),
    },
    adapter: spy,
    registry: PROVIDER_REGISTRY,
    now: () => clock,
    limits: resolveLimits(),
    ...over,
  });

  it("fails closed when the budget check fails: no provider call, counts-only log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await lookupBarcode(
      deps({
        store: {
          reserveLookup: async () => {
            throw new Error(`db down ${GTIN} ${SENTINEL_KEY}`);
          },
          tripBreaker: async () => undefined,
          storeProduct: async () => undefined,
        },
      }),
      a,
      UPC,
    );
    expect(r).toEqual({ status: "unavailable" });
    expect(spy.calls).toHaveLength(0);
    expect(log.mock.calls.flat().join(" ")).not.toMatch(
      new RegExp(`${GTIN}|${SENTINEL_KEY}|db down`),
    );
    log.mockRestore();
  });

  it("still returns the obtained answer, uncached, when the store write fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await lookupBarcode(
      deps({
        store: {
          reserveLookup: (args) => reserveLookup(t.db, args),
          tripBreaker: async () => undefined,
          storeProduct: async () => {
            throw new Error(`write ${GTIN}`);
          },
        },
      }),
      a,
      UPC,
    );
    expect(r).toMatchObject({ status: "found", cached: false });
    expect(log.mock.calls.flat().join(" ")).not.toContain(GTIN);
    log.mockRestore();
    expect(await rows("select 1 from catalog_products")).toHaveLength(0);
    expect((await rows("select lookups from catalog_budget_hours"))[0]!.lookups).toBe(1);
  });

  it("still answers unavailable when tripping the breaker fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    spy.next = { kind: "rate_limited" };
    const r = await lookupBarcode(
      deps({
        store: {
          reserveLookup: (args) => reserveLookup(t.db, args),
          tripBreaker: async () => {
            throw new Error("nope");
          },
          storeProduct: async () => undefined,
        },
      }),
      a,
      UPC,
    );
    expect(r).toEqual({ status: "unavailable" });
    log.mockRestore();
  });
});

describe("structure (QA structural tests)", () => {
  const root = join(__dirname, "..", "..", "..");
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      if (
        f.startsWith(".next") ||
        ["node_modules", "test-results", "coverage", ".turbo"].includes(f)
      )
        return [];
      const p = join(dir, f);
      return statSync(p).isDirectory() ? walk(p) : [p];
    });
  const sources = [...walk(join(root, "packages")), ...walk(join(root, "apps"))].filter(
    (f) => /\.(ts|tsx|mjs)$/.test(f) && !/\/(test|e2e)\//.test(f) && !f.endsWith(".d.ts"),
  );
  const rel = (f: string) => f.slice(root.length + 1);

  it("mentions the privileged functions only in catalog-store.ts and the migrations", () => {
    const offenders = sources
      .filter((f) => /private\.catalog_/.test(readFileSync(f, "utf8")))
      .map(rel);
    expect(offenders).toEqual(["packages/database/src/catalog-store.ts"]);
  });

  it("imports the three store functions only in the database index, the lookup wiring in trpc.ts, and the web is untouched", () => {
    const offenders = sources
      .filter((f) => /\b(reserveLookup|tripBreaker|storeProduct)\b/.test(readFileSync(f, "utf8")))
      .map(rel)
      .sort();
    expect(offenders).toEqual([
      "packages/api/src/catalog/lookup.ts",
      "packages/api/src/trpc.ts",
      "packages/database/src/catalog-store.ts",
      "packages/database/src/index.ts",
    ]);
  });

  it("never touches ctx.db in the catalog sources", () => {
    const catalog = sources.filter((f) => /packages\/api\/src\/catalog/.test(rel(f)));
    expect(catalog.length).toBeGreaterThanOrEqual(4);
    for (const f of catalog) expect(readFileSync(f, "utf8"), rel(f)).not.toMatch(/ctx\.db|\bdb\./);
  });

  it("uses unscopedProcedure exactly once, in the catalog router", () => {
    const users = sources
      .filter((f) => /\bunscopedProcedure\b/.test(readFileSync(f, "utf8")))
      .map(rel)
      .sort();
    expect(users).toEqual(["packages/api/src/catalog.ts", "packages/api/src/trpc.ts"]);
    expect(
      (
        readFileSync(join(root, "packages/api/src/catalog.ts"), "utf8").match(
          /unscopedProcedure/g,
        ) ?? []
      ).length,
    ).toBe(2); // import + one use
    expect(readFileSync(join(root, "packages/api/src/trpc.ts"), "utf8")).toMatch(
      /return next\(\{ ctx: \{ authUserId, lookup, db: undefined \} \}\)/,
    );
  });

  it("keeps the key module server-only and the key name out of the client bundle sources", () => {
    expect(readFileSync(join(root, "apps/web/lib/fdc-key.ts"), "utf8")).toMatch(
      /^import "server-only";/m,
    );
    for (const f of sources.filter(
      (p) => p.endsWith(".tsx") || /"use client"/.test(readFileSync(p, "utf8")),
    )) {
      expect(readFileSync(f, "utf8"), rel(f)).not.toMatch(/FDC_API_KEY|fdc-key|fdcApiKey/);
    }
  });

  it("keeps the provider key out of source, fixtures, and the API sources", () => {
    const files = [...sources, ...walk(join(root, "packages/api/test/fixtures"))];
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      expect(text, rel(f)).not.toMatch(/api_key=|DEMO_KEY|[A-Za-z0-9]{40}\b.*x-api-key/i);
    }
    // The adapter reads the key only from its constructor options.
    const adapter = readFileSync(join(root, "packages/api/src/catalog/fdc-adapter.ts"), "utf8");
    expect(adapter).not.toMatch(/process\.env/);
  });
});
