import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadMigrations, provisionAccount, withUserScope, type Db } from "../src";
import { createAuthUser, createTestDb, type TestDb } from "../src/testing";

let t: TestDb;
let a: string;
let b: string;
let householdA: string;
let householdB: string;

async function rows(db: Db, authUserId: string, query: string) {
  return withUserScope(db, authUserId, async (tx) => {
    const r = await tx.execute(sql.raw(query));
    return (Array.isArray(r) ? r : (r as { rows: unknown[] }).rows) as Record<string, unknown>[];
  });
}

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "user-a");
  b = await createAuthUser(t.pg, "user-b");
  householdA = (await withUserScope(t.db, a, provisionAccount)).householdId;
  householdB = (await withUserScope(t.db, b, provisionAccount)).householdId;
});
afterAll(() => t.pg.close());

describe("provisioning", () => {
  it("creates exactly one household, owner membership, and three storage locations", async () => {
    const counts = await t.pg.query<Record<string, number>>(`
      select (select count(*) from households where id = '${householdA}') h,
             (select count(*) from household_members where household_id = '${householdA}' and role = 'owner') m,
             (select count(*) from storage_locations where household_id = '${householdA}') s,
             (select count(*) from preference_profiles where household_id = '${householdA}') p`);
    expect(counts.rows[0]).toEqual({ h: 1, m: 1, s: 3, p: 1 });
    const kinds = await t.pg.query<{ kind: string }>(
      `select kind from storage_locations where household_id = '${householdA}' order by sort_order`,
    );
    expect(kinds.rows.map((r) => r.kind)).toEqual(["pantry", "refrigerator", "freezer"]);
  });

  it("is idempotent for repeated callbacks", async () => {
    const first = await withUserScope(t.db, a, provisionAccount);
    const second = await withUserScope(t.db, a, provisionAccount);
    expect(second).toEqual(first);
    expect(first.householdId).toBe(householdA);
    const n = await t.pg.query<{ n: number }>(
      `select count(*) n from household_members m join user_profiles p on p.id = m.user_id
       join auth.users u on u.id = p.auth_user_id where u.id = '${a}'`,
    );
    expect(n.rows[0]!.n).toBe(1);
  });

  it("is safe under concurrent callbacks", async () => {
    const c = await createAuthUser(t.pg, "user-c");
    const results = await Promise.all(
      Array.from({ length: 5 }, () => withUserScope(t.db, c, provisionAccount)),
    );
    expect(new Set(results.map((r) => r.householdId)).size).toBe(1);
    const n = await t.pg.query<{ n: number }>(
      `select count(*) n from households h join household_members m on m.household_id = h.id
       join user_profiles p on p.id = m.user_id where p.auth_user_id = '${c}'`,
    );
    expect(n.rows[0]!.n).toBe(1);
  });

  it("rejects provisioning without an authenticated user", async () => {
    await expect(
      t.db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('role', 'authenticated', true)`);
        await provisionAccount(tx as unknown as Db);
      }),
    ).rejects.toThrow();
  });

  it("does not let a second owner membership exist for one user", async () => {
    const p = await t.pg.query<{ id: string }>(
      `select id from user_profiles where auth_user_id = '${a}'`,
    );
    const h = await t.pg.query<{ id: string }>(
      `insert into households (created_by) values ('${p.rows[0]!.id}') returning id`,
    );
    await expect(
      t.pg.query(
        `insert into household_members (household_id, user_id, role) values ('${h.rows[0]!.id}', '${p.rows[0]!.id}', 'owner')`,
      ),
    ).rejects.toThrow(/household_members_one_owner_per_user/);
  });
});

describe("row-level security", () => {
  it("shows user A only A's rows in every table", async () => {
    for (const table of [
      "households",
      "household_members",
      "preference_profiles",
      "storage_locations",
    ]) {
      const col = table === "households" ? "id" : "household_id";
      const seen = await rows(t.db, a, `select ${col} as hid from ${table}`);
      expect(seen.length).toBeGreaterThan(0);
      expect(seen.every((r) => r.hid === householdA)).toBe(true);
    }
    expect(await rows(t.db, a, "select * from user_profiles")).toHaveLength(1);
  });

  it("hides B's restrictions, dislikes, and events from A, and blocks cross-household writes", async () => {
    await withUserScope(t.db, b, async (tx) => {
      await tx.execute(
        sql.raw(
          `insert into dietary_restrictions (household_id, kind, label, normalized_label) values ('${householdB}', 'allergy', 'Peanuts', 'peanuts')`,
        ),
      );
      await tx.execute(
        sql.raw(
          `insert into food_dislikes (household_id, label, normalized_label) values ('${householdB}', 'Olives', 'olives')`,
        ),
      );
    });
    expect(await rows(t.db, a, "select * from dietary_restrictions")).toHaveLength(0);
    expect(await rows(t.db, a, "select * from food_dislikes")).toHaveLength(0);
    await expect(
      rows(
        t.db,
        a,
        `insert into dietary_restrictions (household_id, kind, label, normalized_label) values ('${householdB}', 'allergy', 'x', 'x')`,
      ),
    ).rejects.toThrow();
    // Update/delete against B's rows affect nothing.
    await rows(t.db, a, `delete from dietary_restrictions where household_id = '${householdB}'`);
    expect(await rows(t.db, b, "select * from dietary_restrictions")).toHaveLength(1);
    await rows(
      t.db,
      a,
      `update preference_profiles set measurement_system = 'metric' where household_id = '${householdB}'`,
    );
    expect(
      (await rows(t.db, b, "select measurement_system from preference_profiles"))[0]!
        .measurement_system,
    ).toBe("us_customary");
  });

  it("forbids spoofing the actor on inventory events", async () => {
    const pa = await rows(t.db, a, "select id from user_profiles");
    const pb = await rows(t.db, b, "select id from user_profiles");
    await expect(
      rows(
        t.db,
        a,
        `insert into inventory_events (household_id, actor_user_id, event_type) values ('${householdA}', '${pb[0]!.id}', 'add')`,
      ),
    ).rejects.toThrow();
    await rows(
      t.db,
      a,
      `insert into inventory_events (household_id, actor_user_id, event_type, quantity_value) values ('${householdA}', '${pa[0]!.id}', 'add', '0.1')`,
    );
    const events = await rows(t.db, a, "select quantity_value from inventory_events");
    expect(events[0]!.quantity_value).toBe("0.1");
    expect(await rows(t.db, b, "select * from inventory_events")).toHaveLength(0);
  });

  it("stores restrictions as hard constraints only", async () => {
    await expect(
      rows(
        t.db,
        b,
        `insert into dietary_restrictions (household_id, kind, label, severity, normalized_label) values ('${householdB}', 'allergy', 'Soy', 'soft', 'soy')`,
      ),
    ).rejects.toThrow();
  });

  it("denies the anon role everything", async () => {
    for (const table of [
      "user_profiles",
      "households",
      "household_members",
      "preference_profiles",
      "dietary_restrictions",
      "food_dislikes",
      "storage_locations",
      "inventory_events",
      "pantry_items",
      "ingredients",
      "recipes",
      "recipe_versions",
      "recipe_ingredients",
      "recipe_steps",
      "shopping_lists",
      "shopping_list_items",
      "cooking_records",
      "shopping_add_requests",
    ]) {
      await expect(
        t.db.transaction(async (tx) => {
          await tx.execute(sql`select set_config('role', 'anon', true)`);
          await tx.execute(sql.raw(`select * from ${table}`));
        }),
      ).rejects.toThrow();
    }
  });

  it("does not let authenticated write identity tables or call private helpers' writers directly", async () => {
    await expect(
      rows(
        t.db,
        a,
        `insert into households (created_by) values ((select id from user_profiles limit 1))`,
      ),
    ).rejects.toThrow();
    await expect(rows(t.db, a, `delete from storage_locations`)).rejects.toThrow();
  });

  it("does not expose a new table automatically", async () => {
    await t.pg.exec("create table public.future_table (id int, household_id uuid)");
    await t.pg.exec("alter table public.future_table enable row level security");
    // The shim re-creates Supabase's auto-grant default; the migration must
    // have removed it for tables created afterwards by the same role.
    const g = await t.pg.query<{ n: number }>(
      `select count(*) n from information_schema.role_table_grants
       where table_name = 'future_table' and grantee in ('anon','authenticated')`,
    );
    expect(g.rows[0]!.n).toBe(0);
  });
});

describe("migrations", () => {
  it("are reversible", async () => {
    const fresh = await createTestDb();
    for (const m of [...loadMigrations()].reverse()) await fresh.pg.exec(m.down);
    const left = await fresh.pg.query<{ n: number }>(
      `select count(*) n from information_schema.tables where table_schema in ('public','private')`,
    );
    expect(left.rows[0]!.n).toBe(0);
    for (const m of loadMigrations()) await fresh.pg.exec(m.up);
    await fresh.pg.close();
  });
});

// Drizzle wraps driver errors; the Postgres message is on `cause`.
const deniedError = (e: unknown) =>
  /permission denied/.test(String((e as { cause?: unknown }).cause ?? e));

describe("function privileges", () => {
  const granted = [
    "private.current_profile_id()",
    "private.is_household_member(uuid)",
    "private.provision_account()",
    "private.can_read_recipe(uuid)",
    "private.can_write_recipe(uuid)",
  ];
  const can = async (role: string, fn: string) =>
    (
      await t.pg.query<{ ok: boolean }>(
        `select has_function_privilege('${role}', '${fn}', 'execute') ok`,
      )
    ).rows[0]!.ok;

  it("lets anon execute no private helper", async () => {
    for (const fn of granted) expect(await can("anon", fn)).toBe(false);
    await expect(
      t.db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('role', 'anon', true)`);
        await tx.execute(sql`select private.provision_account()`);
      }),
    ).rejects.toSatisfy(deniedError);
  });

  it("lets authenticated execute exactly the explicitly granted helpers", async () => {
    const all = await t.pg.query<{ sig: string }>(
      `select p.oid::regprocedure::text sig from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' order by 1`,
    );
    // Trigger functions are never granted: triggers run without an EXECUTE check, and nobody
    // should be able to call them directly.
    const triggerFns = ["private.cooking_deductions_guard()", "private.cooking_integrity()"];
    // Task 011: the catalog functions have an EMPTY grant list (only the owner can execute them); the
    // catalog tests pin their ACLs.
    const catalogFns = [
      "private.catalog_reserve(uuid,timestamp with time zone,integer,integer)",
      "private.catalog_store(text,text,text,text,text,text,text,numeric,text,date,timestamp with time zone,timestamp with time zone)",
      "private.catalog_trip(timestamp with time zone)",
    ];
    const listed = all.rows
      .map((r) => r.sig)
      .filter((sig) => !triggerFns.includes(sig) && !catalogFns.includes(sig));
    expect(all.rows.map((r) => r.sig).filter((sig) => catalogFns.includes(sig))).toHaveLength(3);
    for (const fn of catalogFns) expect(await can("authenticated", fn)).toBe(false);
    expect(listed.sort()).toEqual([...granted].sort());
    for (const fn of granted) expect(await can("authenticated", fn)).toBe(true);
    for (const fn of triggerFns) {
      expect(await can("authenticated", fn)).toBe(false);
      expect(await can("anon", fn)).toBe(false);
    }
  });

  it("has no PUBLIC execute grant on any function in public or private", async () => {
    const r = await t.pg.query<{ sig: string }>(
      `select p.oid::regprocedure::text sig
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace,
            aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
       where n.nspname in ('public', 'private') and a.grantee = 0 and a.privilege_type = 'EXECUTE'`,
    );
    expect(r.rows).toEqual([]);
  });

  it("does not make a newly created function executable via PUBLIC", async () => {
    await t.pg.exec(`
      create function public.future_fn() returns int language sql as 'select 1';
      create function private.future_private_fn() returns int language sql as 'select 1';`);
    for (const fn of ["public.future_fn()", "private.future_private_fn()"]) {
      expect(await can("anon", fn)).toBe(false);
      expect(await can("authenticated", fn)).toBe(false);
    }
    await expect(
      t.db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('role', 'authenticated', true)`);
        await tx.execute(sql`select public.future_fn()`);
      }),
    ).rejects.toSatisfy(deniedError);
  });
});

describe("migration transaction", () => {
  it("leaves nothing behind when the migration fails part-way", async () => {
    const fresh = await createTestDb();
    for (const m of [...loadMigrations()].reverse()) await fresh.pg.exec(m.down);
    const broken = loadMigrations()[0]!.up.replace(
      "create policy inventory_events_insert_member",
      "select 1/0;\ncreate policy inventory_events_insert_member",
    );
    await expect(fresh.pg.exec(broken)).rejects.toThrow();
    await fresh.pg.exec("rollback").catch(() => undefined);
    const left = await fresh.pg.query<{ n: number }>(
      `select count(*)::int n from information_schema.tables where table_schema in ('public','private')`,
    );
    expect(left.rows[0]!.n).toBe(0);
    await fresh.pg.close();
  });
});
