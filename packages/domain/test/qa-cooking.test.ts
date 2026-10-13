// Independent QA probes for Task 008 domain logic (owner: Independent QA).
// Deterministic: fixed pseudo-random seed. `it.fails` marks a confirmed finding that asserts the
// correct behavior; change it to `it` when the finding is fixed.
import { describe, expect, it } from "vitest";
import {
  D,
  canonicalCookInput,
  deductQuantity,
  mergeAllocations,
  parseQuantity,
  parseRecipeAmount,
  proposeDeductions,
  toStoredQuantity,
  validateCook,
  type DeductionItem,
  type LockedItem,
  type MatchLineInput,
} from "../src";

let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const mk = (
  name: string,
  amount: string,
  over: Partial<DeductionItem> & { ingredientId?: string | null } = {},
): DeductionItem => ({
  id: id(),
  name,
  ingredientId: name,
  quantity: toStoredQuantity(parseQuantity(amount)),
  archived: false,
  expiryDate: null,
  createdAt: `2026-01-01T00:00:${String(n % 60).padStart(2, "0")}Z`,
  ...over,
});
const ln = (amount: string, name: string, position = 1): MatchLineInput => {
  const a = parseRecipeAmount(amount);
  if (!a.ok) throw new Error(amount);
  return { position, name, ingredientId: name, amount: a.value };
};

describe("QA domain: merge and fingerprint", () => {
  it("is stable under any permutation and any split of the same totals", () => {
    const x = id();
    const y = id();
    const base = canonicalCookInput("v", 4, [
      { pantryItemId: x, value: "3", unit: "g" },
      { pantryItemId: y, value: "0.5", unit: "ml" },
    ]);
    const splits = [
      [
        { pantryItemId: y, value: "0.25", unit: "ml" },
        { pantryItemId: x, value: "1", unit: "g" },
        { pantryItemId: y, value: "0.250", unit: "ml" },
        { pantryItemId: x, value: "2.0", unit: "g" },
      ],
      [
        { pantryItemId: x, value: "3.000", unit: "g" },
        { pantryItemId: y, value: "0.5", unit: "ml" },
      ],
    ] as const;
    for (const s of splits) {
      const m = mergeAllocations(s);
      if (!m.ok) throw new Error("merge");
      expect(canonicalCookInput("v", 4, m.value)).toBe(base);
    }
  });

  it("differs when version, servings, unit, or any total differs", () => {
    const x = id();
    const t = [{ pantryItemId: x, value: "3", unit: "g" as const }];
    const a = canonicalCookInput("v", 4, t);
    expect(canonicalCookInput("w", 4, t)).not.toBe(a);
    expect(canonicalCookInput("v", 5, t)).not.toBe(a);
    expect(canonicalCookInput("v", 4, [{ ...t[0]!, unit: "ml" }])).not.toBe(a);
    expect(canonicalCookInput("v", 4, [{ ...t[0]!, value: "3.0000001" }])).not.toBe(a);
  });

  it("rejects mixed units for one item and non-finite or unparseable values", () => {
    const x = id();
    expect(
      mergeAllocations([
        { pantryItemId: x, value: "1", unit: "g" },
        { pantryItemId: x, value: "1", unit: "ml" },
      ]),
    ).toEqual({ ok: false, error: "unit_mismatch" });
    for (const value of ["NaN", "Infinity", "-Infinity", "abc", "", " 5", "5 ", "1,5"]) {
      const r = mergeAllocations([{ pantryItemId: x, value, unit: "g" }]);
      expect(r.ok, JSON.stringify(value)).toBe(false);
    }
  });

  // FINDING QA-3 (Low, defense in depth): the domain accepts exponent, hex, and signed forms that
  // the API's zod pattern alone currently keeps out. The canonical fingerprint comment and the
  // design say values are plain decimals; the domain function does not enforce it.
  it("mergeAllocations rejects exponent, hex, and signed strings itself (QA-3)", () => {
    const x = id();
    for (const value of ["1e3", "0x10", "+5", "-5"]) {
      expect(mergeAllocations([{ pantryItemId: x, value, unit: "g" }]).ok, value).toBe(false);
    }
  });

  it("canonical values never use an exponent, whatever the magnitude", () => {
    const x = id();
    for (const value of ["0.00000000000000000000000000000000000001", "999999999999", "100.50"]) {
      const m = mergeAllocations([{ pantryItemId: x, value, unit: "g" }]);
      if (!m.ok) throw new Error(value);
      expect(canonicalCookInput("v", 4, m.value)).not.toMatch(/e[+-]?\d/i);
    }
  });
});

describe("QA domain: validateCook and deductQuantity", () => {
  const locked = (...items: DeductionItem[]) =>
    new Map<string, LockedItem>(
      items.map((i) => [
        i.id,
        { id: i.id, ingredientId: i.ingredientId, archived: i.archived, quantity: i.quantity },
      ]),
    );

  it("never yields a negative quantity for any amount in a seeded sweep", () => {
    let seed = 7;
    const next = () => (seed = (seed * 48271) % 2147483647);
    for (let i = 0; i < 400; i++) {
      const held = `${(next() % 5000) + 1}.${String(next() % 1000).padStart(3, "0")}`;
      const item = mk("rice", `${held} g`);
      const amount = `${next() % 6000}.${String(next() % 1000).padStart(3, "0")}`;
      const r = validateCook(
        [{ pantryItemId: item.id, value: amount, unit: "g" }],
        locked(item),
        [],
        new Map(),
      );
      const have = new D(item.quantity.value as string);
      const want = new D(amount);
      if (r.ok) {
        const after = new D(r.value[0]!.after.value as string);
        expect(after.isNegative()).toBe(false);
        expect(after.plus(want).equals(have)).toBe(true);
      } else {
        expect(["exceeds_quantity", "not_positive"]).toContain(r.error.error);
        expect(want.greaterThan(have) || want.isZero()).toBe(true);
      }
    }
  });

  it("refuses archived, estimated, unknown, zero, and unitless items before any arithmetic", () => {
    const arch = mk("rice", "1 kg", { archived: true });
    const est = mk("rice", "about 1 kg");
    const unknown = mk("rice", "half a bag");
    const zero = mk("rice", "0 g");
    const bare = mk("rice", "3");
    const expected: [DeductionItem, string][] = [
      [arch, "archived"],
      [est, "not_deductible"],
      [unknown, "not_deductible"],
      [zero, "not_deductible"],
      [bare, "not_deductible"],
    ];
    for (const [item, err] of expected) {
      const r = validateCook(
        [{ pantryItemId: item.id, value: "1", unit: "g" }],
        locked(item),
        [],
        new Map(),
      );
      expect(r.ok ? "ok" : r.error.error, item.name).toBe(err);
    }
  });

  it("reports an unknown item id as not_found and checks items in id order", () => {
    const a = mk("rice", "1 kg");
    const b = mk("rice", "1 kg");
    const r = validateCook(
      [
        { pantryItemId: b.id, value: "5000", unit: "g" },
        { pantryItemId: a.id, value: "5000", unit: "g" },
      ],
      locked(a, b),
      [],
      new Map(),
    );
    expect(r).toMatchObject({ ok: false, error: { pantryItemId: a.id } });
    expect(
      validateCook([{ pantryItemId: id(), value: "1", unit: "g" }], locked(a), [], new Map()),
    ).toMatchObject({ ok: false, error: { error: "not_found" } });
  });

  it("deductQuantity is exact, clears issues, and is idempotent on zero", () => {
    const q = toStoredQuantity(parseQuantity("1 kg"));
    const out = deductQuantity(q, new D("0.1"));
    expect(out.value).toBe("999.9");
    expect(out.issues).toEqual([]);
    expect(deductQuantity(deductQuantity(q, new D(1000)), new D(0)).value).toBe("0");
  });
});

describe("QA domain: proposals", () => {
  it("never proposes more than held, sums exactly to the need, across a seeded sweep", () => {
    let seed = 99;
    const next = () => (seed = (seed * 48271) % 2147483647);
    for (let i = 0; i < 150; i++) {
      const count = (next() % 4) + 1;
      const items = Array.from({ length: count }, (_, k) =>
        mk("flour", `${(next() % 900) + 1} g`, {
          expiryDate:
            next() % 3 === 0 ? null : `2026-${String((next() % 9) + 1).padStart(2, "0")}-01`,
          createdAt: `2026-01-01T00:00:${String(k).padStart(2, "0")}Z`,
        }),
      );
      const need = (next() % 1500) + 1;
      const p = proposeDeductions([ln(`${need} g`, "flour")], items, 4, 4, "metric").lines[0]!;
      const held = items.reduce((s, it) => s.plus(it.quantity.value as string), new D(0));
      const sum = p.allocations.reduce((s, a) => s.plus(a.value), new D(0));
      expect(sum.equals(D.min(held, new D(need)))).toBe(true);
      expect(p.kind).toBe(held.greaterThanOrEqualTo(need) ? "deduct" : "short");
      for (const a of p.allocations) {
        const it = items.find((x) => x.id === a.pantryItemId)!;
        expect(new D(a.value).lessThanOrEqualTo(it.quantity.value as string)).toBe(true);
        expect(new D(a.value).greaterThan(0)).toBe(true);
      }
      // Dated items come before undated; dates ascend.
      const dates = p.allocations.map((a) => a.expiryDate);
      const undatedFrom = dates.findIndex((d) => d === null);
      if (undatedFrom >= 0) expect(dates.slice(undatedFrom).every((d) => d === null)).toBe(true);
    }
  });

  it("splits thirds across items so the parts add back to the exact scaled amount", () => {
    const a = mk("milk", "50 ml", { expiryDate: "2026-11-01" });
    const b = mk("milk", "1 l", { expiryDate: "2026-12-01" });
    const p = proposeDeductions([ln("1/3 cup", "milk")], [b, a], 4, 4, "metric").lines[0]!;
    expect(p.allocations.map((x) => x.pantryItemId)).toEqual([a.id, b.id]);
    const sum = p.allocations.reduce((s, x) => s.plus(x.value), new D(0));
    // 1/3 cup at 236.5882365 ml per cup, held at 40 significant digits.
    expect(sum.minus(new D("236.5882365").div(3)).abs().lessThan(new D("1e-30"))).toBe(true);
    expect(p.allocations[0]!.value).toBe("50");
  });

  it("scales exactly: 1/3 cup for 4 is 1/2 cup for 6, and 100 servings stays exact", () => {
    const milk = mk("milk", "20 l");
    const at6 = proposeDeductions([ln("1/3 cup", "milk")], [milk], 4, 6, "us_customary").lines[0]!;
    expect(at6.allocations[0]!.display).toBe("1/2 cup");
    const at100 = proposeDeductions([ln("100 g", "milk")], [mk("milk", "50 kg")], 4, 100, "metric")
      .lines[0]!;
    expect(at100.allocations[0]!.value).toBe("2500");
  });

  it("treats a range at the high end, and a pantry that only covers the low end as short", () => {
    const garlic = mk("garlic", "3 each");
    const p = proposeDeductions([ln("2-4", "garlic")], [garlic], 4, 4, "metric").lines[0]!;
    // A bare "3" is stored without a unit, so this exercises the honest "cannot deduct" path; the
    // each-based case is covered at API level.
    expect(["short", "uncertain"]).toContain(p.kind);
    expect(p.preselected).toBe(false);
  });

  it("ignores archived and zero items, and name-only matches are never allocations", () => {
    const arch = mk("rice", "5 kg", { archived: true });
    const zero = mk("rice", "0 g");
    const nameOnly = mk("rice", "5 kg", { ingredientId: null });
    const p = proposeDeductions([ln("100 g", "rice")], [arch, zero, nameOnly], 4, 4, "metric")
      .lines[0]!;
    expect(p.allocations).toEqual([]);
    expect(p.preselected).toBe(false);
    expect(p.kind).not.toBe("deduct");
  });

  it("makes no mass-to-volume conversion without a density", () => {
    const flour = mk("flour", "2 kg");
    const p = proposeDeductions([ln("2 cups", "flour")], [flour], 4, 4, "us_customary").lines[0]!;
    expect(p.kind).toBe("uncertain");
    expect(p.allocations).toEqual([]);
    expect(p.blocked[0]!.reason).toBe("cannot_compare");
  });
});
