import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { createCaller } from "../src";

let t: TestDb;
let a: string;
let b: string;
let loc: string;
const as = (authUserId: string) =>
  createCaller({ db: t.db, session: { status: "active", authUserId } });
const rows = async <T>(q: string) => (await t.pg.query<T>(q)).rows;

const find = <T extends { title: string }>(list: T[], title: string) =>
  list.find((x) => x.title === title)!;
const line = (
  lines: { name: string; status: string; reason: string; message: string }[],
  name: string,
) => lines.find((l) => l.name === name)!;

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "match-a");
  b = await createAuthUser(t.pg, "match-b");
  await as(a).account.bootstrap();
  await as(b).account.bootstrap();
  loc = (await as(a).storage.list())[0]!.id;
});
afterAll(() => t.pg.close());

const pancakesId = async (who: string) =>
  find(await as(who).recipes.list({ scope: "curated" }), "Fluffy Pancakes").id;
const tableCounts = async () =>
  (
    await rows<Record<string, number>>(
      `select (select count(*)::int from pantry_items) items, (select count(*)::int from inventory_events) events,
              (select count(*)::int from recipes) recipes, (select count(*)::int from recipe_versions) versions,
              (select count(*)::int from dietary_restrictions) restrictions, (select count(*)::int from food_dislikes) dislikes`,
    )
  )[0]!;

describe("with an empty pantry", () => {
  it("lists every curated recipe, all missing, and says the pantry is empty", async () => {
    const r = await as(a).suggestions.list();
    expect(r.pantryItemCount).toBe(0);
    expect(r.suggestions).toHaveLength(12);
    expect(r.hiddenCount).toBe(0);
    for (const s of r.suggestions) {
      expect(s.counts.available).toBe(0);
      expect(s.score).toBe(0);
      expect(s.summary).toMatch(/^0 of \d+ ingredients available/);
    }
  });
});

describe("matching a real pantry", () => {
  let pancakes: string;
  beforeAll(async () => {
    pancakes = await pancakesId(a);
    const add = (name: string, amount: string, extra: Record<string, unknown> = {}) =>
      as(a).pantry.create({ name, amount, locationId: loc, ...extra } as never);
    await add("Flour", "2 lb"); // mass in the pantry, volume in the recipe
    await add("Milk", "1 gallon");
    await add("Eggs", "1 dozen");
    await add("Sugar", "1/2 cup");
    await add("Baking powder", "half a bag");
    await add("Salt", "");
    await add("Butter", "1 tbsp");
  });

  it("classifies each line with a readable reason", async () => {
    const r = await as(a).suggestions.explain({ id: pancakes });
    expect(r).toMatchObject({ servings: 4, baseServings: 4, title: "Fluffy Pancakes" });
    expect(line(r.lines, "milk")).toMatchObject({ status: "available", reason: "enough" });
    expect(line(r.lines, "milk").message).toMatch(/^Enough: needs 1 1\/4 cups, you have /);
    expect(line(r.lines, "egg")).toMatchObject({ status: "available" });
    expect(line(r.lines, "all-purpose flour")).toMatchObject({
      status: "uncertain",
      reason: "cannot_compare",
    });
    expect(line(r.lines, "baking powder")).toMatchObject({
      status: "uncertain",
      reason: "unknown_amount",
    });
    expect(line(r.lines, "baking powder").message).not.toMatch(/you have \d/);
    expect(line(r.lines, "salt")).toMatchObject({ status: "uncertain", reason: "unknown_amount" });
    expect(line(r.lines, "butter")).toMatchObject({ status: "missing", reason: "insufficient" }); // 1 tbsp of 3
    expect(line(r.lines, "vanilla extract")).toMatchObject({
      status: "missing",
      reason: "not_in_pantry",
    });
    expect(r.summary).toMatch(/of 8 ingredients available/);
  });

  it("recomputes from exact scaled amounts when servings change", async () => {
    const more = await as(a).suggestions.explain({ id: pancakes, servings: 40 });
    expect(line(more.lines, "milk")).toMatchObject({ status: "available" }); // a gallon is plenty
    expect(line(more.lines, "milk").message).toMatch(/needs 12 1\/2 cups/);
    expect(line(more.lines, "sugar")).toMatchObject({ status: "missing", reason: "insufficient" });
    const less = await as(a).suggestions.explain({ id: pancakes, servings: 1 });
    expect(line(less.lines, "sugar")).toMatchObject({ status: "available" });
  });

  it("ranks by score, ties by time, and puts the best match first", async () => {
    const r = await as(a).suggestions.list();
    const scores = r.suggestions.map((s) => s.score);
    expect(scores).toEqual([...scores].sort((x, y) => y - x));
    // The pantry is built around pancakes and eggs, so those recipes lead.
    expect(
      r.suggestions
        .slice(0, 2)
        .map((x) => x.title)
        .sort(),
    ).toEqual(["Fluffy Pancakes", "Soft Scrambled Eggs on Toast"]);
    expect(r.suggestions[0]!.scorePercent).toBe(Math.round(r.suggestions[0]!.score * 100));
    expect(r.suggestions[0]!.servings).toBe(r.suggestions[0]!.baseServings);
    const same = await as(a).suggestions.list({ servings: 6 });
    expect(same.suggestions.every((s) => s.servings === 6)).toBe(true);
  });

  it("ignores archived pantry items", async () => {
    const eggs = (await as(a).pantry.list()).find((i) => i.name === "Eggs")!;
    await as(a).pantry.archive({ id: eggs.id });
    expect(line((await as(a).suggestions.explain({ id: pancakes })).lines, "egg")).toMatchObject({
      status: "missing",
      reason: "not_in_pantry",
    });
    await as(a).pantry.restore({ id: eggs.id });
    expect(line((await as(a).suggestions.explain({ id: pancakes })).lines, "egg").status).toBe(
      "available",
    );
  });

  it("matches an unlinked pantry item only by name, as uncertain", async () => {
    const mine = await as(a).recipes.create({
      title: "Secret sauce toast",
      baseServings: 2,
      ingredients: [{ amount: "1 cup", name: "grandma's blend" }],
      steps: ["Stir {i1}."],
    });
    await as(a).pantry.create({ name: "Grandma's Blend", amount: "5 cups", locationId: loc });
    const r = await as(a).suggestions.explain({ id: mine.id });
    expect(r.lines[0]).toMatchObject({
      status: "uncertain",
      reason: "name_match_only",
      matchedBy: "name",
    });
    expect(r.lines[0]!.message).toMatch(/Matched by name only/);
  });
});

describe("time filter", () => {
  it("lists only recipes within the limit and keeps recipes with no time, labeled", async () => {
    const noTime = await as(a).recipes.create({
      title: "Untimed snack",
      baseServings: 1,
      ingredients: [{ amount: "1", name: "apple" }],
      steps: ["Eat."],
    });
    const all = await as(a).suggestions.list();
    const limited = await as(a).suggestions.list({ maxMinutes: 20 });
    expect(limited.suggestions.length).toBeLessThan(all.suggestions.length);
    for (const s of limited.suggestions) {
      if (s.timeGiven) expect(s.totalMinutes!).toBeLessThanOrEqual(20);
    }
    const untimed = limited.suggestions.find((s) => s.recipeId === noTime.id)!;
    expect(untimed).toMatchObject({ timeGiven: false, totalMinutes: null });
    expect(find(all.suggestions, "Cucumber Tomato Feta Salad").totalMinutes).toBe(15);
    expect(limited.suggestions.map((s) => s.title)).toContain("Cucumber Tomato Feta Salad");
  });
});

describe("hard exclusions and dislikes", () => {
  it("hides recipes whose ingredient names match, reports why on request, and shows the count", async () => {
    await as(a).preferences.addRestriction({ kind: "allergy", label: "Peanuts" });
    await as(a).preferences.addRestriction({ kind: "religious", label: "milk" });
    const r = await as(a).suggestions.list();
    const titles = r.suggestions.map((s) => s.title);
    expect(titles).not.toContain("Peanut Butter Banana Oat Cookies");
    expect(titles).not.toContain("Fluffy Pancakes"); // milk
    expect(titles).not.toContain("Chickpea and Spinach Curry"); // coconut milk is a name match too
    expect(r.hiddenCount).toBeGreaterThanOrEqual(3);
    expect(r.hidden).toEqual([]); // details only when asked
    const detail = await as(a).suggestions.list({ includeHidden: true });
    const cookies = detail.hidden.find((h) => h.title === "Peanut Butter Banana Oat Cookies")!;
    expect(cookies.hits).toEqual([{ label: "Peanuts", ingredient: "peanut butter" }]);
    expect(detail.hidden.length).toBe(detail.hiddenCount);
    expect(r.exclusionCount).toBe(2);
    // Explain still works for a hidden recipe and shows the hit.
    const ex = await as(a).suggestions.explain({ id: await pancakesId(a) });
    expect(ex.exclusionHits.map((h) => h.ingredient)).toContain("milk");
  });

  it("does not see ingredients inside other ingredients (names only)", async () => {
    await as(a).preferences.addRestriction({ kind: "medical", label: "wheat" });
    const titles = (await as(a).suggestions.list()).suggestions.map((s) => s.title);
    expect(titles).toContain("Garlic Butter Spaghetti"); // pasta contains wheat; the filter cannot know
  });

  it("lowers the score for dislikes and shows the reason, without hiding", async () => {
    const before = find((await as(a).suggestions.list()).suggestions, "Garlic Butter Spaghetti");
    await as(a).preferences.addDislike({ label: "parmesan" });
    const after = find((await as(a).suggestions.list()).suggestions, "Garlic Butter Spaghetti");
    expect(after.dislikedIngredients).toEqual(["grated parmesan"]);
    expect(after.score).toBeCloseTo(Math.max(0, before.score - 0.1), 10);
  });
});

describe("household isolation and read-only behavior", () => {
  it("uses only the caller's own pantry, exclusions, and private recipes", async () => {
    const fresh = await as(b).suggestions.list();
    expect(fresh.pantryItemCount).toBe(0);
    expect(fresh.exclusionCount).toBe(0);
    expect(fresh.hiddenCount).toBe(0);
    expect(fresh.suggestions.map((s) => s.title)).not.toContain("Secret sauce toast");
    expect(fresh.suggestions.map((s) => s.title)).not.toContain("Untimed snack");
    expect(find(fresh.suggestions, "Fluffy Pancakes").counts.available).toBe(0); // A's milk is invisible to B
    const mineA = (await as(a).recipes.list({ scope: "mine" })).find(
      (r) => r.title === "Secret sauce toast",
    )!;
    await expect(as(b).suggestions.explain({ id: mineA.id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    const aView = await as(a).suggestions.list();
    expect(aView.pantryItemCount).toBeGreaterThan(0);
  });

  it("writes nothing", async () => {
    const before = await tableCounts();
    await as(a).suggestions.list({ includeHidden: true, servings: 3, maxMinutes: 60 });
    await as(a).suggestions.explain({ id: await pancakesId(a), servings: 9 });
    expect(await tableCounts()).toEqual(before);
  });

  it("rejects invalid servings and times", async () => {
    for (const bad of [
      { servings: 0 },
      { servings: 2.5 },
      { servings: 101 },
      { maxMinutes: 0 },
      { maxMinutes: 2000 },
    ]) {
      await expect(as(a).suggestions.list(bad as never)).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
    }
    await expect(
      as(a).suggestions.explain({ id: await pancakesId(a), servings: 1.5 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
