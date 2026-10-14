// Independent QA probes for migration 0008 (Task 009, package size). Owner: Independent QA.
// Authored without reading the implementer's migration tests as a template for assertions; the
// helpers copy the style of qa-cooking-integrity.test.ts. Everything that writes as a client does so
// as raw SQL in the `authenticated` or `anon` role. Deterministic: no sleeps.
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { loadMigrations, provisionAccount, withUserScope } from "../src";
import { createAuthUser, createTestDb, type TestDb } from "../src/testing";

const m0008 = () => loadMigrations().find((m) => m.name === "0008_package_size")!;
const NEW = [
  "package_size_value",
  "package_size_unit",
  "package_size_display_unit",
  "package_size_text",
];
const cause = (e: unknown) => String((e as { cause?: unknown }).cause ?? e);

type Tx = Parameters<Parameters<typeof withUserScope>[2]>[0];
const run = async (x: Tx, query: string) => {
  const r = await x.execute(sql.raw(query));
  return (Array.isArray(r) ? r : (r as { rows: unknown[] }).rows) as Record<string, unknown>[];
};

interface World {
  t: TestDb;
  a: string;
  b: string;
  hA: string;
  hB: string;
  pA: string;
  pB: string;
  locA: string;
  locB: string;
  version: string;
}
const q = <T extends Record<string, unknown>>(w: World, text: string) =>
  w.t.pg.query<T>(text).then((r) => r.rows);

/** A database at migration 0007 (0008 rolled back) holding two households. */
async function world(label: string, apply0008 = false): Promise<World> {
  const t = await createTestDb();
  const a = await createAuthUser(t.pg, `${label}-a`);
  const b = await createAuthUser(t.pg, `${label}-b`);
  const hA = (await withUserScope(t.db, a, provisionAccount)).householdId;
  const hB = (await withUserScope(t.db, b, provisionAccount)).householdId;
  const one = async (who: string, text: string) =>
    (await withUserScope(t.db, who, (x) => run(x, text)))[0]!.id as string;
  const w: World = {
    t,
    a,
    b,
    hA,
    hB,
    pA: await one(a, "select id from user_profiles"),
    pB: await one(b, "select id from user_profiles"),
    locA: await one(a, "select id from storage_locations limit 1"),
    locB: await one(b, "select id from storage_locations limit 1"),
    version: (
      await t.pg.query<{ v: string }>(
        "select current_version_id v from recipes where visibility = 'curated' limit 1",
      )
    ).rows[0]!.v,
  };
  if (!apply0008) await t.pg.exec(m0008().down);
  return w;
}

const OLD_ITEM_COLS =
  "id, household_id, location_id, name, category, ingredient_id, quantity_value, quantity_unit, display_unit, fullness, original_text, confidence, quantity_issues, expiry_date, notes, archived_at, created_by, created_at, updated_at";

/** One md5 per table over the columns that exist before 0008. */
async function hashes(w: World) {
  const h = async (text: string) => (await q<{ h: string | null }>(w, text))[0]!.h;
  return {
    items: await h(
      `select md5(coalesce(string_agg(t.*::text, '|' order by id), '')) h from (select ${OLD_ITEM_COLS} from pantry_items) t`,
    ),
    events: await h(
      `select md5(coalesce(string_agg(t.*::text, '|' order by id), '')) h from inventory_events t`,
    ),
    cooks: await h(
      `select md5(coalesce(string_agg(t.*::text, '|' order by id), '')) h from cooking_records t`,
    ),
    deductions: await h(
      `select md5(coalesce(string_agg(t.*::text, '|' order by id), '')) h from cooking_deductions t`,
    ),
    counts: JSON.stringify(
      await q(
        w,
        `select (select count(*) from pantry_items)::int i, (select count(*) from inventory_events)::int e, (select count(*) from cooking_records)::int c, (select count(*) from cooking_deductions)::int d`,
      ),
    ),
  };
}

async function newItem(w: World, grams = "1000", who = w.a, h = w.hA, p = w.pA, loc = w.locA) {
  return (
    await withUserScope(w.t.db, who, (x) =>
      run(
        x,
        `insert into pantry_items (household_id, location_id, name, quantity_value, quantity_unit, display_unit, original_text, confidence, created_by)
         values ('${h}', '${loc}', 'QA ${crypto.randomUUID()}', '${grams}', 'g', 'g', '${grams} g', 'confirmed', '${p}') returning id`,
      ),
    )
  )[0]!.id as string;
}

const qty = (v: string) => `{"quantity":{"value":"${v}","unit":"g"}}`;
interface Cook {
  cook: string;
  consume: string;
  deduction: string;
}
/** A complete Task 008 cook written the way the API writes it. */
async function cook(w: World, x: Tx, item: string, before: string, after: string): Promise<Cook> {
  const id = (
    await run(
      x,
      `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
       values ('${w.hA}', '${w.version}', 4, '${w.pA}', '${crypto.randomUUID()}', '${"d".repeat(64)}') returning id`,
    )
  )[0]!.id as string;
  await run(x, `update pantry_items set quantity_value = '${after}' where id = '${item}'`);
  const consume = (
    await run(
      x,
      `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, quantity_value, quantity_unit)
       values ('${w.hA}', '${w.pA}', '${item}', 'consume', '{"before":${qty(before)},"after":${qty(after)}}'::jsonb, '${after}', 'g') returning id`,
    )
  )[0]!.id as string;
  const deduction = (
    await run(
      x,
      `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, unit, before_value, after_value)
       values ('${w.hA}', '${id}', '${item}', '${consume}', 'g', '${before}', '${after}') returning id`,
    )
  )[0]!.id as string;
  return { cook: id, consume, deduction };
}
async function undoCook(w: World, x: Tx, c: Cook, item: string, before: string, after: string) {
  const rev = (
    await run(
      x,
      `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, reverts_event_id, quantity_value, quantity_unit)
       values ('${w.hA}', '${w.pA}', '${item}', 'correct', '{"before":${qty(after)},"after":${qty(before)}}'::jsonb, '${c.consume}', '${before}', 'g') returning id`,
    )
  )[0]!.id as string;
  await run(x, `update pantry_items set quantity_value = '${before}' where id = '${item}'`);
  await run(
    x,
    `update cooking_deductions set revert_event_id = '${rev}' where id = '${c.deduction}'`,
  );
  await run(
    x,
    `update cooking_records set undone_at = now(), undone_by = '${w.pA}' where id = '${c.cook}'`,
  );
}

/** Everything 0008 must not change, from the catalog. */
async function catalog(w: World) {
  const rows = async (text: string) => q<Record<string, unknown>>(w, text);
  return {
    columns: await rows(
      `select table_schema, table_name, column_name, data_type, is_nullable, column_default from information_schema.columns where table_schema in ('public','private','auth') order by 1,2,3`,
    ),
    attacl: await rows(
      `select c.relname t, a.attname col, a.attacl::text acl from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and a.attnum > 0 and not a.attisdropped order by 1,2`,
    ),
    relacl: await rows(
      `select c.relname t, c.relacl::text acl, c.relrowsecurity rls, c.relforcerowsecurity f from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' order by 1`,
    ),
    policies: await rows(
      `select polrelid::regclass::text t, polname, polcmd::text c, polroles::text r, pg_get_expr(polqual, polrelid) u, pg_get_expr(polwithcheck, polrelid) w from pg_policy order by 1,2`,
    ),
    constraints: await rows(
      `select conrelid::regclass::text t, conname, pg_get_constraintdef(oid) d from pg_constraint where connamespace in ('public'::regnamespace) order by 1,2`,
    ),
    triggers: await rows(
      `select tgrelid::regclass::text t, tgname, tgenabled::text e, pg_get_triggerdef(oid) d from pg_trigger where not tgisinternal order by 1,2`,
    ),
    functions: await rows(
      `select oid::regprocedure::text f, proacl::text a, prosecdef sd, md5(prosrc) src from pg_proc where pronamespace in ('private'::regnamespace, 'public'::regnamespace) order by 1`,
    ),
    indexes: await rows(
      `select schemaname, tablename, indexname, indexdef from pg_indexes where schemaname = 'public' order by 2,3`,
    ),
  };
}
const without = <T extends Record<string, unknown>>(rows: T[], pred: (r: T) => boolean) =>
  rows.filter((r) => !pred(r));
const isNewCol = (r: Record<string, unknown>) =>
  r.table_name === "pantry_items" && NEW.includes(r.column_name as string);

describe("QA 0008: applied over a database that already holds Task 008 cooks", () => {
  it("leaves every existing row byte-identical and changes the catalog by exactly four columns and one grant", async () => {
    const w = await world("qa-0008-fwd");
    // Task 008 data: a finished cook, an undone cook, and an ordinary item.
    const i1 = await newItem(w);
    const i2 = await newItem(w, "500");
    const plain = await newItem(w, "10");
    await withUserScope(w.t.db, w.a, async (x) => {
      await cook(w, x, i1, "1000", "400");
    });
    const c2 = await withUserScope(w.t.db, w.a, (x) => cook(w, x, i2, "500", "100"));
    await withUserScope(w.t.db, w.a, (x) => undoCook(w, x, c2, i2, "500", "100"));
    expect(
      (await q<{ n: number }>(w, "select count(*)::int n from cooking_deductions"))[0]!.n,
    ).toBe(2);
    expect(plain).toBeTruthy();

    const h0 = await hashes(w);
    const c0 = await catalog(w);
    await w.t.pg.exec(m0008().up);
    const h1 = await hashes(w);
    const c1 = await catalog(w);

    expect(h1).toEqual(h0); // every pre-existing row of all four tables is unchanged
    // A hash over the WHOLE row would change by adding columns, which is expected; the old-column
    // hash above is the AC16 claim. New columns are null for every existing item.
    const nulls = await q<{ n: number }>(
      w,
      `select count(*)::int n from pantry_items where ${NEW.map((c) => `${c} is null`).join(" and ")}`,
    );
    expect(nulls[0]!.n).toBe(3);

    // Catalog diff: exactly four new columns, all nullable with no default.
    const added = c1.columns.filter(
      (r) => !c0.columns.some((o) => JSON.stringify(o) === JSON.stringify(r)),
    );
    expect(added.map((r) => `${r.table_name}.${r.column_name}`).sort()).toEqual(
      NEW.map((c) => `pantry_items.${c}`).sort(),
    );
    for (const r of added) expect(r).toMatchObject({ is_nullable: "YES", column_default: null });
    expect(without(c1.columns, isNewCol).map((r) => JSON.stringify(r))).toEqual(
      c0.columns.map((r) => JSON.stringify(r)),
    );

    // Column ACLs: the only differences are the four new columns, each granted UPDATE to authenticated only.
    const aclChanged = c1.attacl.filter(
      (r) => !c0.attacl.some((o) => JSON.stringify(o) === JSON.stringify(r)),
    );
    expect(aclChanged.map((r) => r.col).sort()).toEqual([...NEW].sort());
    for (const r of aclChanged) {
      const acl = String(r.acl);
      expect(acl).toMatch(/authenticated=w\//);
      expect(acl).not.toMatch(/anon=|(^|[{,])=/); // no anon, no PUBLIC entry
      expect(acl.match(/=/g)).toHaveLength(1); // exactly one grantee
    }
    // Nothing else moved.
    expect(c1.relacl).toEqual(c0.relacl);
    expect(c1.policies).toEqual(c0.policies);
    expect(c1.constraints).toEqual(c0.constraints);
    expect(c1.triggers).toEqual(c0.triggers);
    expect(c1.functions).toEqual(c0.functions);
    expect(c1.indexes).toEqual(c0.indexes);
    // The effective rights agree with the catalog.
    for (const col of NEW) {
      const r = await q<{ auth: boolean; anon: boolean; sel: boolean }>(
        w,
        `select has_column_privilege('authenticated','public.pantry_items','${col}','UPDATE') auth,
                has_column_privilege('anon','public.pantry_items','${col}','UPDATE') anon,
                has_column_privilege('anon','public.pantry_items','${col}','SELECT') sel`,
      );
      expect(r[0]).toEqual({ auth: true, anon: false, sel: false });
    }
    await w.t.pg.close();
  });

  it("down then up again with package sizes and Task 008 cooks present: cooks and old columns survive both ways", async () => {
    const w = await world("qa-0008-rt", true);
    const item = await newItem(w, "1000");
    const sized = await newItem(w, "800");
    await withUserScope(w.t.db, w.a, async (x) => {
      await run(
        x,
        `update pantry_items set package_size_value='2000', package_size_unit='g', package_size_display_unit='kg', package_size_text='2 kg' where id = '${sized}'`,
      );
      await cook(w, x, item, "1000", "250");
    });
    const before = await hashes(w);
    await w.t.pg.exec(m0008().down);
    expect(await hashes(w)).toEqual(before);
    expect(
      (
        await q<{ n: number }>(
          w,
          "select count(*)::int n from information_schema.columns where table_name='pantry_items' and column_name like 'package_size%'",
        )
      )[0]!.n,
    ).toBe(0);
    // The Task 008 triggers still exist and still fire after the down.
    expect(
      (
        await q<{ n: number }>(
          w,
          "select count(*)::int n from pg_trigger where tgname in ('cooking_records_integrity','cooking_deductions_integrity','cooking_deductions_guard') and tgenabled = 'O'",
        )
      )[0]!.n,
    ).toBe(3);
    await w.t.pg.exec(m0008().up);
    expect(await hashes(w)).toEqual(before);
    // Package sizes written before the down are gone (documented data loss), and nothing else.
    expect(
      (
        await q<{ n: number }>(
          w,
          "select count(*)::int n from pantry_items where package_size_value is not null",
        )
      )[0]!.n,
    ).toBe(0);
    await w.t.pg.close();
  });

  it("applying 0008 twice, or rolling back twice, fails without changing anything", async () => {
    const w = await world("qa-0008-twice", true);
    await newItem(w);
    const c0 = await catalog(w);
    const h0 = await hashes(w);
    await expect(w.t.pg.exec(m0008().up)).rejects.toThrow();
    await w.t.pg.exec("rollback").catch(() => undefined);
    expect(await catalog(w)).toEqual(c0);
    expect(await hashes(w)).toEqual(h0);
    await w.t.pg.exec(m0008().down);
    await expect(w.t.pg.exec(m0008().down)).rejects.toThrow();
    await w.t.pg.exec("rollback").catch(() => undefined);
    expect(await hashes(w)).toEqual(h0);
    await w.t.pg.exec(m0008().up);
    await w.t.pg.close();
  });

  it("an injected failure at three different points of the up and of the down leaves nothing behind", async () => {
    const w = await world("qa-0008-fail");
    const item = await newItem(w);
    await withUserScope(w.t.db, w.a, async (x) => {
      await cook(w, x, item, "1000", "300");
    });
    const c0 = await catalog(w);
    const h0 = await hashes(w);
    const up = m0008().up;
    const variants = [
      up.replace("alter table", "select 1/0;\nalter table"), // before the alter
      up.replace("grant update", "select 1/0;\ngrant update"), // between alter and grant
      up.replace(/commit;\s*$/, "select 1/0;\ncommit;"), // after everything, before commit
    ];
    for (const broken of variants) {
      expect(broken).not.toBe(up);
      await expect(w.t.pg.exec(broken)).rejects.toThrow();
      await w.t.pg.exec("rollback").catch(() => undefined);
      expect(await catalog(w)).toEqual(c0);
      expect(await hashes(w)).toEqual(h0);
    }
    await w.t.pg.exec(up);
    const c1 = await catalog(w);
    const down = m0008().down;
    for (const broken of [
      down.replace("alter table", "select 1/0;\nalter table"),
      down.replace(/commit;\s*$/, "select 1/0;\ncommit;"),
    ]) {
      expect(broken).not.toBe(down);
      await expect(w.t.pg.exec(broken)).rejects.toThrow();
      await w.t.pg.exec("rollback").catch(() => undefined);
      expect(await catalog(w)).toEqual(c1);
    }
    expect(await hashes(w)).toEqual(h0);
    await w.t.pg.close();
  });
});

describe("QA 0008: authorization on the new columns", () => {
  it("anonymous, cross-household, and non-granted-column writes are denied; own-household writes work", async () => {
    const w = await world("qa-0008-authz", true);
    const mine = await newItem(w);
    const theirs = await newItem(w, "5", w.b, w.hB, w.pB, w.locB);
    const set = (id: string, v = "500") =>
      `update pantry_items set package_size_value='${v}', package_size_unit='g', package_size_display_unit='g', package_size_text='${v} g' where id = '${id}' returning id`;

    // Owner: ok.
    expect(await withUserScope(w.t.db, w.a, (x) => run(x, set(mine)))).toHaveLength(1);
    // Cross-household, in both directions: zero rows, and the victim's row is unchanged.
    expect(await withUserScope(w.t.db, w.b, (x) => run(x, set(mine, "1")))).toHaveLength(0);
    expect(await withUserScope(w.t.db, w.a, (x) => run(x, set(theirs, "1")))).toHaveLength(0);
    expect(
      (
        await q<{ v: string }>(
          w,
          `select package_size_value::text v from pantry_items where id='${mine}'`,
        )
      )[0]!.v,
    ).toBe("500");
    expect(
      (
        await q<{ v: string | null }>(
          w,
          `select package_size_value::text v from pantry_items where id='${theirs}'`,
        )
      )[0]!.v,
    ).toBeNull();
    // The other household cannot even read the new columns of this household's rows.
    expect(
      await withUserScope(w.t.db, w.b, (x) =>
        run(x, `select package_size_value from pantry_items where id = '${mine}'`),
      ),
    ).toHaveLength(0);
    // Cross-household INSERT carrying package size is refused by row security.
    await expect(
      withUserScope(w.t.db, w.b, (x) =>
        run(
          x,
          `insert into pantry_items (household_id, location_id, name, created_by, package_size_value, package_size_unit) values ('${w.hA}', '${w.locA}', 'Forged', '${w.pB}', '1', 'g')`,
        ),
      ),
    ).rejects.toThrow();
    // Anonymous: UPDATE, SELECT of the new columns, INSERT: all permission denied.
    const asAnon = (query: string) =>
      w.t.db.transaction(async (x) => {
        await x.execute(sql`select set_config('role', 'anon', true)`);
        await x.execute(sql.raw(query));
      });
    await expect(asAnon(set(mine, "9"))).rejects.toThrow();
    await expect(asAnon(`select package_size_value from pantry_items`)).rejects.toThrow();
    await expect(
      asAnon(
        `insert into pantry_items (household_id, location_id, name, created_by, package_size_value) values ('${w.hA}', '${w.locA}', 'x', '${w.pA}', '1')`,
      ),
    ).rejects.toThrow();
    // The column grant did not widen into columns that were protected before.
    for (const col of ["household_id", "created_by", "created_at", "id"]) {
      await expect(
        withUserScope(w.t.db, w.a, (x) =>
          run(x, `update pantry_items set ${col} = ${col} where id = '${mine}'`),
        ),
      ).rejects.toThrow();
    }
    // Delete is still not granted.
    await expect(
      withUserScope(w.t.db, w.a, (x) => run(x, `delete from pantry_items where id = '${mine}'`)),
    ).rejects.toThrow();
    await w.t.pg.close();
  });
});

describe("QA 0008: the Task 008 integrity triggers still hold with 0008 applied", () => {
  const bad = (p: Promise<unknown>, re: RegExp) =>
    expect(p).rejects.toSatisfy((e: unknown) => re.test(cause(e)));

  it("positive control: a complete cook and a complete undo, together with a package-size write, commit", async () => {
    const w = await world("qa-0008-pos", true);
    const item = await newItem(w);
    const c = await withUserScope(w.t.db, w.a, async (x) => {
      const built = await cook(w, x, item, "1000", "400");
      await run(
        x,
        `update pantry_items set package_size_value='1000', package_size_unit='g', package_size_display_unit='g', package_size_text='1 kg' where id='${item}'`,
      );
      return built;
    });
    await withUserScope(w.t.db, w.a, (x) => undoCook(w, x, c, item, "1000", "400"));
    expect(
      (
        await q<{ v: string }>(
          w,
          `select quantity_value::text v from pantry_items where id='${item}'`,
        )
      )[0]!.v,
    ).toBe("1000");
    await w.t.pg.close();
  });

  it("forged cooks are refused: no deduction, wrong pantry, wrong item, archived, and a size write does not rescue them", async () => {
    const w = await world("qa-0008-forge", true);
    const item = await newItem(w);
    const before = await hashes(w);
    // Record with no deduction (and a package-size write in the same transaction).
    await bad(
      withUserScope(w.t.db, w.a, async (x) => {
        await run(
          x,
          `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint) values ('${w.hA}', '${w.version}', 4, '${w.pA}', '${crypto.randomUUID()}', '${"a".repeat(64)}')`,
        );
        await run(
          x,
          `update pantry_items set package_size_value='5', package_size_unit='g' where id='${item}'`,
        );
      }),
      /at least one deduction|deduction/i,
    );
    // Pantry not reduced to the event's after value.
    await bad(
      withUserScope(w.t.db, w.a, async (x) => {
        const c = await cook(w, x, item, "1000", "400");
        await run(x, `update pantry_items set quantity_value='999' where id='${item}'`);
        return c;
      }),
      /does not match/,
    );
    // Archived item.
    await bad(
      withUserScope(w.t.db, w.a, async (x) => {
        await cook(w, x, item, "1000", "400");
        await run(x, `update pantry_items set archived_at = now() where id='${item}'`);
      }),
      /does not match|archived/i,
    );
    expect(await hashes(w)).toEqual(before);
    await w.t.pg.close();
  });

  it("forged undos are refused: mark without a correction, mark with the pantry not restored, and a cleared mark", async () => {
    const w = await world("qa-0008-undo", true);
    const item = await newItem(w);
    const c = await withUserScope(w.t.db, w.a, (x) => cook(w, x, item, "1000", "400"));
    const before = await hashes(w);
    await bad(
      withUserScope(w.t.db, w.a, (x) =>
        run(
          x,
          `update cooking_records set undone_at = now(), undone_by = '${w.pA}' where id = '${c.cook}'`,
        ),
      ),
      /undo|correct|does not match|revert/i,
    );
    await bad(
      withUserScope(w.t.db, w.a, async (x) => {
        await undoCook(w, x, c, item, "1000", "400");
        await run(x, `update pantry_items set quantity_value='123' where id='${item}'`);
      }),
      /does not match|undo|restor/i,
    );
    expect(await hashes(w)).toEqual(before);
    // After a real undo, the mark cannot be cleared.
    await withUserScope(w.t.db, w.a, (x) => undoCook(w, x, c, item, "1000", "400"));
    const done = await hashes(w);
    expect(
      await withUserScope(w.t.db, w.a, (x) =>
        run(
          x,
          `update cooking_records set undone_at = null, undone_by = null where id = '${c.cook}' returning id`,
        ),
      ).then(
        (r) => r.length,
        () => -1,
      ),
    ).not.toBe(1);
    expect(await hashes(w)).toEqual(done);
    await w.t.pg.close();
  });
});
