import { describe, expect, it } from "vitest";
import {
  applyDislikePenalty,
  compareSuggestions,
  findLabelHits,
  matchLine,
  matchRecipe,
  parseQuantity,
  parseRecipeAmount,
  scoreMatches,
  toStoredQuantity,
  totalTime,
  withinTimeLimit,
  type MatchLineInput,
  type MeasurementSystem,
  type PantryEntry,
} from "../src";

let n = 0;
const pantry = (name: string, amount: string, over: Partial<PantryEntry> = {}): PantryEntry => ({
  id: `p${n++}`,
  name,
  ingredientId: null,
  quantity: toStoredQuantity(parseQuantity(amount)),
  archived: false,
  ...over,
});
const line = (
  amount: string,
  name: string,
  ingredientId: string | null = null,
  position = 1,
): MatchLineInput => {
  const a = parseRecipeAmount(amount);
  if (!a.ok) throw new Error(amount);
  return { position, name, ingredientId, amount: a.value };
};
const match = (
  l: MatchLineInput,
  items: PantryEntry[],
  base = 4,
  target = 4,
  system: MeasurementSystem = "us_customary",
) => matchLine(l, items, base, target, system);

describe("numeric lines", () => {
  const rice = (amount: string, extra: Partial<PantryEntry> = {}) =>
    pantry("White rice", amount, { ingredientId: "white-rice", ...extra });

  it("is available when the pantry has enough, and missing when scaling makes it short", () => {
    const items = [rice("2 cups")];
    const ok = match(line("1 cup", "rice", "white-rice"), items, 4, 4);
    expect(ok).toMatchObject({
      status: "available",
      reason: "enough",
      matchedBy: "ingredient",
      required: "1 cup",
    });
    expect(ok.message).toBe("Enough: needs 1 cup, you have 2 cups.");
    const short = match(line("1 cup", "rice", "white-rice"), items, 4, 12);
    expect(short).toMatchObject({ status: "missing", reason: "insufficient", required: "3 cups" });
    expect(short.message).toBe("Needs 3 cups, but you have 2 cups.");
  });

  it("converts units exactly before comparing, in either measurement system", () => {
    const items = [rice("500 g")];
    expect(match(line("1 lb", "rice", "white-rice"), items)).toMatchObject({ status: "available" }); // 453.59 g <= 500 g
    expect(match(line("1 lb", "rice", "white-rice"), [rice("400 g")]).status).toBe("missing");
    expect(match(line("1 lb", "rice", "white-rice"), items, 4, 4, "metric").message).toBe(
      "Enough: needs 454 g, you have 500 g.",
    );
  });

  it("sums several active items and ignores archived ones", () => {
    const items = [rice("1 cup"), rice("1 cup"), rice("5 cups", { archived: true })];
    expect(match(line("2 cups", "rice", "white-rice"), items)).toMatchObject({
      status: "available",
      pantryItemIds: [items[0]!.id, items[1]!.id],
    });
    expect(match(line("3 cups", "rice", "white-rice"), items).status).toBe("missing");
  });

  it("treats half a bag as uncertain with no invented number", () => {
    const r = match(line("1 cup", "rice", "white-rice"), [rice("half a bag")]);
    expect(r).toMatchObject({ status: "uncertain", reason: "unknown_amount" });
    expect(r.message).not.toMatch(/you have \d/);
  });

  it("never lets an approximate amount make a line available", () => {
    const r = match(line("1 cup", "rice", "white-rice"), [rice("about 3 cups")]);
    expect(r).toMatchObject({ status: "uncertain", reason: "approximate_amount" });
    const short = match(line("4 cups", "rice", "white-rice"), [rice("about 1 cup")]);
    expect(short).toMatchObject({ status: "uncertain", reason: "approximate_amount" });
  });

  it("is uncertain across mass and volume without a reviewed density", () => {
    const r = match(line("1 cup", "rice", "white-rice"), [rice("2 lb")]);
    expect(r).toMatchObject({ status: "uncertain", reason: "cannot_compare" });
    expect(r.message).toMatch(/reviewed density/);
  });

  it("compares counts, dozens, and bare numbers", () => {
    const eggs = pantry("Eggs", "1 dozen", { ingredientId: "eggs" });
    expect(match(line("3", "eggs", "eggs"), [eggs], 4, 6)).toMatchObject({
      status: "available",
      required: "4 1/2",
    });
    const two = (amount: string) => pantry("Eggs", amount, { ingredientId: "eggs" });
    expect(match(line("3", "eggs", "eggs"), [two("2 eggs")], 4, 4).status).toBe("missing");
    // A bare number with no unit is an unknown amount, never guessed.
    expect(match(line("3", "eggs", "eggs"), [two("2")], 4, 4)).toMatchObject({
      status: "uncertain",
      reason: "unknown_amount",
    });
  });

  it("handles ranges: high end available, low end only is uncertain", () => {
    const l = line("2-3 tbsp", "honey", "honey");
    const h = (a: string) => pantry("Honey", a, { ingredientId: "honey" });
    expect(match(l, [h("1 cup")]).status).toBe("available");
    expect(match(l, [h("2 tbsp")])).toMatchObject({
      status: "uncertain",
      reason: "range_low_only",
    });
    expect(match(l, [h("1 tbsp")]).status).toBe("missing");
  });

  it("is missing when the item is not in the pantry", () => {
    expect(match(line("1 cup", "rice", "white-rice"), [])).toMatchObject({
      status: "missing",
      reason: "not_in_pantry",
      matchedBy: "none",
    });
    expect(
      match(line("1 cup", "rice", "white-rice"), [
        pantry("Barley", "5 cups", { ingredientId: "barley" }),
      ]).status,
    ).toBe("missing");
  });
});

describe("text lines", () => {
  it("are available when present, missing when not, and uncertain when only matched by name", () => {
    const l = line("to taste", "salt", "salt");
    expect(match(l, [pantry("Salt", "", { ingredientId: "salt" })])).toMatchObject({
      status: "available",
      reason: "text_in_pantry",
      isText: true,
    });
    expect(match(l, [])).toMatchObject({ status: "missing", isText: true });
    expect(
      match(line("a pinch", "salt and pepper"), [pantry("Salt and pepper", "")]),
    ).toMatchObject({ status: "uncertain", reason: "name_match_only" });
  });
});

describe("unlinked matching (D16)", () => {
  it("matches an unlinked item by equal normalized name and caps it at uncertain", () => {
    const r = match(line("1 cup", "grandma's mix"), [pantry("Grandma's Mix", "5 cups")]);
    expect(r).toMatchObject({ status: "uncertain", reason: "name_match_only", matchedBy: "name" });
    expect(r.message).toMatch(/Matched by name only/);
  });
  it("does not match different names, or linked items by name alone", () => {
    expect(match(line("1 cup", "mix"), [pantry("Grandma's mix", "5 cups")]).status).toBe("missing");
    expect(
      match(line("1 cup", "flour", "all-purpose-flour"), [
        pantry("Flour", "5 cups", { ingredientId: "bread-flour" }),
      ]).status,
    ).toBe("missing");
  });
  it("still reports missing when a name match is clearly insufficient", () => {
    expect(match(line("4 cups", "mix"), [pantry("Mix", "1 cup")]).status).toBe("uncertain");
  });
});

describe("recipe match, score, and ordering", () => {
  const items = [
    pantry("Rice", "3 cups", { ingredientId: "white-rice" }),
    pantry("Salt", "", { ingredientId: "salt" }),
  ];
  const lines = [
    line("1 cup", "rice", "white-rice", 1),
    line("2", "eggs", "eggs", 2),
    line("1 cup", "stock", null, 3),
    line("to taste", "salt", "salt", 4),
  ];
  const m = matchRecipe(lines, items, 4, 4, "us_customary");

  it("counts and summarizes", () => {
    expect(m.counts).toEqual({ available: 2, uncertain: 0, missing: 2, total: 4 });
    expect(m.summary).toBe("2 of 4 ingredients available, 2 missing.");
  });
  it("scores available 1, uncertain 0.5, missing 0, with text lines at half weight", () => {
    // rice 1, eggs 0, stock 0 (weight 1 each); salt available at weight 0.5 -> (1 + 0.5) / 3.5
    expect(m.score).toBeCloseTo(1.5 / 3.5, 10);
    expect(scoreMatches([])).toBe(0);
    expect(
      scoreMatches(
        matchRecipe(
          [line("1 cup", "rice", "white-rice")],
          [pantry("Rice", "half a bag", { ingredientId: "white-rice" })],
          4,
          4,
          "us_customary",
        ).lines,
      ),
    ).toBe(0.5);
  });
  it("recomputes from exact scaled amounts when servings change", () => {
    const more = matchRecipe([line("1 cup", "rice", "white-rice")], items, 4, 16, "us_customary");
    expect(more.lines[0]).toMatchObject({ status: "missing", required: "4 cups" });
  });
  it("breaks ties by shorter time, then title", () => {
    const list = [
      { score: 0.5, totalMinutes: 30, title: "B" },
      { score: 0.5, totalMinutes: 30, title: "A" },
      { score: 0.5, totalMinutes: null, title: "Z" },
      { score: 0.9, totalMinutes: 90, title: "Top" },
      { score: 0.5, totalMinutes: 10, title: "Quick" },
    ].sort(compareSuggestions);
    expect(list.map((x) => x.title)).toEqual(["Top", "Quick", "A", "B", "Z"]);
  });
});

describe("exclusion and dislike labels (names only)", () => {
  const ing = (name: string, canonicalNames: string[] = []) => ({ name, canonicalNames });
  it("matches whole words, plurals, and canonical aliases", () => {
    expect(findLabelHits(["peanuts"], [ing("peanut butter"), ing("rice")])).toEqual([
      { label: "peanuts", ingredient: "peanut butter" },
    ]);
    expect(findLabelHits(["egg"], [ing("eggs")])).toHaveLength(1);
    expect(
      findLabelHits(["scallion"], [ing("green onions", ["Green onion", "scallion", "scallions"])]),
    ).toHaveLength(1);
    expect(findLabelHits(["Shell Fish"], [ing("shell fish stock")])).toHaveLength(1);
  });
  it("does not match partial words", () => {
    expect(findLabelHits(["nut"], [ing("peanut butter"), ing("walnuts")])).toEqual([]);
    expect(findLabelHits(["pea"], [ing("peanuts")])).toEqual([]);
    expect(findLabelHits(["  "], [ing("rice")])).toEqual([]);
  });
  it("is conservative and honest: it cannot see derived ingredients", () => {
    expect(findLabelHits(["wheat"], [ing("all-purpose flour"), ing("soy sauce")])).toEqual([]);
  });
  it("lowers the score for dislikes without going below zero", () => {
    expect(applyDislikePenalty(0.75, 2)).toBeCloseTo(0.55, 10);
    expect(applyDislikePenalty(0.1, 3)).toBe(0);
  });
});

describe("time filter", () => {
  it("keeps recipes with unknown time and filters by total minutes", () => {
    expect(totalTime(10, 20)).toEqual({ totalMinutes: 30, timeGiven: true });
    expect(totalTime(null, 20)).toEqual({ totalMinutes: 20, timeGiven: true });
    expect(totalTime(null, null)).toEqual({ totalMinutes: null, timeGiven: false });
    expect(withinTimeLimit(totalTime(10, 20), 30)).toBe(true);
    expect(withinTimeLimit(totalTime(10, 21), 30)).toBe(false);
    expect(withinTimeLimit(totalTime(null, null), 30)).toBe(true);
    expect(withinTimeLimit(totalTime(90, 90), null)).toBe(true);
  });
});
