import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadMigrations, provisionAccount, withUserScope, type Db } from "../src";
import { createAuthUser, createTestDb, type TestDb } from "../src/testing";

let t: TestDb;
let a: string;
let b: string;
let householdA: string;
let householdB: string;
let profileA: string;
let profileB: string;
let versionId: string;

async function rows(db: Db, authUserId: string, query: string) {
  return withUserScope(db, authUserId, async (tx) => {
    const r = await tx.execute(sql.raw(query));
    return (Array.isArray(r) ? r : (r as { rows: unknown[] }).rows) as Record<string, unknown>[];
  });
}
const key = () => crypto.randomUUID();
const fp = "a".repeat(64);
const insertCook = (
  who: string,
  household: string,
  profile: string,
  k = key(),
  version = versionId,
) =>
  rows(
    t.db,
    who,
    `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
     values ('${household}', '${version}', 4, '${profile}', '${k}', '${fp}') returning id`,
  );
const cause = (e: unknown) => String((e as { cause?: unknown }).cause ?? e);

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "cook-a");
  b = await createAuthUser(t.pg, "cook-b");
  householdA = (await withUserScope(t.db, a, provisionAccount)).householdId;
  householdB = (await withUserScope(t.db, b, provisionAccount)).householdId;
  profileA = (await rows(t.db, a, "select id from user_profiles"))[0]!.id as string;
  profileB = (await rows(t.db, b, "select id from user_profiles"))[0]!.id as string;
  versionId = (
    await t.pg.query<{ v: string }>(
      "select current_version_id v from recipes where visibility = 'curated' limit 1",
    )
  ).rows[0]!.v;
});
afterAll(() => t.pg.close());

describe("cooking_records: privileges and row-level security", () => {
  it("grants authenticated exactly select, insert, and an update limited to the undone columns", async () => {
    const g = await t.pg.query<{ privilege_type: string }>(
      `select privilege_type from information_schema.role_table_grants
       where table_name = 'cooking_records' and grantee = 'authenticated' order by 1`,
    );
    // Update is column-limited, so it appears below and not as a table-level privilege.
    expect(g.rows.map((r) => r.privilege_type)).toEqual(["INSERT", "SELECT"]);
    const cols = await t.pg.query<{ column_name: string }>(
      `select column_name from information_schema.column_privileges
       where table_name = 'cooking_records' and grantee = 'authenticated' and privilege_type = 'UPDATE' order by 1`,
    );
    expect(cols.rows.map((r) => r.column_name)).toEqual(["undone_at", "undone_by"]);
    const open = await t.pg.query<{ n: number }>(
      `select count(*)::int n from information_schema.role_table_grants
       where table_name = 'cooking_records' and grantee in ('anon', 'PUBLIC')`,
    );
    expect(open.rows[0]!.n).toBe(0);
  });

  it("denies the anon role", async () => {
    await expect(
      t.db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('role', 'anon', true)`);
        await tx.execute(sql.raw("select * from cooking_records"));
      }),
    ).rejects.toThrow();
  });

  it("lets a member create a record and hides it from another household", async () => {
    const created = await insertCook(a, householdA, profileA);
    expect(created).toHaveLength(1);
    expect((await rows(t.db, a, "select * from cooking_records")).length).toBeGreaterThan(0);
    expect(await rows(t.db, b, "select * from cooking_records")).toHaveLength(0);
  });

  it("rejects a record for another household, a spoofed creator, and a duplicate key", async () => {
    await expect(insertCook(a, householdB, profileA)).rejects.toThrow();
    await expect(insertCook(a, householdA, profileB)).rejects.toThrow();
    const k = key();
    await insertCook(a, householdA, profileA, k);
    await expect(insertCook(a, householdA, profileA, k)).rejects.toThrow();
    // The same key in another household is a different record, not a collision.
    await expect(insertCook(b, householdB, profileB, k)).resolves.toHaveLength(1);
  });

  it("rejects a record that is already marked undone, an unknown version, and a bad fingerprint", async () => {
    await expect(
      rows(
        t.db,
        a,
        `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint, undone_at, undone_by)
         values ('${householdA}', '${versionId}', 4, '${profileA}', '${key()}', '${fp}', now(), '${profileA}')`,
      ),
    ).rejects.toThrow();
    await expect(insertCook(a, householdA, profileA, key(), crypto.randomUUID())).rejects.toThrow();
    await expect(
      rows(
        t.db,
        a,
        `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
         values ('${householdA}', '${versionId}', 4, '${profileA}', '${key()}', 'short')`,
      ),
    ).rejects.toThrow();
    await expect(
      rows(
        t.db,
        a,
        `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
         values ('${householdA}', '${versionId}', 0, '${profileA}', '${key()}', '${fp}')`,
      ),
    ).rejects.toThrow();
  });

  it("allows marking a cook undone exactly once, by the caller, and never clearing it", async () => {
    const id = (await insertCook(a, householdA, profileA))[0]!.id as string;
    // Not as someone else, and not without a marker.
    await expect(
      rows(
        t.db,
        a,
        `update cooking_records set undone_at = now(), undone_by = '${profileB}' where id = '${id}'`,
      ),
    ).rejects.toThrow();
    await rows(
      t.db,
      a,
      `update cooking_records set undone_at = now(), undone_by = '${profileA}' where id = '${id}'`,
    );
    // Once set it cannot be cleared or changed (the update policy only sees records not yet undone).
    await rows(
      t.db,
      a,
      `update cooking_records set undone_at = null, undone_by = null where id = '${id}'`,
    ).catch(() => undefined);
    const after = await rows(t.db, a, `select undone_at from cooking_records where id = '${id}'`);
    expect(after[0]!.undone_at).not.toBeNull();
    // Another household cannot touch it.
    await rows(
      t.db,
      b,
      `update cooking_records set undone_at = now(), undone_by = '${profileB}' where id = '${id}'`,
    ).catch(() => undefined);
    // Other columns are not updatable at all.
    await expect(
      rows(t.db, a, `update cooking_records set servings = 9 where id = '${id}'`),
    ).rejects.toSatisfy((e: unknown) => /permission denied/.test(cause(e)));
  });

  it("has no delete privilege", async () => {
    await expect(rows(t.db, a, "delete from cooking_records")).rejects.toSatisfy((e: unknown) =>
      /permission denied/.test(cause(e)),
    );
  });
});

describe("inventory_events link", () => {
  it("accepts a link to the same household's cook and rejects another household's", async () => {
    const cookA = (await insertCook(a, householdA, profileA))[0]!.id as string;
    const cookB = (await insertCook(b, householdB, profileB))[0]!.id as string;
    const insertEvent = (cook: string | null) =>
      rows(
        t.db,
        a,
        `insert into inventory_events (household_id, actor_user_id, event_type, cooking_record_id)
         values ('${householdA}', '${profileA}', 'add', ${cook === null ? "null" : `'${cook}'`}) returning id`,
      );
    await expect(insertEvent(null)).resolves.toHaveLength(1);
    await expect(insertEvent(cookA)).resolves.toHaveLength(1);
    await expect(insertEvent(cookB)).rejects.toThrow();
    await expect(insertEvent(crypto.randomUUID())).rejects.toThrow();
  });
});

describe("household deletion", () => {
  it("cascades cooking records and their linked events", async () => {
    const fresh = await createTestDb();
    const u = await createAuthUser(fresh.pg, "cook-cascade");
    const h = (await withUserScope(fresh.db, u, provisionAccount)).householdId;
    const prof = (await rows(fresh.db, u, "select id from user_profiles"))[0]!.id as string;
    const v = (
      await fresh.pg.query<{ v: string }>(
        "select current_version_id v from recipes where visibility = 'curated' limit 1",
      )
    ).rows[0]!.v;
    const cook = (
      await rows(
        fresh.db,
        u,
        `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
         values ('${h}', '${v}', 2, '${prof}', '${key()}', '${fp}') returning id`,
      )
    )[0]!.id as string;
    await rows(
      fresh.db,
      u,
      `insert into inventory_events (household_id, actor_user_id, event_type, cooking_record_id) values ('${h}', '${prof}', 'add', '${cook}')`,
    );
    await fresh.pg.exec(`delete from households where id = '${h}'`);
    const left = await fresh.pg.query<{ n: number }>(
      "select (select count(*)::int from cooking_records) + (select count(*)::int from inventory_events) n",
    );
    expect(left.rows[0]!.n).toBe(0);
    await fresh.pg.close();
  });
});

describe("migration 0007", () => {
  const m0007 = () => loadMigrations().find((m) => m.name === "0007_cooking")!;

  it("is additive: one new table, one nullable column, one foreign key, one partial index", () => {
    const up = m0007().up;
    expect(up.match(/create table/g)).toHaveLength(1);
    // Every statement that alters an existing table (comments removed).
    const code = up.replace(/--.*$/gm, "");
    const alters = code.match(/alter table public\.[a-z_]+[^;]*;/g) ?? [];
    const existing = alters.filter((a) => !a.startsWith("alter table public.cooking_records"));
    expect(existing).toHaveLength(2);
    for (const a of existing) {
      expect(a).toMatch(/^alter table public\.inventory_events\s+add (column|constraint)/);
      expect(a).not.toMatch(/not null|default|drop|alter column|type /i);
    }
    expect(code).not.toMatch(/\bdrop\b|alter policy|\bdelete from\b|\bupdate public\./i);
    expect(code).toMatch(/add column cooking_record_id uuid;/);
  });

  it("rolls back cleanly even with cook events present, keeping the events", async () => {
    const fresh = await createTestDb();
    const u = await createAuthUser(fresh.pg, "cook-down");
    const h = (await withUserScope(fresh.db, u, provisionAccount)).householdId;
    const prof = (await rows(fresh.db, u, "select id from user_profiles"))[0]!.id as string;
    const v = (
      await fresh.pg.query<{ v: string }>(
        "select current_version_id v from recipes where visibility = 'curated' limit 1",
      )
    ).rows[0]!.v;
    const cook = (
      await rows(
        fresh.db,
        u,
        `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
         values ('${h}', '${v}', 2, '${prof}', '${key()}', '${fp}') returning id`,
      )
    )[0]!.id as string;
    await rows(
      fresh.db,
      u,
      `insert into inventory_events (household_id, actor_user_id, event_type, cooking_record_id) values ('${h}', '${prof}', 'consume', '${cook}')`,
    );
    const before = (
      await fresh.pg.query<{ n: number }>("select count(*)::int n from inventory_events")
    ).rows[0]!.n;
    await fresh.pg.exec(m0007().down);
    const after = (
      await fresh.pg.query<{ n: number }>("select count(*)::int n from inventory_events")
    ).rows[0]!.n;
    expect(after).toBe(before);
    const gone = await fresh.pg.query<{ n: number }>(
      `select (select count(*)::int from information_schema.tables where table_name = 'cooking_records')
            + (select count(*)::int from information_schema.columns where table_name = 'inventory_events' and column_name = 'cooking_record_id') n`,
    );
    expect(gone.rows[0]!.n).toBe(0);
    // And it can be applied again.
    await fresh.pg.exec(m0007().up);
    await fresh.pg.close();
  });

  it("leaves nothing behind when it fails part-way", async () => {
    const fresh = await createTestDb();
    await fresh.pg.exec(m0007().down);
    const broken = m0007().up.replace(
      "create policy cooking_records_insert",
      "select 1/0;\ncreate policy cooking_records_insert",
    );
    expect(broken).not.toBe(m0007().up);
    await expect(fresh.pg.exec(broken)).rejects.toThrow();
    await fresh.pg.exec("rollback").catch(() => undefined);
    const left = await fresh.pg.query<{ n: number }>(
      `select (select count(*)::int from information_schema.tables where table_name = 'cooking_records')
            + (select count(*)::int from information_schema.columns where table_name = 'inventory_events' and column_name = 'cooking_record_id') n`,
    );
    expect(left.rows[0]!.n).toBe(0);
    await fresh.pg.close();
  });

  it("matches the Drizzle schema", async () => {
    const cols = await t.pg.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_name = 'cooking_records' order by 1",
    );
    const { cookingRecords } = await import("../src/schema");
    const names = Object.values(cookingRecords)
      .filter((c): c is { name: string } => typeof c === "object" && c !== null && "name" in c)
      .map((c) => c.name)
      .sort();
    expect(names).toEqual(cols.rows.map((r) => r.column_name));
  });
});
