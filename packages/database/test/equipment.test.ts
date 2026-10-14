import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CURATED_EQUIPMENT_TAGS, CURATED_RECIPES, EQUIPMENT_TYPES } from "@smartpantry/domain";
import { loadMigrations, provisionAccount, withUserScope } from "../src";
import { createAuthUser, createTestDb, type TestDb } from "../src/testing";

// Migration 0009 (Task 010): three NEW tables (equipment_types, household_equipment, recipe_equipment),
// their policies, grants, and seed rows. Nothing that already exists may change (Class A).

const m0009 = () => loadMigrations().find((m) => m.name === "0009_equipment")!;
const NEW_TABLES = ["equipment_types", "household_equipment", "recipe_equipment"];
const versionId = (n: number) => `c0ffee01-0000-4000-8000-${String(n).padStart(12, "0")}`;

type Pg = TestDb["pg"];
type Tx = Parameters<Parameters<typeof withUserScope>[2]>[0];
const run = async (tx: Tx, query: string) => {
  const r = await tx.execute(sql.raw(query));
  return (Array.isArray(r) ? r : (r as { rows: unknown[] }).rows) as Record<string, unknown>[];
};
const qq = async (pg: Pg, text: string) => (await pg.query<Record<string, unknown>>(text)).rows;

/** Everything in the catalog that 0009 must not change, plus the new objects it may add. */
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

const denied = (p: Promise<unknown>) => expect(p).rejects.toThrow();

describe("migration 0009 (equipment): the file", () => {
  it("only creates the three new tables, their policies, grants, and seed rows", () => {
    const code = m0009().up.replace(/--.*$/gm, "");
    expect(code.trim().startsWith("begin;")).toBe(true);
    expect(code.trim().endsWith("commit;")).toBe(true);
    const statements = code
      .split(";")
      .map((s) => s.trim())
      .filter((s) => s !== "" && s !== "begin" && s !== "commit");
    const targets = (s: string) => NEW_TABLES.filter((t) => new RegExp(`public\\.${t}\\b`).test(s));
    for (const s of statements) {
      expect(s).toMatch(
        /^(create table public\.(equipment_types|household_equipment|recipe_equipment)|alter table public\.(equipment_types|household_equipment|recipe_equipment) enable row level security|revoke all on|grant (select|select, insert|select, insert, delete|update \(state, preferred, updated_at\)) on public\.(equipment_types|household_equipment|recipe_equipment) to authenticated|create policy \w+ on public\.(equipment_types|household_equipment|recipe_equipment)|insert into public\.(equipment_types|recipe_equipment) )/,
      );
      // Every statement touches a new table (foreign-key targets are the only mentions of old ones).
      expect(targets(s).length).toBeGreaterThan(0);
    }
    // The split trigger: every statement above starts with an allowed verb, so there is no UPDATE, DELETE, DROP,
    // TRUNCATE, trigger, or function; the three ALTERs are the new tables' own row security.
    expect(code.match(/alter table/gi)).toHaveLength(3);
    // The only references to existing tables are the two foreign keys.
    expect(
      code
        .match(/references public\.(\w+)/g)!
        .filter((r) => !/equipment_types/.test(r))
        .sort(),
    ).toEqual(["references public.households", "references public.recipe_versions"]);
  });

  it("rolls back with exactly three drops and nothing else", () => {
    const code = m0009().down.replace(/--.*$/gm, "");
    const statements = code
      .split(";")
      .map((s) => s.trim())
      .filter((s) => s !== "" && s !== "begin" && s !== "commit");
    expect(statements).toEqual([
      "drop table public.recipe_equipment",
      "drop table public.household_equipment",
      "drop table public.equipment_types",
    ]);
  });
});

describe("migration 0009 (equipment): additive, reversible, and Class A", () => {
  it("changes nothing that existed: catalog, privileges, policies, constraints, triggers, and every pre-existing row", async () => {
    const t = await createTestDb();
    const a = await createAuthUser(t.pg, "eq-diff-a");
    const b = await createAuthUser(t.pg, "eq-diff-b");
    const ha = await withUserScope(t.db, a, provisionAccount);
    await withUserScope(t.db, b, provisionAccount);
    const prof = (await qq(t.pg, `select id from user_profiles where auth_user_id = '${a}'`))[0]!
      .id;
    // A private recipe with a version, so there is existing recipe data besides the 12 curated ones.
    await t.pg.exec(`
      insert into recipes (id, visibility, household_id, created_by) values ('11111111-1111-4111-8111-111111111111', 'private', '${ha.householdId}', '${prof}');
      insert into recipe_versions (id, recipe_id, version_number, title, base_servings, created_by) values ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', 1, 'Mine', 2, '${prof}');
      update recipes set current_version_id = '22222222-2222-4222-8222-222222222222' where id = '11111111-1111-4111-8111-111111111111';`);
    await t.pg.exec(m0009().down);
    const before = await snapshot(t.pg);
    const hashesBefore = await rowHashes(t.pg);
    expect(before.tables.map((r) => r.table_name)).not.toContain("equipment_types");
    await t.pg.exec(m0009().up);
    const after = await snapshot(t.pg);

    const key = (r: Record<string, unknown>) => JSON.stringify(r);
    const added = (xs: Record<string, unknown>[], base: Record<string, unknown>[]) => {
      const seen = new Set(base.map(key));
      return xs.filter((r) => !seen.has(key(r)));
    };
    const removed = (xs: Record<string, unknown>[], base: Record<string, unknown>[]) =>
      added(base, xs);
    const onNew = (name: unknown) => NEW_TABLES.includes(String(name).replace(/^public\./, ""));

    // Nothing that existed was removed or altered, in any catalog view.
    for (const k of Object.keys(before) as (keyof typeof before)[])
      expect(removed(after[k], before[k]), `removed from ${k}`).toEqual([]);
    // What was added belongs to the three new tables only.
    expect(
      added(after.tables, before.tables)
        .map((r) => r.table_name)
        .sort(),
    ).toEqual(NEW_TABLES);
    for (const r of added(after.columns, before.columns)) expect(onNew(r.table_name)).toBe(true);
    for (const r of added(after.columnPrivileges, before.columnPrivileges))
      expect(onNew(r.table_name)).toBe(true);
    for (const r of added(after.tablePrivileges, before.tablePrivileges))
      expect(onNew(r.table_name)).toBe(true);
    for (const r of added(after.rls, before.rls)) expect(onNew(r.relname)).toBe(true);
    for (const r of added(after.policies, before.policies)) expect(onNew(r.t)).toBe(true);
    for (const r of added(after.constraints, before.constraints)) expect(onNew(r.t)).toBe(true);
    for (const r of added(after.indexes, before.indexes)) expect(onNew(r.tablename)).toBe(true);
    // Foreign keys into existing tables: exactly the two new ones, and nothing else.
    expect(
      added(after.incomingForeignKeys, before.incomingForeignKeys)
        .filter((r) => !NEW_TABLES.includes(String(r.target).replace(/^public\./, "")))
        .map((r) => `${r.t} -> ${r.target}`)
        .sort(),
    ).toEqual(["household_equipment -> households", "recipe_equipment -> recipe_versions"]);
    expect(after.triggers).toEqual(before.triggers);
    expect(after.functions).toEqual(before.functions);
    // Every row of every pre-existing table (including the 12 curated recipes and all their lines and steps) is identical.
    expect(await rowHashes(t.pg)).toEqual(hashesBefore);
    expect(
      (await qq(t.pg, "select count(*)::int n from recipes where visibility = 'curated'"))[0]!.n,
    ).toBe(12);
    await t.pg.close();
  });

  it("round-trips: down restores the exact earlier catalog, up restores the seeds, twice", async () => {
    const t = await createTestDb();
    await t.pg.exec(m0009().down);
    const base = await snapshot(t.pg);
    const counts = async () =>
      (
        await qq(
          t.pg,
          `select (select count(*)::int from equipment_types) types, (select count(*)::int from recipe_equipment) tags`,
        )
      )[0];
    for (let i = 0; i < 2; i++) {
      await t.pg.exec(m0009().up);
      expect(await counts()).toEqual({ types: 24, tags: 32 });
      await t.pg.exec(m0009().down);
      expect(await snapshot(t.pg)).toEqual(base);
    }
    await t.pg.close();
  });

  it("leaves nothing behind when it fails part-way", async () => {
    const t = await createTestDb();
    await t.pg.exec(m0009().down);
    const before = await snapshot(t.pg);
    const broken = m0009().up.replace(/commit;\s*$/, "select 1/0;\ncommit;");
    expect(broken).not.toBe(m0009().up);
    await expect(t.pg.exec(broken)).rejects.toThrow();
    await t.pg.exec("rollback").catch(() => undefined);
    expect(await snapshot(t.pg)).toEqual(before);
    await t.pg.exec(m0009().up);
    await t.pg.close();
  });

  it("fails loudly (and changes nothing) if a curated recipe version it tags is missing", async () => {
    const t = await createTestDb();
    await t.pg.exec(m0009().down);
    await t.pg
      .exec(`update recipes set current_version_id = null where id = 'c0ffee00-0000-4000-8000-000000000003';
                     delete from recipes where id = 'c0ffee00-0000-4000-8000-000000000003';`);
    const before = await snapshot(t.pg);
    await expect(t.pg.exec(m0009().up)).rejects.toThrow();
    await t.pg.exec("rollback").catch(() => undefined);
    expect(await snapshot(t.pg)).toEqual(before);
    await t.pg.close();
  });
});

describe("migration 0009 (equipment): seed rows match the domain constants", () => {
  let t: TestDb;
  beforeAll(async () => {
    t = await createTestDb();
  });
  afterAll(() => t.pg.close());

  it("seeds exactly the 24 types, in order, with their groups and gapped sort orders", async () => {
    const rows = await qq(
      t.pg,
      "select id, name, group_key, sort_order from equipment_types order by sort_order",
    );
    expect(rows).toEqual(
      EQUIPMENT_TYPES.map((e) => ({
        id: e.id,
        name: e.name,
        group_key: e.group,
        sort_order: e.sortOrder,
      })),
    );
  });

  it("tags exactly the 12 curated versions as project-authored and unreviewed (32 rows)", async () => {
    const rows = await qq(
      t.pg,
      `select version_id, equipment_type_id, requirement, source from recipe_equipment`,
    );
    expect(rows).toHaveLength(32);
    expect(rows.every((r) => r.source === "curated_unreviewed")).toBe(true);
    const expected = CURATED_EQUIPMENT_TAGS.flatMap((tag) => [
      ...tag.required.map((id) => `${versionId(tag.position)}|${id}|required`),
      ...tag.optional.map((id) => `${versionId(tag.position)}|${id}|optional`),
    ]).sort();
    expect(
      rows.map((r) => `${r.version_id}|${r.equipment_type_id}|${r.requirement}`).sort(),
    ).toEqual(expected);
    // The version ids are those of the curated recipes, in the same order as the seed.
    const versions = await qq(
      t.pg,
      `select v.id, v.title from recipe_versions v join recipes r on r.id = v.recipe_id where r.visibility = 'curated' order by v.id`,
    );
    expect(versions.map((v) => v.title)).toEqual(CURATED_RECIPES.map((r) => r.title));
    expect(versions.map((v) => v.id)).toEqual(
      CURATED_EQUIPMENT_TAGS.map((tag) => versionId(tag.position)),
    );
  });
});

describe("migration 0009 (equipment): grants, row security, and constraints", () => {
  let t: TestDb;
  let a: string;
  let b: string;
  let hA: string;
  let hB: string;
  let vA1: string; // household A, private recipe, version 1 (older)
  let vA2: string; // household A, private recipe, version 2 (current)
  let vB: string; // household B, private recipe
  const as = (id: string) => (fn: (x: Tx) => Promise<unknown>) => withUserScope(t.db, id, fn);

  beforeAll(async () => {
    t = await createTestDb();
    a = await createAuthUser(t.pg, "eq-a");
    b = await createAuthUser(t.pg, "eq-b");
    hA = (await withUserScope(t.db, a, provisionAccount)).householdId;
    hB = (await withUserScope(t.db, b, provisionAccount)).householdId;
    const pa = (await qq(t.pg, `select id from user_profiles where auth_user_id = '${a}'`))[0]!.id;
    const pb = (await qq(t.pg, `select id from user_profiles where auth_user_id = '${b}'`))[0]!.id;
    vA1 = "aaaaaaaa-0000-4000-8000-000000000001";
    vA2 = "aaaaaaaa-0000-4000-8000-000000000002";
    vB = "bbbbbbbb-0000-4000-8000-000000000001";
    await t.pg.exec(`
      insert into recipes (id, visibility, household_id, created_by) values
        ('aaaaaaaa-0000-4000-8000-0000000000ff', 'private', '${hA}', '${pa}'),
        ('bbbbbbbb-0000-4000-8000-0000000000ff', 'private', '${hB}', '${pb}');
      insert into recipe_versions (id, recipe_id, version_number, title, base_servings, created_by) values
        ('${vA1}', 'aaaaaaaa-0000-4000-8000-0000000000ff', 1, 'A one', 2, '${pa}'),
        ('${vA2}', 'aaaaaaaa-0000-4000-8000-0000000000ff', 2, 'A two', 2, '${pa}'),
        ('${vB}', 'bbbbbbbb-0000-4000-8000-0000000000ff', 1, 'B one', 2, '${pb}');`);
  });
  afterAll(() => t.pg.close());

  it("grants exactly the designed privileges, and the anonymous and public roles none", async () => {
    const privs = async (table: string) =>
      (
        await qq(
          t.pg,
          `select grantee, privilege_type from information_schema.table_privileges where table_schema = 'public' and table_name = '${table}' and grantee in ('anon', 'authenticated', 'PUBLIC') order by 1, 2`,
        )
      ).map((r) => `${r.grantee}:${r.privilege_type}`);
    expect(await privs("equipment_types")).toEqual(["authenticated:SELECT"]);
    expect(await privs("household_equipment")).toEqual([
      "authenticated:DELETE",
      "authenticated:INSERT",
      "authenticated:SELECT",
    ]);
    expect(await privs("recipe_equipment")).toEqual([
      "authenticated:INSERT",
      "authenticated:SELECT",
    ]);
    const cols = await qq(
      t.pg,
      `select column_name from information_schema.column_privileges where table_schema = 'public' and table_name = 'household_equipment' and grantee = 'authenticated' and privilege_type = 'UPDATE' order by 1`,
    );
    expect(cols.map((c) => c.column_name)).toEqual(["preferred", "state", "updated_at"]);
    for (const table of NEW_TABLES) {
      const rls = await qq(
        t.pg,
        `select relrowsecurity from pg_class where oid = 'public.${table}'::regclass`,
      );
      expect(rls[0]!.relrowsecurity).toBe(true);
    }
  });

  it("denies the anonymous role every new table", async () => {
    for (const table of NEW_TABLES)
      await denied(
        t.db.transaction(async (x) => {
          await x.execute(sql`select set_config('role', 'anon', true)`);
          await x.execute(sql.raw(`select * from public.${table}`));
        }),
      );
  });

  it("makes equipment types readable by signed-in users and unwritable by anyone", async () => {
    expect(await as(a)((x) => run(x, "select id from equipment_types"))).toHaveLength(24);
    await denied(
      as(a)((x) => run(x, "insert into equipment_types values ('wok', 'Wok', 'cookware', 999)")),
    );
    await denied(as(a)((x) => run(x, "update equipment_types set name = 'x' where id = 'oven'")));
    await denied(as(a)((x) => run(x, "delete from equipment_types where id = 'oven'")));
  });

  it("scopes household equipment to its own household", async () => {
    await as(a)((x) =>
      run(
        x,
        `insert into household_equipment (household_id, equipment_type_id, state, preferred) values ('${hA}', 'oven', 'have', true)`,
      ),
    );
    await as(b)((x) =>
      run(
        x,
        `insert into household_equipment (household_id, equipment_type_id, state) values ('${hB}', 'oven', 'unavailable')`,
      ),
    );
    expect(
      await as(a)((x) => run(x, "select household_id, state from household_equipment")),
    ).toEqual([{ household_id: hA, state: "have" }]);
    expect(
      await as(b)((x) => run(x, "select household_id, state from household_equipment")),
    ).toEqual([{ household_id: hB, state: "unavailable" }]);
    // A cannot write for B's household.
    await denied(
      as(a)((x) =>
        run(
          x,
          `insert into household_equipment (household_id, equipment_type_id, state) values ('${hB}', 'stovetop', 'have')`,
        ),
      ),
    );
    // A cannot change or remove B's row: row-level security filters it out (zero rows).
    expect(
      await as(a)((x) =>
        run(
          x,
          `update household_equipment set state = 'have' where household_id = '${hB}' returning 1`,
        ),
      ),
    ).toHaveLength(0);
    expect(
      await as(a)((x) =>
        run(x, `delete from household_equipment where household_id = '${hB}' returning 1`),
      ),
    ).toHaveLength(0);
    // The row of B is unchanged.
    expect(
      (await qq(t.pg, `select state from household_equipment where household_id = '${hB}'`))[0]!
        .state,
    ).toBe("unavailable");
    // A can change and remove its own, but not move it to another household or type.
    expect(
      await as(a)((x) =>
        run(
          x,
          `update household_equipment set state = 'unavailable', preferred = false, updated_at = now() where household_id = '${hA}' returning 1`,
        ),
      ),
    ).toHaveLength(1);
    await denied(
      as(a)((x) =>
        run(
          x,
          `update household_equipment set household_id = '${hB}' where household_id = '${hA}'`,
        ),
      ),
    );
    await denied(
      as(a)((x) =>
        run(
          x,
          `update household_equipment set equipment_type_id = 'grill' where household_id = '${hA}'`,
        ),
      ),
    );
    expect(
      await as(a)((x) =>
        run(x, `delete from household_equipment where household_id = '${hA}' returning 1`),
      ),
    ).toHaveLength(1);
  });

  it("refuses preferred without Have, an unknown state, and an unknown type, even for the owner role", async () => {
    const bad = (state: string, preferred: string, type = "oven") =>
      `insert into household_equipment (household_id, equipment_type_id, state, preferred) values ('${hA}', '${type}', '${state}', ${preferred})`;
    await denied(as(a)((x) => run(x, bad("unavailable", "true"))));
    await denied(t.pg.exec(bad("unavailable", "true")));
    await denied(as(a)((x) => run(x, bad("maybe", "false"))));
    await denied(as(a)((x) => run(x, bad("have", "false", "wok"))));
    await denied(
      as(a)((x) =>
        run(
          x,
          `insert into household_equipment (household_id, equipment_type_id, state) values ('${hA}', 'oven', 'have'), ('${hA}', 'oven', 'have')`,
        ),
      ),
    );
  });

  it("lets a member write 'user' requirements only for versions of their own private recipes", async () => {
    const ins = (v: string, type: string, source: string, level = "required") =>
      `insert into recipe_equipment (version_id, equipment_type_id, requirement, source) values ('${v}', '${type}', '${level}', '${source}')`;
    expect(await as(a)((x) => run(x, ins(vA2, "oven", "user") + " returning 1"))).toHaveLength(1);
    // Provenance cannot be forged.
    await denied(as(a)((x) => run(x, ins(vA2, "stovetop", "curated_unreviewed"))));
    // Not a curated version, and not another household's version.
    await denied(as(a)((x) => run(x, ins(versionId(1), "grill", "user"))));
    await denied(as(a)((x) => run(x, ins(vB, "oven", "user"))));
    await denied(as(a)((x) => run(x, ins("99999999-0000-4000-8000-000000000000", "oven", "user"))));
    // Unknown type, unknown requirement or source, and a duplicate type for one version are refused.
    await denied(as(a)((x) => run(x, ins(vA2, "wok", "user"))));
    await denied(as(a)((x) => run(x, ins(vA2, "grill", "user", "sometimes"))));
    await denied(as(a)((x) => run(x, ins(vA2, "grill", "someone"))));
    await denied(as(a)((x) => run(x, ins(vA2, "oven", "user", "optional"))));
    // Documented residual (same insert-only pattern as recipe_ingredients, H-R1-3): an older version of
    // the caller's OWN recipe can still receive a row by direct SQL; the API never does this.
    expect(await as(a)((x) => run(x, ins(vA1, "oven", "user") + " returning 1"))).toHaveLength(1);
  });

  it("makes requirements insert-only: no update and no delete, for anyone", async () => {
    await denied(
      as(a)((x) =>
        run(x, `update recipe_equipment set requirement = 'optional' where version_id = '${vA2}'`),
      ),
    );
    await denied(as(a)((x) => run(x, `delete from recipe_equipment where version_id = '${vA2}'`)));
    await denied(
      as(a)((x) => run(x, `delete from recipe_equipment where version_id = '${versionId(1)}'`)),
    );
  });

  it("shows curated requirements to everyone and private ones only to their household", async () => {
    await as(b)((x) =>
      run(
        x,
        `insert into recipe_equipment (version_id, equipment_type_id, requirement, source) values ('${vB}', 'grill', 'required', 'user')`,
      ),
    );
    const seen = async (who: string) =>
      (await as(who)((x) => run(x, "select version_id, source from recipe_equipment"))) as {
        version_id: string;
        source: string;
      }[];
    const forA = await seen(a);
    const forB = await seen(b);
    expect(forA.filter((r) => r.source === "curated_unreviewed")).toHaveLength(32);
    expect(forB.filter((r) => r.source === "curated_unreviewed")).toHaveLength(32);
    expect(
      forA.filter((r) => r.source === "user").every((r) => [vA1, vA2].includes(r.version_id)),
    ).toBe(true);
    expect(forB.filter((r) => r.source === "user").map((r) => r.version_id)).toEqual([vB]);
  });

  it("cascades requirements with their version and household equipment with its household", async () => {
    const owner = await createAuthUser(t.pg, "eq-cascade");
    const h = (await withUserScope(t.db, owner, provisionAccount)).householdId;
    const prof = (
      await qq(t.pg, `select id from user_profiles where auth_user_id = '${owner}'`)
    )[0]!.id;
    await t.pg.exec(`
      insert into household_equipment (household_id, equipment_type_id, state) values ('${h}', 'oven', 'have');
      insert into recipes (id, visibility, household_id, created_by) values ('cccccccc-0000-4000-8000-0000000000ff', 'private', '${h}', '${prof}');
      insert into recipe_versions (id, recipe_id, version_number, title, base_servings, created_by) values ('cccccccc-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-0000000000ff', 1, 'C', 2, '${prof}');
      insert into recipe_equipment values ('cccccccc-0000-4000-8000-000000000001', 'oven', 'required', 'user');`);
    await t.pg.exec(`delete from recipes where id = 'cccccccc-0000-4000-8000-0000000000ff'`);
    expect(
      (
        await qq(
          t.pg,
          `select count(*)::int n from recipe_equipment where version_id = 'cccccccc-0000-4000-8000-000000000001'`,
        )
      )[0]!.n,
    ).toBe(0);
    await t.pg.exec(`delete from households where id = '${h}'`);
    expect(
      (
        await qq(
          t.pg,
          `select count(*)::int n from household_equipment where household_id = '${h}'`,
        )
      )[0]!.n,
    ).toBe(0);
    // Equipment types are never deleted by cascade, and cannot be deleted while referenced.
    await denied(t.pg.exec(`delete from equipment_types where id = 'oven'`));
  });
});
