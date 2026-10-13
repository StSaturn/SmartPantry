import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadMigrations, provisionAccount, withUserScope } from "../src";
import { createAuthUser, createTestDb, type TestDb } from "../src/testing";

// Direct authenticated-role access to the cooking tables. Everything here is raw SQL as the
// `authenticated` role, the way a client holding only its own JWT could write it. The
// database must keep a cook consistent with the pantry and the event trail by itself.

let t: TestDb;
let a: string;
let b: string;
let householdA: string;
let householdB: string;
let profileA: string;
let profileB: string;
let locationA: string;
let locationB: string;
let versionId: string;

type Tx = Parameters<Parameters<typeof withUserScope>[2]>[0];
const run = async (tx: Tx, query: string) => {
  const r = await tx.execute(sql.raw(query));
  return (Array.isArray(r) ? r : (r as { rows: unknown[] }).rows) as Record<string, unknown>[];
};
const tx = <T>(who: string, fn: (tx: Tx) => Promise<T>) => withUserScope(t.db, who, fn);
const q = (who: string, query: string) => tx(who, (x) => run(x, query));
const key = () => crypto.randomUUID();
const fp = "a".repeat(64);
const cause = (e: unknown) => String((e as { cause?: unknown }).cause ?? e);
const quantity = (grams: string) => `{"quantity":{"value":"${grams}","unit":"g"}}`;

const counts = async () =>
  (
    await t.pg.query<Record<string, number>>(
      `select (select count(*)::int from cooking_records) cooks,
              (select count(*)::int from cooking_deductions) deductions,
              (select count(*)::int from inventory_events) events,
              (select coalesce(sum(quantity_value), 0)::text from pantry_items) total`,
    )
  ).rows[0]!;

async function pantryItem(
  who: string,
  household: string,
  profile: string,
  loc: string,
  grams: string,
) {
  const r = await q(
    who,
    `insert into pantry_items (household_id, location_id, name, quantity_value, quantity_unit, display_unit, original_text, confidence, created_by)
     values ('${household}', '${loc}', 'Rice ${key()}', '${grams}', 'g', 'g', '${grams} g', 'confirmed', '${profile}') returning id`,
  );
  return r[0]!.id as string;
}

interface Built {
  cook: string;
  consume: string;
  deduction: string;
}
interface Options {
  household?: string;
  profile?: string;
  keyValue?: string;
  eventType?: string;
  leavePantry?: boolean;
  skipDeduction?: boolean;
  eventAfter?: string;
}

/** The writes the API makes for a cook, as raw SQL in the caller's open transaction. */
async function cookSql(
  x: Tx,
  item: string,
  before: string,
  after: string,
  who: { household: string; profile: string },
  o: Options = {},
): Promise<Built> {
  const household = o.household ?? who.household;
  const profile = o.profile ?? who.profile;
  const cook = (
    await run(
      x,
      `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
       values ('${household}', '${versionId}', 4, '${profile}', '${o.keyValue ?? key()}', '${fp}') returning id`,
    )
  )[0]!.id as string;
  if (!o.leavePantry)
    await run(x, `update pantry_items set quantity_value = '${after}' where id = '${item}'`);
  const consume = (
    await run(
      x,
      `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, quantity_value, quantity_unit)
       values ('${household}', '${profile}', '${item}', '${o.eventType ?? "consume"}',
               '{"before":${quantity(before)},"after":${quantity(o.eventAfter ?? after)}}'::jsonb, '${after}', 'g') returning id`,
    )
  )[0]!.id as string;
  let deduction = "";
  if (!o.skipDeduction) {
    deduction = (
      await run(
        x,
        `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, unit, before_value, after_value)
         values ('${household}', '${cook}', '${item}', '${consume}', 'g', '${before}', '${after}') returning id`,
      )
    )[0]!.id as string;
  }
  return { cook, consume, deduction };
}

/** The writes the API makes to undo a cook: a correct event, the pantry restored, and the marks. */
async function undoSql(
  x: Tx,
  built: Built,
  item: string,
  before: string,
  after: string,
  who: { household: string; profile: string },
  o: { restore?: string; eventValue?: string; skipRevertLink?: boolean; skipMark?: boolean } = {},
) {
  const correction = (
    await run(
      x,
      `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, reverts_event_id, quantity_value, quantity_unit)
       values ('${who.household}', '${who.profile}', '${item}', 'correct',
               '{"before":${quantity(after)},"after":${quantity(o.eventValue ?? before)}}'::jsonb, '${built.consume}', '${before}', 'g') returning id`,
    )
  )[0]!.id as string;
  await run(
    x,
    `update pantry_items set quantity_value = '${o.restore ?? before}' where id = '${item}'`,
  );
  if (!o.skipRevertLink)
    await run(
      x,
      `update cooking_deductions set revert_event_id = '${correction}' where id = '${built.deduction}'`,
    );
  if (!o.skipMark)
    await run(
      x,
      `update cooking_records set undone_at = now(), undone_by = '${who.profile}' where id = '${built.cook}'`,
    );
  return correction;
}

const me = () => ({ household: householdA, profile: profileA });

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "cook-a");
  b = await createAuthUser(t.pg, "cook-b");
  householdA = (await withUserScope(t.db, a, provisionAccount)).householdId;
  householdB = (await withUserScope(t.db, b, provisionAccount)).householdId;
  profileA = (await q(a, "select id from user_profiles"))[0]!.id as string;
  profileB = (await q(b, "select id from user_profiles"))[0]!.id as string;
  locationA = (await q(a, "select id from storage_locations limit 1"))[0]!.id as string;
  locationB = (await q(b, "select id from storage_locations limit 1"))[0]!.id as string;
  versionId = (
    await t.pg.query<{ v: string }>(
      "select current_version_id v from recipes where visibility = 'curated' limit 1",
    )
  ).rows[0]!.v;
});
afterAll(() => t.pg.close());

describe("cooking tables: privileges and row-level security", () => {
  it("grants authenticated select, a column-limited insert, and updates limited to the undo columns", async () => {
    const tableLevel = async (table: string) =>
      (
        await t.pg.query<{ privilege_type: string }>(
          `select privilege_type from information_schema.role_table_grants
           where table_name = '${table}' and grantee = 'authenticated' order by 1`,
        )
      ).rows.map((r) => r.privilege_type);
    expect(await tableLevel("cooking_deductions")).toEqual(["INSERT", "SELECT"]);
    expect(await tableLevel("cooking_records")).toEqual(["SELECT"]);
    for (const table of ["cooking_records", "cooking_deductions"]) {
      const open = await t.pg.query<{ n: number }>(
        `select count(*)::int n from information_schema.role_table_grants
         where table_name = '${table}' and grantee in ('anon', 'PUBLIC')`,
      );
      expect(open.rows[0]!.n).toBe(0);
    }
    const columns = async (priv: string) =>
      (
        await t.pg.query<{ table_name: string; column_name: string }>(
          `select table_name, column_name from information_schema.column_privileges
           where table_name in ('cooking_records', 'cooking_deductions') and grantee = 'authenticated'
             and privilege_type = '${priv}' order by 1, 2`,
        )
      ).rows.map((r) => `${r.table_name}.${r.column_name}`);
    expect(await columns("UPDATE")).toEqual([
      "cooking_deductions.revert_event_id",
      "cooking_records.undone_at",
      "cooking_records.undone_by",
    ]);
    // Insert on a record covers every column except created_txid.
    const insertable = (await columns("INSERT")).filter((c) => c.startsWith("cooking_records."));
    expect(insertable).toContain("cooking_records.idempotency_key");
    expect(insertable).not.toContain("cooking_records.created_txid");
  });

  it("does not let a client supply created_txid", async () => {
    await expect(
      q(
        a,
        `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint, created_txid)
         values ('${householdA}', '${versionId}', 4, '${profileA}', '${key()}', '${fp}', pg_current_xact_id())`,
      ),
    ).rejects.toSatisfy((e: unknown) => /permission denied/.test(cause(e)));
  });

  it("denies the anon role on both tables", async () => {
    for (const table of ["cooking_records", "cooking_deductions"]) {
      await expect(
        t.db.transaction(async (x) => {
          await x.execute(sql`select set_config('role', 'anon', true)`);
          await x.execute(sql.raw(`select * from ${table}`));
        }),
      ).rejects.toThrow();
    }
  });

  it("has no delete privilege on either table", async () => {
    for (const table of ["cooking_records", "cooking_deductions"]) {
      await expect(q(a, `delete from ${table}`)).rejects.toSatisfy((e: unknown) =>
        /permission denied/.test(cause(e)),
      );
    }
  });

  it("does not let the application columns of a record be updated", async () => {
    await expect(q(a, "update cooking_records set servings = 9")).rejects.toSatisfy((e: unknown) =>
      /permission denied/.test(cause(e)),
    );
    await expect(q(a, "update cooking_deductions set after_value = 0")).rejects.toSatisfy(
      (e: unknown) => /permission denied/.test(cause(e)),
    );
  });

  it("keeps a cook private to its household, and refuses another household's id", async () => {
    const item = await pantryItem(a, householdA, profileA, locationA, "1000");
    await tx(a, (x) => cookSql(x, item, "1000", "400", me()));
    expect((await q(a, "select * from cooking_records")).length).toBeGreaterThan(0);
    expect(await q(b, "select * from cooking_records")).toHaveLength(0);
    expect(await q(b, "select * from cooking_deductions")).toHaveLength(0);
    const before = await counts();
    await expect(
      tx(b, (x) => cookSql(x, item, "1000", "100", { household: householdB, profile: profileB })),
    ).rejects.toThrow();
    await expect(
      tx(a, (x) => cookSql(x, item, "1000", "100", me(), { household: householdB })),
    ).rejects.toThrow();
    expect(await counts()).toEqual(before);
  });

  it("rejects a spoofed creator, a duplicate key, and an unreadable or unknown version", async () => {
    const item = await pantryItem(a, householdA, profileA, locationA, "1000");
    const before = await counts();
    await expect(
      tx(a, (x) => cookSql(x, item, "1000", "900", me(), { profile: profileB })),
    ).rejects.toThrow();
    const k = key();
    await tx(a, (x) => cookSql(x, item, "1000", "900", me(), { keyValue: k }));
    await expect(
      tx(a, (x) => cookSql(x, item, "900", "800", me(), { keyValue: k })),
    ).rejects.toThrow();
    await expect(
      q(
        a,
        `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
         values ('${householdA}', '${crypto.randomUUID()}', 4, '${profileA}', '${key()}', '${fp}')`,
      ),
    ).rejects.toThrow();
    // The same key in another household is a different record.
    const other = await pantryItem(b, householdB, profileB, locationB, "500");
    await expect(
      tx(b, (x) =>
        cookSql(
          x,
          other,
          "500",
          "400",
          { household: householdB, profile: profileB },
          { keyValue: k },
        ),
      ),
    ).resolves.toBeTruthy();
    expect((await counts()).cooks).toBe(before.cooks! + 2);
  });

  it("rejects bad servings and a fingerprint of the wrong length", async () => {
    for (const bad of [
      `servings, request_fingerprint) values ('${householdA}', '${versionId}', '${profileA}', '${key()}', 0, '${fp}')`,
      `servings, request_fingerprint) values ('${householdA}', '${versionId}', '${profileA}', '${key()}', 4, 'short')`,
    ]) {
      await expect(
        q(
          a,
          `insert into cooking_records (household_id, recipe_version_id, created_by, idempotency_key, ${bad}`,
        ),
      ).rejects.toThrow();
    }
  });
});

describe("a valid cook and undo written directly commit (positive control)", () => {
  it("commits a complete cook, then a complete undo", async () => {
    const item = await pantryItem(a, householdA, profileA, locationA, "1000");
    const built = await tx(a, (x) => cookSql(x, item, "1000", "250", me()));
    expect(
      (await q(a, `select quantity_value::text v from pantry_items where id = '${item}'`))[0]!.v,
    ).toBe("250");
    await tx(a, (x) => undoSql(x, built, item, "1000", "250", me()));
    expect(
      (await q(a, `select quantity_value::text v from pantry_items where id = '${item}'`))[0]!.v,
    ).toBe("1000");
    expect(
      (await q(a, `select undone_at from cooking_records where id = '${built.cook}'`))[0]!
        .undone_at,
    ).not.toBeNull();
  });

  it("commits a cook of two items", async () => {
    const one = await pantryItem(a, householdA, profileA, locationA, "500");
    const two = await pantryItem(a, householdA, profileA, locationA, "800");
    await tx(a, async (x) => {
      const first = await cookSql(x, one, "500", "100", me());
      const consume = (
        await run(
          x,
          `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, quantity_value, quantity_unit)
           values ('${householdA}', '${profileA}', '${two}', 'consume', '{"before":${quantity("800")},"after":${quantity("300")}}'::jsonb, '300', 'g') returning id`,
        )
      )[0]!.id as string;
      await run(x, `update pantry_items set quantity_value = '300' where id = '${two}'`);
      await run(
        x,
        `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, unit, before_value, after_value)
         values ('${householdA}', '${first.cook}', '${two}', '${consume}', 'g', '800', '300')`,
      );
    });
  });
});

describe("a forged cook cannot commit", () => {
  const expectNothing = async (run_: () => Promise<unknown>) => {
    const before = await counts();
    await expect(run_()).rejects.toThrow();
    expect(await counts()).toEqual(before);
  };

  it("rejects a cooking record with no deductions", async () => {
    await expectNothing(() =>
      q(
        a,
        `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
         values ('${householdA}', '${versionId}', 4, '${profileA}', '${key()}', '${fp}')`,
      ),
    );
  });

  it("rejects a cook whose deduction has no matching event, or an event of the wrong kind", async () => {
    const item = await pantryItem(a, householdA, profileA, locationA, "1000");
    await expectNothing(() =>
      tx(a, (x) => cookSql(x, item, "1000", "500", me(), { skipDeduction: true })),
    );
    await expectNothing(() =>
      tx(a, (x) => cookSql(x, item, "1000", "500", me(), { eventType: "adjust" })),
    );
  });

  it("rejects a cook whose event disagrees with the deduction, or whose pantry was not changed", async () => {
    const item = await pantryItem(a, householdA, profileA, locationA, "1000");
    await expectNothing(() =>
      tx(a, (x) => cookSql(x, item, "1000", "500", me(), { eventAfter: "499" })),
    );
    await expectNothing(() =>
      tx(a, (x) => cookSql(x, item, "1000", "500", me(), { leavePantry: true })),
    );
    expect(
      (await q(a, `select quantity_value::text v from pantry_items where id = '${item}'`))[0]!.v,
    ).toBe("1000");
  });

  it("rejects a deduction that does not reduce the quantity, or one that goes below zero", async () => {
    const item = await pantryItem(a, householdA, profileA, locationA, "1000");
    await expectNothing(() => tx(a, (x) => cookSql(x, item, "1000", "1000", me())));
    await expectNothing(() => tx(a, (x) => cookSql(x, item, "1000", "1200", me())));
    await expectNothing(() => tx(a, (x) => cookSql(x, item, "1000", "-5", me())));
  });

  it("rejects adding a deduction to a cook that already exists, in a later transaction", async () => {
    const item = await pantryItem(a, householdA, profileA, locationA, "1000");
    const other = await pantryItem(a, householdA, profileA, locationA, "700");
    const built = await tx(a, (x) => cookSql(x, item, "1000", "600", me()));
    await expectNothing(() =>
      tx(a, async (x) => {
        await run(x, `update pantry_items set quantity_value = '300' where id = '${other}'`);
        const consume = (
          await run(
            x,
            `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, quantity_value, quantity_unit)
             values ('${householdA}', '${profileA}', '${other}', 'consume', '{"before":${quantity("700")},"after":${quantity("300")}}'::jsonb, '300', 'g') returning id`,
          )
        )[0]!.id as string;
        await run(
          x,
          `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, unit, before_value, after_value)
           values ('${householdA}', '${built.cook}', '${other}', '${consume}', 'g', '700', '300')`,
        );
      }),
    );
  });

  it("rejects reusing one consume event for two deductions, and a deduction created already reverted", async () => {
    const item = await pantryItem(a, householdA, profileA, locationA, "1000");
    const built = await tx(a, (x) => cookSql(x, item, "1000", "600", me()));
    await expectNothing(() =>
      q(
        a,
        `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, unit, before_value, after_value)
         values ('${householdA}', '${built.cook}', '${item}', '${built.consume}', 'g', '1000', '600')`,
      ),
    );
    await expectNothing(() =>
      tx(a, async (x) => {
        const c = await cookSql(x, item, "600", "300", me(), { skipDeduction: true });
        await run(
          x,
          `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, revert_event_id, unit, before_value, after_value)
           values ('${householdA}', '${c.cook}', '${item}', '${c.consume}', '${built.consume}', 'g', '600', '300')`,
        );
      }),
    );
  });

  it("rejects a deduction pointing at another household's item or event", async () => {
    const mine = await pantryItem(a, householdA, profileA, locationA, "1000");
    const theirs = await pantryItem(b, householdB, profileB, locationB, "1000");
    await expectNothing(() => tx(a, (x) => cookSql(x, theirs, "1000", "500", me())));
    expect(
      (await q(b, `select quantity_value::text v from pantry_items where id = '${theirs}'`))[0]!.v,
    ).toBe("1000");
    expect(mine).toBeTruthy();
  });
});

describe("a forged undo cannot commit, and a done undo cannot be changed", () => {
  const expectNothing = async (run_: () => Promise<unknown>) => {
    const before = await counts();
    await expect(run_()).rejects.toThrow();
    expect(await counts()).toEqual(before);
  };
  const cooked = async (grams = "1000", after = "400") => {
    const item = await pantryItem(a, householdA, profileA, locationA, grams);
    const built = await tx(a, (x) => cookSql(x, item, grams, after, me()));
    return { item, built };
  };

  it("rejects marking a cook undone without any correction events or restored quantity", async () => {
    const { item, built } = await cooked();
    await expectNothing(() =>
      q(
        a,
        `update cooking_records set undone_at = now(), undone_by = '${profileA}' where id = '${built.cook}'`,
      ),
    );
    expect(
      (await q(a, `select quantity_value::text v from pantry_items where id = '${item}'`))[0]!.v,
    ).toBe("400");
    expect(
      (await q(a, `select undone_at from cooking_records where id = '${built.cook}'`))[0]!
        .undone_at,
    ).toBeNull();
  });

  it("rejects an undo whose pantry was not restored, or whose correction event disagrees", async () => {
    const { item, built } = await cooked();
    await expectNothing(() =>
      tx(a, (x) => undoSql(x, built, item, "1000", "400", me(), { restore: "999" })),
    );
    await expectNothing(() =>
      tx(a, (x) => undoSql(x, built, item, "1000", "400", me(), { eventValue: "999" })),
    );
    await expectNothing(() =>
      tx(a, (x) => undoSql(x, built, item, "1000", "400", me(), { restore: "400" })),
    );
  });

  it("rejects an undo missing the link from the deduction, or missing the mark", async () => {
    const { item, built } = await cooked();
    await expectNothing(() =>
      tx(a, (x) => undoSql(x, built, item, "1000", "400", me(), { skipRevertLink: true })),
    );
    await expectNothing(() =>
      tx(a, (x) => undoSql(x, built, item, "1000", "400", me(), { skipMark: true })),
    );
  });

  it("rejects a partial undo of a cook with two items", async () => {
    const one = await pantryItem(a, householdA, profileA, locationA, "500");
    const two = await pantryItem(a, householdA, profileA, locationA, "800");
    const built = await tx(a, async (x) => {
      const first = await cookSql(x, one, "500", "100", me());
      const consume = (
        await run(
          x,
          `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, quantity_value, quantity_unit)
           values ('${householdA}', '${profileA}', '${two}', 'consume', '{"before":${quantity("800")},"after":${quantity("300")}}'::jsonb, '300', 'g') returning id`,
        )
      )[0]!.id as string;
      await run(x, `update pantry_items set quantity_value = '300' where id = '${two}'`);
      await run(
        x,
        `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, unit, before_value, after_value)
         values ('${householdA}', '${first.cook}', '${two}', '${consume}', 'g', '800', '300')`,
      );
      return first;
    });
    await expectNothing(() => tx(a, (x) => undoSql(x, built, one, "500", "100", me())));
    // Both items restored together is valid.
    const both = await tx(a, async (x) => {
      const events: string[] = [];
      for (const [item, before, after] of [
        [one, "500", "100"],
        [two, "800", "300"],
      ] as const) {
        const consume = (
          await run(
            x,
            `select consume_event_id from cooking_deductions where cooking_record_id = '${built.cook}' and pantry_item_id = '${item}'`,
          )
        )[0]!.consume_event_id as string;
        const correction = (
          await run(
            x,
            `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, reverts_event_id, quantity_value, quantity_unit)
             values ('${householdA}', '${profileA}', '${item}', 'correct', '{"before":${quantity(after)},"after":${quantity(before)}}'::jsonb, '${consume}', '${before}', 'g') returning id`,
          )
        )[0]!.id as string;
        await run(x, `update pantry_items set quantity_value = '${before}' where id = '${item}'`);
        await run(
          x,
          `update cooking_deductions set revert_event_id = '${correction}' where cooking_record_id = '${built.cook}' and pantry_item_id = '${item}'`,
        );
        events.push(correction);
      }
      await run(
        x,
        `update cooking_records set undone_at = now(), undone_by = '${profileA}' where id = '${built.cook}'`,
      );
      return events;
    });
    expect(both).toHaveLength(2);
  });

  it("rejects marking the cook undone on someone else's behalf", async () => {
    const { item, built } = await cooked();
    await expectNothing(() =>
      tx(a, async (x) => {
        const correction = (
          await run(
            x,
            `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, reverts_event_id, quantity_value, quantity_unit)
             values ('${householdA}', '${profileA}', '${item}', 'correct', '{"before":${quantity("400")},"after":${quantity("1000")}}'::jsonb, '${built.consume}', '1000', 'g') returning id`,
          )
        )[0]!.id as string;
        await run(x, `update pantry_items set quantity_value = '1000' where id = '${item}'`);
        await run(
          x,
          `update cooking_deductions set revert_event_id = '${correction}' where id = '${built.deduction}'`,
        );
        await run(
          x,
          `update cooking_records set undone_at = now(), undone_by = '${profileB}' where id = '${built.cook}'`,
        );
      }),
    );
  });

  it("cannot clear, replace, or re-mark an undo once it is done", async () => {
    const { item, built } = await cooked();
    const correction = await tx(a, (x) => undoSql(x, built, item, "1000", "400", me()));
    const state = async () =>
      (
        await q(
          a,
          `select c.undone_at is not null as undone, d.revert_event_id from cooking_records c
           join cooking_deductions d on d.cooking_record_id = c.id where c.id = '${built.cook}'`,
        )
      )[0]!;
    const done = await state();
    expect(done).toMatchObject({ undone: true, revert_event_id: correction });
    // The update policies hide a finished undo, so these change nothing.
    await q(
      a,
      `update cooking_records set undone_at = null, undone_by = null where id = '${built.cook}'`,
    ).catch(() => undefined);
    await q(
      a,
      `update cooking_deductions set revert_event_id = null where id = '${built.deduction}'`,
    ).catch(() => undefined);
    await q(
      a,
      `update cooking_deductions set revert_event_id = '${built.consume}' where id = '${built.deduction}'`,
    ).catch(() => undefined);
    await q(
      a,
      `update cooking_records set undone_at = now(), undone_by = '${profileA}' where id = '${built.cook}'`,
    ).catch(() => undefined);
    expect(await state()).toEqual(done);
  });

  it("does not let another household touch a cook", async () => {
    const { built } = await cooked();
    await q(
      b,
      `update cooking_records set undone_at = now(), undone_by = '${profileB}' where id = '${built.cook}'`,
    ).catch(() => undefined);
    await q(
      b,
      `update cooking_deductions set revert_event_id = '${built.consume}' where id = '${built.deduction}'`,
    ).catch(() => undefined);
    expect(
      (await q(a, `select undone_at from cooking_records where id = '${built.cook}'`))[0]!
        .undone_at,
    ).toBeNull();
  });
});

describe("every part of the commit-time check is exercised", () => {
  const rejects = async (run_: () => Promise<unknown>, message?: RegExp) => {
    const before = await counts();
    const failure = await run_().then(
      () => null,
      (e: unknown) => e,
    );
    expect(failure).not.toBeNull();
    if (message) expect(cause(failure)).toMatch(message);
    expect(await counts()).toEqual(before);
  };
  const cooked = async (grams = "1000", after = "400") => {
    const item = await pantryItem(a, householdA, profileA, locationA, grams);
    const built = await tx(a, (x) => cookSql(x, item, grams, after, me()));
    return { item, built };
  };

  it("rejects an undo whose correction reverts a different event, or none", async () => {
    const { item, built } = await cooked();
    const other = await cooked();
    await rejects(() =>
      tx(a, async (x) => {
        const fix = (
          await run(
            x,
            `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, reverts_event_id, quantity_value, quantity_unit)
             values ('${householdA}', '${profileA}', '${item}', 'correct', '{"before":${quantity("400")},"after":${quantity("1000")}}'::jsonb, '${other.built.consume}', '1000', 'g') returning id`,
          )
        )[0]!.id as string;
        await run(x, `update pantry_items set quantity_value = '1000' where id = '${item}'`);
        await run(
          x,
          `update cooking_deductions set revert_event_id = '${fix}' where id = '${built.deduction}'`,
        );
        await run(
          x,
          `update cooking_records set undone_at = now(), undone_by = '${profileA}' where id = '${built.cook}'`,
        );
      }),
    );
    await rejects(() =>
      tx(a, async (x) => {
        const fix = (
          await run(
            x,
            `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, quantity_value, quantity_unit)
             values ('${householdA}', '${profileA}', '${item}', 'correct', '{"before":${quantity("400")},"after":${quantity("1000")}}'::jsonb, '1000', 'g') returning id`,
          )
        )[0]!.id as string;
        await run(x, `update pantry_items set quantity_value = '1000' where id = '${item}'`);
        await run(
          x,
          `update cooking_deductions set revert_event_id = '${fix}' where id = '${built.deduction}'`,
        );
        await run(
          x,
          `update cooking_records set undone_at = now(), undone_by = '${profileA}' where id = '${built.cook}'`,
        );
      }),
    );
  });

  it("rejects an undo whose revert event is not a correction", async () => {
    const { item, built } = await cooked();
    await rejects(() =>
      tx(a, async (x) => {
        const fix = (
          await run(
            x,
            `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, reverts_event_id, quantity_value, quantity_unit)
             values ('${householdA}', '${profileA}', '${item}', 'adjust', '{"before":${quantity("400")},"after":${quantity("1000")}}'::jsonb, '${built.consume}', '1000', 'g') returning id`,
          )
        )[0]!.id as string;
        await run(x, `update pantry_items set quantity_value = '1000' where id = '${item}'`);
        await run(
          x,
          `update cooking_deductions set revert_event_id = '${fix}' where id = '${built.deduction}'`,
        );
        await run(
          x,
          `update cooking_records set undone_at = now(), undone_by = '${profileA}' where id = '${built.cook}'`,
        );
      }),
    );
  });

  it("rejects a deduction whose unit differs from the pantry item's unit", async () => {
    const item = (
      await q(
        a,
        `insert into pantry_items (household_id, location_id, name, quantity_value, quantity_unit, display_unit, original_text, confidence, created_by)
         values ('${householdA}', '${locationA}', 'Milk ${key()}', '1000', 'ml', 'ml', '1 l', 'confirmed', '${profileA}') returning id`,
      )
    )[0]!.id as string;
    await rejects(() => tx(a, (x) => cookSql(x, item, "1000", "400", me())));
  });

  it("rejects a revert link on a cook that is not marked undone", async () => {
    const { item, built } = await cooked();
    await rejects(() =>
      tx(a, async (x) => {
        const fix = (
          await run(
            x,
            `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, reverts_event_id, quantity_value, quantity_unit)
             values ('${householdA}', '${profileA}', '${item}', 'correct', '{"before":${quantity("400")},"after":${quantity("1000")}}'::jsonb, '${built.consume}', '1000', 'g') returning id`,
          )
        )[0]!.id as string;
        await run(x, `update pantry_items set quantity_value = '1000' where id = '${item}'`);
        await run(
          x,
          `update cooking_deductions set revert_event_id = '${fix}' where id = '${built.deduction}'`,
        );
      }),
    );
  });

  it("names the guard when a deduction is added outside the cook's own transaction", async () => {
    const { built } = await cooked();
    const item = await pantryItem(a, householdA, profileA, locationA, "700");
    await rejects(
      () =>
        tx(a, async (x) => {
          await run(x, `update pantry_items set quantity_value = '300' where id = '${item}'`);
          const consume = (
            await run(
              x,
              `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, quantity_value, quantity_unit)
               values ('${householdA}', '${profileA}', '${item}', 'consume', '{"before":${quantity("700")},"after":${quantity("300")}}'::jsonb, '300', 'g') returning id`,
            )
          )[0]!.id as string;
          await run(
            x,
            `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, unit, before_value, after_value)
             values ('${householdA}', '${built.cook}', '${item}', '${consume}', 'g', '700', '300')`,
          );
        }),
      /transaction that creates the cooking record/,
    );
    const earlier = await cooked();
    await rejects(
      () =>
        tx(a, async (x) => {
          const c = await cookSql(x, earlier.item, "400", "100", me(), { skipDeduction: true });
          await run(
            x,
            `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, revert_event_id, unit, before_value, after_value)
             values ('${householdA}', '${c.cook}', '${earlier.item}', '${c.consume}', '${earlier.built.consume}', 'g', '400', '100')`,
          );
        }),
      /transaction that creates the cooking record/,
    );
  });

  it("fails with a clear integrity error when a payload value is not a number", async () => {
    const item = await pantryItem(a, householdA, profileA, locationA, "1000");
    await rejects(() => tx(a, (x) => cookSql(x, item, "1000", "400", me(), { eventAfter: "abc" })));
  });
});

describe("what the guarantee does not cover (pinned so a change is noticed)", () => {
  // These document the residual risks recorded in the task file. They are the same abilities the
  // authenticated role already had on its own household's pantry and events before this migration.
  it("a caller who forces the check early can re-edit the pantry in the same transaction", async () => {
    const item = await pantryItem(a, householdA, profileA, locationA, "1000");
    const built = await tx(a, async (x) => {
      const c = await cookSql(x, item, "1000", "400", me());
      await run(x, "set constraints all immediate");
      await run(x, `update pantry_items set quantity_value = '1000' where id = '${item}'`);
      return c;
    });
    expect(built.cook).toBeTruthy();
    expect(
      (await q(a, `select quantity_value::text v from pantry_items where id = '${item}'`))[0]!.v,
    ).toBe("1000");
  });

  it("the pantry can still be edited directly after a cook commits, exactly as before", async () => {
    const item = await pantryItem(a, householdA, profileA, locationA, "1000");
    await tx(a, (x) => cookSql(x, item, "1000", "400", me()));
    await q(a, `update pantry_items set quantity_value = '123' where id = '${item}'`);
    expect(
      (await q(a, `select quantity_value::text v from pantry_items where id = '${item}'`))[0]!.v,
    ).toBe("123");
  });
});

describe("household deletion", () => {
  it("cascades cooking records and their deductions", async () => {
    const fresh = await createTestDb();
    const u = await createAuthUser(fresh.pg, "cook-cascade");
    const h = (await withUserScope(fresh.db, u, provisionAccount)).householdId;
    const prof = (
      await withUserScope(fresh.db, u, async (x) => run(x, "select id from user_profiles"))
    )[0]!.id as string;
    const loc = (
      await withUserScope(fresh.db, u, async (x) =>
        run(x, "select id from storage_locations limit 1"),
      )
    )[0]!.id as string;
    const v = (
      await fresh.pg.query<{ v: string }>(
        "select current_version_id v from recipes where visibility = 'curated' limit 1",
      )
    ).rows[0]!.v;
    await withUserScope(fresh.db, u, async (x) => {
      const item = (
        await run(
          x,
          `insert into pantry_items (household_id, location_id, name, quantity_value, quantity_unit, display_unit, original_text, confidence, created_by)
           values ('${h}', '${loc}', 'Rice', '1000', 'g', 'g', '1 kg', 'confirmed', '${prof}') returning id`,
        )
      )[0]!.id as string;
      const cook = (
        await run(
          x,
          `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
           values ('${h}', '${v}', 2, '${prof}', '${key()}', '${fp}') returning id`,
        )
      )[0]!.id as string;
      await run(x, `update pantry_items set quantity_value = '500' where id = '${item}'`);
      const consume = (
        await run(
          x,
          `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, quantity_value, quantity_unit)
           values ('${h}', '${prof}', '${item}', 'consume', '{"before":${quantity("1000")},"after":${quantity("500")}}'::jsonb, '500', 'g') returning id`,
        )
      )[0]!.id as string;
      await run(
        x,
        `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, unit, before_value, after_value)
         values ('${h}', '${cook}', '${item}', '${consume}', 'g', '1000', '500')`,
      );
    });
    await fresh.pg.exec(`delete from households where id = '${h}'`);
    const left = await fresh.pg.query<{ n: number }>(
      "select (select count(*)::int from cooking_records) + (select count(*)::int from cooking_deductions) + (select count(*)::int from inventory_events) n",
    );
    expect(left.rows[0]!.n).toBe(0);
    await fresh.pg.close();
  });
});

describe("migration 0007", () => {
  const m0007 = () => loadMigrations().find((m) => m.name === "0007_cooking")!;
  const residue = `(select count(*)::int from information_schema.tables where table_name in ('cooking_records', 'cooking_deductions'))
                 + (select count(*)::int from pg_proc where proname in ('cooking_integrity', 'cooking_deductions_guard'))`;

  it("is strictly additive: new tables and functions only, nothing existing is altered", () => {
    const code = m0007().up.replace(/--.*$/gm, "");
    expect(code.match(/create table/g)).toHaveLength(2);
    expect(code.match(/create function/g)).toHaveLength(2);
    // Triggers, policies, and grants are only on the two new tables.
    for (const m of code.matchAll(
      /(?:create (?:constraint )?trigger \w+ (?:before|after) [a-z ]+ on|create policy \w+ on|alter table) (public\.\w+)/g,
    ))
      expect(["public.cooking_records", "public.cooking_deductions"]).toContain(m[1]);
    for (const m of code.matchAll(/(?:grant|revoke) .* on ([\w., ]+?) (?:to|from)/g))
      for (const table of m[1]!.split(",").map((x) => x.trim()))
        expect(["public.cooking_records", "public.cooking_deductions"]).toContain(table);
    expect(code).not.toMatch(/\bdrop\b|alter policy|\bdelete from\b|\bupdate public\./i);
    expect(code).not.toMatch(/alter table public\.(?!cooking_)/);
    expect(code).not.toMatch(/inventory_events\s+(add|drop|alter)/i);
  });

  it("rolls back cleanly even with cooks present, keeping the events", async () => {
    const fresh = await createTestDb();
    const u = await createAuthUser(fresh.pg, "cook-down");
    const h = (await withUserScope(fresh.db, u, provisionAccount)).householdId;
    const prof = (
      await withUserScope(fresh.db, u, async (x) => run(x, "select id from user_profiles"))
    )[0]!.id as string;
    const loc = (
      await withUserScope(fresh.db, u, async (x) =>
        run(x, "select id from storage_locations limit 1"),
      )
    )[0]!.id as string;
    const v = (
      await fresh.pg.query<{ v: string }>(
        "select current_version_id v from recipes where visibility = 'curated' limit 1",
      )
    ).rows[0]!.v;
    await withUserScope(fresh.db, u, async (x) => {
      const item = (
        await run(
          x,
          `insert into pantry_items (household_id, location_id, name, quantity_value, quantity_unit, display_unit, original_text, confidence, created_by) values ('${h}', '${loc}', 'Rice', '1000', 'g', 'g', '1 kg', 'confirmed', '${prof}') returning id`,
        )
      )[0]!.id as string;
      const cook = (
        await run(
          x,
          `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint) values ('${h}', '${v}', 2, '${prof}', '${key()}', '${fp}') returning id`,
        )
      )[0]!.id as string;
      await run(x, `update pantry_items set quantity_value = '500' where id = '${item}'`);
      const consume = (
        await run(
          x,
          `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, quantity_value, quantity_unit) values ('${h}', '${prof}', '${item}', 'consume', '{"before":${quantity("1000")},"after":${quantity("500")}}'::jsonb, '500', 'g') returning id`,
        )
      )[0]!.id as string;
      await run(
        x,
        `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, unit, before_value, after_value) values ('${h}', '${cook}', '${item}', '${consume}', 'g', '1000', '500')`,
      );
    });
    const before = (
      await fresh.pg.query<{ n: number }>("select count(*)::int n from inventory_events")
    ).rows[0]!.n;
    await fresh.pg.exec(m0007().down);
    expect(
      (await fresh.pg.query<{ n: number }>("select count(*)::int n from inventory_events")).rows[0]!
        .n,
    ).toBe(before);
    expect((await fresh.pg.query<{ n: number }>(`select ${residue} n`)).rows[0]!.n).toBe(0);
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
    expect((await fresh.pg.query<{ n: number }>(`select ${residue} n`)).rows[0]!.n).toBe(0);
    await fresh.pg.close();
  });

  it("matches the Drizzle schema", async () => {
    const { cookingRecords, cookingDeductions } = await import("../src/schema");
    for (const [name, table] of [
      ["cooking_records", cookingRecords],
      ["cooking_deductions", cookingDeductions],
    ] as const) {
      const cols = await t.pg.query<{ column_name: string }>(
        `select column_name from information_schema.columns where table_name = '${name}' order by 1`,
      );
      const names = Object.values(table)
        .filter((c): c is { name: string } => typeof c === "object" && c !== null && "name" in c)
        .map((c) => c.name)
        .sort();
      // created_txid is set only by the database and is intentionally not in the Drizzle schema.
      expect(names).toEqual(
        cols.rows.map((r) => r.column_name).filter((c) => c !== "created_txid"),
      );
    }
  });
});
