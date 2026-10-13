// Independent QA probes for AC23 and the database-enforced cook integrity (owner: Independent QA).
// Everything runs as raw SQL in the `authenticated` or `anon` role, the way a client holding only its
// own JWT could write it. Groups: positive controls, forged cooks, forged undos, SET CONSTRAINTS and
// privilege tricks, and the residual risks R1 to R3, pinned to the behavior QA observed so a change
// is noticed. Deterministic: no sleeps, no random data except fresh uuids.
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { provisionAccount, withUserScope } from "../src";
import { createAuthUser, createTestDb, type TestDb } from "../src/testing";

let t: TestDb;
let a: string;
let b: string;
let hA: string;
let hB: string;
let pA: string;
let pB: string;
let locA: string;
let locB: string;
let versionId: string;

type Tx = Parameters<Parameters<typeof withUserScope>[2]>[0];
const run = async (x: Tx, query: string) => {
  const r = await x.execute(sql.raw(query));
  return (Array.isArray(r) ? r : (r as { rows: unknown[] }).rows) as Record<string, unknown>[];
};
const tx = <T>(who: string, fn: (x: Tx) => Promise<T>) => withUserScope(t.db, who, fn);
const q = (who: string, query: string) => tx(who, (x) => run(x, query));
const key = () => crypto.randomUUID();
const fp = "d".repeat(64);
const cause = (e: unknown) => String((e as { cause?: unknown }).cause ?? e);
const qty = (v: string, u = "g") => `{"quantity":{"value":"${v}","unit":"${u}"}}`;
const mine = () => ({ household: hA, profile: pA });

const stored = async (item: string) =>
  (
    await t.pg.query<{ v: string }>(
      `select quantity_value::text v from pantry_items where id = '${item}'`,
    )
  ).rows[0]!.v;
const count = async (table: string, where = "true") =>
  (await t.pg.query<{ n: number }>(`select count(*)::int n from ${table} where ${where}`)).rows[0]!
    .n;

async function newItem(
  who = a,
  household = hA,
  profile = pA,
  loc = locA,
  grams = "1000",
  unit = "g",
) {
  const r = await q(
    who,
    `insert into pantry_items (household_id, location_id, name, quantity_value, quantity_unit, display_unit, original_text, confidence, created_by)
     values ('${household}', '${loc}', 'QA item ${key()}', '${grams}', '${unit}', '${unit}', '${grams} ${unit}', 'confirmed', '${profile}') returning id`,
  );
  return r[0]!.id as string;
}

interface Built {
  cook: string;
  consume: string;
  deduction: string;
}
interface Opt {
  household?: string;
  profile?: string;
  cookId?: string;
  payloadBefore?: string;
  payloadAfter?: string;
  payloadUnit?: string;
  extraPayload?: string;
  eventType?: string;
  eventItem?: string;
  skipPantry?: boolean;
  unit?: string;
}

/** Cook writes in the caller's open transaction: record, pantry, consume event, deduction. */
async function cook(
  x: Tx,
  item: string,
  before: string,
  after: string,
  who = mine(),
  o: Opt = {},
): Promise<Built> {
  const id =
    o.cookId ??
    ((
      await run(
        x,
        `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
         values ('${o.household ?? who.household}', '${versionId}', 4, '${o.profile ?? who.profile}', '${key()}', '${fp}') returning id`,
      )
    )[0]!.id as string);
  if (!o.skipPantry)
    await run(x, `update pantry_items set quantity_value = '${after}' where id = '${item}'`);
  const consume = (
    await run(
      x,
      `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, quantity_value, quantity_unit)
       values ('${who.household}', '${who.profile}', '${o.eventItem ?? item}', '${o.eventType ?? "consume"}',
         '{"before":${qty(o.payloadBefore ?? before, o.payloadUnit ?? "g")},"after":${qty(o.payloadAfter ?? after, o.payloadUnit ?? "g")}${o.extraPayload ?? ""}}'::jsonb,
         '${after}', 'g') returning id`,
    )
  )[0]!.id as string;
  const deduction = (
    await run(
      x,
      `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, unit, before_value, after_value)
       values ('${who.household}', '${id}', '${item}', '${consume}', '${o.unit ?? "g"}', '${before}', '${after}') returning id`,
    )
  )[0]!.id as string;
  return { cook: id, consume, deduction };
}

/** Undo writes: a correct event, the pantry restored, the link, and the mark. */
async function undo(
  x: Tx,
  b0: Built,
  item: string,
  before: string,
  after: string,
  who = mine(),
  o: {
    reverts?: string;
    eventItem?: string;
    eventAfter?: string;
    restore?: string;
    mark?: boolean;
  } = {},
) {
  const rev = (
    await run(
      x,
      `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, reverts_event_id, quantity_value, quantity_unit)
       values ('${who.household}', '${who.profile}', '${o.eventItem ?? item}', 'correct',
         '{"before":${qty(after)},"after":${qty(o.eventAfter ?? before)}}'::jsonb, '${o.reverts ?? b0.consume}', '${before}', 'g') returning id`,
    )
  )[0]!.id as string;
  await run(
    x,
    `update pantry_items set quantity_value = '${o.restore ?? before}' where id = '${item}'`,
  );
  await run(
    x,
    `update cooking_deductions set revert_event_id = '${rev}' where id = '${b0.deduction}'`,
  );
  if (o.mark !== false)
    await run(
      x,
      `update cooking_records set undone_at = now(), undone_by = '${who.profile}' where id = '${b0.cook}'`,
    );
  return rev;
}

/** A committed complete cook, for tests that attack it afterwards. */
async function committed(before = "1000", after = "400") {
  const item = await newItem(a, hA, pA, locA, before);
  const built = await tx(a, (x) => cook(x, item, before, after));
  return { item, built };
}

const asRole = async (role: "anon" | "authenticated", who: string | null, query: string) =>
  t.db.transaction(async (x) => {
    const claims = JSON.stringify(who ? { sub: who, role } : {});
    await x.execute(
      sql`select set_config('role', ${role}, true), set_config('request.jwt.claims', ${claims}, true)`,
    );
    return run(x as unknown as Tx, query);
  });

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "qa-int-a");
  b = await createAuthUser(t.pg, "qa-int-b");
  hA = (await withUserScope(t.db, a, provisionAccount)).householdId;
  hB = (await withUserScope(t.db, b, provisionAccount)).householdId;
  pA = (await q(a, "select id from user_profiles"))[0]!.id as string;
  pB = (await q(b, "select id from user_profiles"))[0]!.id as string;
  locA = (await q(a, "select id from storage_locations limit 1"))[0]!.id as string;
  locB = (await q(b, "select id from storage_locations limit 1"))[0]!.id as string;
  versionId = (
    await t.pg.query<{ v: string }>(
      "select current_version_id v from recipes where visibility = 'curated' limit 1",
    )
  ).rows[0]!.v;
});
afterAll(() => t.pg.close());

// ---------------------------------------------------------------------------------------
describe("QA integrity: positive controls", () => {
  it("a complete cook and then a complete undo, written directly, commit", async () => {
    const { item, built } = await committed();
    expect(await stored(item)).toBe("400");
    await tx(a, (x) => undo(x, built, item, "1000", "400"));
    expect(await stored(item)).toBe("1000");
    expect(await count("cooking_records", `id = '${built.cook}' and undone_at is not null`)).toBe(
      1,
    );
  });

  it("deducting to exactly zero commits", async () => {
    const item = await newItem(a, hA, pA, locA, "250");
    await tx(a, (x) => cook(x, item, "250", "0"));
    expect(await stored(item)).toBe("0");
  });

  it("several cooks on different items in one transaction commit", async () => {
    const i1 = await newItem();
    const i2 = await newItem();
    await tx(a, async (x) => {
      await cook(x, i1, "1000", "900");
      await cook(x, i2, "1000", "800");
    });
    expect([await stored(i1), await stored(i2)]).toEqual(["900", "800"]);
  });

  it("two cooks on the SAME item in one transaction cannot commit (the first no longer matches the pantry)", async () => {
    const item = await newItem();
    const before = await count("cooking_records");
    await expect(
      tx(a, async (x) => {
        await cook(x, item, "1000", "900");
        await cook(x, item, "900", "800");
      }),
    ).rejects.toSatisfy((e: unknown) => /does not match/.test(cause(e)));
    expect(await count("cooking_records")).toBe(before);
    expect(await stored(item)).toBe("1000");
  });
});

// ---------------------------------------------------------------------------------------
describe("QA integrity: forged cooks", () => {
  const bad = (p: Promise<unknown>, re: RegExp) =>
    expect(p).rejects.toSatisfy((e: unknown) => re.test(cause(e)));

  it("a cook claiming an event that belongs to another item is refused", async () => {
    const i1 = await newItem();
    const i2 = await newItem();
    await bad(
      tx(a, async (x) => {
        // The event is written for i2 but the deduction names i1.
        const c = (
          await run(
            x,
            `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
             values ('${hA}', '${versionId}', 4, '${pA}', '${key()}', '${fp}') returning id`,
          )
        )[0]!.id as string;
        await run(x, `update pantry_items set quantity_value = '400' where id = '${i1}'`);
        await cook(x, i1, "1000", "400", mine(), { cookId: c, eventItem: i2, skipPantry: true });
      }),
      /does not match|violates|integrity/i,
    );
    expect(await stored(i1)).toBe("1000");
  });

  it("a cook whose deduction unit disagrees with the payload unit or the pantry unit is refused", async () => {
    const item = await newItem();
    await bad(
      tx(a, (x) => cook(x, item, "1000", "400", mine(), { payloadUnit: "ml" })),
      /does not match/,
    );
    await bad(
      tx(a, (x) => cook(x, item, "1000", "400", mine(), { unit: "ml" })),
      /does not match/,
    );
    await bad(
      tx(a, (x) => cook(x, item, "1000", "400", mine(), { unit: "each" })),
      /does not match/,
    );
    const mlItem = await newItem(a, hA, pA, locA, "1000", "ml");
    await bad(
      tx(a, (x) => cook(x, mlItem, "1000", "400", mine(), { unit: "g" })),
      /does not match/,
    );
  });

  it("negative, zero-before, non-reducing, and below-zero values are refused by the table checks", async () => {
    const item = await newItem();
    for (const [bv, av] of [
      ["-5", "-6"],
      ["0", "0"],
      ["100", "100"],
      ["100", "150"],
      ["100", "-1"],
    ] as const) {
      await bad(
        tx(a, (x) => cook(x, item, bv, av)),
        /check|violates|does not match/i,
      );
    }
    expect(await stored(item)).toBe("1000");
  });

  it("a payload whose value is missing, null, or not a number cannot commit", async () => {
    const item = await newItem();
    await bad(
      tx(a, (x) => cook(x, item, "1000", "400", mine(), { payloadAfter: "abc" })),
      /invalid|does not match/i,
    );
    await bad(
      tx(a, async (x) => {
        const c = await cook(x, item, "1000", "400", mine(), { eventType: "consume" });
        await run(x, `update pantry_items set quantity_value = '400' where id = '${item}'`);
        return c;
      }).then(async () => {
        // A second cook whose event has no quantity object at all.
        await tx(a, async (x) => {
          const id = (
            await run(
              x,
              `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
               values ('${hA}', '${versionId}', 4, '${pA}', '${key()}', '${fp}') returning id`,
            )
          )[0]!.id as string;
          const ev = (
            await run(
              x,
              `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload)
               values ('${hA}', '${pA}', '${item}', 'consume', '{}'::jsonb) returning id`,
            )
          )[0]!.id as string;
          await run(
            x,
            `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, unit, before_value, after_value)
             values ('${hA}', '${id}', '${item}', '${ev}', 'g', '400', '300')`,
          );
        });
      }),
      /does not match/,
    );
  });

  it("an archived item cannot be the subject of a committed cook", async () => {
    const item = await newItem();
    await bad(
      tx(a, async (x) => {
        const c = await cook(x, item, "1000", "400");
        await run(x, `update pantry_items set archived_at = now() where id = '${item}'`);
        return c;
      }),
      /does not match/,
    );
  });

  it("a deduction cannot be added to an existing cook later, even through savepoints or upsert", async () => {
    const { item, built } = await committed();
    const ev = (
      await q(
        a,
        `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload)
         values ('${hA}', '${pA}', '${item}', 'consume', '{"before":${qty("400")},"after":${qty("300")}}'::jsonb) returning id`,
      )
    )[0]!.id as string;
    const insert = `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, unit, before_value, after_value)
                    values ('${hA}', '${built.cook}', '${await newItem()}', '${ev}', 'g', '400', '300')`;
    await bad(q(a, insert), /transaction that creates/);
    await bad(
      tx(a, async (x) => {
        await run(x, "savepoint s1");
        await run(x, insert);
        await run(x, "release savepoint s1");
      }),
      /transaction that creates/,
    );
    await bad(
      q(
        a,
        `${insert} on conflict (consume_event_id) do update set revert_event_id = consuming.consume_event_id`.replace(
          "consuming.",
          "excluded.",
        ),
      ),
      /transaction that creates|violates|permission/i,
    );
  });

  it("a deduction cannot reuse a consume event, a revert event, or be created already reverted", async () => {
    const { item, built } = await committed();
    const other = await newItem();
    await bad(
      tx(a, async (x) => {
        const id = (
          await run(
            x,
            `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
             values ('${hA}', '${versionId}', 4, '${pA}', '${key()}', '${fp}') returning id`,
          )
        )[0]!.id as string;
        await run(
          x,
          `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, unit, before_value, after_value)
           values ('${hA}', '${id}', '${item}', '${built.consume}', 'g', '1000', '400')`,
        );
      }),
      /unique|duplicate/i,
    );
    await bad(
      tx(a, async (x) => {
        const c = await cook(x, other, "1000", "400");
        await run(
          x,
          `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, unit, before_value, after_value, revert_event_id)
           values ('${hA}', '${c.cook}', '${other}', '${c.consume}', 'g', '1000', '400', '${c.consume}')`,
        );
      }),
      /unique|duplicate|transaction that creates/i,
    );
  });

  it("cross-household references are refused in every direction", async () => {
    const itemB = await newItem(b, hB, pB, locB);
    const itemA = await newItem();
    // A cook for household B written by A.
    await bad(
      tx(a, (x) => cook(x, itemB, "1000", "400", { household: hB, profile: pB })),
      /row-level|policy|violates/i,
    );
    // A's cook, B's item.
    await bad(
      tx(a, (x) => cook(x, itemB, "1000", "400", mine())),
      /violates|does not match|row-level/i,
    );
    // A's cook with B as the creator.
    await bad(
      tx(a, (x) => cook(x, itemA, "1000", "400", mine(), { profile: pB })),
      /row-level|policy/i,
    );
    // B cannot read or mark A's cook.
    const { built } = await committed();
    expect(await q(b, `select id from cooking_records where id = '${built.cook}'`)).toHaveLength(0);
    expect(
      await q(b, `select id from cooking_deductions where cooking_record_id = '${built.cook}'`),
    ).toHaveLength(0);
    expect(
      await q(
        b,
        `update cooking_records set undone_at = now(), undone_by = '${pB}' where id = '${built.cook}' returning id`,
      ).catch(() => []),
    ).toHaveLength(0);
    expect(itemA).toBeTruthy();
  });

  it("created_txid cannot be supplied, updated, or read around", async () => {
    const { built } = await committed();
    await bad(
      q(
        a,
        `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint, created_txid)
         values ('${hA}', '${versionId}', 4, '${pA}', '${key()}', '${fp}', '0'::xid8)`,
      ),
      /permission denied/,
    );
    await bad(
      q(
        a,
        `update cooking_records set created_txid = pg_current_xact_id() where id = '${built.cook}'`,
      ),
      /permission denied/,
    );
    // The cook's own column is selectable (grant select), but knowing it does not help: the guard
    // compares against the current transaction id, which a client cannot choose.
    const txid = (
      await q(a, `select created_txid::text v from cooking_records where id = '${built.cook}'`)
    )[0]!.v;
    expect(txid).toMatch(/^\d+$/);
    const current = (await q(a, "select pg_current_xact_id()::text v"))[0]!.v;
    expect(current).not.toBe(txid);
  });

  it("the application columns of a deduction cannot be changed after the fact", async () => {
    const { built } = await committed();
    for (const col of [
      "after_value = '1'",
      "before_value = '5000'",
      "unit = 'ml'",
      "consume_event_id = gen_random_uuid()",
      "pantry_item_id = gen_random_uuid()",
      "cooking_record_id = gen_random_uuid()",
    ]) {
      await bad(
        q(a, `update cooking_deductions set ${col} where id = '${built.deduction}'`),
        /permission denied/,
      );
    }
  });
});

// ---------------------------------------------------------------------------------------
describe("QA integrity: forged and replaced undos", () => {
  const bad = (p: Promise<unknown>, re: RegExp) =>
    expect(p).rejects.toSatisfy((e: unknown) => re.test(cause(e)));

  it("marking undone alone, or restoring the pantry alone, or linking alone, cannot commit", async () => {
    const { item, built } = await committed();
    await bad(
      q(
        a,
        `update cooking_records set undone_at = now(), undone_by = '${pA}' where id = '${built.cook}'`,
      ),
      /does not match/,
    );
    await bad(
      tx(a, async (x) => {
        await run(x, `update pantry_items set quantity_value = '1000' where id = '${item}'`);
        await run(
          x,
          `update cooking_records set undone_at = now(), undone_by = '${pA}' where id = '${built.cook}'`,
        );
      }),
      /does not match/,
    );
    await bad(
      tx(a, (x) => undo(x, built, item, "1000", "400", mine(), { mark: false })),
      /does not match/,
    );
    expect(await stored(item)).toBe("400");
  });

  it("an undo whose revert event is for a different item, reverts a different event, or has a wrong value cannot commit", async () => {
    const { item, built } = await committed();
    const otherItem = await newItem();
    const second = await committed("500", "100");
    await bad(
      tx(a, (x) => undo(x, built, item, "1000", "400", mine(), { eventItem: otherItem })),
      /does not match|violates/i,
    );
    await bad(
      tx(a, (x) => undo(x, built, item, "1000", "400", mine(), { reverts: second.built.consume })),
      /does not match/,
    );
    await bad(
      tx(a, (x) => undo(x, built, item, "1000", "400", mine(), { eventAfter: "999" })),
      /does not match/,
    );
    await bad(
      tx(a, (x) => undo(x, built, item, "1000", "400", mine(), { restore: "999" })),
      /does not match/,
    );
    expect(await stored(item)).toBe("400");
  });

  it("a partial undo of a two item cook cannot commit; completing it can", async () => {
    const i1 = await newItem();
    const i2 = await newItem();
    const built = await tx(a, async (x) => {
      const first = await cook(x, i1, "1000", "700");
      // Second item on the same cook.
      await run(x, `update pantry_items set quantity_value = '600' where id = '${i2}'`);
      const ev = (
        await run(
          x,
          `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload)
           values ('${hA}', '${pA}', '${i2}', 'consume', '{"before":${qty("1000")},"after":${qty("600")}}'::jsonb) returning id`,
        )
      )[0]!.id as string;
      const d2 = (
        await run(
          x,
          `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, unit, before_value, after_value)
           values ('${hA}', '${first.cook}', '${i2}', '${ev}', 'g', '1000', '600') returning id`,
        )
      )[0]!.id as string;
      return { first, ev, d2 };
    });
    await bad(
      tx(a, (x) => undo(x, built.first, i1, "1000", "700")),
      /does not match/,
    );
    expect(await stored(i1)).toBe("700");
    await tx(a, async (x) => {
      await undo(x, built.first, i1, "1000", "700");
      await undo(
        x,
        { ...built.first, consume: built.ev, deduction: built.d2 },
        i2,
        "1000",
        "600",
        mine(),
        { mark: false },
      );
    });
    expect([await stored(i1), await stored(i2)]).toEqual(["1000", "1000"]);
  });

  it("a completed undo cannot be cleared, replaced, re-marked, or relinked", async () => {
    const { item, built } = await committed();
    const rev = await tx(a, (x) => undo(x, built, item, "1000", "400"));
    for (const stmt of [
      `update cooking_records set undone_at = null, undone_by = null where id = '${built.cook}'`,
      `update cooking_records set undone_at = now() + interval '1 day', undone_by = '${pA}' where id = '${built.cook}'`,
      `update cooking_deductions set revert_event_id = null where id = '${built.deduction}'`,
      `update cooking_deductions set revert_event_id = '${built.consume}' where id = '${built.deduction}'`,
    ]) {
      const out = await q(a, `${stmt} returning 1 as ok`).catch(() => "rejected");
      expect(out === "rejected" || (out as unknown[]).length === 0, stmt).toBe(true);
    }
    expect(
      (
        await t.pg.query<{ r: string }>(
          `select revert_event_id r from cooking_deductions where id = '${built.deduction}'`,
        )
      ).rows[0]!.r,
    ).toBe(rev);
    expect(await count("cooking_records", `id = '${built.cook}' and undone_at is not null`)).toBe(
      1,
    );
  });

  it("a revert event cannot serve two deductions, and a second cook cannot be undone with the first cook's correction", async () => {
    const one = await committed("1000", "400");
    const two = await committed("1000", "400");
    const rev = await tx(a, (x) => undo(x, one.built, one.item, "1000", "400"));
    await bad(
      tx(a, async (x) => {
        await run(x, `update pantry_items set quantity_value = '1000' where id = '${two.item}'`);
        await run(
          x,
          `update cooking_deductions set revert_event_id = '${rev}' where id = '${two.built.deduction}'`,
        );
        await run(
          x,
          `update cooking_records set undone_at = now(), undone_by = '${pA}' where id = '${two.built.cook}'`,
        );
      }),
      /unique|duplicate|does not match/i,
    );
    expect(await stored(two.item)).toBe("400");
  });

  it("the undone mark cannot be attributed to another user or made without a user", async () => {
    const { item, built } = await committed();
    await bad(
      tx(a, async (x) => {
        await undo(x, built, item, "1000", "400", mine(), { mark: false });
        await run(
          x,
          `update cooking_records set undone_at = now(), undone_by = '${pB}' where id = '${built.cook}'`,
        );
      }),
      /row-level|policy|violates|foreign/i,
    );
    await bad(
      q(a, `update cooking_records set undone_at = now() where id = '${built.cook}'`),
      /check|violates/i,
    );
  });

  it("an upsert onto an existing cook cannot be used to sneak in a mark", async () => {
    const { built } = await committed();
    const keyVal = (
      await t.pg.query<{ k: string }>(
        `select idempotency_key k from cooking_records where id = '${built.cook}'`,
      )
    ).rows[0]!.k;
    await bad(
      q(
        a,
        `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
         values ('${hA}', '${versionId}', 4, '${pA}', '${keyVal}', '${fp}')
         on conflict (household_id, idempotency_key) do update set undone_at = now(), undone_by = '${pA}'`,
      ),
      /does not match|violates|row-level/i,
    );
    expect(await count("cooking_records", `id = '${built.cook}' and undone_at is null`)).toBe(1);
  });
});

// ---------------------------------------------------------------------------------------
describe("QA integrity: SET CONSTRAINTS and privilege tricks", () => {
  const bad = (p: Promise<unknown>, re: RegExp) =>
    expect(p).rejects.toSatisfy((e: unknown) => re.test(cause(e)));

  it("forcing the check early BEFORE writing cannot create a cook without deductions", async () => {
    const before = await count("cooking_records");
    await bad(
      tx(a, async (x) => {
        await run(x, "set constraints all immediate");
        await run(
          x,
          `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
           values ('${hA}', '${versionId}', 4, '${pA}', '${key()}', '${fp}')`,
        );
      }),
      /at least one deduction/,
    );
    await bad(
      tx(a, async (x) => {
        await run(x, "set constraints cooking_records_integrity immediate");
        await run(
          x,
          `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
           values ('${hA}', '${versionId}', 4, '${pA}', '${key()}', '${fp}')`,
        );
      }),
      /at least one deduction/,
    );
    expect(await count("cooking_records")).toBe(before);
  });

  it("forcing the check early on an inconsistent cook fails at the switch, not later", async () => {
    const item = await newItem();
    await bad(
      tx(a, async (x) => {
        await cook(x, item, "1000", "400", mine(), { skipPantry: true });
        await run(x, "set constraints all immediate");
      }),
      /does not match/,
    );
  });

  it("cannot turn the triggers off: replica role, disable trigger, drop trigger, drop function", async () => {
    await bad(
      q(a, "set local session_replication_role = replica"),
      /permission denied|must be superuser/i,
    );
    await bad(
      q(a, "alter table cooking_records disable trigger all"),
      /must be owner|permission denied/i,
    );
    await bad(
      q(a, "alter table cooking_deductions disable trigger cooking_deductions_guard"),
      /must be owner|permission denied/i,
    );
    await bad(
      q(a, "drop trigger cooking_records_integrity on cooking_records"),
      /must be owner|permission denied/i,
    );
    await bad(
      q(a, "drop function private.cooking_integrity() cascade"),
      /must be owner|permission denied/i,
    );
    await bad(
      q(
        a,
        "create or replace function private.cooking_integrity() returns trigger language plpgsql as $$ begin return null; end $$",
      ),
      /must be owner|permission denied/i,
    );
    await bad(q(a, "truncate cooking_records"), /permission denied/);
    await bad(q(a, "truncate cooking_deductions"), /permission denied/);
  });

  it("the trigger functions cannot be called or executed by authenticated or anon", async () => {
    for (const role of ["authenticated", "anon"] as const) {
      const r = (
        await t.pg.query<{ g: boolean; h: boolean }>(
          `select has_function_privilege('${role}', 'private.cooking_integrity()', 'execute') g,
                  has_function_privilege('${role}', 'private.cooking_deductions_guard()', 'execute') h`,
        )
      ).rows[0]!;
      expect(r, role).toEqual({ g: false, h: false });
    }
    await bad(
      q(a, "select private.cooking_integrity()"),
      /permission denied|trigger functions|does not exist/i,
    );
  });

  it("the existing events and items cannot be deleted by a client, so a cook's events cannot be removed", async () => {
    const { item, built } = await committed();
    await bad(
      q(a, `delete from inventory_events where id = '${built.consume}'`),
      /permission denied/,
    );
    await bad(q(a, `delete from pantry_items where id = '${item}'`), /permission denied/);
    await bad(
      q(a, `update inventory_events set payload = '{}'::jsonb where id = '${built.consume}'`),
      /permission denied/,
    );
    await bad(
      q(a, `update inventory_events set event_type = 'adjust' where id = '${built.consume}'`),
      /permission denied/,
    );
  });

  it("anon has no access to either table, any column, or any operation", async () => {
    const { built } = await committed();
    for (const stmt of [
      "select 1 from cooking_records",
      "select 1 from cooking_deductions",
      `insert into cooking_deductions (household_id) values ('${hA}')`,
      `update cooking_deductions set revert_event_id = null where id = '${built.deduction}'`,
      "delete from cooking_records",
      "truncate cooking_deductions",
    ]) {
      await expect(asRole("anon", null, stmt), stmt).rejects.toThrow();
    }
  });
});

// ---------------------------------------------------------------------------------------
describe("QA integrity: residual risks R1 to R3, pinned to what QA observed", () => {
  // Each test below demonstrates a REAL bypass of the narrowed guarantee, with the SQL used. None
  // crosses a household boundary and each equals something a member can already do to their own
  // pantry directly (Task 004 architecture). They are pinned so any change is noticed.

  it("R1: forging an UNDO by forcing the check early, then putting the pantry back", async () => {
    const { item, built } = await committed();
    await tx(a, async (x) => {
      await undo(x, built, item, "1000", "400");
      await run(x, "set constraints all immediate"); // the check passes here: pantry restored
      await run(x, `update pantry_items set quantity_value = '400' where id = '${item}'`); // unchecked
    });
    expect(await count("cooking_records", `id = '${built.cook}' and undone_at is not null`)).toBe(
      1,
    );
    expect(await stored(item)).toBe("400"); // marked undone, pantry NOT restored
  });

  it("R1: forging a cook with a pantry that does not match, same technique", async () => {
    const item = await newItem();
    await tx(a, async (x) => {
      await cook(x, item, "1000", "400");
      await run(x, "set constraints all immediate");
      await run(x, `update pantry_items set quantity_value = '1000' where id = '${item}'`);
    });
    expect(await stored(item)).toBe("1000");
  });

  it("R2: the pantry can be edited after commit, and a raw undo ignores the latest-event rule", async () => {
    const { item, built } = await committed();
    await q(a, `update pantry_items set quantity_value = '777' where id = '${item}'`);
    // A later ordinary edit does not stop a raw-SQL undo that restores the pantry itself.
    await tx(a, (x) => undo(x, built, item, "1000", "400"));
    expect(await stored(item)).toBe("1000");
  });

  it("R3: two cooks claim the same transition with fabricated events", async () => {
    const item = await newItem();
    await tx(a, async (x) => {
      await cook(x, item, "1000", "400");
      // Second cook: same before and after, its own fabricated event, pantry already at 400.
      await cook(x, item, "1000", "400", mine(), { skipPantry: true });
    });
    expect(await count("cooking_deductions", `pantry_item_id = '${item}'`)).toBe(2);
    expect(await stored(item)).toBe("400");
  });

  it("R3: a cook can claim an earlier, ordinary consume event written long before", async () => {
    const item = await newItem();
    const old = (
      await q(
        a,
        `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload, occurred_at)
         values ('${hA}', '${pA}', '${item}', 'consume', '{"before":${qty("1000")},"after":${qty("400")}}'::jsonb, now() - interval '30 days') returning id`,
      )
    )[0]!.id as string;
    await q(a, `update pantry_items set quantity_value = '400' where id = '${item}'`);
    await tx(a, async (x) => {
      const id = (
        await run(
          x,
          `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
           values ('${hA}', '${versionId}', 4, '${pA}', '${key()}', '${fp}') returning id`,
        )
      )[0]!.id as string;
      await run(
        x,
        `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, unit, before_value, after_value)
         values ('${hA}', '${id}', '${item}', '${old}', 'g', '1000', '400')`,
      );
    });
    expect(await count("cooking_deductions", `consume_event_id = '${old}'`)).toBe(1);
  });

  it("R3: the claimed 'before' is not checked against the item's real history", async () => {
    const item = await newItem(a, hA, pA, locA, "500"); // really held 500
    await tx(a, (x) => cook(x, item, "9000", "400")); // claims it held 9000
    expect(await stored(item)).toBe("400");
  });

  it("R3: extra payload fields, JSON numbers, huge values, and a mismatching event column commit unchecked", async () => {
    const item = await newItem(a, hA, pA, locA, "1000");
    await tx(a, (x) =>
      cook(x, item, "1000", "400", mine(), { extraPayload: `,"note":{"x":[1,2,3]},"junk":true` }),
    );
    const huge = await newItem(a, hA, pA, locA, "1" + "0".repeat(60));
    await tx(a, (x) => cook(x, huge, "1" + "0".repeat(60), "1" + "0".repeat(59)));
    expect(await stored(huge)).toBe("1" + "0".repeat(59));
  });

  it("R3: cooked_at, the idempotency key, and the fingerprint are caller-chosen, so a record can carry a false time", async () => {
    const item = await newItem();
    const built = await tx(a, (x) => cook(x, item, "1000", "400"));
    // The time is set by the client and nothing ties it to the events; QA pins it as cosmetic.
    const it2 = await newItem();
    const out = await tx(a, async (x) => {
      const c = await run(
        x,
        `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint, cooked_at)
         values ('${hA}', '${versionId}', 4, '${pA}', '${key()}', '${fp}', '1999-01-01T00:00:00Z') returning id`,
      );
      const cookId = c[0]!.id as string;
      await run(x, `update pantry_items set quantity_value = '10' where id = '${it2}'`);
      const ev = await run(
        x,
        `insert into inventory_events (household_id, actor_user_id, pantry_item_id, event_type, payload)
         values ('${hA}', '${pA}', '${it2}', 'consume', '{"before":${qty("1000")},"after":${qty("10")}}'::jsonb) returning id`,
      );
      await run(
        x,
        `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, unit, before_value, after_value)
         values ('${hA}', '${cookId}', '${it2}', '${ev[0]!.id}', 'g', '1000', '10')`,
      );
      return cookId;
    });
    expect(built.cook).toBeTruthy();
    expect(await count("cooking_records", `id = '${out}' and cooked_at < '2000-01-01'`)).toBe(1);
  });
});
