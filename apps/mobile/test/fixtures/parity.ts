import { parsePackageSize, parseQuantity, toStoredQuantity } from "@smartpantry/domain";
import type { AppRouter } from "@smartpantry/api";
import type { inferRouterOutputs } from "@trpc/server";

// Types come straight from the router, not from mobile source: the web test imports this file too.
type Out = inferRouterOutputs<AppRouter>;
type PantryList = Out["pantry"]["list"];
type SuggestionsResult = Out["suggestions"]["list"];
type ShoppingResult = Out["shopping"]["get"];

/** One shared fixture set: the web renders it (Vitest) to produce the goldens, mobile view-models are compared to them (Jest). */
const stored = (text: string) => toStoredQuantity(parseQuantity(text));
const size = (text: string) => {
  const r = parsePackageSize(text);
  if (!r.ok) throw new Error(text);
  return r.value;
};
const item = (over: Record<string, unknown>) => ({
  category: "baking",
  locationId: "l1",
  ingredientId: "all-purpose-flour",
  linked: true,
  expiryDate: null,
  notes: null,
  archived: false,
  packageSize: null,
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...over,
});

export const pantryFixture = [
  item({
    id: "p1",
    name: "Flour",
    quantity: stored("2 lb"),
    expiryDate: "2026-12-01",
    notes: "Bulk bin",
    packageSize: size("5 lb"),
  }),
  item({
    id: "p2",
    name: "Mystery sauce",
    ingredientId: null,
    linked: false,
    quantity: stored("about 1 cup"),
  }),
  item({ id: "p3", name: "Rice", ingredientId: "white-rice", quantity: stored("450 g") }),
  item({ id: "p4", name: "Salt", quantity: stored("a pinch") }),
] as unknown as PantryList;

const verdict = (over: Record<string, unknown> = {}) => ({
  status: "no_data",
  missing: [],
  unknown: [],
  optionalLacking: [],
  preferredUsed: [],
  ...over,
});
const suggestion = (over: Record<string, unknown>) => ({
  recipeId: "r1",
  visibility: "curated",
  title: "Fluffy Pancakes",
  description: null,
  dietaryTags: ["vegetarian"],
  baseServings: 4,
  servings: 4,
  totalMinutes: 25,
  timeGiven: true,
  score: 0.75,
  scorePercent: 75,
  counts: { available: 6, uncertain: 1, missing: 1, total: 8 },
  summary: "6 of 8 ingredients available, 1 uncertain, 1 missing.",
  dislikedIngredients: [],
  equipment: verdict(),
  equipmentUnreviewed: false,
  ...over,
});
const base = {
  hiddenCount: 0,
  hidden: [],
  equipmentHiddenCount: 0,
  equipmentHidden: [],
  pantryItemCount: 7,
  exclusionCount: 0,
};

export const suggestionsFixtures = {
  base: {
    ...base,
    suggestions: [
      suggestion({}),
      suggestion({
        recipeId: "r2",
        visibility: "own",
        title: "Quick Eggs",
        scorePercent: 40,
        summary: "2 of 5 ingredients available, 3 missing.",
        timeGiven: false,
        totalMinutes: null,
        dietaryTags: [],
        dislikedIngredients: ["parmesan"],
      }),
    ],
  },
  exclusions: {
    ...base,
    exclusionCount: 2,
    hiddenCount: 3,
    equipmentHiddenCount: 1,
    suggestions: [suggestion({})],
  },
  exclusionsNoneHidden: {
    ...base,
    exclusionCount: 1,
    hiddenCount: 0,
    suggestions: [suggestion({})],
  },
  emptyPantry: { ...base, pantryItemCount: 0, suggestions: [] },
  noMatch: { ...base, suggestions: [] },
} as unknown as Record<
  "base" | "exclusions" | "exclusionsNoneHidden" | "emptyPantry" | "noMatch",
  SuggestionsResult
>;

const qty = (value: string | null, unit: string | null, over: Record<string, unknown> = {}) => ({
  value,
  unit,
  unitWord: null,
  approximate: false,
  originalText: "",
  ...over,
});
const line = (over: Record<string, unknown>) => ({
  ingredientId: null,
  checked: false,
  edited: false,
  sources: [],
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...over,
});

export const shoppingFixtures = {
  us: {
    measurementSystem: "us_customary",
    items: [
      line({
        id: "s1",
        name: "Flour",
        quantity: qty("453.592", "g"),
        sources: [{ recipeId: "r1", title: "Fluffy Pancakes", servings: 4 }],
      }),
      line({
        id: "s2",
        name: "Napkins",
        quantity: qty(null, null, { originalText: "1" }),
        edited: true,
      }),
      line({
        id: "s3",
        name: "Eggs",
        quantity: qty("6", "each"),
        edited: true,
        sources: [
          { recipeId: "r1", title: "Fluffy Pancakes", servings: 4 },
          { recipeId: "r2", title: "Quick Eggs", servings: 2 },
        ],
      }),
      line({ id: "s4", name: "Milk", quantity: qty("500", "ml"), checked: true }),
    ],
  },
  metric: {
    measurementSystem: "metric",
    items: [line({ id: "s5", name: "Sugar", quantity: qty("200", "g") })],
  },
  empty: { measurementSystem: "us_customary", items: [] },
} as unknown as Record<"us" | "metric" | "empty", ShoppingResult>;
