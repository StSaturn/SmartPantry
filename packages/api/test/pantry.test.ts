import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { replayInventoryEvents, type InventoryChange } from "@smartpantry/domain";
import { createCaller } from "../src";

let t: TestDb;
let a: string;
let b: string;
let locA: { pantry: string; refrigerator: string; freezer: string };
let locB: string;

const as = (authUserId: string) =>
  createCaller({ db: t.db, session: { status: "active", authUserId } });

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "pantry-a");
  b = await createAuthUser(t.pg, "pantry-b");
  await as(a).account.bootstrap();
  await as(b).account.bootstrap();
  const l = await as(a).storage.list();
  locA = {
    pantry: l.find((x) => x.kind === "pantry")!.id,
    refrigerator: l.find((x) => x.kind === "refrigerator")!.id,
    freezer: l.find((x) => x.kind === "freezer")!.id,
  };
  locB = (await as(b).storage.list())[0]!.id;
});
afterAll(() => t.pg.close());

const rows = async <T>(q: string) => (await t.pg.query<T>(q)).rows;

describe("seed ingredients", () => {
  it("ships a project-authored list with unique ids, valid categories, and aliases", async () => {
    const list = await as(a).ingredients.list();
    expect(list.length).toBeGreaterThanOrEqual(150);
    expect(new Set(list.map((i) => i.id)).size).toBe(list.length);
    expect(list.find((i) => i.id === "all-purpose-flour")?.aliases).toContain("flour");
  });
});

describe("creating items", () => {
  it("adds 'flour, 2 lb, pantry' with normalized mass and original text preserved", async () => {
    const { item } = await as(a).pantry.create({
      name: "flour",
      amount: "2 lb",
      locationId: locA.pantry,
    });
    expect(item.quantity).toMatchObject({
      value: "907.18474",
      unit: "g",
      displayUnit: "lb",
      originalText: "2 lb",
      confidence: "confirmed",
    });
    expect(typeof item.quantity.value).toBe("string");
    expect(item.ingredientId).toBe("all-purpose-flour"); // exact alias auto-links
    expect(item.category).toBe("baking");
    const stored = await rows<{ quantity_value: string }>(
      `select quantity_value::text from pantry_items where id = '${item.id}'`,
    );
    expect(stored[0]!.quantity_value).toBe("907.18474");
    const listed = await as(a).pantry.list();
    expect(listed.map((i) => i.id)).toContain(item.id);
  });

  it("stores 'half a bag of rice' as estimated with no invented number", async () => {
    const { item } = await as(a).pantry.create({
      name: "Rice",
      amount: "half a bag",
      locationId: locA.pantry,
    });
    expect(item.quantity).toMatchObject({
      value: null,
      unit: null,
      fullness: "half",
      confidence: "estimated",
      originalText: "half a bag",
    });
  });

  it("accepts an unlinked free-text item and marks it unlinked", async () => {
    const { item } = await as(a).pantry.create({
      name: "Grandma's secret rub",
      amount: "a handful",
      locationId: locA.pantry,
    });
    expect(item).toMatchObject({ linked: false, ingredientId: null, category: "other" });
  });

  it("honors an explicit ingredient choice, a null (stay unlinked), and rejects an unknown id", async () => {
    const chosen = await as(a).pantry.create({
      name: "Cooking onions",
      locationId: locA.pantry,
      ingredientId: "yellow-onion",
    });
    expect(chosen.item).toMatchObject({ ingredientId: "yellow-onion", category: "produce" });
    const free = await as(a).pantry.create({
      name: "Flour",
      locationId: locA.pantry,
      ingredientId: null,
    });
    expect(free.item.linked).toBe(false);
    await expect(
      as(a).pantry.create({ name: "x", locationId: locA.pantry, ingredientId: "not-a-real-one" }),
    ).rejects.toMatchObject({ message: "UNKNOWN_INGREDIENT" });
  });

  it("keeps an ambiguous ounce unresolved until the user chooses", async () => {
    const unresolved = await as(a).pantry.create({
      name: "Cheese",
      amount: "8 oz",
      locationId: locA.refrigerator,
    });
    // The number is kept, but no unit is guessed.
    expect(unresolved.item.quantity).toMatchObject({ value: "8", unit: null });
    expect(unresolved.item.quantity.issues).toContain("ambiguous_unit");
    const resolved = await as(a).pantry.create({
      name: "Cheese",
      amount: "8 oz",
      ounceKind: "mass",
      locationId: locA.refrigerator,
    });
    expect(resolved.item.quantity).toMatchObject({
      value: "226.796185",
      unit: "g",
      displayUnit: "oz",
    });
  });

  it("applies an explicit fullness when there is no number, and rejects bad input", async () => {
    const { item } = await as(a).pantry.create({
      name: "Sugar",
      fullness: "low",
      locationId: locA.pantry,
    });
    expect(item.quantity).toMatchObject({ value: null, fullness: "low", confidence: "estimated" });
    const create = (over: Record<string, unknown>) =>
      as(a).pantry.create({ name: "x", locationId: locA.pantry, ...over } as never);
    await expect(create({ name: "  " })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(create({ expiryDate: "2026-02-30" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(create({ expiryDate: "tomorrow" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(create({ notes: "x".repeat(501) })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(create({ category: "weapons" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(create({ locationId: "not-a-uuid" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("saves expiry and notes", async () => {
    const { item } = await as(a).pantry.create({
      name: "Milk",
      amount: "1 gallon",
      locationId: locA.refrigerator,
      expiryDate: "2030-01-31",
      notes: "  opened Tuesday ",
    });
    expect(item).toMatchObject({ expiryDate: "2030-01-31", notes: "opened Tuesday" });
  });
});

describe("events, adjust, archive, undo", () => {
  it("writes an event for every change and the row equals the replayed events", async () => {
    const { item } = await as(a).pantry.create({
      name: "Pasta",
      amount: "2 lb",
      locationId: locA.pantry,
    });
    await as(a).pantry.adjust({ id: item.id, direction: "up" });
    await as(a).pantry.update({ id: item.id, notes: "family size" });
    await as(a).pantry.update({ id: item.id, locationId: locA.freezer });
    await as(a).pantry.archive({ id: item.id });
    const events = await as(a).pantry.events({ id: item.id });
    expect(events.map((e) => e.type)).toEqual(["add", "adjust", "correct", "correct", "archive"]);
    expect(events.every((e) => e.byMe)).toBe(true);

    const log = await rows<{
      payload: { before: object; after: object };
      event_type: InventoryChange["type"];
    }>(
      `select payload, event_type from inventory_events where pantry_item_id = '${item.id}' order by occurred_at, created_at`,
    );
    const replayed = replayInventoryEvents(
      log.map((e) => ({ type: e.event_type, ...e.payload }) as InventoryChange),
    );
    expect(replayed.ok).toBe(true);
    const current = (await as(a).pantry.list({ includeArchived: true })).find(
      (i) => i.id === item.id,
    )!;
    expect(replayed.ok && replayed.value).toEqual({
      name: current.name,
      category: current.category,
      locationId: current.locationId,
      ingredientId: current.ingredientId,
      quantity: current.quantity,
      expiryDate: current.expiryDate,
      notes: current.notes,
      archived: current.archived,
      // Events record the package size explicitly (null when none); see Task 009 design A2.
      packageSize: current.packageSize,
    });
  });

  it("adjusts quantity in display-unit steps and approximate items by fullness", async () => {
    const exact = (
      await as(a).pantry.create({
        name: "Butter",
        amount: "2 sticks",
        locationId: locA.refrigerator,
      })
    ).item;
    await expect(as(a).pantry.adjust({ id: exact.id, direction: "up" })).rejects.toMatchObject({
      message: "NOT_ADJUSTABLE",
    });
    const lb = (
      await as(a).pantry.create({ name: "Sugar", amount: "1 lb", locationId: locA.pantry })
    ).item;
    const up = await as(a).pantry.adjust({ id: lb.id, direction: "up" });
    expect(up.item.quantity).toMatchObject({ value: "907.18474", originalText: "2 lb" });
    const down = await as(a).pantry.adjust({ id: lb.id, direction: "down" });
    expect(down.item.quantity.value).toBe("453.59237");
    const approx = (
      await as(a).pantry.create({ name: "Rice", amount: "half a bag", locationId: locA.pantry })
    ).item;
    const moved = await as(a).pantry.adjust({ id: approx.id, direction: "down" });
    expect(moved.item.quantity).toMatchObject({ fullness: "low", value: null });
  });

  it("archives, hides from the default list, restores, and is idempotent", async () => {
    const { item } = await as(a).pantry.create({
      name: "Honey",
      amount: "1 jar",
      locationId: locA.pantry,
    });
    const first = await as(a).pantry.archive({ id: item.id });
    expect(first.item.archived).toBe(true);
    expect((await as(a).pantry.list()).map((i) => i.id)).not.toContain(item.id);
    expect((await as(a).pantry.list({ includeArchived: true })).map((i) => i.id)).toContain(
      item.id,
    );
    expect((await as(a).pantry.archive({ id: item.id })).eventId).toBeNull();
    await expect(as(a).pantry.adjust({ id: item.id, direction: "up" })).rejects.toMatchObject({
      message: "ARCHIVED",
    });
    await expect(as(a).pantry.update({ id: item.id, notes: "x" })).rejects.toMatchObject({
      message: "ARCHIVED",
    });
    const back = await as(a).pantry.restore({ id: item.id });
    expect(back.item.archived).toBe(false);
    expect((await as(a).pantry.restore({ id: item.id })).eventId).toBeNull();
  });

  it("undoes only the latest change, and an undo can itself be undone", async () => {
    const { item } = await as(a).pantry.create({
      name: "Oats",
      amount: "1 lb",
      locationId: locA.pantry,
    });
    const adj = await as(a).pantry.adjust({ id: item.id, direction: "up" });
    const note = await as(a).pantry.update({ id: item.id, notes: "bulk bin" });
    await expect(as(a).pantry.undo({ eventId: adj.eventId! })).rejects.toMatchObject({
      message: "NOT_LATEST",
    });
    const undoNote = await as(a).pantry.undo({ eventId: note.eventId! });
    expect(undoNote.item.notes).toBeNull();
    expect(undoNote.item.quantity.originalText).toBe("2 lb"); // untouched by the undo
    const redo = await as(a).pantry.undo({ eventId: undoNote.eventId });
    expect(redo.item.notes).toBe("bulk bin");
    const events = await as(a).pantry.events({ id: item.id });
    expect(events.map((e) => e.type)).toEqual(["add", "adjust", "correct", "correct", "correct"]);
    expect(events[3]!.revertsEventId).toBe(note.eventId);
  });

  it("undoes an adjust", async () => {
    const { item } = await as(a).pantry.create({
      name: "Rye",
      amount: "1 lb",
      locationId: locA.pantry,
    });
    const adj = await as(a).pantry.adjust({ id: item.id, direction: "up" });
    const undone = await as(a).pantry.undo({ eventId: adj.eventId! });
    expect(undone.item.quantity).toMatchObject({ value: "453.59237", originalText: "1 lb" });
  });

  it("undoes an archive by restoring", async () => {
    const { item } = await as(a).pantry.create({ name: "Barley", locationId: locA.pantry });
    const arch = await as(a).pantry.archive({ id: item.id });
    const undone = await as(a).pantry.undo({ eventId: arch.eventId! });
    expect(undone.item.archived).toBe(false);
    expect((await as(a).pantry.events({ id: item.id })).map((e) => e.type)).toEqual([
      "add",
      "archive",
      "restore",
    ]);
  });

  it("undoes an add by archiving", async () => {
    const created = await as(a).pantry.create({ name: "Capers", locationId: locA.pantry });
    const undone = await as(a).pantry.undo({ eventId: created.eventId });
    expect(undone.item.archived).toBe(true);
  });

  it("makes no event for a no-op update", async () => {
    const { item } = await as(a).pantry.create({
      name: "Tea",
      locationId: locA.pantry,
      notes: "n",
    });
    const r = await as(a).pantry.update({ id: item.id, notes: "n", name: "Tea" });
    expect(r.eventId).toBeNull();
    expect(await as(a).pantry.events({ id: item.id })).toHaveLength(1);
  });

  it("records who, what, and when in the database", async () => {
    const { item } = await as(a).pantry.create({
      name: "Salt",
      amount: "1 lb",
      locationId: locA.pantry,
    });
    const [e] = await rows<{ actor: string; me: string; type: string; at: Date }>(
      `select e.actor_user_id actor, p.id me, e.event_type type, e.occurred_at at
       from inventory_events e join user_profiles p on p.auth_user_id = '${a}' where e.pantry_item_id = '${item.id}'`,
    );
    expect(e!.actor).toBe(e!.me);
    expect(e!.type).toBe("add");
    expect(e!.at).toBeInstanceOf(Date);
  });
});

describe("household isolation for pantry data", () => {
  it("never shows B's items to A, and A's ids are not found for B", async () => {
    const mine = (await as(a).pantry.create({ name: "A-only", locationId: locA.pantry })).item;
    const theirs = (await as(b).pantry.create({ name: "B-only", locationId: locB })).item;
    expect((await as(a).pantry.list({ includeArchived: true })).map((i) => i.id)).not.toContain(
      theirs.id,
    );
    expect((await as(b).pantry.list({ includeArchived: true })).map((i) => i.id)).not.toContain(
      mine.id,
    );
    for (const call of [
      () => as(b).pantry.update({ id: mine.id, notes: "hack" }),
      () => as(b).pantry.adjust({ id: mine.id, direction: "up" }),
      () => as(b).pantry.archive({ id: mine.id }),
      () => as(b).pantry.restore({ id: mine.id }),
      () => as(b).pantry.events({ id: mine.id }),
    ]) {
      await expect(call()).rejects.toMatchObject({ code: "NOT_FOUND" });
    }
    const aEvent = (await as(a).pantry.events({ id: mine.id }))[0]!;
    await expect(as(b).pantry.undo({ eventId: aEvent.id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(as(b).pantry.create({ name: "x", locationId: locA.pantry })).rejects.toMatchObject(
      { code: "NOT_FOUND" },
    );
    await expect(
      as(b).pantry.update({ id: theirs.id, locationId: locA.pantry }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("is enforced by the database too (RLS and household-scoped foreign keys)", async () => {
    const asUser = (id: string, query: string) =>
      t.db.transaction(async (tx) => {
        await tx.execute(
          sql`select set_config('role', 'authenticated', true), set_config('request.jwt.claims', ${JSON.stringify({ sub: id })}, true)`,
        );
        return tx.execute(sql.raw(query));
      });
    const seen = (await asUser(
      b,
      "select count(*)::int n from pantry_items where name = 'A-only'",
    )) as unknown as { rows: { n: number }[] };
    expect(seen.rows[0]!.n).toBe(0);
    await asUser(b, "update pantry_items set notes = 'hack' where name = 'A-only'");
    expect(
      (
        await rows<{ notes: string | null }>("select notes from pantry_items where name = 'A-only'")
      )[0]!.notes,
    ).toBeNull();
    // A direct insert into B's household pointing at A's location is rejected by the composite FK.
    const [{ hid } = { hid: "" }] = await rows<{ hid: string }>(
      `select m.household_id hid from household_members m join user_profiles p on p.id = m.user_id where p.auth_user_id = '${b}'`,
    );
    const [{ pid } = { pid: "" }] = await rows<{ pid: string }>(
      `select id pid from user_profiles where auth_user_id = '${b}'`,
    );
    await expect(
      asUser(
        b,
        `insert into pantry_items (household_id, location_id, name, created_by) values ('${hid}', '${locA.pantry}', 'sneaky', '${pid}')`,
      ),
    ).rejects.toThrow();
    // Items cannot be deleted through the API role, and events are append-only.
    await expect(asUser(a, "delete from pantry_items")).rejects.toThrow();
    await expect(asUser(a, "update inventory_events set event_type = 'add'")).rejects.toThrow();
    await expect(asUser(a, "delete from inventory_events")).rejects.toThrow();
    // Reference data is read-only.
    await expect(asUser(a, "delete from ingredients")).rejects.toThrow();
    await expect(
      asUser(a, "insert into ingredients (id, name, category) values ('x', 'x', 'other')"),
    ).rejects.toThrow();
  });
});

describe("limits", () => {
  it("caps the number of items per household", async () => {
    const u = await createAuthUser(t.pg, "pantry-cap");
    await as(u).account.bootstrap();
    const loc = (await as(u).storage.list())[0]!.id;
    const [{ pid, hid } = { pid: "", hid: "" }] = await rows<{ pid: string; hid: string }>(
      `select p.id pid, m.household_id hid from user_profiles p join household_members m on m.user_id = p.id where p.auth_user_id = '${u}'`,
    );
    await t.pg.exec(
      `insert into pantry_items (household_id, location_id, name, created_by)
       select '${hid}', '${loc}', 'bulk ' || g, '${pid}' from generate_series(1, 1000) g`,
    );
    await expect(as(u).pantry.create({ name: "one more", locationId: loc })).rejects.toMatchObject({
      message: "LIST_LIMIT_REACHED",
    });
  });
});
