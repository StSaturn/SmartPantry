import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { describeShoppingQuantity } from "@smartpantry/domain";
import { createCaller } from "../src";

let t: TestDb;
let a: string;
let b: string;
const as = (authUserId: string) =>
  createCaller({ db: t.db, session: { status: "active", authUserId } });
const rows = async <T>(q: string) => (await t.pg.query<T>(q)).rows;
const curatedId = async (who: string, title: string) =>
  (await as(who).recipes.list({ scope: "curated" })).find((r) => r.title === title)!.id;

const itemCounts = async () =>
  (
    await rows<Record<string, number>>(
      `select (select count(*)::int from shopping_list_items) shopping, (select count(*)::int from shopping_lists) lists, (select count(*)::int from pantry_items) pantry, (select count(*)::int from inventory_events) events, (select count(*)::int from recipes) recipes`,
    )
  )[0]!;

const text = async (who: string) => {
  const { items, measurementSystem } = await as(who).shopping.get();
  return items.map((i) => ({
    ...i,
    text: describeShoppingQuantity(i.quantity, measurementSystem),
  }));
};
const find = async (who: string, name: string, checked = false) =>
  (await text(who)).find((i) => i.name === name && i.checked === checked)!;

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "shop-a");
  b = await createAuthUser(t.pg, "shop-b");
  await as(a).account.bootstrap();
  await as(b).account.bootstrap();
});
afterAll(() => t.pg.close());

describe("the review step is read-only and requires confirmation", () => {
  it("previews the shortfall for an empty pantry without saving anything", async () => {
    const before = await itemCounts();
    const id = await curatedId(a, "Fluffy Pancakes");
    const p = await as(a).shopping.preview({ recipeId: id });
    expect(p).toMatchObject({ title: "Fluffy Pancakes", servings: 4, baseServings: 4 });
    expect(p.covered).toEqual([]);
    expect(p.offered.length).toBeGreaterThan(5);
    const flour = p.offered.find((l) => l.name === "all-purpose flour")!;
    expect(flour).toMatchObject({ kind: "short", display: "1 1/2 cups", preselected: true });
    expect(p.summary).toMatch(/to buy/);
    expect(await itemCounts()).toEqual(before);
    expect((await as(a).shopping.get()).items).toEqual([]);
  });

  it("refuses to add without a confirmed selection, or lines that are not offered", async () => {
    const id = await curatedId(a, "Fluffy Pancakes");
    await expect(
      as(a).shopping.addFromRecipe({
        idempotencyKey: crypto.randomUUID(),
        recipeId: id,
        servings: 4,
        positions: [],
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      as(a).shopping.addFromRecipe({
        idempotencyKey: crypto.randomUUID(),
        recipeId: id,
        servings: 4,
        positions: [59],
      }),
    ).rejects.toMatchObject({ message: "NOT_OFFERED" });
    await expect(
      as(a).shopping.addFromRecipe({
        idempotencyKey: crypto.randomUUID(),
        recipeId: id,
        servings: 0,
        positions: [1],
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      as(a).shopping.addFromRecipe({
        idempotencyKey: crypto.randomUUID(),
        recipeId: id,
        servings: 2.5,
        positions: [1],
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect((await as(a).shopping.get()).items).toEqual([]);
  });

  it("recomputes from exact scaled amounts when servings change", async () => {
    const id = await curatedId(a, "Fluffy Pancakes");
    const six = await as(a).shopping.preview({ recipeId: id, servings: 6 });
    expect(six.offered.find((l) => l.name === "all-purpose flour")).toMatchObject({
      display: "2 1/4 cups",
    });
    const two = await as(a).shopping.preview({ recipeId: id, servings: 2 });
    expect(two.offered.find((l) => l.name === "all-purpose flour")).toMatchObject({
      display: "3/4 cup",
    });
  });
});

describe("adding only the confirmed shortfall", () => {
  it("adds exactly the chosen lines with exact amounts and the source recipe", async () => {
    const id = await curatedId(a, "Fluffy Pancakes");
    const p = await as(a).shopping.preview({ recipeId: id });
    const pick = p.offered
      .filter((l) => ["all-purpose flour", "milk"].includes(l.name))
      .map((l) => l.position);
    expect(
      await as(a).shopping.addFromRecipe({
        idempotencyKey: crypto.randomUUID(),
        recipeId: id,
        servings: 4,
        positions: pick,
      }),
    ).toEqual({ added: 2, merged: 0, replayed: false });
    const items = await text(a);
    expect(items.map((i) => i.name).sort()).toEqual(["all-purpose flour", "milk"]);
    const flour = items.find((i) => i.name === "all-purpose flour")!;
    expect(flour).toMatchObject({ text: "1 1/2 cups", checked: false, edited: false });
    expect(flour.quantity).toMatchObject({ value: "354.88235475", unit: "ml", approximate: false });
    expect(typeof flour.quantity.value).toBe("string");
    expect(flour.sources).toEqual([{ recipeId: id, title: "Fluffy Pancakes", servings: 4 }]);
  });

  it("merges the same ingredient from a second recipe by exact sum, keeping both sources", async () => {
    const oats = await curatedId(a, "Baked Apple Oatmeal");
    const p = await as(a).shopping.preview({ recipeId: oats });
    const milk = p.offered.find((l) => l.name === "milk")!;
    expect(milk.display).toBe("1 1/2 cups");
    const r = await as(a).shopping.addFromRecipe({
      idempotencyKey: crypto.randomUUID(),
      recipeId: oats,
      servings: 6,
      positions: [milk.position],
    });
    expect(r).toEqual({ added: 0, merged: 1, replayed: false });
    const merged = await find(a, "milk");
    expect(merged.text).toBe("2 3/4 cups"); // 1 1/4 + 1 1/2
    expect(merged.sources.map((s) => s.title)).toEqual(["Fluffy Pancakes", "Baked Apple Oatmeal"]);
    expect((await text(a)).filter((i) => i.name === "milk")).toHaveLength(1);
    // Adding the same selection again is safe for sources (not duplicated) and adds the amount again.
    await as(a).shopping.addFromRecipe({
      idempotencyKey: crypto.randomUUID(),
      recipeId: oats,
      servings: 6,
      positions: [milk.position],
    });
    expect((await find(a, "milk")).sources).toHaveLength(2);
  });

  it("keeps mass and volume of the same ingredient as separate lines", async () => {
    const r1 = await as(a).recipes.create({
      title: "Rice cups",
      baseServings: 2,
      ingredients: [{ amount: "1 cup", name: "rice" }],
      steps: ["Cook {i1}."],
    });
    const r2 = await as(a).recipes.create({
      title: "Rice pounds",
      baseServings: 2,
      ingredients: [{ amount: "1 lb", name: "rice" }],
      steps: ["Cook {i1}."],
    });
    await as(a).shopping.addFromRecipe({
      idempotencyKey: crypto.randomUUID(),
      recipeId: r1.id,
      servings: 2,
      positions: [1],
    });
    expect(
      await as(a).shopping.addFromRecipe({
        idempotencyKey: crypto.randomUUID(),
        recipeId: r2.id,
        servings: 2,
        positions: [1],
      }),
    ).toEqual({ added: 1, merged: 0, replayed: false });
    const rice = (await text(a)).filter((i) => i.name === "rice");
    expect(rice.map((i) => i.text).sort()).toEqual(["1 cup", "1 lb"]);
  });

  it("never merges into a checked item: a new line is created and the bought one is unchanged", async () => {
    const flour = await find(a, "all-purpose flour");
    await as(a).shopping.setChecked({ id: flour.id, checked: true });
    const id = await curatedId(a, "Fluffy Pancakes");
    const p = await as(a).shopping.preview({ recipeId: id });
    const pos = p.offered.find((l) => l.name === "all-purpose flour")!.position;
    expect(
      await as(a).shopping.addFromRecipe({
        idempotencyKey: crypto.randomUUID(),
        recipeId: id,
        servings: 4,
        positions: [pos],
      }),
    ).toEqual({ added: 1, merged: 0, replayed: false });
    const bought = await find(a, "all-purpose flour", true);
    expect(bought).toMatchObject({ id: flour.id, text: "1 1/2 cups" });
    expect(await find(a, "all-purpose flour", false)).toMatchObject({ text: "1 1/2 cups" });
  });

  it("offers uncertain lines unchecked with the full need, and keeps their approximate flag", async () => {
    const u = await createAuthUser(t.pg, "shop-u");
    await as(u).account.bootstrap();
    const l = (await as(u).storage.list())[0]!.id;
    await as(u).pantry.create({ name: "Milk", amount: "half a bag", locationId: l });
    const id = await curatedId(u, "Fluffy Pancakes");
    const p = await as(u).shopping.preview({ recipeId: id });
    const milk = p.offered.find((x) => x.name === "milk")!;
    expect(milk).toMatchObject({
      kind: "approximate",
      preselected: false,
      display: "up to 1 1/4 cups",
    });
    expect(milk.note).toMatch(/may not need all of this/i);
    await as(u).shopping.addFromRecipe({
      idempotencyKey: crypto.randomUUID(),
      recipeId: id,
      servings: 4,
      positions: [milk.position],
    });
    const item = await find(u, "milk");
    expect(item.quantity.approximate).toBe(true);
    expect(item.text).toBe("about 1 1/4 cups");
  });

  it("never offers covered lines and never shows a negative amount", async () => {
    const u = await createAuthUser(t.pg, "shop-c");
    await as(u).account.bootstrap();
    const l = (await as(u).storage.list())[0]!.id;
    await as(u).pantry.create({ name: "Milk", amount: "2 gallons", locationId: l });
    await as(u).pantry.create({ name: "Flour", amount: "10 cups", locationId: l });
    const id = await curatedId(u, "Fluffy Pancakes");
    const p = await as(u).shopping.preview({ recipeId: id });
    expect(p.covered.map((c) => c.name).sort()).toEqual(["all-purpose flour", "milk"]);
    expect(p.offered.map((o) => o.name)).not.toContain("milk");
    for (const o of p.offered) if (o.amount) expect(o.amount.value.startsWith("-")).toBe(false);
    const covered = p.covered.find((c) => c.name === "milk")!;
    await expect(
      as(u).shopping.addFromRecipe({
        idempotencyKey: crypto.randomUUID(),
        recipeId: id,
        servings: 4,
        positions: [covered.position],
      }),
    ).rejects.toMatchObject({ message: "NOT_OFFERED" });
  });
});

describe("editing the list", () => {
  it("adds manual items with or without an amount, always as their own line", async () => {
    const towels = await as(a).shopping.addManual({ name: "paper towels" });
    expect(towels.quantity).toMatchObject({ value: null, originalText: "" });
    await as(a).shopping.addManual({ name: "Flour", amount: "2 lb" });
    await as(a).shopping.addManual({ name: "Flour", amount: "2 lb" });
    expect((await text(a)).filter((i) => i.name === "Flour")).toHaveLength(2);
    expect(
      (await as(a).shopping.addManual({ name: "a few limes", amount: "a few" })).quantity,
    ).toMatchObject({ value: null, originalText: "a few" });
    await expect(
      as(a).shopping.addManual({ name: "cheese", amount: "8 oz" }),
    ).rejects.toMatchObject({ message: "AMOUNT_AMBIGUOUS_UNIT:0" });
    await expect(as(a).shopping.addManual({ name: "  " })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("edits quantity and name, marks the item edited, and persists", async () => {
    const towels = await find(a, "paper towels");
    const edited = await as(a).shopping.updateItem({
      id: towels.id,
      name: "paper towel rolls",
      amount: "3",
    });
    expect(edited).toMatchObject({ name: "paper towel rolls", edited: true });
    expect(edited.quantity).toMatchObject({ value: "3", unit: "each", originalText: "3" });
    const again = await as(a).shopping.updateItem({ id: towels.id, name: "paper towel rolls" });
    expect(again.updatedAt).toBe(edited.updatedAt); // a no-op changes nothing
    await expect(
      as(a).shopping.updateItem({ id: towels.id, amount: "8 oz" }),
    ).rejects.toMatchObject({ message: "AMOUNT_AMBIGUOUS_UNIT:0" });
    expect((await find(a, "paper towel rolls")).quantity.value).toBe("3");
  });

  it("keeps an edited quantity and adds later shortfalls on top of it", async () => {
    const milk = await find(a, "milk");
    await as(a).shopping.updateItem({ id: milk.id, amount: "1 gallon" });
    const oats = await curatedId(a, "Baked Apple Oatmeal");
    const pos = (await as(a).shopping.preview({ recipeId: oats })).offered.find(
      (l) => l.name === "milk",
    )!.position;
    await as(a).shopping.addFromRecipe({
      idempotencyKey: crypto.randomUUID(),
      recipeId: oats,
      servings: 6,
      positions: [pos],
    });
    const after = await find(a, "milk");
    expect(after.edited).toBe(true);
    expect(after.quantity.value).toBe("4140.29413875"); // 1 gallon + 1 1/2 cups, exact
    expect(after.text).toBe("17 1/2 cups");
  });

  it("checks, unchecks, removes, and clears only checked items", async () => {
    const before = await text(a);
    const rice = before.find((i) => i.name === "rice")!;
    const checked = await as(a).shopping.setChecked({ id: rice.id, checked: true });
    expect(checked.checked).toBe(true);
    expect((await as(a).shopping.setChecked({ id: rice.id, checked: false })).checked).toBe(false);
    await as(a).shopping.setChecked({ id: rice.id, checked: true });
    const checkedNow = (await text(a)).filter((i) => i.checked).length;
    expect(checkedNow).toBeGreaterThan(0);
    const cleared = await as(a).shopping.clearChecked();
    expect(cleared.removed).toBe(checkedNow);
    expect((await text(a)).every((i) => !i.checked)).toBe(true);
    const another = (await text(a))[0]!;
    await as(a).shopping.removeItem({ id: another.id });
    expect((await text(a)).map((i) => i.id)).not.toContain(another.id);
    await expect(as(a).shopping.removeItem({ id: another.id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("does not change the pantry when items are checked", async () => {
    const before = await rows<{ n: number; q: string | null }>(
      "select count(*)::int n, string_agg(coalesce(quantity_value::text,'-'), ',' order by id) q from pantry_items",
    );
    const item = (await text(a))[0]!;
    await as(a).shopping.setChecked({ id: item.id, checked: true });
    await as(a).shopping.clearChecked();
    expect(
      await rows(
        "select count(*)::int n, string_agg(coalesce(quantity_value::text,'-'), ',' order by id) q from pantry_items",
      ),
    ).toEqual(before);
    expect(
      (
        await rows<{ n: number }>(
          "select count(*)::int n from inventory_events where event_type not in ('add')",
        )
      )[0]!.n,
    ).toBe(0);
  });
});

describe("limits and isolation", () => {
  it("caps the list size", async () => {
    const u = await createAuthUser(t.pg, "shop-cap");
    await as(u).account.bootstrap();
    await as(u).shopping.addManual({ name: "seed item" });
    const [{ pid, hid, lid } = { pid: "", hid: "", lid: "" }] = await rows<{
      pid: string;
      hid: string;
      lid: string;
    }>(
      `select p.id pid, m.household_id hid, (select id from shopping_lists where household_id = m.household_id) lid from user_profiles p join household_members m on m.user_id = p.id where p.auth_user_id = '${u}'`,
    );
    await t.pg.exec(
      `insert into shopping_list_items (household_id, list_id, name, created_by) select '${hid}', '${lid}', 'bulk ' || g, '${pid}' from generate_series(1, 499) g`,
    );
    await expect(as(u).shopping.addManual({ name: "one more" })).rejects.toMatchObject({
      message: "LIST_LIMIT_REACHED",
    });
  });

  it("keeps each household's list private, including at the database level", async () => {
    expect(await text(b)).toEqual([]);
    await as(b).shopping.addManual({ name: "B secret snack" });
    expect((await text(a)).map((i) => i.name)).not.toContain("B secret snack");
    expect((await text(b)).map((i) => i.name)).not.toContain("paper towel rolls");
    const mineA = await curatedId(a, "Fluffy Pancakes");
    const private1 = await as(a).recipes.create({
      title: "A private",
      baseServings: 1,
      ingredients: [{ amount: "1 cup", name: "x" }],
      steps: ["Go {i1}."],
    });
    await expect(as(b).shopping.preview({ recipeId: private1.id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(
      as(b).shopping.addFromRecipe({
        idempotencyKey: crypto.randomUUID(),
        recipeId: private1.id,
        servings: 1,
        positions: [1],
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(mineA).toBeTruthy();
    const asRole = (id: string, q: string) =>
      t.db.transaction(async (tx) => {
        await tx.execute(
          sql`select set_config('role', 'authenticated', true), set_config('request.jwt.claims', ${JSON.stringify({ sub: id })}, true)`,
        );
        return tx.execute(sql.raw(q));
      });
    const seen = (await asRole(
      b,
      "select count(*)::int n from shopping_list_items where name = 'paper towel rolls'",
    )) as unknown as { rows: { n: number }[] };
    expect(seen.rows[0]!.n).toBe(0);
    const [{ hid, lid, pid } = { hid: "", lid: "", pid: "" }] = await rows<{
      hid: string;
      lid: string;
      pid: string;
    }>(
      `select m.household_id hid, (select id from shopping_lists where household_id = m.household_id) lid, p.id pid from household_members m join user_profiles p on p.id = m.user_id where p.auth_user_id = '${a}'`,
    );
    const [{ bpid } = { bpid: "" }] = await rows<{ bpid: string }>(
      `select id bpid from user_profiles where auth_user_id = '${b}'`,
    );
    await expect(
      asRole(
        b,
        `insert into shopping_list_items (household_id, list_id, name, created_by) values ('${hid}', '${lid}', 'sneaky', '${bpid}')`,
      ),
    ).rejects.toThrow();
    await asRole(b, `update shopping_list_items set name = 'hacked' where household_id = '${hid}'`);
    expect(
      (
        await rows<{ n: number }>(
          "select count(*)::int n from shopping_list_items where name = 'hacked'",
        )
      )[0]!.n,
    ).toBe(0);
    await asRole(b, `delete from shopping_list_items where household_id = '${hid}'`);
    expect(
      (
        await rows<{ n: number }>(
          `select count(*)::int n from shopping_list_items where household_id = '${hid}'`,
        )
      )[0]!.n,
    ).toBeGreaterThan(0);
    await expect(asRole(a, "delete from shopping_lists")).rejects.toThrow();
    expect(pid).toBeTruthy();
  });
});
