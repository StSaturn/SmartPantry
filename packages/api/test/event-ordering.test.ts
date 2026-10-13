// Regression for hosted finding HV-1 (Task 008 Hosted Verification): pantry events used the
// database default timestamp (the START of the transaction, taken before a request waits for the
// item lock), while cook and undo events used the application clock after their locks. An edit
// that queued behind an undo was therefore stored with an EARLIER timestamp than the undo it
// followed, and folding the event trail gave the wrong quantity.
//
// PGlite has one connection, so a real lock queue cannot be reproduced here. These tests reproduce
// its only relevant effect deterministically: a request whose transaction BEGAN at one instant
// acquires its item lock at a later instant. The clock is faked (Date only) and `queued()` advances
// it by a fixed amount right after the transaction begins, standing in for the wait. The rule under
// test: every event is stamped with the application clock taken after the item lock, the same
// instant as the row's updated_at, so an edit that queued behind another change sorts after it.
// No sleeps and no timing dependence. Against the old code (database default timestamp = transaction
// start) the queued edits below are stamped before the change they followed, and the ordering and
// trail-replay assertions fail.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { replayInventoryEvents, type InventoryChange } from "@smartpantry/domain";
import { createCaller } from "../src";

let t: TestDb;
let user: string;
let loc: string;
const as = () => createCaller({ db: t.db, session: { status: "active", authUserId: user } });
const rows = async <T>(q: string) => (await t.pg.query<T>(q)).rows;
const key = () => crypto.randomUUID();
const START = Date.UTC(2030, 0, 1, 12, 0, 0);
let tick = 0;
/**
 * A caller whose next transaction begins `startOffsetMs` from now and then "waits" `waitMs` for the
 * item lock: the clock jumps forward right after the transaction's first statement.
 */
function queued(startOffsetMs: number, waitMs: number) {
  vi.setSystemTime(new Date(Date.now() + startOffsetMs));
  const real = t.db as unknown as {
    transaction: (cb: (tx: object) => Promise<unknown>) => Promise<unknown>;
  };
  const db = new Proxy(real, {
    get(target, prop) {
      if (prop !== "transaction") return Reflect.get(target, prop);
      return (cb: (tx: object) => Promise<unknown>) =>
        target.transaction(async (tx) => {
          let waited = false;
          return cb(
            new Proxy(tx, {
              get(o, p) {
                const v = Reflect.get(o, p) as unknown;
                if (p !== "execute") return typeof v === "function" ? v.bind(o) : v;
                return async (...args: unknown[]) => {
                  const r = await (v as (...a: unknown[]) => Promise<unknown>).apply(o, args);
                  if (!waited) {
                    waited = true;
                    vi.setSystemTime(new Date(Date.now() + waitMs));
                  }
                  return r;
                };
              },
            }),
          );
        });
    },
  });
  return createCaller({ db: db as never, session: { status: "active", authUserId: user } });
}
/** Moves the application clock to a strictly later instant than any previous call. */
const at = (offsetMs: number) => vi.setSystemTime(new Date(START + (tick += 1000) + offsetMs));

beforeAll(async () => {
  t = await createTestDb();
  user = await createAuthUser(t.pg, "ordering");
  await as().account.bootstrap();
  loc = (await as().storage.list())[0]!.id;
});
afterAll(() => t.pg.close());
afterEach(() => vi.useRealTimers());

interface Ev {
  id: string;
  event_type: string;
  occurred_at: string;
  created_at: string;
  payload: { before?: object; after?: object };
}
const trail = (item: string) =>
  rows<Ev>(
    `select id, event_type, occurred_at::text, created_at::text, payload from inventory_events
      where pantry_item_id = '${item}' order by occurred_at, created_at, id`,
  );
const stored = async (item: string) =>
  (
    await rows<{ v: string }>(
      `select quantity_value::text v from pantry_items where id = '${item}'`,
    )
  )[0]!.v;
/** Folds the whole trail the way a reconciliation would. */
async function replayed(item: string) {
  const events = await trail(item);
  const state = replayInventoryEvents(
    events.map((e) => ({
      type: e.event_type,
      before: e.payload.before ?? {},
      after: e.payload.after ?? {},
    })) as InventoryChange[],
  );
  expect(state.ok).toBe(true);
  return state.ok ? state.value.quantity.value : null;
}
const types = async (item: string) => (await trail(item)).map((e) => e.event_type);

async function cookable(name: string, amount = "3 kg") {
  vi.useFakeTimers({ toFake: ["Date"] });
  at(0);
  const item = (
    await as().pantry.create({ name, amount, locationId: loc, ingredientId: "white-rice" })
  ).item.id;
  const made = await as().recipes.create({
    title: `${name} recipe`,
    baseServings: 4,
    ingredients: [{ amount: "500 g", name: "rice", ingredientId: "white-rice" }],
    steps: ["Cook it."],
  });
  const versionId = (await as().cooking.preview({ recipeId: made.id })).recipeVersionId;
  const cook = () => {
    at(0);
    return as().cooking.confirm({
      idempotencyKey: key(),
      recipeVersionId: versionId,
      servings: 4,
      allocations: [{ position: 1, pantryItemId: item, value: "500", unit: "g" }],
    });
  };
  return { item, cook };
}

describe("pantry events use the application clock taken after the lock (HV-1)", () => {
  it("stamps occurred_at, created_at, and updated_at with one instant after the wait, for every pantry procedure", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    at(0);
    const item = (
      await as().pantry.create({
        name: "Stamped rice",
        amount: "1 kg",
        locationId: loc,
        ingredientId: "white-rice",
      })
    ).item.id;
    const check = async (label: string, startedAt: number) => {
      const last = (await trail(item)).at(-1)!;
      const row = (
        await rows<{ u: string }>(
          `select updated_at::text u from pantry_items where id = '${item}'`,
        )
      )[0]!;
      expect(last.occurred_at, label).toBe(last.created_at);
      expect(last.occurred_at, label).toBe(row.u);
      // The instant is the one AFTER the wait, never the transaction start.
      const ms = (
        await rows<{ ms: string }>(
          `select (extract(epoch from occurred_at) * 1000)::bigint::text ms from inventory_events where id = '${last.id}'`,
        )
      )[0]!.ms;
      expect(Number(ms), label).toBe(startedAt + 2000);
    };
    const run = async (label: string, call: (c: ReturnType<typeof queued>) => Promise<unknown>) => {
      at(0);
      const startedAt = Date.now();
      await call(queued(0, 2000));
      await check(label, startedAt);
    };
    await run("update", (c) => c.pantry.update({ id: item, amount: "800 g" }));
    await run("adjust", (c) => c.pantry.adjust({ id: item, direction: "up" }));
    await run("undo", async (c) => c.pantry.undo({ eventId: (await trail(item)).at(-1)!.id }));
    await run("archive", (c) => c.pantry.archive({ id: item }));
    await run("restore", (c) => c.pantry.restore({ id: item }));
    expect(await replayed(item)).toBe(await stored(item));
  });
});

describe("undo versus pantry edit: both serial outcomes keep the trail replayable", () => {
  it("undo first, then an edit that began before the undo finished and queued behind it", async () => {
    const { item, cook } = await cookable("Undo-first rice");
    const made = await cook();
    at(0);
    expect((await as().cooking.undo({ id: made.record.id })).changed).toBe(true);
    // The edit's transaction began 500 ms before the undo's stamp and then waited 1500 ms for the lock.
    await queued(-500, 1500).pantry.update({ id: item, amount: "1 kg" });
    expect(await stored(item)).toBe("1000");
    expect(await types(item)).toEqual(["add", "consume", "correct", "adjust"]);
    expect(await replayed(item)).toBe("1000");
    const stamps = (await trail(item)).map((e) => e.occurred_at);
    expect(stamps).toEqual([...stamps].sort());
    expect(new Set(stamps).size).toBe(stamps.length);
  });

  it("edit first, then the undo: the undo is refused, nothing changes, and replay equals the stored quantity", async () => {
    const { item, cook } = await cookable("Edit-first rice");
    const made = await cook();
    at(0);
    await as().pantry.update({ id: item, amount: "2 kg" });
    const before = { events: await trail(item), q: await stored(item) };
    // The undo also began before the edit finished and queued behind it.
    await expect(queued(-500, 1500).cooking.undo({ id: made.record.id })).rejects.toMatchObject({
      message: "NOT_LATEST",
    });
    expect(await trail(item)).toEqual(before.events);
    expect(await stored(item)).toBe(before.q);
    expect(await types(item)).toEqual(["add", "consume", "adjust"]);
    expect(await replayed(item)).toBe("2000");
  });
});

describe("confirm versus pantry edit: both serial outcomes keep the trail replayable", () => {
  it("edit first, then a cook that queued behind it: the cook sees the edited quantity and sorts after the edit", async () => {
    const { item, cook } = await cookable("Edit-then-cook rice");
    at(0);
    await as().pantry.update({ id: item, amount: "2 kg" });
    await cook();
    expect(await stored(item)).toBe("1500");
    expect(await types(item)).toEqual(["add", "adjust", "consume"]);
    expect(await replayed(item)).toBe("1500");
  });

  it("cook first, then an edit that began before the cook finished and queued behind it", async () => {
    const { item, cook } = await cookable("Cook-then-edit rice");
    const made = await cook();
    await queued(-500, 1500).pantry.update({ id: item, amount: "4 kg" });
    expect(await stored(item)).toBe("4000");
    expect(await types(item)).toEqual(["add", "consume", "adjust"]);
    expect(await replayed(item)).toBe("4000");
    at(0);
    await expect(as().cooking.undo({ id: made.record.id })).rejects.toMatchObject({
      message: "NOT_LATEST",
    });
    expect(await stored(item)).toBe("4000");
  });

  it("an item-level undo of the queued edit keeps the trail replayable", async () => {
    const { item, cook } = await cookable("Item-undo rice");
    await cook();
    const edit = await queued(-500, 1500).pantry.update({ id: item, amount: "4 kg" });
    await queued(-500, 1500).pantry.undo({ eventId: edit.eventId! });
    expect(await types(item)).toEqual(["add", "consume", "adjust", "correct"]);
    expect(await replayed(item)).toBe(await stored(item));
  });
});
