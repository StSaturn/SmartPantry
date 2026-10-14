import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { loadMigrations, provisionAccount, withUserScope } from "../src";
import { createAuthUser, createTestDb } from "../src/testing";

// Migration 0008 (Task 009): four nullable package-size columns on pantry_items and one
// column-level grant for exactly those columns. Everything else must be untouched.

const m0008 = () => loadMigrations().find((m) => m.name === "0008_package_size")!;
const NEW = [
  "package_size_value",
  "package_size_unit",
  "package_size_display_unit",
  "package_size_text",
];

type Tx = Parameters<Parameters<typeof withUserScope>[2]>[0];
const run = async (tx: Tx, query: string) => {
  const r = await tx.execute(sql.raw(query));
  return (Array.isArray(r) ? r : (r as { rows: unknown[] }).rows) as Record<string, unknown>[];
};

/** A snapshot of everything 0008 must not change. */
async function snapshot(pg: { query: <T>(q: string) => Promise<{ rows: T[] }> }) {
  const q = async (text: string) => (await pg.query<Record<string, unknown>>(text)).rows;
  return {
    columns: await q(
      `select table_name, column_name, data_type, is_nullable, column_default from information_schema.columns
        where table_schema in ('public', 'private') order by 1, 2`,
    ),
    privileges: await q(
      `select table_name, column_name, grantee, privilege_type from information_schema.column_privileges
        where table_schema = 'public' order by 1, 2, 3, 4`,
    ),
    tablePrivileges: await q(
      `select table_name, grantee, privilege_type from information_schema.table_privileges
        where table_schema = 'public' order by 1, 2, 3`,
    ),
    policies: await q(
      `select polrelid::regclass::text t, polname, polcmd::text c, pg_get_expr(polqual, polrelid) u, pg_get_expr(polwithcheck, polrelid) w from pg_policy order by 1, 2`,
    ),
    constraints: await q(
      `select conrelid::regclass::text t, conname, pg_get_constraintdef(oid) d from pg_constraint where connamespace = 'public'::regnamespace order by 1, 2`,
    ),
    triggers: await q(
      `select tgrelid::regclass::text t, tgname, tgenabled::text e from pg_trigger where not tgisinternal order by 1, 2`,
    ),
    functions: await q(
      `select oid::regprocedure::text f, proacl::text a from pg_proc where pronamespace in ('private'::regnamespace) order by 1`,
    ),
  };
}

describe("migration 0008 (package size)", () => {
  it("is strictly additive on its face: one alter, one grant for the new columns, nothing else", () => {
    const code = m0008().up.replace(/--.*$/gm, "");
    expect(code.match(/alter table/gi)).toHaveLength(1);
    expect(code).toMatch(/alter table public\.pantry_items/);
    expect(code.match(/add column/gi)).toHaveLength(4);
    for (const c of NEW) expect(code).toContain(c);
    expect(code.match(/\bgrant\b/gi)).toHaveLength(1);
    expect(code).toMatch(
      /grant update \(package_size_value, package_size_unit, package_size_display_unit, package_size_text\)\s+on public\.pantry_items to authenticated/,
    );
    // The split trigger: no CHECK, default, NOT NULL, backfill, index, policy, trigger, drop, or rewrite.
    expect(code).not.toMatch(
      /\bcheck\b|\bdefault\b|not null|\bdrop\b|\bdelete\b|\bupdate public\.|create (unique )?index|create (policy|trigger|table|function)|alter policy|revoke|\btruncate\b|\busing\b/i,
    );
    expect(code.trim().startsWith("begin;")).toBe(true);
    expect(code.trim().endsWith("commit;")).toBe(true);
  });

  it("changes only the four columns and their four column grants, and leaves existing rows alone", async () => {
    const fresh = await createTestDb();
    const u = await createAuthUser(fresh.pg, "pkg-diff");
    await withUserScope(fresh.db, u, provisionAccount);
    await fresh.pg.exec(m0008().down);
    // An existing item written before 0008, with a Task 008 style event.
    const item = await withUserScope(fresh.db, u, async (x) => {
      const h = (await run(x, "select household_id from household_members limit 1"))[0]!
        .household_id as string;
      const prof = (await run(x, "select id from user_profiles"))[0]!.id as string;
      const loc = (await run(x, "select id from storage_locations limit 1"))[0]!.id as string;
      return (
        await run(
          x,
          `insert into pantry_items (household_id, location_id, name, quantity_value, quantity_unit, display_unit, original_text, confidence, created_by)
           values ('${h}', '${loc}', 'Old rice', '1000', 'g', 'kg', '1 kg', 'confirmed', '${prof}') returning id`,
        )
      )[0]!.id as string;
    });
    const rowHash = async () =>
      (
        await fresh.pg.query<{ h: string }>(
          `select md5(string_agg(t.*::text, '|' order by id)) h from (select id, household_id, location_id, name, quantity_value, quantity_unit, display_unit, fullness, original_text, confidence, quantity_issues, expiry_date, notes, archived_at, created_by, created_at, updated_at from pantry_items) t`,
        )
      ).rows[0]!.h;
    const before = await snapshot(fresh.pg);
    const rowsBefore = await rowHash();
    await fresh.pg.exec(m0008().up);
    const after = await snapshot(fresh.pg);

    const added = (
      rows: Record<string, unknown>[],
      key: (r: Record<string, unknown>) => string,
      base: Record<string, unknown>[],
    ) => {
      const seen = new Set(base.map(key));
      return rows.filter((r) => !seen.has(key(r)));
    };
    const newCols = added(after.columns, (r) => `${r.table_name}.${r.column_name}`, before.columns);
    expect(newCols.map((r) => `${r.table_name}.${r.column_name}`).sort()).toEqual(
      NEW.map((c) => `pantry_items.${c}`).sort(),
    );
    for (const c of newCols) expect(c).toMatchObject({ is_nullable: "YES", column_default: null });
    expect(
      before.columns.every((c) =>
        after.columns.some((a) => JSON.stringify(a) === JSON.stringify(c)),
      ),
    ).toBe(true);

    const newPriv = added(after.privileges, (r) => JSON.stringify(r), before.privileges);
    expect(
      newPriv.every(
        (r) => NEW.includes(r.column_name as string) && r.table_name === "pantry_items",
      ),
    ).toBe(true);
    expect(
      newPriv.filter((r) => r.privilege_type === "UPDATE" && r.grantee === "authenticated"),
    ).toHaveLength(4);
    expect(newPriv.filter((r) => r.grantee === "anon" || r.grantee === "PUBLIC")).toHaveLength(0);
    // Every pre-existing privilege is still there, unchanged.
    expect(
      before.privileges.every((p) =>
        after.privileges.some((a) => JSON.stringify(a) === JSON.stringify(p)),
      ),
    ).toBe(true);
    expect(after.tablePrivileges).toEqual(before.tablePrivileges);
    expect(after.policies).toEqual(before.policies);
    expect(after.constraints).toEqual(before.constraints);
    expect(after.triggers).toEqual(before.triggers);
    expect(after.functions).toEqual(before.functions);

    expect(await rowHash()).toBe(rowsBefore);
    const row = (
      await fresh.pg.query<Record<string, unknown>>(
        `select ${NEW.join(", ")} from pantry_items where id = '${item}'`,
      )
    ).rows[0]!;
    expect(Object.values(row).every((v) => v === null)).toBe(true);
    await fresh.pg.close();
  });

  it("lets a member set a package size on their own item, and nobody else", async () => {
    const t = await createTestDb();
    const a = await createAuthUser(t.pg, "pkg-a");
    const b = await createAuthUser(t.pg, "pkg-b");
    const own = await withUserScope(t.db, a, provisionAccount);
    await withUserScope(t.db, b, provisionAccount);
    const item = await withUserScope(t.db, a, async (x) => {
      const prof = (await run(x, "select id from user_profiles"))[0]!.id as string;
      const loc = (await run(x, "select id from storage_locations limit 1"))[0]!.id as string;
      return (
        await run(
          x,
          `insert into pantry_items (household_id, location_id, name, created_by, package_size_value, package_size_unit, package_size_display_unit, package_size_text)
           values ('${own.householdId}', '${loc}', 'Flour', '${prof}', '1000', 'g', 'kg', '1 kg') returning id`,
        )
      )[0]!.id as string;
    });
    const set = `update pantry_items set package_size_value = '500', package_size_unit = 'g', package_size_display_unit = 'g', package_size_text = '500 g' where id = '${item}' returning id`;
    expect(await withUserScope(t.db, a, (x) => run(x, set))).toHaveLength(1);
    // Another household's member updates zero rows (row-level security).
    expect(await withUserScope(t.db, b, (x) => run(x, set))).toHaveLength(0);
    expect(
      await withUserScope(t.db, b, (x) =>
        run(x, `select * from pantry_items where id = '${item}'`),
      ),
    ).toHaveLength(0);
    // The anonymous role has no access to the table at all.
    await expect(
      t.db.transaction(async (x) => {
        await x.execute(sql`select set_config('role', 'anon', true)`);
        await x.execute(
          sql.raw(`update pantry_items set package_size_value = '1' where id = '${item}'`),
        );
      }),
    ).rejects.toThrow();
    // Existing column grants did not widen: a protected column is still not updatable.
    await expect(
      withUserScope(t.db, a, (x) =>
        run(x, `update pantry_items set household_id = household_id where id = '${item}'`),
      ),
    ).rejects.toThrow();
    await t.pg.close();
  });

  it("rolls back cleanly (data loss only for package sizes) and applies again", async () => {
    const t = await createTestDb();
    const u = await createAuthUser(t.pg, "pkg-down");
    const h = await withUserScope(t.db, u, provisionAccount);
    await withUserScope(t.db, u, async (x) => {
      const prof = (await run(x, "select id from user_profiles"))[0]!.id as string;
      const loc = (await run(x, "select id from storage_locations limit 1"))[0]!.id as string;
      await run(
        x,
        `insert into pantry_items (household_id, location_id, name, created_by, package_size_value, package_size_unit) values ('${h.householdId}', '${loc}', 'Sized', '${prof}', '500', 'g')`,
      );
    });
    const events = (await t.pg.query<{ n: number }>("select count(*)::int n from inventory_events"))
      .rows[0]!.n;
    await t.pg.exec(m0008().down);
    const cols = (
      await t.pg.query<{ n: number }>(
        `select count(*)::int n from information_schema.columns where table_name = 'pantry_items' and column_name like 'package_size%'`,
      )
    ).rows[0]!.n;
    expect(cols).toBe(0);
    expect(
      (await t.pg.query<{ n: number }>("select count(*)::int n from pantry_items")).rows[0]!.n,
    ).toBe(1);
    expect(
      (await t.pg.query<{ n: number }>("select count(*)::int n from inventory_events")).rows[0]!.n,
    ).toBe(events);
    await t.pg.exec(m0008().up);
    expect(
      (await t.pg.query<{ v: string | null }>("select package_size_value v from pantry_items"))
        .rows[0]!.v,
    ).toBeNull();
    await t.pg.close();
  });

  it("leaves nothing behind when it fails part-way", async () => {
    const t = await createTestDb();
    await t.pg.exec(m0008().down);
    const before = await snapshot(t.pg);
    const broken = m0008().up.replace("grant update", "select 1/0;\ngrant update");
    await expect(t.pg.exec(broken)).rejects.toThrow();
    await t.pg.exec("rollback").catch(() => undefined);
    expect(await snapshot(t.pg)).toEqual(before);
    await t.pg.exec(m0008().up);
    await t.pg.close();
  });

  it("does not disturb the Task 008 integrity triggers: a forged cook is still refused with 0008 applied", async () => {
    const t = await createTestDb();
    const u = await createAuthUser(t.pg, "pkg-0007");
    const h = await withUserScope(t.db, u, provisionAccount);
    const version = (
      await t.pg.query<{ v: string }>(
        "select current_version_id v from recipes where visibility = 'curated' limit 1",
      )
    ).rows[0]!.v;
    await expect(
      withUserScope(t.db, u, async (x) => {
        const prof = (await run(x, "select id from user_profiles"))[0]!.id as string;
        await run(
          x,
          `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint) values ('${h.householdId}', '${version}', 4, '${prof}', gen_random_uuid(), '${"a".repeat(64)}')`,
        );
      }),
    ).rejects.toThrow();
    const triggers = (
      await t.pg.query<{ n: number }>(
        "select count(*)::int n from pg_trigger where tgname in ('cooking_records_integrity','cooking_deductions_integrity','cooking_deductions_guard')",
      )
    ).rows[0]!.n;
    expect(triggers).toBe(3);
    await t.pg.close();
  });
});
