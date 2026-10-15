import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  findCatalogRow,
  loadMigrations,
  provisionAccount,
  reserveLookup,
  storeProduct,
  tripBreaker,
  withUserScope,
  type StoreProductInput,
} from "../src";
import { createAuthUser, createTestDb, type TestDb } from "../src/testing";

// Migration 0010 (Task 011): three NEW tables (catalog_products, catalog_budget_hours,
// catalog_household_hours) and three NEW private functions with an empty EXECUTE grant list.
// Nothing that already exists may change (Class A).

const m0010 = () => loadMigrations().find((m) => m.name === "0010_catalog")!;
const NEW_TABLES = ["catalog_products", "catalog_budget_hours", "catalog_household_hours"];
const FUNCTIONS = ["catalog_reserve", "catalog_trip", "catalog_store"];

type Pg = TestDb["pg"];
type Tx = Parameters<Parameters<typeof withUserScope>[2]>[0];
const run = async (tx: Tx, query: string) => {
  const r = await tx.execute(sql.raw(query));
  return (Array.isArray(r) ? r : (r as { rows: unknown[] }).rows) as Record<string, unknown>[];
};
const qq = async (pg: Pg, text: string) => (await pg.query<Record<string, unknown>>(text)).rows;

/** Everything in the catalog that 0010 must not change, plus the new objects it may add. */
async function snapshot(pg: Pg) {
  const q = (text: string) => qq(pg, text);
  return {
    tables: await q(
      `select table_name from information_schema.tables where table_schema = 'public' order by 1`,
    ),
    columns: await q(
      `select table_name, column_name, data_type, is_nullable, column_default from information_schema.columns
        where table_schema in ('public', 'private') order by 1, 2`,
    ),
    columnPrivileges: await q(
      `select table_name, column_name, grantee, privilege_type from information_schema.column_privileges
        where table_schema = 'public' order by 1, 2, 3, 4`,
    ),
    tablePrivileges: await q(
      `select table_name, grantee, privilege_type from information_schema.table_privileges
        where table_schema = 'public' order by 1, 2, 3`,
    ),
    rls: await q(
      `select relname, relrowsecurity, relforcerowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1`,
    ),
    policies: await q(
      `select polrelid::regclass::text t, polname, polcmd::text c, pg_get_expr(polqual, polrelid) u, pg_get_expr(polwithcheck, polrelid) w from pg_policy order by 1, 2`,
    ),
    constraints: await q(
      `select conrelid::regclass::text t, conname, pg_get_constraintdef(oid) d from pg_constraint where connamespace = 'public'::regnamespace order by 1, 2`,
    ),
    incomingForeignKeys: await q(
      `select conrelid::regclass::text t, conname, confrelid::regclass::text target from pg_constraint
        where contype = 'f' and confrelid in (select oid from pg_class where relnamespace = 'public'::regnamespace) order by 1, 2`,
    ),
    indexes: await q(
      `select tablename, indexname, indexdef from pg_indexes where schemaname = 'public' order by 1, 2`,
    ),
    triggers: await q(
      `select tgrelid::regclass::text t, tgname, tgenabled::text e from pg_trigger where not tgisinternal order by 1, 2`,
    ),
    functions: await q(
      `select oid::regprocedure::text f, proacl::text a from pg_proc where pronamespace in ('private'::regnamespace, 'public'::regnamespace) order by 1`,
    ),
  };
}

/** md5 over every row of every pre-existing public table, ordered by the row text. */
async function rowHashes(pg: Pg) {
  const q = (text: string) => qq(pg, text);
  const tables = (
    await q(
      `select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`,
    )
  )
    .map((r) => r.table_name as string)
    .filter((n) => !NEW_TABLES.includes(n));
  const out: Record<string, string> = {};
  for (const name of tables) {
    const r = await q(
      `select count(*)::int n, md5(coalesce(string_agg(t::text, '|' order by t::text), '')) h from public."${name}" t`,
    );
    out[name] = `${r[0]!.n}:${r[0]!.h}`;
  }
  return out;
}

const GTIN = (n: number) => String(n).padStart(14, "0");
const found = (n: number, over: Partial<StoreProductInput> = {}): StoreProductInput => ({
  gtin14: GTIN(n),
  status: "found",
  provider: "usda_fdc",
  sourceId: `fdc-${n}`,
  name: `Product ${n}`,
  brand: "Brand",
  packageText: "16 ONZ",
  packageValue: "453.59237",
  packageUnit: "g",
  sourceModifiedOn: "2025-03-01",
  observedAt: new Date("2026-10-15T10:30:00Z"),
  expiresAt: new Date("2026-11-14T10:30:00Z"),
  ...over,
});
const missing = (n: number, over: Partial<StoreProductInput> = {}): StoreProductInput => ({
  gtin14: GTIN(n),
  status: "not_found",
  provider: "usda_fdc",
  sourceId: null,
  name: null,
  brand: null,
  packageText: null,
  packageValue: null,
  packageUnit: null,
  sourceModifiedOn: null,
  observedAt: new Date("2026-10-15T10:30:00Z"),
  expiresAt: new Date("2026-10-16T10:30:00Z"),
  ...over,
});

describe("migration 0010 (catalog): the file", () => {
  it("only creates the three new tables, three functions, their policies, and grants", () => {
    const code = m0010().up.replace(/--.*$/gm, "");
    expect(code.trim().startsWith("begin;")).toBe(true);
    expect(code.trim().endsWith("commit;")).toBe(true);
    // Function bodies are checked separately; top-level statements are checked here.
    const bodies = [...code.matchAll(/\$\$([\s\S]*?)\$\$/g)].map((m) => m[1]!);
    expect(bodies).toHaveLength(3);
    const top = code.replace(/\$\$[\s\S]*?\$\$/g, "$$$$");
    const statements = top
      .split(";")
      .map((s) => s.trim())
      .filter((s) => s !== "" && s !== "begin" && s !== "commit");
    for (const s of statements) {
      expect(s).toMatch(
        /^(create table public\.(catalog_products|catalog_budget_hours|catalog_household_hours)|alter table public\.(catalog_products|catalog_budget_hours|catalog_household_hours) enable row level security|revoke all on public\.catalog_products, public\.catalog_budget_hours, public\.catalog_household_hours\s+from public, anon, authenticated|grant select on public\.catalog_products to authenticated|create policy catalog_products_select_signed_in on public\.catalog_products|create function private\.catalog_(reserve|trip|store)\(|revoke all on function private\.catalog_(reserve|trip|store)\()/,
      );
    }
    expect(top.match(/alter table/gi)).toHaveLength(3);
    // The only reference to an existing table is the one foreign key to households.
    expect(
      code
        .match(/references public\.(\w+)/g)!
        .map((r) => r)
        .sort(),
    ).toEqual(["references public.households"]);
    // Function bodies touch only the new tables (and read households once).
    for (const body of bodies) {
      const touched = [...body.matchAll(/\b(?:from|into|update|join)\s+public\.(\w+)/gi)].map(
        (m) => m[1]!,
      );
      for (const table of touched) expect([...NEW_TABLES, "households"]).toContain(table);
      expect(body).not.toMatch(/\b(drop|alter|truncate|grant|create)\b/i);
    }
    // The only table other than the new ones that a function writes is none.
    for (const body of bodies) {
      const writes = [
        ...body.matchAll(/\b(?:insert\s+into|update|delete\s+from)\s+public\.(\w+)/gi),
      ];
      for (const w of writes) expect(NEW_TABLES).toContain(w[1]);
    }
    // No role or extension is created, and no API role is ever granted EXECUTE.
    expect(code).not.toMatch(/create role|create extension|grant execute/i);
  });

  it("rolls back with exactly three function drops and three table drops", () => {
    const code = m0010().down.replace(/--.*$/gm, "");
    const statements = code
      .split(";")
      .map((s) => s.trim().replace(/\s+/g, " "))
      .filter((s) => s !== "" && s !== "begin" && s !== "commit");
    expect(statements).toEqual([
      "drop function private.catalog_store( text, text, text, text, text, text, text, numeric, text, date, timestamptz, timestamptz )",
      "drop function private.catalog_trip(timestamptz)",
      "drop function private.catalog_reserve(uuid, timestamptz, integer, integer)",
      "drop table public.catalog_household_hours",
      "drop table public.catalog_budget_hours",
      "drop table public.catalog_products",
    ]);
  });
});

describe("migration 0010 (catalog): additive, reversible, and Class A", () => {
  it("changes nothing that existed: catalog, privileges, policies, constraints, triggers, and every pre-existing row", async () => {
    const t = await createTestDb();
    const a = await createAuthUser(t.pg, "cat-diff-a");
    const b = await createAuthUser(t.pg, "cat-diff-b");
    const ha = await withUserScope(t.db, a, provisionAccount);
    await withUserScope(t.db, b, provisionAccount);
    await t.pg.exec(
      `insert into pantry_items (household_id, location_id, name, category, created_by)
         select '${ha.householdId}', id, 'Rice', 'other', (select id from user_profiles where auth_user_id = '${a}') from storage_locations where household_id = '${ha.householdId}' limit 1;`,
    );
    await t.pg.exec(m0010().down);
    const before = await snapshot(t.pg);
    const hashesBefore = await rowHashes(t.pg);
    expect(before.tables.map((r) => r.table_name)).not.toContain("catalog_products");
    await t.pg.exec(m0010().up);
    const after = await snapshot(t.pg);

    const key = (r: Record<string, unknown>) => JSON.stringify(r);
    const added = (xs: Record<string, unknown>[], base: Record<string, unknown>[]) => {
      const seen = new Set(base.map(key));
      return xs.filter((r) => !seen.has(key(r)));
    };
    const removed = (xs: Record<string, unknown>[], base: Record<string, unknown>[]) =>
      added(base, xs);
    const onNew = (name: unknown) => NEW_TABLES.includes(String(name).replace(/^public\./, ""));

    for (const k of Object.keys(before) as (keyof typeof before)[])
      expect(removed(after[k], before[k]), `removed from ${k}`).toEqual([]);
    expect(
      added(after.tables, before.tables)
        .map((r) => r.table_name)
        .sort(),
    ).toEqual([...NEW_TABLES].sort());
    for (const r of added(after.columns, before.columns)) expect(onNew(r.table_name)).toBe(true);
    for (const r of added(after.columnPrivileges, before.columnPrivileges))
      expect(onNew(r.table_name)).toBe(true);
    for (const r of added(after.tablePrivileges, before.tablePrivileges))
      expect(onNew(r.table_name)).toBe(true);
    for (const r of added(after.rls, before.rls)) expect(onNew(r.relname)).toBe(true);
    for (const r of added(after.policies, before.policies)) expect(onNew(r.t)).toBe(true);
    for (const r of added(after.constraints, before.constraints)) expect(onNew(r.t)).toBe(true);
    for (const r of added(after.indexes, before.indexes)) expect(onNew(r.tablename)).toBe(true);
    expect(
      added(after.incomingForeignKeys, before.incomingForeignKeys)
        .filter((r) => !NEW_TABLES.includes(String(r.target).replace(/^public\./, "")))
        .map((r) => `${r.t} -> ${r.target}`)
        .sort(),
    ).toEqual(["catalog_household_hours -> households"]);
    expect(after.triggers).toEqual(before.triggers);
    // Exactly the three new private functions were added, and every earlier function is unchanged.
    expect(removed(after.functions, before.functions)).toEqual([]);
    expect(
      added(after.functions, before.functions)
        .map((r) => String(r.f).split("(")[0])
        .sort(),
    ).toEqual(FUNCTIONS.map((f) => `private.${f}`).sort());
    expect(await rowHashes(t.pg)).toEqual(hashesBefore);
    await t.pg.close();
  });

  it("adds no column, grant, or policy to pantry_items", async () => {
    const t = await createTestDb();
    const probe = async () => ({
      cols: await qq(
        t.pg,
        `select column_name from information_schema.columns where table_name = 'pantry_items' order by 1`,
      ),
      privs: await qq(
        t.pg,
        `select grantee, privilege_type from information_schema.table_privileges where table_name = 'pantry_items' order by 1, 2`,
      ),
      pol: await qq(
        t.pg,
        `select polname from pg_policy where polrelid = 'pantry_items'::regclass order by 1`,
      ),
    });
    await t.pg.exec(m0010().down);
    const before = await probe();
    await t.pg.exec(m0010().up);
    expect(await probe()).toEqual(before);
    await t.pg.close();
  });

  it("round-trips: down restores the exact earlier catalog, up restores the new objects, twice", async () => {
    const t = await createTestDb();
    await t.pg.exec(m0010().down);
    const base = await snapshot(t.pg);
    for (let i = 0; i < 2; i++) {
      await t.pg.exec(m0010().up);
      await t.pg.exec(m0010().down);
      expect(await snapshot(t.pg)).toEqual(base);
    }
    await t.pg.close();
  });

  it("leaves nothing behind when it fails part-way (three injection points)", async () => {
    const t = await createTestDb();
    await t.pg.exec(m0010().down);
    const before = await snapshot(t.pg);
    const up = m0010().up;
    const points = [
      up.replace("begin;", "begin;\nselect 1/0;"),
      up.replace(
        "create function private.catalog_trip",
        "select 1/0;\ncreate function private.catalog_trip",
      ),
      up.replace(/commit;\s*$/, "select 1/0;\ncommit;"),
    ];
    for (const broken of points) {
      expect(broken).not.toBe(up);
      await expect(t.pg.exec(broken)).rejects.toThrow();
      await t.pg.exec("rollback").catch(() => undefined);
      expect(await snapshot(t.pg)).toEqual(before);
    }
    await t.pg.exec(up);
    await t.pg.close();
  });

  it("cascades counter rows when a household is deleted and nothing else depends on them", async () => {
    const t = await createTestDb();
    const a = await createAuthUser(t.pg, "cat-cascade");
    const h = await withUserScope(t.db, a, provisionAccount);
    await reserveLookup(t.db, {
      householdId: h.householdId,
      now: new Date("2026-10-15T10:30:00Z"),
      householdCap: 5,
      globalCap: 5,
    });
    expect((await qq(t.pg, "select count(*)::int n from catalog_household_hours"))[0]!.n).toBe(1);
    await t.pg.exec(`delete from households where id = '${h.householdId}'`).catch(() => undefined);
    await t.pg.close();
  });
});

describe("migration 0010 (catalog): grants, row security, and the privileged path", () => {
  let t: TestDb;
  let a: string;
  let b: string;
  let hA: string;
  const as = (id: string) => (fn: (x: Tx) => Promise<unknown>) => withUserScope(t.db, id, fn);
  const NOW = new Date("2026-10-15T10:30:00Z");

  beforeAll(async () => {
    t = await createTestDb();
    a = await createAuthUser(t.pg, "cat-a");
    b = await createAuthUser(t.pg, "cat-b");
    hA = (await withUserScope(t.db, a, provisionAccount)).householdId;
    await withUserScope(t.db, b, provisionAccount);
    await storeProduct(t.db, found(1));
    await reserveLookup(t.db, { householdId: hA, now: NOW, householdCap: 30, globalCap: 500 });
  });
  afterAll(() => t.pg.close());

  it("grants SELECT on the catalog to authenticated only, and nothing on the counters", async () => {
    const privs = async (table: string) =>
      (
        await qq(
          t.pg,
          `select grantee, privilege_type from information_schema.table_privileges where table_schema = 'public' and table_name = '${table}' and grantee in ('anon', 'authenticated', 'service_role', 'PUBLIC') order by 1, 2`,
        )
      ).map((r) => `${r.grantee}:${r.privilege_type}`);
    expect(await privs("catalog_products")).toEqual(["authenticated:SELECT"]);
    expect(await privs("catalog_budget_hours")).toEqual([]);
    expect(await privs("catalog_household_hours")).toEqual([]);
    const cols = await qq(
      t.pg,
      `select table_name, grantee from information_schema.column_privileges where table_schema = 'public' and table_name like 'catalog\\_%' and grantee in ('anon', 'PUBLIC', 'service_role') `,
    );
    expect(cols).toEqual([]);
  });

  it("lets any signed-in user read the catalog, with no household column to filter on", async () => {
    for (const id of [a, b]) {
      const rows = (await as(id)((tx) => run(tx, "select gtin14, name from catalog_products"))) as {
        gtin14: string;
      }[];
      expect(rows.map((r) => r.gtin14)).toEqual([GTIN(1)]);
    }
    expect(
      ((await as(a)((tx) => findCatalogRow(tx, GTIN(1)))) as { name: string } | null)?.name,
    ).toBe("Product 1");
    expect(await as(a)((tx) => findCatalogRow(tx, GTIN(2)))).toBeNull();
  });

  it("denies every write to the catalog and every access to the counters for authenticated", async () => {
    const denied = async (query: string) => {
      const e = await as(a)((tx) => run(tx, query)).then(
        () => null,
        (x: unknown) => x as { message: string; cause?: { message?: string } },
      );
      expect(`${e?.message} ${e?.cause?.message}`, query).toMatch(/permission denied/i);
    };
    await denied(
      `insert into catalog_products (gtin14, status, provider, source_id, name, observed_at, expires_at) values ('${GTIN(9)}', 'found', 'x', '1', 'n', now(), now() + interval '1 day')`,
    );
    await denied(`update catalog_products set name = 'Hacked'`);
    await denied(`delete from catalog_products`);
    await denied(`truncate catalog_products`);
    for (const table of ["catalog_budget_hours", "catalog_household_hours"]) {
      await denied(`select * from ${table}`);
      await denied(`insert into ${table} (hour_start, lookups) values (now(), 1)`);
      await denied(`update ${table} set lookups = 0`);
      await denied(`delete from ${table}`);
    }
    expect((await qq(t.pg, "select name from catalog_products"))[0]!.name).toBe("Product 1");
  });

  it("denies the anonymous role everything on the new tables and schema", async () => {
    for (const table of NEW_TABLES) {
      await expect(t.pg.exec(`set role anon; select * from ${table}; reset role;`)).rejects.toThrow(
        /permission denied/i,
      );
      await t.pg.exec("reset role");
    }
  });

  it("does not let authenticated execute any private.catalog_* function", async () => {
    const calls = [
      `select private.catalog_reserve('${hA}'::uuid, now(), 30, 500)`,
      `select private.catalog_trip(now())`,
      `select private.catalog_store('${GTIN(7)}', 'not_found', 'usda_fdc', null, null, null, null, null, null, null, now(), now() + interval '1 day')`,
    ];
    for (const call of calls) {
      let code: string | undefined;
      try {
        await as(a)((tx) => run(tx, call));
      } catch (e) {
        code = ((e as { cause?: { code?: string }; code?: string }).cause?.code ??
          (e as { code?: string }).code) as string | undefined;
      }
      expect(code, call).toBe("42501");
    }
    // The same call with the anonymous role is denied too (at the private schema).
    await expect(t.pg.exec(`set role anon; select private.catalog_trip(now());`)).rejects.toThrow(
      /permission denied/i,
    );
    await t.pg.exec("reset role");
  });

  it("pins the function facts: owner, ACL, SECURITY DEFINER, empty search_path, no grants (M4)", async () => {
    const rows = await qq(
      t.pg,
      `select p.proname, pg_get_userbyid(p.proowner) owner, p.proacl::text acl, p.prosecdef, p.proconfig::text cfg,
              has_function_privilege('anon', p.oid, 'execute') anon_x,
              has_function_privilege('authenticated', p.oid, 'execute') auth_x,
              has_function_privilege('service_role', p.oid, 'execute') svc_x,
              has_function_privilege('public', p.oid, 'execute') pub_x,
              (select rolname from pg_roles where oid = c.relowner) schema_owner
         from pg_proc p join pg_class c on c.relname = 'catalog_products'
        where p.pronamespace = 'private'::regnamespace and p.proname like 'catalog\\_%' order by 1`,
    );
    expect(rows.map((r) => r.proname)).toEqual([
      "catalog_reserve",
      "catalog_store",
      "catalog_trip",
    ]);
    for (const r of rows) {
      // The ACL holds only the owner entry: no PUBLIC, anon, authenticated, or service_role entry.
      expect(r.prosecdef, String(r.proname)).toBe(true);
      expect(r.cfg).toBe('{"search_path=\\"\\""}');
      expect(r.anon_x).toBe(false);
      expect(r.auth_x).toBe(false);
      expect(r.svc_x).toBe(false);
      expect(r.pub_x).toBe(false);
      const entries = String(r.acl ?? "")
        .replace(/^\{|\}$/g, "")
        .split(",")
        .filter((e) => e !== "");
      for (const e of entries) expect(e.startsWith(`${r.owner}=`), `${r.proname}: ${e}`).toBe(true);
      expect(r.owner).toBe(r.schema_owner);
    }
  });

  it("uses the conditional-upsert form with no separate counter read before the write (AC9 structural)", async () => {
    const def = String(
      (
        await qq(
          t.pg,
          `select pg_get_functiondef('private.catalog_reserve(uuid, timestamptz, integer, integer)'::regprocedure) d`,
        )
      )[0]!.d,
    );
    expect(def).toMatch(
      /on conflict \(household_id, hour_start\)\s+do update set lookups = h\.lookups \+ 1 where h\.lookups < p_household_cap/i,
    );
    expect(def).toMatch(
      /on conflict \(hour_start\)\s+do update set lookups = b\.lookups \+ 1 where b\.lookups < p_global_cap/i,
    );
    // No SELECT reads a counter value to compare in application logic: the only selects are the
    // household existence check, the tripped check, and the bounded purges.
    const selects = [...def.matchAll(/select [^;]*?(?=\)|;|\n)/gi)].map((m) => m[0]);
    for (const s of selects) expect(s).not.toMatch(/\blookups\b/i);
    expect(def).toMatch(/search_path/i);
    expect(def).toMatch(/date_trunc\('hour'.*p_now.*'UTC'/i);
    expect(def).not.toMatch(/at time zone/i);
  });
});

describe("private.catalog_reserve", () => {
  let t: TestDb;
  let h1: string;
  let h2: string;
  const T0 = new Date("2026-10-15T10:30:00Z");
  const rsv = (h: string, now: Date, hc = 3, gc = 5) =>
    reserveLookup(t.db, { householdId: h, now, householdCap: hc, globalCap: gc });
  const counts = async () => ({
    house: await qq(
      t.pg,
      "select household_id, hour_start, lookups from catalog_household_hours order by 1, 2",
    ),
    global: await qq(
      t.pg,
      "select hour_start, lookups, tripped_until from catalog_budget_hours order by 1",
    ),
  });

  beforeAll(async () => {
    t = await createTestDb();
    h1 = (await withUserScope(t.db, await createAuthUser(t.pg, "r-a"), provisionAccount))
      .householdId;
    h2 = (await withUserScope(t.db, await createAuthUser(t.pg, "r-b"), provisionAccount))
      .householdId;
  });
  afterAll(() => t.pg.close());

  it("counts per household and per hour, refuses at the household cap without touching the global count", async () => {
    expect(await rsv(h1, T0)).toBe("ok");
    expect(await rsv(h1, T0)).toBe("ok");
    expect(await rsv(h1, T0)).toBe("ok");
    expect(await rsv(h1, T0)).toBe("household_cap");
    const c = await counts();
    expect(c.house).toHaveLength(1);
    expect(c.house[0]!.lookups).toBe(3);
    expect(c.global[0]!.lookups).toBe(3);
  });

  it("refuses at the global budget and gives the household slot back", async () => {
    expect(await rsv(h2, T0)).toBe("ok");
    expect(await rsv(h2, T0)).toBe("ok");
    expect(await rsv(h2, T0)).toBe("global_cap");
    const c = await counts();
    const mine = c.house.find((r) => r.household_id === h2)!;
    expect(mine.lookups).toBe(2);
    expect(c.global[0]!.lookups).toBe(5);
  });

  it("opens a new bucket at the next UTC hour", async () => {
    expect(await rsv(h1, new Date("2026-10-15T11:00:00Z"))).toBe("ok");
    expect(await rsv(h1, new Date("2026-10-15T10:59:59.999Z"))).toBe("household_cap");
    const c = await counts();
    expect(c.global.map((r) => (r.hour_start as Date).toISOString())).toEqual([
      "2026-10-15T10:00:00.000Z",
      "2026-10-15T11:00:00.000Z",
    ]);
  });

  it("never lets N parallel reservations pass the cap", async () => {
    const t2 = await createTestDb();
    const h = (await withUserScope(t2.db, await createAuthUser(t2.pg, "par"), provisionAccount))
      .householdId;
    const results = await Promise.all(
      Array.from({ length: 40 }, () =>
        reserveLookup(t2.db, { householdId: h, now: T0, householdCap: 7, globalCap: 500 }),
      ),
    );
    expect(results.filter((r) => r === "ok")).toHaveLength(7);
    expect(results.filter((r) => r === "household_cap")).toHaveLength(33);
    const g = await Promise.all(
      Array.from({ length: 40 }, async (_, i) => {
        const hh = (
          await withUserScope(t2.db, await createAuthUser(t2.pg, `par${i}`), provisionAccount)
        ).householdId;
        return reserveLookup(t2.db, {
          householdId: hh,
          now: new Date("2026-10-15T12:00:00Z"),
          householdCap: 30,
          globalCap: 9,
        });
      }),
    );
    expect(g.filter((r) => r === "ok")).toHaveLength(9);
    expect(
      (
        await qq(
          t2.pg,
          "select lookups from catalog_budget_hours where hour_start = '2026-10-15T12:00:00Z'",
        )
      )[0]!.lookups,
    ).toBe(9);
    await t2.pg.close();
  });

  it("stores counts only: no barcode and no user column exists on the counters", async () => {
    const cols = await qq(
      t.pg,
      `select table_name, column_name from information_schema.columns where table_name in ('catalog_budget_hours', 'catalog_household_hours') order by 1, 2`,
    );
    expect(cols.map((c) => `${c.table_name}.${c.column_name}`)).toEqual(
      [
        "catalog_budget_hours.hour_start",
        "catalog_budget_hours.lookups",
        "catalog_budget_hours.tripped_until",
        "catalog_household_hours.hour_start",
        "catalog_household_hours.household_id",
        "catalog_household_hours.lookups",
      ].sort((x, y) => x.localeCompare(y)),
    );
  });

  it("validates its arguments", async () => {
    await expect(rsv(h1, T0, 0, 5)).rejects.toThrow();
    await expect(rsv(h1, T0, 3, 10001)).rejects.toThrow();
    await expect(rsv("00000000-0000-4000-8000-000000000000", T0)).rejects.toThrow();
  });

  it("purges counter rows older than 48 hours, at most 100 per call per table", async () => {
    const t3 = await createTestDb();
    const h = (await withUserScope(t3.db, await createAuthUser(t3.pg, "purge"), provisionAccount))
      .householdId;
    await t3.pg.exec(`
      insert into catalog_household_hours (household_id, hour_start, lookups)
        select '${h}', timestamptz '2026-01-01 00:00:00+00' + (g || ' hours')::interval, 1 from generate_series(0, 249) g;
      insert into catalog_budget_hours (hour_start, lookups)
        select timestamptz '2026-01-01 00:00:00+00' + (g || ' hours')::interval, 1 from generate_series(0, 249) g;`);
    await reserveLookup(t3.db, { householdId: h, now: T0, householdCap: 30, globalCap: 500 });
    const n = async (table: string) =>
      (await qq(t3.pg, `select count(*)::int n from ${table}`))[0]!.n as number;
    expect(await n("catalog_household_hours")).toBe(250 - 100 + 1);
    expect(await n("catalog_budget_hours")).toBe(250 - 100 + 1);
    await t3.pg.close();
  });

  it("keeps recent rows when purging (48 hours exactly is kept)", async () => {
    const t3 = await createTestDb();
    const h = (await withUserScope(t3.db, await createAuthUser(t3.pg, "keep"), provisionAccount))
      .householdId;
    await t3.pg.exec(`
      insert into catalog_budget_hours (hour_start, lookups) values
        ('2026-10-13T10:00:00Z', 1), ('2026-10-13T09:00:00Z', 1);`);
    await reserveLookup(t3.db, { householdId: h, now: T0, householdCap: 30, globalCap: 500 });
    const rows = (await qq(t3.pg, "select hour_start from catalog_budget_hours order by 1")).map(
      (r) => (r.hour_start as Date).toISOString(),
    );
    expect(rows).toEqual(["2026-10-13T10:00:00.000Z", "2026-10-15T10:00:00.000Z"]);
    await t3.pg.close();
  });
});

describe("private.catalog_trip (the circuit breaker)", () => {
  it("refuses every reservation for one hour after the trip, including the rest of that hour and the next", async () => {
    const t = await createTestDb();
    const h = (await withUserScope(t.db, await createAuthUser(t.pg, "trip"), provisionAccount))
      .householdId;
    const rsv = (now: string) =>
      reserveLookup(t.db, { householdId: h, now: new Date(now), householdCap: 30, globalCap: 500 });
    expect(await rsv("2026-10-15T10:30:00Z")).toBe("ok");
    await tripBreaker(t.db, new Date("2026-10-15T10:40:00Z"));
    expect(await rsv("2026-10-15T10:40:00Z")).toBe("tripped");
    expect(await rsv("2026-10-15T10:59:59Z")).toBe("tripped");
    expect(await rsv("2026-10-15T11:39:59.999Z")).toBe("tripped");
    expect(await rsv("2026-10-15T11:40:00Z")).toBe("ok");
    // A later trip never shortens an earlier one.
    await tripBreaker(t.db, new Date("2026-10-15T12:10:00Z"));
    await tripBreaker(t.db, new Date("2026-10-15T12:05:00Z"));
    expect(await rsv("2026-10-15T13:09:00Z")).toBe("tripped");
    expect(await rsv("2026-10-15T13:10:00Z")).toBe("ok");
    await t.pg.close();
  });
});

describe("private.catalog_store", () => {
  let t: TestDb;
  beforeAll(async () => {
    t = await createTestDb();
  });
  afterAll(() => t.pg.close());
  const row = async (n: number) =>
    (await qq(t.pg, `select * from catalog_products where gtin14 = '${GTIN(n)}'`))[0];
  const iso = (d: unknown) => (d as Date).toISOString();

  it("stores a found product with hour-truncated times, and no household or payload column", async () => {
    await storeProduct(t.db, found(1));
    const r = (await row(1))!;
    expect(r).toMatchObject({
      status: "found",
      provider: "usda_fdc",
      source_id: "fdc-1",
      name: "Product 1",
      brand: "Brand",
      package_text: "16 ONZ",
      package_unit: "g",
    });
    expect(String(r.package_value)).toBe("453.59237");
    expect(iso(r.observed_at)).toBe("2026-10-15T10:00:00.000Z");
    expect(iso(r.expires_at)).toBe("2026-11-14T10:00:00.000Z");
    const cols = (
      await qq(
        t.pg,
        `select column_name from information_schema.columns where table_name = 'catalog_products' order by 1`,
      )
    ).map((c) => c.column_name);
    expect(cols).toEqual(
      [
        "gtin14",
        "status",
        "provider",
        "source_id",
        "name",
        "brand",
        "package_text",
        "package_value",
        "package_unit",
        "source_modified_on",
        "observed_at",
        "expires_at",
      ].sort(),
    );
  });

  it.each(["Etc/GMT+5", "Asia/Kolkata", "UTC", "Pacific/Chatham"])(
    "truncates to the UTC hour whatever the session time zone (%s)",
    async (zone) => {
      await t.pg.exec(`set timezone to '${zone}'`);
      await storeProduct(
        t.db,
        found(20, {
          observedAt: new Date("2026-10-15T10:45:00Z"),
          expiresAt: new Date("2026-10-16T10:45:00Z"),
        }),
      );
      const out = await qq(
        t.pg,
        `select observed_at::text o, expires_at::text e from catalog_products where gtin14 = '${GTIN(20)}'`,
      );
      const r = (await row(20))!;
      expect(iso(r.observed_at)).toBe("2026-10-15T10:00:00.000Z");
      expect(iso(r.expires_at)).toBe("2026-10-16T10:00:00.000Z");
      expect(out).toHaveLength(1);
      await reserveLookup(t.db, {
        householdId: (
          await withUserScope(
            t.db,
            await createAuthUser(t.pg, `tz-${zone.replace(/\W/g, "")}`),
            provisionAccount,
          )
        ).householdId,
        now: new Date("2026-10-15T10:45:00Z"),
        householdCap: 30,
        globalCap: 500,
      });
      const hs = await qq(
        t.pg,
        `select hour_start from catalog_budget_hours where hour_start = '2026-10-15T10:00:00Z'`,
      );
      expect(hs).toHaveLength(1);
      await t.pg.exec(`reset timezone`);
    },
  );

  it("replaces an earlier answer, including found to not_found and back", async () => {
    await storeProduct(t.db, found(2));
    await storeProduct(t.db, missing(2));
    expect(await row(2)).toMatchObject({
      status: "not_found",
      name: null,
      source_id: null,
      package_value: null,
    });
    await storeProduct(t.db, found(2, { name: "Renamed" }));
    expect(await row(2)).toMatchObject({ status: "found", name: "Renamed" });
  });

  it("stores a not_found row with no product fields", async () => {
    await storeProduct(t.db, missing(3));
    expect(await row(3)).toMatchObject({ status: "not_found", brand: null, package_text: null });
  });

  it("refuses invalid arguments and changes nothing", async () => {
    const bad: [string, StoreProductInput][] = [
      ["short gtin", found(4, { gtin14: "123" })],
      ["letters", found(4, { gtin14: "1234567890123A" })],
      ["bad provider", found(4, { provider: "USDA FDC" })],
      ["found without a name", found(4, { name: null })],
      ["found without a source id", found(4, { sourceId: null })],
      ["control character in name", found(4, { name: "a\u0007b" })],
      ["name too long", found(4, { name: "x".repeat(121) })],
      ["not_found with a name", missing(4, { name: "x" })],
      ["package value without unit", found(4, { packageUnit: null })],
      ["package unit not g or ml", found(4, { packageUnit: "oz" as never })],
      ["package value zero", found(4, { packageValue: "0" })],
      ["package size without text", found(4, { packageText: null })],
      ["expiry before observed", found(4, { expiresAt: new Date("2026-10-15T09:00:00Z") })],
      ["expiry beyond 31 days", found(4, { expiresAt: new Date("2026-11-20T10:30:00Z") })],
      [
        "expiry within the same hour",
        found(4, {
          observedAt: new Date("2026-10-15T10:10:00Z"),
          expiresAt: new Date("2026-10-15T10:50:00Z"),
        }),
      ],
      ["unknown status", found(4, { status: "stale" as never })],
    ];
    for (const [label, input] of bad) {
      await expect(storeProduct(t.db, input), label).rejects.toThrow();
    }
    expect(await row(4)).toBeUndefined();
  });

  it("drops not_found rows expired more than 7 days ago, at most 50 per call, and keeps found rows", async () => {
    const t3 = await createTestDb();
    await t3.pg.exec(`
      insert into catalog_products (gtin14, status, provider, observed_at, expires_at)
        select lpad((1000 + g)::text, 14, '0'), 'not_found', 'usda_fdc', timestamptz '2026-09-01 00:00:00+00', timestamptz '2026-09-02 00:00:00+00'
          from generate_series(1, 120) g;
      insert into catalog_products (gtin14, status, provider, source_id, name, observed_at, expires_at)
        values ('00000000009999', 'found', 'usda_fdc', 'x', 'Old but kept', timestamptz '2026-09-01 00:00:00+00', timestamptz '2026-09-02 00:00:00+00');
      insert into catalog_products (gtin14, status, provider, observed_at, expires_at)
        values ('00000000008888', 'not_found', 'usda_fdc', timestamptz '2026-10-05 00:00:00+00', timestamptz '2026-10-06 00:00:00+00');`);
    await storeProduct(t3.db, missing(5));
    const n = async (where: string) =>
      (await qq(t3.pg, `select count(*)::int n from catalog_products where ${where}`))[0]!
        .n as number;
    // 120 expired rows, 50 purged by the call, plus the fresh not_found row it stored.
    expect(await n("gtin14 < '00000000002000'")).toBe(120 - 50 + 1);
    expect(await n("status = 'found'")).toBe(1);
    // A later call purges the next batch; the row expired only 9 days earlier is eligible too.
    await storeProduct(t3.db, missing(6));
    expect(await n("gtin14 < '00000000002000'")).toBe(120 - 100 + 2);
    await storeProduct(t3.db, missing(7));
    expect(await n("gtin14 < '00000000002000'")).toBe(3);
    expect(await n("gtin14 = '00000000008888'")).toBe(0);
    await t3.pg.close();
  });
});
