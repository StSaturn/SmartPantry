import { describe, expect, it } from "vitest";
import {
  D,
  UNITS,
  applyInventoryEvent,
  canonicalCookInput,
  deductQuantity,
  diffItemState,
  mergeAllocations,
  parseQuantity,
  parseRecipeAmount,
  proposeDeductions,
  replayInventoryEvents,
  toStoredQuantity,
  validateCook,
  type DeductionItem,
  type LockedItem,
  type MatchLineInput,
  type PantryItemState,
} from "../src";

let n = 0;
const item = (
  name: string,
  amount: string,
  over: Partial<DeductionItem> & { ingredientId?: string | null } = {},
): DeductionItem => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
  name,
  ingredientId: name,
  quantity: toStoredQuantity(parseQuantity(amount)),
  archived: false,
  expiryDate: null,
  createdAt: `2026-01-01T00:00:${String(n % 60).padStart(2, "0")}Z`,
  ...over,
});
const line = (
  amount: string,
  name: string,
  position = 1,
  ingredientId: string | null = name,
): MatchLineInput => {
  const a = parseRecipeAmount(amount);
  if (!a.ok) throw new Error(amount);
  return { position, name, ingredientId, amount: a.value };
};
const run = (lines: MatchLineInput[], items: DeductionItem[], base = 4, target = 4) =>
  proposeDeductions(lines, items, base, target, "metric");
const only = (l: MatchLineInput, items: DeductionItem[], base = 4, target = 4) =>
  run([l], items, base, target).lines[0]!;

describe("proposeDeductions: what is proposed", () => {
  it("proposes the scaled amount, pre-selected, when the pantry holds enough (AC1)", () => {
    const rice = item("rice", "3 kg");
    const l = only(line("2 kg", "rice"), [rice]);
    expect(l).toMatchObject({ kind: "deduct", preselected: true });
    expect(l.allocations).toEqual([
      expect.objectContaining({ pantryItemId: rice.id, value: "2000", unit: "g" }),
    ]);
  });

  it("recomputes from exact scaled amounts when servings change (AC3)", () => {
    const milk = item("milk", "1 l");
    const at4 = only(line("1/3 cup", "milk"), [milk], 4, 4);
    const at6 = only(line("1/3 cup", "milk"), [milk], 4, 6);
    expect(new D(at6.allocations[0]!.value).toString()).toBe(
      new D(UNITS.cup.toBase).times("0.5").toString(),
    );
    expect(new D(at4.allocations[0]!.value).lessThan(new D(at6.allocations[0]!.value))).toBe(true);
    const us = proposeDeductions([line("1/3 cup", "milk")], [milk], 4, 6, "us_customary");
    expect(us.lines[0]!.allocations[0]!.display).toBe("1/2 cup");
  });

  it("converts within a dimension and never across mass and volume (AC4)", () => {
    const flour = item("flour", "2 lb");
    const byMass = only(line("500 g", "flour"), [flour]);
    expect(byMass.kind).toBe("deduct");
    expect(byMass.allocations[0]).toMatchObject({ value: "500", unit: "g" });
    const byVolume = only(line("2 cups", "flour"), [flour]);
    expect(byVolume.kind).toBe("uncertain");
    expect(byVolume.allocations).toEqual([]);
    expect(byVolume.blocked[0]!.reason).toBe("cannot_compare");
  });

  it("proposes only what is held when the pantry has less, and does not pre-select it (AC5)", () => {
    const l = only(line("2 kg", "rice"), [item("rice", "500 g")]);
    expect(l).toMatchObject({ kind: "short", preselected: false });
    expect(l.allocations[0]).toMatchObject({ value: "500" });
    expect(l.note).toMatch(/holds only/);
  });

  it("invents nothing for approximate, unknown, or name-only amounts (AC6)", () => {
    const half = item("rice", "half a bag");
    const unknown = item("sugar", "some");
    const nameOnly = item("cumin", "100 g", { ingredientId: null });
    const lines = [line("1 kg", "rice", 1), line("100 g", "sugar", 2), line("10 g", "cumin", 3)];
    const preview = run(lines, [half, unknown, nameOnly]);
    for (const l of preview.lines) {
      expect(l.kind).toBe("uncertain");
      expect(l.allocations).toEqual([]);
      expect(l.preselected).toBe(false);
    }
    expect(preview.lines[0]!.blocked[0]!.reason).toBe("approximate_amount");
    expect(preview.lines[1]!.blocked[0]!.reason).toBe("unknown_amount");
    expect(preview.lines[2]!.blocked[0]!.reason).toBe("name_match_only");
  });

  it("treats an estimated numeric amount as approximate (AC6)", () => {
    const about = item("rice", "about 1 kg");
    const l = only(line("500 g", "rice"), [about]);
    expect(l.kind).toBe("uncertain");
    expect(l.blocked[0]!.reason).toBe("approximate_amount");
  });

  it("proposes nothing for text lines, archived items, empty items, or missing items (AC8)", () => {
    const text = only(line("to taste", "salt"), [item("salt", "1 kg")]);
    expect(text).toMatchObject({ kind: "none", allocations: [] });
    expect(only(line("1 kg", "rice"), [item("rice", "2 kg", { archived: true })]).kind).toBe(
      "none",
    );
    const empty = only(line("1 kg", "rice"), [item("rice", "0 g")]);
    expect(empty.kind).toBe("uncertain");
    expect(empty.blocked[0]!.reason).toBe("empty");
    expect(only(line("1 kg", "rice"), []).kind).toBe("none");
  });

  it("deducts the high end of a range, and a range covered only at the low end is short (AC8a)", () => {
    const covered = only(line("2-3 each", "garlic"), [item("garlic", "3 each")]);
    expect(covered).toMatchObject({ kind: "deduct" });
    expect(covered.allocations[0]!.value).toBe("3");
    const low = only(line("2-3 each", "garlic"), [item("garlic", "2 each")]);
    expect(low).toMatchObject({ kind: "short", preselected: false });
    expect(low.allocations[0]!.value).toBe("2");
  });

  it("handles counts and dozens exactly (AC8a)", () => {
    const eggs = item("egg", "1 dozen");
    const l = only(line("2 each", "egg"), [eggs]);
    expect(l.kind).toBe("deduct");
    expect(l.allocations[0]).toMatchObject({ value: "2", unit: "each" });
  });
});

describe("proposeDeductions: allocation across items (AC7)", () => {
  it("takes the earliest expiry first, then the oldest, then the id, with no expiry last", () => {
    const noExpiry = item("rice", "1 kg", { createdAt: "2025-01-01T00:00:00Z" });
    const late = item("rice", "1 kg", { expiryDate: "2027-01-01" });
    const early = item("rice", "300 g", { expiryDate: "2026-06-01" });
    const l = only(line("1 kg", "rice"), [noExpiry, late, early]);
    expect(l.allocations.map((a) => a.pantryItemId)).toEqual([early.id, late.id]);
    expect(l.allocations.map((a) => a.value)).toEqual(["300", "700"]);
  });

  it("breaks an expiry tie by age and then id", () => {
    const newer = item("rice", "1 kg", {
      expiryDate: "2026-06-01",
      createdAt: "2026-02-01T00:00:00Z",
    });
    const older = item("rice", "1 kg", {
      expiryDate: "2026-06-01",
      createdAt: "2026-01-01T00:00:00Z",
    });
    expect(only(line("500 g", "rice"), [newer, older]).allocations[0]!.pantryItemId).toBe(older.id);
    const a = item("rice", "1 kg", { expiryDate: null, createdAt: "2026-01-01T00:00:00Z" });
    const b = item("rice", "1 kg", { expiryDate: null, createdAt: "2026-01-01T00:00:00Z" });
    const first = [a, b].sort((x, y) => (x.id < y.id ? -1 : 1))[0]!;
    expect(only(line("500 g", "rice"), [b, a]).allocations[0]!.pantryItemId).toBe(first.id);
  });

  it("sums exactly when a line is split across items, including thirds", () => {
    const one = item("milk", "50 ml", { expiryDate: "2026-01-01" });
    const two = item("milk", "1 l", { expiryDate: "2026-02-01" });
    const l = only(line("1/3 cup", "milk"), [one, two]);
    const total = l.allocations.reduce((s, a) => s.plus(a.value), new D(0));
    // 1/3 is held as a 40-digit decimal, so the line amount is within 1e-30 of cup/3 and
    // the parts add up to it with no loss.
    expect(total.minus(new D(UNITS.cup.toBase).div(3)).abs().lessThan("1e-30")).toBe(true);
    expect(l.allocations).toHaveLength(2);
    expect(l.allocations[0]!.value).toBe("50");
  });

  it("drains items to zero in order when the pantry total is short, and totals what is held", () => {
    const a = item("rice", "200 g", { expiryDate: "2026-01-01" });
    const b = item("rice", "300 g", { expiryDate: "2026-02-01" });
    const l = only(line("2 kg", "rice"), [a, b]);
    expect(l.kind).toBe("short");
    expect(l.allocations.map((x) => x.value)).toEqual(["200", "300"]);
  });

  it("keeps one running balance when two lines use the same ingredient", () => {
    const rice = item("rice", "1 kg");
    const p = run([line("800 g", "rice", 1), line("800 g", "rice", 2)], [rice]);
    expect(p.lines[0]).toMatchObject({ kind: "deduct" });
    expect(p.lines[1]).toMatchObject({ kind: "short", preselected: false });
    expect(p.lines[1]!.allocations[0]!.value).toBe("200");
    const total = p.lines.flatMap((l) => l.allocations).reduce((s, a) => s.plus(a.value), new D(0));
    expect(total.lessThanOrEqualTo(1000)).toBe(true);
  });

  it("never proposes more than an item holds, for many sizes", () => {
    for (let held = 1; held <= 40; held++) {
      for (const need of [1, 7, 13, 40, 99]) {
        const rice = item("rice", `${held} g`);
        const l = only(line(`${need} g`, "rice"), [rice]);
        const total = l.allocations.reduce((s, a) => s.plus(a.value), new D(0));
        expect(total.lessThanOrEqualTo(held)).toBe(true);
        expect(total.lessThanOrEqualTo(need)).toBe(true);
        expect(l.kind).toBe(held >= need ? "deduct" : "short");
      }
    }
  });

  it("summarizes the counts", () => {
    const p = run(
      [line("1 kg", "rice", 1), line("2 kg", "oats", 2), line("1 kg", "tea", 3)],
      [item("rice", "2 kg"), item("oats", "1 kg"), item("tea", "half a bag")],
    );
    expect(p.summary).toBe(
      "1 to deduct, 1 with less in the pantry than needed, 1 that cannot be deducted.",
    );
  });
});

describe("proposal precision", () => {
  it("cuts a proposal to at most 38 decimal places and never above what is held", () => {
    // A third of one count, scaled down to 1 of 3 servings, is a 40-digit decimal below 1.
    const eggs = item("egg", "1 each");
    const l = only(line("1 each", "egg"), [eggs], 3, 1);
    const value = l.allocations[0]!.value;
    expect(value).toMatch(/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,38})?$/);
    expect(new D(value).lessThanOrEqualTo(new D("1").div(3))).toBe(true);
    expect(new D("1").div(3).minus(value).lessThan("1e-37")).toBe(true);
    expect(l.kind).toBe("deduct");
  });
});

describe("mergeAllocations and the fingerprint input (T008-A13)", () => {
  const id = (k: number) => `00000000-0000-4000-8000-00000000000${k}`;
  it("sums allocations per item and sorts by item id", () => {
    const merged = mergeAllocations([
      { pantryItemId: id(2), value: "1.50", unit: "g" },
      { pantryItemId: id(1), value: "1", unit: "g" },
      { pantryItemId: id(2), value: "0.5", unit: "g" },
    ]);
    expect(merged).toEqual({
      ok: true,
      value: [
        { pantryItemId: id(1), value: "1", unit: "g" },
        { pantryItemId: id(2), value: "2", unit: "g" },
      ],
    });
  });

  it("rejects mixed units for one item and unparseable values", () => {
    expect(
      mergeAllocations([
        { pantryItemId: id(1), value: "1", unit: "g" },
        { pantryItemId: id(1), value: "1", unit: "ml" },
      ]),
    ).toEqual({ ok: false, error: "unit_mismatch" });
    expect(mergeAllocations([{ pantryItemId: id(1), value: "abc", unit: "g" }])).toEqual({
      ok: false,
      error: "invalid_amount",
    });
  });

  it("gives the same fingerprint input however the lines were split, and with 1.0 or 1", () => {
    const split = mergeAllocations([
      { pantryItemId: id(1), value: "1", unit: "g" },
      { pantryItemId: id(1), value: "1", unit: "g" },
      { pantryItemId: id(1), value: "1", unit: "g" },
    ]);
    const whole = mergeAllocations([{ pantryItemId: id(1), value: "3.0", unit: "g" }]);
    if (!split.ok || !whole.ok) throw new Error("merge");
    expect(canonicalCookInput("v", 4, split.value)).toBe(canonicalCookInput("v", 4, whole.value));
    expect(canonicalCookInput("v", 4, split.value)).toBe(`v|4|${id(1)}:3:g`);
    expect(canonicalCookInput("v", 5, split.value)).not.toBe(
      canonicalCookInput("v", 4, split.value),
    );
  });
});

describe("validateCook: order, tokens, and exact results", () => {
  const lockedOf = (...items: DeductionItem[]): Map<string, LockedItem> =>
    new Map(
      items.map((i) => [
        i.id,
        { id: i.id, ingredientId: i.ingredientId, archived: i.archived, quantity: i.quantity },
      ]),
    );
  const ingredients = new Map<number, string | null>([
    [1, "rice"],
    [2, "rice"],
    [3, "rice"],
    [4, "oats"],
  ]);
  const totals = (itemId: string, value: string, unit: "g" | "ml" | "each" = "g") => [
    { pantryItemId: itemId, value, unit },
  ];

  it("accepts a valid cook and returns the exact new quantity", () => {
    const rice = item("rice", "2 kg");
    const r = validateCook(
      totals(rice.id, "500"),
      lockedOf(rice),
      [{ position: 1, pantryItemId: rice.id }],
      ingredients,
    );
    if (!r.ok) throw new Error(r.error.error);
    expect(r.value[0]!.after.value).toBe("1500");
    expect(r.value[0]!.after.confidence).toBe("confirmed");
    expect(r.value[0]!.before.value).toBe("2000");
  });

  it("allows deducting exactly what is held, down to zero, and never below", () => {
    const rice = item("rice", "1 kg");
    const ok1 = validateCook(totals(rice.id, "1000"), lockedOf(rice), [], ingredients);
    if (!ok1.ok) throw new Error("zero");
    expect(ok1.value[0]!.after.value).toBe("0");
    expect(validateCook(totals(rice.id, "1000.000001"), lockedOf(rice), [], ingredients)).toEqual({
      ok: false,
      error: { error: "exceeds_quantity", pantryItemId: rice.id },
    });
  });

  it("rejects an overdraw built from several individually valid lines (AC22)", () => {
    const rice = item("rice", "2 kg");
    const merged = mergeAllocations([
      { pantryItemId: rice.id, value: "1000", unit: "g" },
      { pantryItemId: rice.id, value: "1000", unit: "g" },
      { pantryItemId: rice.id, value: "1000", unit: "g" },
    ]);
    if (!merged.ok) throw new Error("merge");
    const pairs = [1, 2, 3].map((position) => ({ position, pantryItemId: rice.id }));
    expect(validateCook(merged.value, lockedOf(rice), pairs, ingredients)).toEqual({
      ok: false,
      error: { error: "exceeds_quantity", pantryItemId: rice.id },
    });
    const within = mergeAllocations([
      { pantryItemId: rice.id, value: "1000", unit: "g" },
      { pantryItemId: rice.id, value: "1000", unit: "g" },
    ]);
    if (!within.ok) throw new Error("merge");
    expect(validateCook(within.value, lockedOf(rice), pairs.slice(0, 2), ingredients).ok).toBe(
      true,
    );
  });

  it("checks found, archived, deductible, candidate, unit, positive, then quantity", () => {
    const ghost = "00000000-0000-4000-8000-0000000000ff";
    expect(validateCook(totals(ghost, "1"), new Map(), [], ingredients)).toMatchObject({
      error: { error: "not_found" },
    });
    const archived = item("rice", "1 kg", { archived: true });
    expect(
      validateCook(totals(archived.id, "1"), lockedOf(archived), [], ingredients),
    ).toMatchObject({
      error: { error: "archived" },
    });
    const approx = item("rice", "half a bag");
    expect(validateCook(totals(approx.id, "1"), lockedOf(approx), [], ingredients)).toMatchObject({
      error: { error: "not_deductible" },
    });
    const estimated = item("rice", "about 1 kg");
    expect(
      validateCook(totals(estimated.id, "1"), lockedOf(estimated), [], ingredients),
    ).toMatchObject({
      error: { error: "not_deductible" },
    });
    const rice = item("rice", "1 kg");
    expect(
      validateCook(
        totals(rice.id, "1"),
        lockedOf(rice),
        [{ position: 4, pantryItemId: rice.id }],
        ingredients,
      ),
    ).toMatchObject({ error: { error: "not_deductible" } });
    expect(
      validateCook(
        totals(rice.id, "1"),
        lockedOf(rice),
        [{ position: 99, pantryItemId: rice.id }],
        ingredients,
      ),
    ).toMatchObject({ error: { error: "not_deductible" } });
    expect(validateCook(totals(rice.id, "1", "ml"), lockedOf(rice), [], ingredients)).toMatchObject(
      {
        error: { error: "unit_mismatch" },
      },
    );
    expect(validateCook(totals(rice.id, "0"), lockedOf(rice), [], ingredients)).toMatchObject({
      error: { error: "not_positive" },
    });
    expect(validateCook(totals(rice.id, "-5"), lockedOf(rice), [], ingredients)).toMatchObject({
      error: { error: "not_positive" },
    });
  });

  it("refuses an amount so small beside the quantity that subtracting it changes nothing", () => {
    const rice = item("rice", "1 kg");
    const tiny = "0.00000000000000000000000000000000000001";
    expect(validateCook(totals(rice.id, tiny), lockedOf(rice), [], ingredients)).toEqual({
      ok: false,
      error: { error: "too_precise", pantryItemId: rice.id },
    });
    expect(validateCook(totals(rice.id, "0.000001"), lockedOf(rice), [], ingredients).ok).toBe(
      true,
    );
  });

  it("reports the first failure in item id order", () => {
    const a = item("rice", "1 kg");
    const b = item("rice", "1 kg");
    const [low, high] = [a, b].sort((x, y) => (x.id < y.id ? -1 : 1)) as [
      DeductionItem,
      DeductionItem,
    ];
    const r = validateCook(
      [
        { pantryItemId: high.id, value: "5000", unit: "g" },
        { pantryItemId: low.id, value: "6000", unit: "g" },
      ],
      lockedOf(a, b),
      [],
      ingredients,
    );
    expect(r).toMatchObject({ error: { pantryItemId: low.id } });
  });
});

describe("deductQuantity", () => {
  it("reduces the exact value, regenerates the text, and clears issues", () => {
    const q = toStoredQuantity(parseQuantity("2 lb"));
    const next = deductQuantity(q, new D("226.796185"));
    expect(next.value).toBe(new D(q.value as string).minus("226.796185").toString());
    expect(next.unit).toBe("g");
    expect(next.displayUnit).toBe("lb");
    expect(next.originalText).toMatch(/lb/);
    expect(next.issues).toEqual([]);
  });

  it("never goes below zero", () => {
    expect(deductQuantity(toStoredQuantity(parseQuantity("100 g")), new D(500)).value).toBe("0");
  });
});

describe("the consume event", () => {
  const base = (value: string): PantryItemState => ({
    name: "rice",
    category: "other",
    locationId: "loc",
    ingredientId: "rice",
    quantity: toStoredQuantity(parseQuantity(value)),
    expiryDate: null,
    notes: null,
    archived: false,
  });

  it("replays to the stored state, and its inverse restores the prior state exactly", () => {
    const start = base("2 kg");
    const q = deductQuantity(start.quantity, new D(500));
    const after: PantryItemState = { ...start, quantity: q };
    const diff = diffItemState(start, after);
    const added = { type: "add" as const, before: {}, after: start };
    const consume = { type: "consume" as const, ...diff };
    const replayed = replayInventoryEvents([added, consume]);
    expect(replayed).toEqual({ ok: true, value: after });
    const inverse = { type: "correct" as const, before: diff.after, after: diff.before };
    const restored = applyInventoryEvent(after, inverse);
    expect(restored).toEqual({ ok: true, value: start });
  });
});
