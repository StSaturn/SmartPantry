import { describe, expect, it } from "vitest";
import {
  addSource,
  canonicalShoppingAddInput,
  describeShoppingQuantity,
  findMergeTarget,
  mergeQuantities,
  parseQuantity,
  parseRecipeAmount,
  previewShortfall,
  quantityFromAmountText,
  quantityFromBase,
  toStoredQuantity,
  type MatchLineInput,
  type MeasurementSystem,
  type MergeableItem,
  type PantryEntry,
  type ShoppingQuantity,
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
const preview = (
  lines: MatchLineInput[],
  items: PantryEntry[],
  base = 4,
  target = 4,
  system: MeasurementSystem = "us_customary",
) => previewShortfall(lines, items, base, target, system);
const one = (
  l: MatchLineInput,
  items: PantryEntry[],
  base = 4,
  target = 4,
  system: MeasurementSystem = "us_customary",
) => {
  const p = preview([l], items, base, target, system);
  return p.offered[0] ?? p.covered[0]!;
};
const flour = (a: string, extra: Partial<PantryEntry> = {}) =>
  pantry("Flour", a, { ingredientId: "all-purpose-flour", ...extra });

describe("shortfall amounts", () => {
  it("is exactly need minus have: 3 cups needed, 1 cup on hand -> 2 cups", () => {
    const s = one(line("3 cups", "flour", "all-purpose-flour"), [flour("1 cup")]);
    expect(s).toMatchObject({ kind: "short", display: "2 cups", preselected: true });
    expect(s.amount).toEqual({ value: "473.176473", unit: "ml" });
  });

  it("covers, and never offers or goes negative, when the pantry has enough or more", () => {
    for (const have of ["3 cups", "5 cups", "10 cups"]) {
      const p = preview([line("3 cups", "flour", "all-purpose-flour")], [flour(have)]);
      expect(p.offered).toEqual([]);
      expect(p.covered[0]).toMatchObject({ kind: "covered", amount: null });
    }
  });

  it("buys the whole amount when the item is not in the pantry", () => {
    expect(one(line("1 1/2 cups", "flour", "all-purpose-flour"), [])).toMatchObject({
      kind: "short",
      display: "1 1/2 cups",
      preselected: true,
    });
  });

  it("recomputes from exact scaled amounts when servings change", () => {
    const items = [flour("2 cups")];
    const l = line("1 cup", "flour", "all-purpose-flour");
    expect(one(l, items, 4, 4).kind).toBe("covered");
    expect(one(l, items, 4, 12)).toMatchObject({ kind: "short", display: "1 cup" }); // needs 3, has 2
  });

  it("sums several pantry items and ignores archived ones", () => {
    const items = [flour("1 cup"), flour("1 cup"), flour("9 cups", { archived: true })];
    expect(one(line("3 cups", "flour", "all-purpose-flour"), items)).toMatchObject({
      kind: "short",
      display: "1 cup",
    });
  });

  it("converts units exactly and shows the user's measurement system", () => {
    const s = one(line("1 lb", "flour", "all-purpose-flour"), [flour("200 g")], 4, 4, "metric");
    expect(s).toMatchObject({ kind: "short", display: "254 g" }); // 453.59237 - 200
    // The same 253.59 g shortfall in US units is below a pound, so it is shown in ounces.
    expect(one(line("1 lb", "flour", "all-purpose-flour"), [flour("200 g")]).display).toMatch(
      / oz$/,
    );
  });

  it("handles counts, dozens, and a kept noun", () => {
    const eggs = (a: string) => pantry("Eggs", a, { ingredientId: "eggs" });
    expect(one(line("3", "eggs", "eggs"), [eggs("1 egg")])).toMatchObject({
      kind: "short",
      display: "2",
      amount: { value: "2", unit: "each" },
    });
    expect(one(line("3 large", "eggs", "eggs"), [])).toMatchObject({
      display: "3 large",
      unitWord: "large",
    });
    expect(one(line("3", "eggs", "eggs"), [eggs("1 dozen")]).kind).toBe("covered");
  });

  it("buys a range up to its high end", () => {
    expect(one(line("2-3 tbsp", "honey", "honey"), [])).toMatchObject({
      kind: "short",
      display: "3 tbsp",
    });
    expect(
      one(line("2-3 tbsp", "honey", "honey"), [
        pantry("Honey", "1 tbsp", { ingredientId: "honey" }),
      ]),
    ).toMatchObject({ kind: "short", display: "2 tbsp" });
  });
});

describe("uncertain pantry amounts are offered unchecked with the full need", () => {
  it("half a bag, approximate, and incomparable units", () => {
    const l = line("1 cup", "flour", "all-purpose-flour");
    const half = one(l, [flour("half a bag")]);
    expect(half).toMatchObject({ kind: "approximate", display: "up to 1 cup", preselected: false });
    expect(half.note).toMatch(/may not need all of this/i);
    expect(half.note).not.toMatch(/you have \d/);
    expect(one(l, [flour("about 3 cups")]).kind).toBe("approximate");
    expect(one(l, [flour("2 lb")])).toMatchObject({ kind: "approximate", preselected: false });
  });

  it("subtracts only what is known exactly", () => {
    const s = one(line("3 cups", "flour", "all-purpose-flour"), [
      flour("1 cup"),
      flour("half a bag"),
    ]);
    expect(s).toMatchObject({ kind: "approximate", display: "up to 2 cups", preselected: false });
  });

  it("offers a name-only match as approximate", () => {
    expect(one(line("1 cup", "grandma's mix"), [pantry("Grandma's mix", "5 cups")]).kind).toBe(
      "approximate",
    );
  });
});

describe("text lines", () => {
  it("are offered only when missing, never pre-selected, and covered when in the pantry", () => {
    const salt = pantry("Salt", "", { ingredientId: "salt" });
    expect(one(line("to taste", "salt", "salt"), [])).toMatchObject({
      kind: "text",
      amount: null,
      display: "to taste",
      preselected: false,
    });
    expect(one(line("to taste", "salt", "salt"), [salt]).kind).toBe("covered");
  });
});

describe("preview summary", () => {
  it("counts what to buy, what to check, and what is covered", () => {
    const p = preview(
      [
        line("3 cups", "flour", "all-purpose-flour", 1),
        line("1 cup", "rice", "white-rice", 2),
        line("1", "egg", "eggs", 3),
        line("to taste", "salt", "salt", 4),
      ],
      [
        flour("1 cup"),
        pantry("Rice", "half a bag", { ingredientId: "white-rice" }),
        pantry("Eggs", "6 eggs", { ingredientId: "eggs" }),
      ],
    );
    expect(p.summary).toBe("1 to buy, 2 to check, 1 covered by your pantry.");
    expect(p.offered.map((l) => l.kind)).toEqual(["short", "approximate", "text"]);
  });
});

const q = (amount: string): ShoppingQuantity => {
  const r = quantityFromAmountText(amount);
  if (!r.ok) throw new Error(amount);
  return r.value;
};
const item = (
  id: string,
  name: string,
  amount: string,
  over: Partial<MergeableItem> = {},
): MergeableItem => ({
  id,
  name,
  ingredientId: null,
  quantity: q(amount),
  checked: false,
  ...over,
});

describe("quantities for list items", () => {
  it("stores typed amounts normalized and keeps the original text", () => {
    expect(q("2 lb")).toMatchObject({ value: "907.18474", unit: "g", originalText: "2 lb" });
    expect(describeShoppingQuantity(q("2 lb"), "us_customary")).toBe("2 lb");
    expect(describeShoppingQuantity(q("2 lb"), "metric")).toBe("907 g");
    expect(describeShoppingQuantity(q("3 large"), "us_customary")).toBe("3 large");
    expect(describeShoppingQuantity(q("about 2 cups"), "us_customary")).toBe("about 2 cups");
  });
  it("keeps ranges, text, and blanks as text without inventing numbers", () => {
    expect(q("2-3 cups")).toMatchObject({ value: null, originalText: "2-3 cups" });
    expect(q("a few")).toMatchObject({ value: null, originalText: "a few" });
    expect(q("")).toMatchObject({ value: null, originalText: "" });
    expect(describeShoppingQuantity(q("a few"), "metric")).toBe("a few");
    expect(quantityFromAmountText("8 oz")).toEqual({ ok: false, error: "ambiguous_unit" });
    expect(quantityFromAmountText("-1 cup")).toEqual({ ok: false, error: "invalid_amount" });
  });
  it("builds from a shortfall amount and marks approximate ones", () => {
    const x = quantityFromBase({ value: "473.176473", unit: "ml" }, { approximate: true });
    expect(describeShoppingQuantity(x, "us_customary")).toBe("about 2 cups");
  });
});

describe("merging", () => {
  it("adds compatible amounts exactly and keeps the first item's identity", () => {
    expect(mergeQuantities(q("1 cup"), q("1/2 cup"))).toMatchObject({
      value: "354.88235475",
      unit: "ml",
    });
    expect(
      describeShoppingQuantity(mergeQuantities(q("1 cup"), q("1/2 cup"))!, "us_customary"),
    ).toBe("1 1/2 cups");
    expect(
      describeShoppingQuantity(mergeQuantities(q("1 lb"), q("8 oz wt"))!, "us_customary"),
    ).toBe("1 1/2 lb");
    expect(describeShoppingQuantity(mergeQuantities(q("2 tbsp"), q("1 cup"))!, "metric")).toBe(
      "266 ml",
    );
  });
  it("never merges mass with volume, or a number with an amountless item, or different nouns", () => {
    expect(mergeQuantities(q("1 cup"), q("1 lb"))).toBeNull();
    expect(mergeQuantities(q("1 cup"), q(""))).toBeNull();
    expect(mergeQuantities(q("3 large"), q("2 small"))).toBeNull();
    expect(mergeQuantities(q(""), q(""))).toEqual(q(""));
  });
  it("marks a merge approximate if either side is", () => {
    expect(mergeQuantities(q("1 cup"), q("about 1 cup"))!.approximate).toBe(true);
  });
  it("finds the unchecked item with the same ingredient, or the same name when unlinked", () => {
    const items = [
      item("a", "Flour", "1 cup", { ingredientId: "all-purpose-flour" }),
      item("b", "Grandma's mix", "1 cup"),
      item("c", "Rice", "1 cup", { ingredientId: "white-rice", checked: true }),
    ];
    const target = (name: string, ingredientId: string | null, amount: string) =>
      findMergeTarget(items, { name, ingredientId, quantity: q(amount) })?.id ?? null;
    expect(target("all-purpose flour", "all-purpose-flour", "2 cups")).toBe("a");
    expect(target("Grandma's Mix", null, "2 cups")).toBe("b");
    expect(target("rice", "white-rice", "1 cup")).toBeNull(); // checked: a bought item is never changed
    expect(target("flour", "all-purpose-flour", "1 lb")).toBeNull(); // mass vs volume
    expect(target("bread flour", "bread-flour", "1 cup")).toBeNull(); // different ingredient
    expect(target("flour", "all-purpose-flour", "")).toBeNull();
  });
  it("records each recipe and serving count once", () => {
    const s1 = addSource([], { recipeId: "r1", title: "Pancakes", servings: 4 });
    const s2 = addSource(s1, { recipeId: "r1", title: "Pancakes", servings: 4 });
    const s3 = addSource(s2, { recipeId: "r1", title: "Pancakes", servings: 6 });
    expect(s2).toHaveLength(1);
    expect(s3).toHaveLength(2);
  });
});

describe("canonicalShoppingAddInput (task 019)", () => {
  it("ignores position order and duplicates, and distinguishes recipe, servings, and positions", () => {
    const base = canonicalShoppingAddInput("r1", 4, [1, 2, 3]);
    expect(canonicalShoppingAddInput("r1", 4, [3, 1, 2, 2, 1])).toBe(base);
    expect(canonicalShoppingAddInput("r1", 4, [1, 2])).not.toBe(base);
    expect(canonicalShoppingAddInput("r1", 6, [1, 2, 3])).not.toBe(base);
    expect(canonicalShoppingAddInput("r2", 4, [1, 2, 3])).not.toBe(base);
    expect(base).toBe("r1|4|1,2,3");
  });

  it("sorts numerically, not as text", () => {
    expect(canonicalShoppingAddInput("r", 1, [10, 9, 2])).toBe("r|1|2,9,10");
  });
});
