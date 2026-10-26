import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadMigrations, provisionAccount, withUserScope } from "../src";
import { createAuthUser, createTestDb, type TestDb } from "../src/testing";

// Migration 0011 (Task 019, AC15): ONE new table with its policies and grants. Nothing that already
// exists may change (Class A).

const m0011 = () => loadMigrations().find((m) => m.name === "0011_shopping_add_requests")!;
const TABLE = "shopping_add_requests";
const FP = "a".repeat(64);

type Pg = TestDb["pg"];
const qq = async (pg: Pg, text: string) => (await pg.query<Record<string, unknown>>(text)).rows;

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
    privileges: await q(
      `select table_name, grantee, privilege_type from information_schema.table_privileges where table_schema = 'public' order by 1, 2, 3`,
    ),
    columnPrivileges: await q(
      `select table_name, column_name, grantee, privilege_type from information_schema.column_privileges where table_schema = 'public' order by 1, 2, 3, 4`,
    ),
    rls: await q(
      `select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1`,
    ),
    policies: await q(
      `select polrelid::regclass::text t, polname, polcmd::text c, pg_get_expr(polqual, polrelid) u, pg_get_expr(polwithcheck, polrelid) w from pg_policy order by 1, 2`,
    ),
    constraints: await q(
      `select conrelid::regclass::text t, conname, pg_get_constraintdef(oid) d from pg_constraint where connamespace = 'public'::regnamespace order by 1, 2`,
    ),
    indexes: await q(
      `select tablename, indexname, indexdef from pg_indexes where schemaname = 'public' order by 1, 2`,
    ),
    triggers: await q(
      `select tgrelid::regclass::text t, tgname from pg_trigger where not tgisinternal order by 1, 2`,
    ),
    functions: await q(
      `select oid::regprocedure::text f, proacl::text a from pg_proc where pronamespace in ('private'::regnamespace, 'public'::regnamespace) order by 1`,
    ),
  };
}

describe("migration 0011 (shopping add requests): the file", () => {
  it("is one transaction that creates only the new table, its RLS, grants, and two policies", () => {
    const code = m0011().up.replace(/--.*$/gm, "");
    expect(code.trim().startsWith("begin;")).toBe(true);
    expect(code.trim().endsWith("commit;")).toBe(true);
    const statements = code
      .split(";")
      .map((s) => s.trim().replace(/\s+/g, " "))
      .filter((s) => s !== "" && s !== "begin" && s !== "commit");
    for (const s of statements)
      expect(s).toMatch(
        /^(create table public\.shopping_add_requests|alter table public\.shopping_add_requests enable row level security|revoke all on public\.shopping_add_requests from public, anon, authenticated|grant select, insert on public\.shopping_add_requests to authenticated|create policy shopping_add_requests_(select|insert) on public\.shopping_add_requests)/,
      );
    expect(statements).toHaveLength(6);
    expect(code.match(/references public\.(\w+)/g)!.sort()).toEqual([
      "references public.households",
      "references public.user_profiles",
    ]);
    expect(code).not.toMatch(/\bdrop\b|truncate|create function|grant execute/i);
  });

  it("rolls back with exactly one table drop", () => {
    const statements = m0011()
      .down.replace(/--.*$/gm, "")
      .split(";")
      .map((s) => s.trim().replace(/\s+/g, " "))
      .filter((s) => s !== "" && s !== "begin" && s !== "commit");
    expect(statements).toEqual(["drop table public.shopping_add_requests"]);
  });
});

describe("migration 0011: additive and reversible", () => {
  it("changes nothing that existed, and down returns the earlier schema, twice", async () => {
    const t = await createTestDb();
    await t.pg.exec(m0011().down);
    const before = await snapshot(t.pg);
    expect(before.tables.map((r) => r.table_name)).not.toContain(TABLE);
    for (let i = 0; i < 2; i++) {
      await t.pg.exec(m0011().up);
      const after = await snapshot(t.pg);
      const key = (r: Record<string, unknown>) => JSON.stringify(r);
      for (const k of Object.keys(before) as (keyof typeof before)[]) {
        const had = new Set(before[k].map(key));
        const has = new Set(after[k].map(key));
        expect(
          before[k].filter((r) => !has.has(key(r))),
          `removed from ${k}`,
        ).toEqual([]);
        for (const r of after[k].filter((r) => !had.has(key(r))))
          expect(JSON.stringify(r), `new row in ${k}`).toContain(TABLE);
      }
      await t.pg.exec(m0011().down);
      expect(await snapshot(t.pg)).toEqual(before);
    }
    await t.pg.close();
  });
});

describe("shopping_add_requests: constraints, row-level security, and grants", () => {
  let t: TestDb;
  let a: string;
  let b: string;
  let ha: string;
  let hb: string;
  let pa: string;
  let pb: string;
  const insert = (h: string, by: string, key: string, over = "") =>
    sql.raw(
      `insert into ${TABLE} (household_id, idempotency_key, request_fingerprint, added, merged, created_by)
         values ('${h}', '${key}', '${over || FP}', 1, 0, '${by}')`,
    );
  const k = () => crypto.randomUUID();

  beforeAll(async () => {
    t = await createTestDb();
    a = await createAuthUser(t.pg, "sar-a");
    b = await createAuthUser(t.pg, "sar-b");
    const ra = await withUserScope(t.db, a, provisionAccount);
    const rb = await withUserScope(t.db, b, provisionAccount);
    [ha, hb, pa, pb] = [ra.householdId, rb.householdId, ra.profileId, rb.profileId];
  });
  afterAll(() => t.pg.close());

  it("lets a member record and read their own household's keys only", async () => {
    const key = k();
    await withUserScope(t.db, a, (tx) => tx.execute(insert(ha, pa, key)));
    const own = await withUserScope(t.db, a, (tx) =>
      tx.execute(sql.raw(`select idempotency_key from ${TABLE}`)),
    );
    expect(JSON.stringify(own)).toContain(key);
    const other = await withUserScope(t.db, b, (tx) =>
      tx.execute(sql.raw(`select idempotency_key from ${TABLE}`)),
    );
    expect(JSON.stringify(other)).not.toContain(key);
  });

  it("refuses another household, another creator, a duplicate key, and bad values", async () => {
    const run = (who: string, h: string, by: string, key: string, fp = "") =>
      withUserScope(t.db, who, (tx) => tx.execute(insert(h, by, key, fp)));
    await expect(run(a, hb, pa, k())).rejects.toThrow();
    await expect(run(a, ha, pb, k())).rejects.toThrow();
    const key = k();
    await run(a, ha, pa, key);
    await expect(run(a, ha, pa, key)).rejects.toThrow();
    await run(b, hb, pb, key); // the same key in another household is independent
    await expect(run(a, ha, pa, k(), "z".repeat(64))).rejects.toThrow(); // 64 non-hex characters
    await expect(run(a, ha, pa, k(), "a".repeat(63))).rejects.toThrow();
    for (const bad of ["-1, 0", "61, 0", "30, 31"])
      await expect(
        withUserScope(t.db, a, (tx) =>
          tx.execute(
            sql.raw(
              `insert into ${TABLE} (household_id, idempotency_key, request_fingerprint, added, merged, created_by)
                 values ('${ha}', '${k()}', '${FP}', ${bad}, '${pa}')`,
            ),
          ),
        ),
      ).rejects.toThrow();
  });

  it("allows no update or delete, and denies anon and public", async () => {
    await expect(
      withUserScope(t.db, a, (tx) => tx.execute(sql.raw(`update ${TABLE} set added = 2`))),
    ).rejects.toThrow();
    await expect(
      withUserScope(t.db, a, (tx) => tx.execute(sql.raw(`delete from ${TABLE}`))),
    ).rejects.toThrow();
    await expect(
      t.db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('role', 'anon', true)`);
        await tx.execute(sql.raw(`select * from ${TABLE}`));
      }),
    ).rejects.toThrow();
    const grants = await qq(
      t.pg,
      `select grantee, privilege_type from information_schema.table_privileges where table_name = '${TABLE}' order by 1, 2`,
    );
    expect(grants.filter((g) => g.grantee !== "postgres")).toEqual([
      { grantee: "authenticated", privilege_type: "INSERT" },
      { grantee: "authenticated", privilege_type: "SELECT" },
    ]);
  });

  it("removes a household's records with the household", async () => {
    const c = await createAuthUser(t.pg, "sar-c");
    const rc = await withUserScope(t.db, c, provisionAccount);
    await withUserScope(t.db, c, (tx) => tx.execute(insert(rc.householdId, rc.profileId, k())));
    await t.pg.exec(`delete from households where id = '${rc.householdId}'`);
    expect(
      (
        await qq(
          t.pg,
          `select count(*)::int n from ${TABLE} where household_id = '${rc.householdId}'`,
        )
      )[0]!.n,
    ).toBe(0);
  });
});
