import { describe, expect, it } from "vitest";
import {
  adjustStoredQuantity,
  applyInventoryEvent,
  classifyEdit,
  describeStoredQuantity,
  diffItemState,
  findDuplicates,
  invertChange,
  matchIngredient,
  normalizeName,
  parseQuantity,
  replayInventoryEvents,
  toStoredQuantity,
  withFullness,
  type IngredientRef,
  type InventoryChange,
  type PantryItemState,
} from "../src";

const stored = (text: string) => toStoredQuantity(parseQuantity(text));

describe("stored quantity", () => {
  it("normalizes 2 lb to grams exactly and keeps the original text", () => {
    const s = stored("2 lb");
    expect(s).toMatchObject({
      value: "907.18474",
      unit: "g",
      displayUnit: "lb",
      originalText: "2 lb",
      confidence: "confirmed",
    });
    const d = describeStoredQuantity(s);
    expect(d.primary).toBe("2 lb");
    expect(d.normalized).toBe("907.18 g");
    expect(d.approximate).toBe(false);
  });

  it("stores 'half a bag of rice' as estimated with no invented number", () => {
    const s = stored("half a bag of rice");
    expect(s).toMatchObject({
      value: null,
      unit: null,
      fullness: "half",
      confidence: "estimated",
      originalText: "half a bag of rice",
    });
    const d = describeStoredQuantity(s);
    expect(d.approximate).toBe(true);
    expect(d.primary).toBe("About half full");
    expect(d.primary).not.toMatch(/\d/);
  });

  it("keeps decimal strings exact (no floating point)", () => {
    const s = stored("1/4 cup");
    expect(s.value).toBe("59.147059125");
    expect(typeof s.value).toBe("string");
    expect(stored("0.1 g").value).toBe("0.1");
  });

  it("normalizes dozens to each and counts as inferred", () => {
    expect(stored("2 dozen")).toMatchObject({ value: "24", unit: "each", displayUnit: "dozen" });
    expect(stored("3 onions")).toMatchObject({ value: "3", unit: "each", confidence: "inferred" });
  });

  it("applies an explicit fullness only when there is no number", () => {
    expect(withFullness(parseQuantity("rice"), "mostly_full").fullness).toBe("mostly_full");
    expect(withFullness(parseQuantity("2 lb"), "half").fullness).toBe("unknown");
    expect(withFullness(parseQuantity("rice"), "unknown").fullness).toBe("unknown");
    expect(withFullness(parseQuantity("rice"), "low").value).toBeNull();
  });

  it("describes an unparseable amount using the user's words", () => {
    expect(describeStoredQuantity(stored("a bunch")).primary).toBe("a bunch");
    expect(describeStoredQuantity(stored("")).primary).toBe("Amount unknown");
  });

  it("flags an ambiguous ounce rather than guessing", () => {
    const s = stored("8 oz");
    expect(s.unit).toBeNull();
    expect(s.issues).toContain("ambiguous_unit");
  });
});

describe("adjustStoredQuantity", () => {
  it("steps by one display unit and rewrites the visible text", () => {
    const up = adjustStoredQuantity(stored("2 lb"), 1);
    expect(up.ok && up.value.value).toBe("1360.77711");
    expect(up.ok && up.value.originalText).toBe("3 lb");
    const down = adjustStoredQuantity(stored("2 lb"), -1);
    expect(down.ok && down.value.value).toBe("453.59237");
  });

  it("never goes below zero", () => {
    const r = adjustStoredQuantity(stored("1/2 lb"), -1);
    expect(r.ok && r.value.value).toBe("0");
  });

  it("steps counts by one", () => {
    const r = adjustStoredQuantity(stored("4 eggs"), -1);
    expect(r.ok && r.value.value).toBe("3");
  });

  it("moves approximate items along the fullness scale and stops at the ends", () => {
    const half = stored("half a bag of rice");
    const up = adjustStoredQuantity(half, 1);
    expect(up.ok && up.value.fullness).toBe("mostly_full");
    const down = adjustStoredQuantity(half, -1);
    expect(down.ok && down.value.fullness).toBe("low");
    const empty = adjustStoredQuantity(stored("empty"), -1);
    expect(empty.ok && empty.value.fullness).toBe("empty");
    expect(up.ok && up.value.value).toBeNull();
  });

  it("refuses to adjust an unknown amount", () => {
    expect(adjustStoredQuantity(stored("a bunch"), 1)).toEqual({
      ok: false,
      error: "not_adjustable",
    });
  });
});

const base: PantryItemState = {
  name: "Flour",
  category: "baking",
  locationId: "loc-1",
  ingredientId: "all-purpose-flour",
  quantity: stored("2 lb"),
  expiryDate: null,
  notes: null,
  archived: false,
};

describe("event projection", () => {
  const add: InventoryChange = { type: "add", before: {}, after: base };

  it("replays events into the current state", () => {
    const next = {
      ...base,
      quantity: adjustStoredQuantity(base.quantity, 1).ok
        ? (adjustStoredQuantity(base.quantity, 1) as { value: PantryItemState["quantity"] }).value
        : base.quantity,
    };
    const adjust: InventoryChange = { type: "adjust", ...diffItemState(base, next) };
    const archive: InventoryChange = {
      type: "archive",
      before: { archived: false },
      after: { archived: true },
    };
    const r = replayInventoryEvents([add, adjust, archive]);
    expect(r.ok && r.value).toEqual({ ...next, archived: true });
  });

  it("rejects malformed streams", () => {
    expect(replayInventoryEvents([])).toMatchObject({ ok: false });
    expect(
      applyInventoryEvent(null, { type: "adjust", before: {}, after: { notes: "x" } }),
    ).toMatchObject({ ok: false, error: "missing_base_state" });
    expect(
      applyInventoryEvent(null, { type: "add", before: {}, after: { name: "x" } }),
    ).toMatchObject({ ok: false, error: "invalid_event" });
    expect(applyInventoryEvent(base, add)).toMatchObject({ ok: false, error: "invalid_event" });
  });

  it("diffs only changed fields and classifies edits", () => {
    const d = diffItemState(base, { ...base, notes: "top shelf" });
    expect(d).toEqual({ before: { notes: null }, after: { notes: "top shelf" } });
    expect(classifyEdit(d.after)).toBe("correct");
    expect(classifyEdit({ quantity: base.quantity })).toBe("adjust");
  });

  it("inverts changes so undo restores the previous state", () => {
    const edited = { ...base, notes: "x", archived: true };
    const change: InventoryChange = { type: "correct", ...diffItemState(base, edited) };
    const undone = applyInventoryEvent(edited, invertChange(change));
    expect(undone.ok && undone.value).toEqual(base);
    expect(
      invertChange({ type: "archive", before: { archived: false }, after: { archived: true } })
        .type,
    ).toBe("restore");
    expect(
      invertChange({ type: "restore", before: { archived: true }, after: { archived: false } })
        .type,
    ).toBe("archive");
    expect(invertChange(add).after).toEqual({ archived: true });
  });
});

const ingredients: IngredientRef[] = [
  {
    id: "all-purpose-flour",
    name: "All-purpose flour",
    category: "baking",
    aliases: ["flour", "plain flour"],
  },
  { id: "bread-flour", name: "Bread flour", category: "baking", aliases: [] },
  { id: "tomato", name: "Tomato", category: "produce", aliases: ["tomatoes"] },
  {
    id: "yellow-onion",
    name: "Yellow onion",
    category: "produce",
    aliases: ["onion", "cooking onion"],
  },
];

describe("ingredient matching", () => {
  it("normalizes case, accents, punctuation, and plurals", () => {
    expect(normalizeName("  Jalapeños! ")).toBe("jalapeno");
    expect(normalizeName("Tomatoes")).toBe("tomato");
    expect(normalizeName("Cherries")).toBe("cherry");
    // Stems need not be real words, only consistent between query and data.
    expect(normalizeName("Molasses")).toBe(normalizeName("molasses"));
    expect(normalizeName("Eggs")).toBe(normalizeName("egg"));
  });

  it("links on an exact alias and ranks suggestions", () => {
    expect(matchIngredient("Flour", ingredients).exact?.id).toBe("all-purpose-flour");
    expect(matchIngredient("tomatoes", ingredients).exact?.id).toBe("tomato");
    const m = matchIngredient("flo", ingredients);
    expect(m.exact).toBeNull();
    expect(m.suggestions.map((s) => s.id)).toEqual(["all-purpose-flour", "bread-flour"]);
  });

  it("leaves unknown names unlinked and unsuggested", () => {
    const m = matchIngredient("grandma's secret blend", ingredients);
    expect(m).toEqual({ exact: null, suggestions: [] });
    expect(matchIngredient("   ", ingredients).suggestions).toEqual([]);
  });

  it("matches by word start across tokens", () => {
    expect(matchIngredient("onion yellow", ingredients).suggestions[0]?.id).toBe("yellow-onion");
  });
});

describe("duplicate hints", () => {
  const items = [
    { id: "a", name: "Flour", ingredientId: "all-purpose-flour", archived: false },
    { id: "b", name: "Old flour", ingredientId: "all-purpose-flour", archived: true },
    { id: "c", name: "Mystery spice", ingredientId: null, archived: false },
  ];
  it("finds active items with the same ingredient or normalized name", () => {
    expect(
      findDuplicates(items, { name: "AP flour", ingredientId: "all-purpose-flour" }).map(
        (i) => i.id,
      ),
    ).toEqual(["a"]);
    expect(
      findDuplicates(items, { name: "mystery spices", ingredientId: null }).map((i) => i.id),
    ).toEqual(["c"]);
  });
  it("ignores archived items, the item itself, and empty names", () => {
    expect(findDuplicates(items, { name: "x", ingredientId: "all-purpose-flour" }, "a")).toEqual(
      [],
    );
    expect(findDuplicates(items, { name: "  ", ingredientId: null })).toEqual([]);
  });
});
