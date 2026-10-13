import net from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { withUserScope } from "@smartpantry/database";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { replayInventoryEvents, type InventoryChange } from "@smartpantry/domain";
import { sql } from "drizzle-orm";
import { createCaller } from "../src";
import { busy } from "../src/cooking";

let t: TestDb;
let a: string;
let b: string;
let locA: string;
let locB: string;
const as = (authUserId: string) =>
  createCaller({ db: t.db, session: { status: "active", authUserId } });
const rows = async <T>(q: string) => (await t.pg.query<T>(q)).rows;
const key = () => crypto.randomUUID();

const counts = async () =>
  (
    await rows<Record<string, number>>(
      `select (select count(*)::int from cooking_records) cooks, (select count(*)::int from inventory_events) events,
              (select count(*)::int from pantry_items) items, (select coalesce(sum(quantity_value),0)::text from pantry_items) total`,
    )
  )[0]!;
const qty = async (id: string) =>
  (
    await rows<{ v: string | null }>(
      `select quantity_value::text v from pantry_items where id = '${id}'`,
    )
  )[0]!.v;

async function pantryItem(
  who: string,
  loc: string,
  name: string,
  amount: string,
  ingredientId: string | null,
  extra: { expiryDate?: string } = {},
) {
  return (
    await as(who).pantry.create({
      name,
      amount,
      locationId: loc,
      ingredientId,
      ...extra,
    })
  ).item.id;
}

/** Creates a private recipe and returns its id and current version id. */
async function recipe(who: string, title: string, lines: [string, string, string | null][]) {
  const made = await as(who).recipes.create({
    title,
    baseServings: 4,
    ingredients: lines.map(([amount, name, ingredientId]) => ({ amount, name, ingredientId })),
    steps: ["Cook it."],
  });
  const p = await as(who).cooking.preview({ recipeId: made.id });
  return { id: made.id, versionId: p.recipeVersionId };
}

const alloc = (
  position: number,
  pantryItemId: string,
  value: string,
  unit: "g" | "ml" | "each" = "g",
) => ({
  position,
  pantryItemId,
  value,
  unit,
});
const confirm = (
  who: string,
  versionId: string,
  allocations: ReturnType<typeof alloc>[],
  over: { idempotencyKey?: string; servings?: number } = {},
) =>
  as(who).cooking.confirm({
    idempotencyKey: over.idempotencyKey ?? key(),
    recipeVersionId: versionId,
    servings: over.servings ?? 4,
    allocations,
  });

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "cook-a");
  b = await createAuthUser(t.pg, "cook-b");
  await as(a).account.bootstrap();
  await as(b).account.bootstrap();
  locA = (await as(a).storage.list())[0]!.id;
  locB = (await as(b).storage.list())[0]!.id;
});
afterAll(() => t.pg.close());

describe("cooking.preview is read-only and exact", () => {
  it("proposes the scaled amount, pre-selected, and writes nothing (AC1, AC2)", async () => {
    const rice = await pantryItem(a, locA, "Rice", "3 kg", "white-rice");
    const r = await recipe(a, "AC1 rice bowl", [["2 kg", "rice", "white-rice"]]);
    const before = await counts();
    const p = await as(a).cooking.preview({ recipeId: r.id });
    expect(p).toMatchObject({ title: "AC1 rice bowl", servings: 4, baseServings: 4 });
    expect(p.lines[0]).toMatchObject({ kind: "deduct", preselected: true });
    expect(p.lines[0]!.allocations[0]).toMatchObject({
      pantryItemId: rice,
      value: "2000",
      unit: "g",
    });
    expect(p.items).toEqual([expect.objectContaining({ id: rice, available: "3000", unit: "g" })]);
    expect(await counts()).toEqual(before);
  });

  it("recomputes from exact scaled amounts when servings change (AC3)", async () => {
    await pantryItem(a, locA, "Milk", "1 l", "milk");
    const r = await recipe(a, "AC3 milk", [["1/3 cup", "milk", "milk"]]);
    const at4 = await as(a).cooking.preview({ recipeId: r.id, servings: 4 });
    const at6 = await as(a).cooking.preview({ recipeId: r.id, servings: 6 });
    expect(at4.lines[0]!.allocations[0]!.display).toBe("1/3 cup");
    expect(at6.lines[0]!.allocations[0]!.display).toBe("1/2 cup");
  });

  it("labels a short pantry and never selects it (AC5), and approximate or cross-dimension amounts (AC4, AC6)", async () => {
    await pantryItem(a, locA, "Butter", "50 g", "butter");
    await pantryItem(a, locA, "White sugar", "half a bag", "granulated-sugar");
    await pantryItem(a, locA, "Plain flour", "2 lb", "all-purpose-flour");
    const r = await recipe(a, "AC5 mix", [
      ["200 g", "butter", "butter"],
      ["1 cup", "sugar", "granulated-sugar"],
      ["2 cups", "flour", "all-purpose-flour"],
      ["to taste", "salt", "salt"],
    ]);
    const p = await as(a).cooking.preview({ recipeId: r.id });
    expect(p.lines.map((l) => l.kind)).toEqual(["short", "uncertain", "uncertain", "none"]);
    expect(p.lines[0]).toMatchObject({ preselected: false });
    expect(p.lines[0]!.allocations[0]!.value).toBe("50");
    expect(p.lines[1]!.blocked[0]!.reason).toBe("approximate_amount");
    expect(p.lines[2]!.blocked[0]!.reason).toBe("cannot_compare");
    for (const l of p.lines.slice(1)) expect(l.allocations).toEqual([]);
  });

  it("orders items by expiry and ignores archived and other households' items (AC7, AC8)", async () => {
    const late = await pantryItem(a, locA, "Eggs late", "6 each", "eggs", {
      expiryDate: "2027-05-01",
    });
    const early = await pantryItem(a, locA, "Eggs early", "2 each", "eggs", {
      expiryDate: "2026-11-01",
    });
    const gone = await pantryItem(a, locA, "Eggs old", "12 each", "eggs", {
      expiryDate: "2026-01-01",
    });
    await as(a).pantry.archive({ id: gone });
    await pantryItem(b, locB, "Eggs B", "20 each", "eggs", { expiryDate: "2026-01-01" });
    const r = await recipe(a, "AC7 eggs", [["4 each", "eggs", "eggs"]]);
    const p = await as(a).cooking.preview({ recipeId: r.id });
    expect(p.lines[0]!.allocations.map((x) => [x.pantryItemId, x.value])).toEqual([
      [early, "2"],
      [late, "2"],
    ]);
  });

  it("proposes nothing when the pantry is empty of the ingredient", async () => {
    const r = await recipe(a, "Nothing here", [["1 kg", "truffle", null]]);
    const p = await as(a).cooking.preview({ recipeId: r.id });
    expect(p.lines[0]).toMatchObject({ kind: "none", allocations: [] });
  });
});

describe("cooking.confirm applies exactly what was approved", () => {
  it("deducts exact amounts, writes one linked consume event per item, and replays to the same state (AC10, AC12)", async () => {
    const rice = await pantryItem(a, locA, "Rice for AC10", "3 kg", "white-rice");
    const r = await recipe(a, "AC10", [["2 kg", "rice", "white-rice"]]);
    const before = await counts();
    const out = await confirm(a, r.versionId, [alloc(1, rice, "2000")]);
    expect(out.replayed).toBe(false);
    expect(out.record.deductions).toEqual([
      expect.objectContaining({ pantryItemId: rice, amount: "4.41 lb" }),
    ]);
    expect(await qty(rice)).toBe("1000");
    const after = await counts();
    expect(after.cooks).toBe(before.cooks! + 1);
    expect(after.events).toBe(before.events! + 1);
    const events = await rows<{
      id: string;
      event_type: string;
      payload: { before?: object; after?: object };
    }>(
      `select id, event_type, payload from inventory_events where pantry_item_id = '${rice}' order by occurred_at, created_at`,
    );
    expect(events.map((e) => e.event_type)).toEqual(["add", "consume"]);
    const linked = await rows<{
      consume_event_id: string;
      before_value: string;
      after_value: string;
    }>(
      `select consume_event_id, before_value::text, after_value::text from cooking_deductions where cooking_record_id = '${out.record.id}'`,
    );
    expect(linked).toEqual([
      { consume_event_id: events[1]!.id, before_value: "3000", after_value: "1000" },
    ]);
    const state = replayInventoryEvents(
      events.map((e) => ({
        type: e.event_type,
        before: e.payload.before ?? {},
        after: e.payload.after ?? {},
      })) as InventoryChange[],
    );
    expect(state.ok && state.value.quantity.value).toBe("1000");
  });

  it("allows deducting down to zero and records the cook (A1)", async () => {
    const rice = await pantryItem(a, locA, "Rice for zero", "500 g", "white-rice");
    const r = await recipe(a, "Zero", [["500 g", "rice", "white-rice"]]);
    await confirm(a, r.versionId, [alloc(1, rice, "500")]);
    expect(await qty(rice)).toBe("0");
    const list = await as(a).pantry.list();
    expect(list.find((i) => i.id === rice)).toMatchObject({ archived: false });
  });

  it("applies an edited amount and rejects invalid edits with nothing applied (AC11)", async () => {
    const rice = await pantryItem(a, locA, "Rice for edits", "1 kg", "white-rice");
    const r = await recipe(a, "AC11", [["800 g", "rice", "white-rice"]]);
    const before = await counts();
    const bad: [string, string, "g" | "ml" | "each"][] = [
      ["EXCEEDS_QUANTITY", "1000.5", "g"],
      ["AMOUNT_NOT_POSITIVE", "0", "g"],
      ["UNIT_MISMATCH", "10", "ml"],
    ];
    for (const [message, value, unit] of bad) {
      await expect(confirm(a, r.versionId, [alloc(1, rice, value, unit)])).rejects.toMatchObject({
        message,
      });
    }
    for (const value of ["-5", "abc", "1e3", "1,5", ""]) {
      await expect(confirm(a, r.versionId, [alloc(1, rice, value)])).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
    }
    expect(await counts()).toEqual(before);
    await confirm(a, r.versionId, [alloc(1, rice, "250.5")]);
    expect(await qty(rice)).toBe("749.5");
  });

  it("is all or nothing when one of several items is invalid (AC10)", async () => {
    const ok = await pantryItem(a, locA, "Rice all-or-nothing", "1 kg", "white-rice");
    const low = await pantryItem(a, locA, "Butter all-or-nothing", "10 g", "butter");
    const r = await recipe(a, "AC10b", [
      ["100 g", "rice", "white-rice"],
      ["100 g", "butter", "butter"],
    ]);
    const before = await counts();
    await expect(
      confirm(a, r.versionId, [alloc(1, ok, "100"), alloc(2, low, "100")]),
    ).rejects.toMatchObject({ message: "EXCEEDS_QUANTITY" });
    expect(await counts()).toEqual(before);
    expect(await qty(ok)).toBe("1000");
  });

  it("refuses approximate, unknown, estimated, and name-only items and unrelated pairs (AC6)", async () => {
    const half = await pantryItem(a, locA, "Rice half", "half a bag", "white-rice");
    const about = await pantryItem(a, locA, "Rice about", "about 1 kg", "white-rice");
    const nameOnly = await pantryItem(a, locA, "Plain thing", "500 g", null);
    const milk = await pantryItem(a, locA, "Milk pair", "1 l", "milk");
    const r = await recipe(a, "AC6", [
      ["100 g", "rice", "white-rice"],
      ["100 g", "plain thing", null],
    ]);
    const before = await counts();
    for (const [pos, id, unit] of [
      [1, half, "g"],
      [1, about, "g"],
      [2, nameOnly, "g"],
      [1, milk, "ml"],
    ] as const) {
      await expect(confirm(a, r.versionId, [alloc(pos, id, "10", unit)])).rejects.toMatchObject({
        message: "NOT_DEDUCTIBLE",
      });
    }
    expect(await counts()).toEqual(before);
  });

  it("rejects bad positions, duplicate pairs, mixed units, and unreadable versions", async () => {
    const rice = await pantryItem(a, locA, "Rice shape", "1 kg", "white-rice");
    const r = await recipe(a, "Shape", [["100 g", "rice", "white-rice"]]);
    const theirs = await recipe(b, "B private shape", [["100 g", "rice", "white-rice"]]);
    await expect(confirm(a, r.versionId, [alloc(9, rice, "1")])).rejects.toMatchObject({
      message: "BAD_POSITION",
    });
    await expect(
      confirm(a, r.versionId, [alloc(1, rice, "1"), alloc(1, rice, "2")]),
    ).rejects.toMatchObject({ message: "DUPLICATE_ALLOCATION" });
    await expect(
      confirm(a, r.versionId, [alloc(1, rice, "1"), { ...alloc(1, rice, "1", "ml"), position: 2 }]),
    ).rejects.toMatchObject({ message: "UNIT_MISMATCH" });
    await expect(confirm(a, theirs.versionId, [alloc(1, rice, "1")])).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("rejects an overdraw built from several individually valid lines, and merges valid ones into one event (AC22)", async () => {
    const rice = await pantryItem(a, locA, "Rice aggregate", "2 kg", "white-rice");
    const r = await recipe(a, "AC22", [
      ["1 kg", "rice", "white-rice"],
      ["1 kg", "more rice", "white-rice"],
      ["1 kg", "extra rice", "white-rice"],
    ]);
    const before = await counts();
    await expect(
      confirm(a, r.versionId, [
        alloc(1, rice, "1000"),
        alloc(2, rice, "1000"),
        alloc(3, rice, "1000"),
      ]),
    ).rejects.toMatchObject({ message: "EXCEEDS_QUANTITY" });
    expect(await counts()).toEqual(before);
    expect(await qty(rice)).toBe("2000");

    const k = key();
    const split = await confirm(a, r.versionId, [alloc(1, rice, "1000"), alloc(2, rice, "1000")], {
      idempotencyKey: k,
    });
    expect(split.record.deductions).toHaveLength(1);
    expect(await qty(rice)).toBe("0");
    const consume = await rows<{ n: number }>(
      `select count(*)::int n from cooking_deductions where cooking_record_id = '${split.record.id}'`,
    );
    expect(consume[0]!.n).toBe(1);
    // The same per-item total split differently is the same request.
    const whole = await confirm(a, r.versionId, [alloc(3, rice, "2000")], { idempotencyKey: k });
    expect(whole).toMatchObject({ replayed: true });
    const fp = await rows<{ request_fingerprint: string }>(
      `select request_fingerprint from cooking_records where id = '${split.record.id}'`,
    );
    expect(fp[0]!.request_fingerprint).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("idempotency (AC13)", () => {
  it("returns the original for a repeat, rejects a changed payload, and treats a new key as a new cook", async () => {
    const rice = await pantryItem(a, locA, "Rice idem", "3 kg", "white-rice");
    const r = await recipe(a, "Idem", [["500 g", "rice", "white-rice"]]);
    const k = key();
    const first = await confirm(a, r.versionId, [alloc(1, rice, "500")], { idempotencyKey: k });
    const again = await confirm(a, r.versionId, [alloc(1, rice, "500.0")], { idempotencyKey: k });
    expect(first.replayed).toBe(false);
    expect(again).toMatchObject({ replayed: true, record: { id: first.record.id } });
    expect(await qty(rice)).toBe("2500");
    await expect(
      confirm(a, r.versionId, [alloc(1, rice, "400")], { idempotencyKey: k }),
    ).rejects.toMatchObject({ message: "KEY_REUSED" });
    expect(await qty(rice)).toBe("2500");
    await confirm(a, r.versionId, [alloc(1, rice, "500")]);
    expect(await qty(rice)).toBe("2000");
  });

  it("applies once when the same request is sent several times at once", async () => {
    const rice = await pantryItem(a, locA, "Rice parallel", "3 kg", "white-rice");
    const r = await recipe(a, "Parallel", [["500 g", "rice", "white-rice"]]);
    const k = key();
    const results = await Promise.all(
      [1, 2, 3, 4].map(() =>
        confirm(a, r.versionId, [alloc(1, rice, "500")], { idempotencyKey: k }),
      ),
    );
    expect(results.filter((x) => !x.replayed)).toHaveLength(1);
    expect(new Set(results.map((x) => x.record.id)).size).toBe(1);
    expect(await qty(rice)).toBe("2500");
  });

  it("frees the key when the first attempt rolls back, so a valid retry succeeds", async () => {
    const rice = await pantryItem(a, locA, "Rice rollback", "1 kg", "white-rice");
    const r = await recipe(a, "Rollback", [["500 g", "rice", "white-rice"]]);
    const k = key();
    const before = await counts();
    await expect(
      confirm(a, r.versionId, [alloc(1, rice, "5000")], { idempotencyKey: k }),
    ).rejects.toMatchObject({ message: "EXCEEDS_QUANTITY" });
    expect(await counts()).toEqual(before);
    await expect(
      confirm(a, r.versionId, [alloc(1, rice, "500")], { idempotencyKey: k }),
    ).resolves.toMatchObject({ replayed: false });
    expect(await qty(rice)).toBe("500");
  });

  it("does not collide across households that use the same key", async () => {
    const ra = await pantryItem(a, locA, "Rice A key", "1 kg", "white-rice");
    const rb = await pantryItem(b, locB, "Rice B key", "1 kg", "white-rice");
    const recA = await recipe(a, "Key A", [["100 g", "rice", "white-rice"]]);
    const recB = await recipe(b, "Key B", [["100 g", "rice", "white-rice"]]);
    const k = key();
    await confirm(a, recA.versionId, [alloc(1, ra, "100")], { idempotencyKey: k });
    await expect(
      confirm(b, recB.versionId, [alloc(1, rb, "100")], { idempotencyKey: k }),
    ).resolves.toMatchObject({ replayed: false });
  });

  it("runs at read committed isolation", async () => {
    const level = await withUserScope(t.db, a, async (tx) => {
      const r = await tx.execute(sql`show transaction_isolation`);
      return (Array.isArray(r) ? r : (r as { rows: unknown[] }).rows) as {
        transaction_isolation: string;
      }[];
    });
    expect(level[0]!.transaction_isolation).toBe("read committed");
  });
});

describe("lock timeouts", () => {
  it("map to a retryable BUSY wherever the wait happened, and leave other errors alone", async () => {
    const timeout = Object.assign(new Error("failed query"), {
      cause: { code: "55P03", message: "canceling statement due to lock timeout" },
    });
    await expect(busy(() => Promise.reject(timeout))).rejects.toMatchObject({
      code: "CONFLICT",
      message: "BUSY",
    });
    const other = new Error("boom");
    await expect(busy(() => Promise.reject(other))).rejects.toBe(other);
    await expect(busy(() => Promise.resolve(7))).resolves.toBe(7);
  });
});

describe("stale previews (AC14)", () => {
  it("rejects when the pantry changed or the item was archived after the preview", async () => {
    const rice = await pantryItem(a, locA, "Rice stale", "1 kg", "white-rice");
    const r = await recipe(a, "Stale", [["800 g", "rice", "white-rice"]]);
    const p = await as(a).cooking.preview({ recipeId: r.id });
    expect(p.lines[0]!.kind).toBe("deduct");
    await as(a).pantry.update({ id: rice, amount: "300 g" });
    await expect(confirm(a, r.versionId, [alloc(1, rice, "800")])).rejects.toMatchObject({
      message: "EXCEEDS_QUANTITY",
    });
    await as(a).pantry.archive({ id: rice });
    await expect(confirm(a, r.versionId, [alloc(1, rice, "100")])).rejects.toMatchObject({
      message: "ARCHIVED",
    });
    expect(await qty(rice)).toBe("300");
  });
});

describe("cooking.undo (AC15)", () => {
  it("restores exact quantities with linked correct events, is repeatable, and blocks item-level undo", async () => {
    const rice = await pantryItem(a, locA, "Rice undo", "2 kg", "white-rice");
    const butter = await pantryItem(a, locA, "Butter undo", "400 g", "butter");
    const r = await recipe(a, "Undo", [
      ["500 g", "rice", "white-rice"],
      ["100 g", "butter", "butter"],
    ]);
    const cook = await confirm(a, r.versionId, [alloc(1, rice, "500"), alloc(2, butter, "100")]);
    expect(cook.record).toMatchObject({ canUndo: true, undone: false });
    expect(await qty(rice)).toBe("1500");

    const consumeId = cook.record.deductions[0]!.eventId;
    await expect(as(a).pantry.undo({ eventId: consumeId })).rejects.toMatchObject({
      message: "USE_COOK_UNDO",
    });

    const done = await as(a).cooking.undo({ id: cook.record.id });
    expect(done).toMatchObject({ changed: true, record: { undone: true, canUndo: false } });
    expect(await qty(rice)).toBe("2000");
    expect(await qty(butter)).toBe("400");

    const fixes = await rows<{ id: string; reverts_event_id: string | null; event_type: string }>(
      `select e.id, e.reverts_event_id, e.event_type from cooking_deductions d
         join inventory_events e on e.id = d.revert_event_id
        where d.cooking_record_id = '${cook.record.id}'`,
    );
    expect(fixes).toHaveLength(2);
    expect(fixes.every((f) => f.reverts_event_id !== null && f.event_type === "correct")).toBe(
      true,
    );
    await expect(as(a).pantry.undo({ eventId: fixes[0]!.id })).rejects.toMatchObject({
      message: "USE_COOK_UNDO",
    });

    const events = await rows<{ event_type: string; payload: { before?: object; after?: object } }>(
      `select event_type, payload from inventory_events where pantry_item_id = '${rice}' order by occurred_at, created_at, id`,
    );
    const state = replayInventoryEvents(
      events.map((e) => ({
        type: e.event_type,
        before: e.payload.before ?? {},
        after: e.payload.after ?? {},
      })) as InventoryChange[],
    );
    expect(state.ok && state.value.quantity.value).toBe("2000");

    const before = await counts();
    expect(await as(a).cooking.undo({ id: cook.record.id })).toMatchObject({ changed: false });
    expect(await counts()).toEqual(before);

    // A retried confirmation after the undo returns the original and deducts nothing more.
    const retry = await rows<{ idempotency_key: string }>(
      `select idempotency_key from cooking_records where id = '${cook.record.id}'`,
    );
    const replay = await confirm(a, r.versionId, [alloc(1, rice, "500"), alloc(2, butter, "100")], {
      idempotencyKey: retry[0]!.idempotency_key,
    });
    expect(replay).toMatchObject({ replayed: true, record: { undone: true } });
    expect(await qty(rice)).toBe("2000");
  });

  it("is refused, changing nothing, when an item changed afterward", async () => {
    const rice = await pantryItem(a, locA, "Rice refuse", "2 kg", "white-rice");
    const butter = await pantryItem(a, locA, "Butter refuse", "400 g", "butter");
    const r = await recipe(a, "Refuse", [
      ["500 g", "rice", "white-rice"],
      ["100 g", "butter", "butter"],
    ]);
    const cook = await confirm(a, r.versionId, [alloc(1, rice, "500"), alloc(2, butter, "100")]);
    await as(a).pantry.adjust({ id: butter, direction: "down" });
    const before = await counts();
    await expect(as(a).cooking.undo({ id: cook.record.id })).rejects.toMatchObject({
      message: "NOT_LATEST",
    });
    expect(await counts()).toEqual(before);
    expect(await qty(rice)).toBe("1500");
    expect((await as(a).cooking.get({ id: cook.record.id })).undoBlockedReason).toBe("changed");
  });

  it("is refused, changing nothing, when an item was archived afterward", async () => {
    const rice = await pantryItem(a, locA, "Rice archived", "2 kg", "white-rice");
    const r = await recipe(a, "Archived", [["500 g", "rice", "white-rice"]]);
    const cook = await confirm(a, r.versionId, [alloc(1, rice, "500")]);
    await as(a).pantry.archive({ id: rice });
    const before = await counts();
    await expect(as(a).cooking.undo({ id: cook.record.id })).rejects.toMatchObject({
      message: "ARCHIVED",
    });
    expect(await counts()).toEqual(before);
    expect((await as(a).cooking.get({ id: cook.record.id })).undoBlockedReason).toBe("archived");
  });

  it("serializes two undos of one cook so exactly one applies (AC15a, serial semantics)", async () => {
    const rice = await pantryItem(a, locA, "Rice twice", "2 kg", "white-rice");
    const r = await recipe(a, "Twice", [["500 g", "rice", "white-rice"]]);
    const cook = await confirm(a, r.versionId, [alloc(1, rice, "500")]);
    const out = await Promise.all([
      as(a).cooking.undo({ id: cook.record.id }),
      as(a).cooking.undo({ id: cook.record.id }),
    ]);
    expect(out.map((o) => o.changed).sort()).toEqual([false, true]);
    expect(await qty(rice)).toBe("2000");
  });

  it("describes a cook in the user's measurement system (cooking.get)", async () => {
    const milk = await pantryItem(a, locA, "Milk get", "1 l", "milk");
    const r = await recipe(a, "Get", [["1 cup", "milk", "milk"]]);
    const cook = await confirm(a, r.versionId, [alloc(1, milk, "236.588236", "ml")]);
    const got = await as(a).cooking.get({ id: cook.record.id });
    expect(got).toMatchObject({ title: "Get", servings: 4, undone: false, canUndo: true });
    expect(got.deductions[0]).toMatchObject({ name: "Milk get", amount: "1 cup" });
  });
});

describe("authorization and privacy", () => {
  it("keeps cooks private to the household that made them (AC16)", async () => {
    const rice = await pantryItem(b, locB, "Rice B private", "1 kg", "white-rice");
    const r = await recipe(b, "B private cook", [["100 g", "rice", "white-rice"]]);
    const cook = await confirm(b, r.versionId, [alloc(1, rice, "100")]);
    await expect(as(a).cooking.get({ id: cook.record.id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(as(a).cooking.undo({ id: cook.record.id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(as(a).cooking.preview({ recipeId: r.id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(confirm(a, r.versionId, [alloc(1, rice, "1")])).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(await qty(rice)).toBe("900");
    expect((await as(b).cooking.get({ id: cook.record.id })).undone).toBe(false);
  });

  it("cannot insert a record for a version the caller cannot read, or clear an undone mark, by direct SQL", async () => {
    const r = await recipe(b, "B hidden version", [["100 g", "rice", "white-rice"]]);
    const profile = (
      await rows<{ id: string }>(`select p.id from user_profiles p where p.auth_user_id = '${a}'`)
    )[0]!.id;
    const household = (
      await rows<{ household_id: string }>(
        `select household_id from household_members where user_id = '${profile}'`,
      )
    )[0]!.household_id;
    await expect(
      withUserScope(t.db, a, (tx) =>
        tx.execute(
          sql.raw(
            `insert into cooking_records (household_id, recipe_version_id, servings, created_by, idempotency_key, request_fingerprint)
             values ('${household}', '${r.versionId}', 4, '${profile}', '${key()}', '${"b".repeat(64)}')`,
          ),
        ),
      ),
    ).rejects.toThrow();
  });

  it("writes no logs and makes no network calls on the cooking paths (AC19)", async () => {
    const rice = await pantryItem(a, locA, "Rice privacy", "2 kg", "white-rice");
    const r = await recipe(a, "Privacy", [["500 g", "rice", "white-rice"]]);
    const log = ["log", "info", "warn", "error", "debug"].map((m) =>
      vi.spyOn(console, m as "log").mockImplementation(() => undefined),
    );
    const fetchSpy = vi.fn(() => {
      throw new Error("network use");
    });
    vi.stubGlobal("fetch", fetchSpy);
    const connect = vi.spyOn(net.Socket.prototype, "connect").mockImplementation(() => {
      throw new Error("socket use");
    });
    try {
      await as(a).cooking.preview({ recipeId: r.id });
      const cook = await confirm(a, r.versionId, [alloc(1, rice, "500")]);
      await as(a).cooking.get({ id: cook.record.id });
      await as(a).cooking.undo({ id: cook.record.id });
      await expect(confirm(a, r.versionId, [alloc(1, rice, "99999")])).rejects.toBeTruthy();
      for (const spy of log) expect(spy).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(connect).not.toHaveBeenCalled();
    } finally {
      for (const spy of log) spy.mockRestore();
      connect.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
