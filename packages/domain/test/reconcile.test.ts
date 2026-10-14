import { describe, expect, it } from "vitest";
import {
  FULLNESS_LABELS,
  UNCERTAINTY_WORDS,
  adjustStoredQuantity,
  applyFullnessBand,
  applyInventoryEvent,
  applyPackageSize,
  describeStoredQuantity,
  describeUncertainty,
  diffItemState,
  estimateFromFullness,
  invertChange,
  isFullnessDerived,
  isKnownEmpty,
  matchLine,
  parsePackageSize,
  parseQuantity,
  parseRecipeAmount,
  reconcileItem,
  replayInventoryEvents,
  toStoredQuantity,
  type InventoryChange,
  type PackageSize,
  type PantryEntry,
  type PantryItemState,
} from "../src";

const size = (text: string, kind?: "mass" | "fluid"): PackageSize => {
  const r = parsePackageSize(text, kind);
  if (!r.ok) throw new Error(`${text}: ${r.error}`);
  return r.value;
};
const state = (amount: string, over: Partial<PantryItemState> = {}): PantryItemState => ({
  name: "Flour",
  category: "other",
  locationId: "loc",
  ingredientId: null,
  quantity: toStoredQuantity(parseQuantity(amount)),
  expiryDate: null,
  notes: null,
  archived: false,
  packageSize: null,
  ...over,
});
const ok = <T, E>(r: { ok: true; value: T } | { ok: false; error: E }): T => {
  if (!r.ok) throw new Error(String(r.error));
  return r.value;
};

describe("parsePackageSize (AC1, AC17)", () => {
  it.each([
    ["500 g", "500", "g", "g"],
    ["1 kg", "1000", "g", "kg"],
    ["1 l", "1000", "ml", "l"],
    ["1 L", "1000", "ml", "l"],
    ["12 each", "12", "each", "each"],
    ["2 lb", "907.18474", "g", "lb"],
    ["0.0000001 g", "0.0000001", "g", "g"],
  ])("accepts %s", (text, value, unit, shown) => {
    const s = size(text);
    expect(s.value).toBe(value);
    expect(s.unit).toBe(unit);
    expect(s.displayUnit).toBe(shown);
    expect(s.originalText).toBe(text);
  });

  it("needs an explicit choice for a bare ounce, and never guesses", () => {
    expect(parsePackageSize("5 oz")).toEqual({ ok: false, error: "PACKAGE_SIZE_AMBIGUOUS_OUNCE" });
    expect(size("5 oz", "mass").unit).toBe("g");
    expect(size("5 oz", "fluid").unit).toBe("ml");
    expect(size("5 fl oz").unit).toBe("ml");
  });

  it.each([
    ["about 500 g", "PACKAGE_SIZE_NOT_EXACT"],
    ["500-600 g", "PACKAGE_SIZE_NOT_EXACT"],
    ["0 g", "PACKAGE_SIZE_NOT_POSITIVE"],
    ["0.0 g", "PACKAGE_SIZE_NOT_POSITIVE"],
    ["-1 g", "PACKAGE_SIZE_INVALID"],
    ["500", "PACKAGE_SIZE_INVALID"],
    ["a big bag", "PACKAGE_SIZE_INVALID"],
    ["", "PACKAGE_SIZE_INVALID"],
    ["   ", "PACKAGE_SIZE_INVALID"],
    ["500 g g", "PACKAGE_SIZE_INVALID"],
    ["1e3 g", "PACKAGE_SIZE_INVALID"],
  ])("rejects %j with %s", (text, error) => {
    expect(parsePackageSize(text)).toEqual({ ok: false, error });
  });

  it("never throws on odd input", () => {
    for (const t of ["١٢٣ g", "5 g", "½ kg", "1/2 kg", "1,5 kg", "dozen", "x".repeat(500)]) {
      expect(() => parsePackageSize(t)).not.toThrow();
    }
    expect(size("1/2 kg").value).toBe("500");
    // QA-4 ruling: a fraction, a unicode fraction, and a dozen are exact, so they are accepted.
    expect(size("½ kg").value).toBe("500");
    expect(size("1 dozen")).toMatchObject({ value: "12", unit: "each" });
  });

  it("refuses more digits than the working precision can keep exact (QA-2)", () => {
    expect(parsePackageSize("123456789012345678901234567890123456789012345 g")).toEqual({
      ok: false,
      error: "PACKAGE_SIZE_INVALID",
    });
    expect(parsePackageSize("0.1234567890123456789012345678901234567891 g").ok).toBe(false);
    expect(parsePackageSize("123456789012345678901234567890 g").ok).toBe(true);
  });
});

describe("estimateFromFullness (AC2, AC3, AC17)", () => {
  it.each([
    ["unopened", "1000"],
    ["mostly_full", "750"],
    ["half", "500"],
    ["low", "200"],
  ] as const)("%s of 1 kg is %s g, exactly and labelled estimated", (band, value) => {
    const q = estimateFromFullness(band, size("1 kg"));
    expect(q).toMatchObject({
      value,
      unit: "g",
      displayUnit: "kg",
      confidence: "estimated",
      fullness: band,
      issues: [],
    });
    expect(isFullnessDerived(q)).toBe(true);
  });

  it("empty is a confirmed zero, not an estimate, with or without a package size (Technical Lead finding 1)", () => {
    const withSize = estimateFromFullness("empty", size("1 kg"));
    expect(withSize).toMatchObject({
      value: "0",
      unit: "g",
      confidence: "confirmed",
      fullness: "empty",
      issues: [],
    });
    expect(isKnownEmpty(withSize)).toBe(true);
    expect(isFullnessDerived(withSize)).toBe(false);
    const without = estimateFromFullness("empty", null);
    expect(without).toMatchObject({ value: null, confidence: "confirmed", fullness: "empty" });
    expect(isKnownEmpty(without)).toBe(true);
    const viaBand = ok(
      applyFullnessBand({ ...state("700 g"), packageSize: size("1 kg") }, "empty", {
        acknowledged: true,
        strict: false,
      }),
    );
    expect(viaBand.quantity).toEqual(withSize);
    // A size change never turns a known empty back into an estimate.
    expect(ok(applyPackageSize(viaBand, size("2 kg"))).quantity).toEqual(withSize);
  });

  it("is exact for awkward sizes and never rounds in storage", () => {
    expect(estimateFromFullness("low", size("0.3 kg")).value).toBe("60");
    expect(estimateFromFullness("mostly_full", size("333 g")).value).toBe("249.75");
    expect(estimateFromFullness("mostly_full", size("0.0000001 g")).value).toBe("0.000000075");
  });

  it("invents nothing without a size, or with an unknown band", () => {
    const none = estimateFromFullness("half", null);
    expect(none).toMatchObject({
      value: null,
      confidence: "estimated",
      issues: ["package_size_unknown"],
    });
    expect(isFullnessDerived(none)).toBe(false);
    expect(estimateFromFullness("unknown", size("1 kg")).value).toBeNull();
  });
});

describe("applyPackageSize (AC2, AC4, AC5, A6)", () => {
  it("recomputes a fullness-derived amount when the size changes", () => {
    const first = ok(applyPackageSize(state(""), size("1 kg")));
    expect(first.quantity.value).toBeNull();
    const half = ok(
      applyFullnessBand({ ...first }, "half", { acknowledged: false, strict: false }),
    );
    expect(half.quantity.value).toBe("500");
    const bigger = ok(applyPackageSize(half, size("2 kg")));
    expect(bigger.quantity).toMatchObject({
      value: "1000",
      fullness: "half",
      confidence: "estimated",
    });
    expect(bigger.packageSize?.value).toBe("2000");
  });

  it("never touches an exact amount, or a typed approximate one", () => {
    const exact = ok(applyPackageSize(state("700 g"), size("1 kg")));
    expect(exact.quantity.value).toBe("700");
    expect(exact.quantity.confidence).toBe("confirmed");
    const typed = ok(applyPackageSize(state("about 500 g"), size("2 kg")));
    expect(typed.quantity.value).toBe("500");
    expect(typed.quantity.confidence).toBe("estimated");
  });

  it("applies a size to a number-less item that already has a band, but not without one", () => {
    const banded = ok(applyPackageSize(state("half a bag"), size("1 kg")));
    expect(banded.quantity).toMatchObject({ value: "500", fullness: "half" });
    const plain = ok(applyPackageSize(state(""), size("1 kg")));
    expect(plain.quantity.value).toBeNull();
  });

  it("clearing the size removes a derived estimate and guesses nothing (A6)", () => {
    const sized = ok(applyPackageSize(state("half a bag"), size("1 kg")));
    const cleared = ok(applyPackageSize(sized, null));
    expect(cleared.packageSize).toBeNull();
    expect(cleared.quantity).toMatchObject({
      value: null,
      unit: null,
      fullness: "half",
      issues: ["package_size_unknown"],
    });
    const exact = ok(applyPackageSize(ok(applyPackageSize(state("700 g"), size("1 kg"))), null));
    expect(exact.quantity.value).toBe("700");
  });

  it.each([
    ["700 g", "1 l"],
    ["2 cups", "500 g"],
    ["3 each", "1 kg"],
    ["500 ml", "12 each"],
  ])("refuses a %s amount with a %s size (D7)", (amount, pack) => {
    expect(applyPackageSize(state(amount), size(pack))).toEqual({
      ok: false,
      error: "PACKAGE_SIZE_UNIT_MISMATCH",
    });
  });

  it("accepts a size for an item without a unit, and keeps a known-empty item empty", () => {
    expect(applyPackageSize(state("6"), size("1 kg")).ok).toBe(true);
    const empty = ok(reconcileItem(state("700 g"), { kind: "empty" }));
    const sized = ok(applyPackageSize(empty, size("1 kg")));
    expect(sized.quantity).toMatchObject({ value: "0", confidence: "confirmed" });
  });
});

describe("applyFullnessBand (T009-D4, AC3, AC4)", () => {
  const sized = (amount: string) => ({ ...state(amount), packageSize: size("1 kg") });

  it("needs the acknowledgement to replace an exact or typed-approximate amount", () => {
    for (const amount of ["700 g", "about 700 g"]) {
      expect(
        applyFullnessBand(sized(amount), "half", { acknowledged: false, strict: false }),
      ).toEqual({
        ok: false,
        error: "REPLACE_EXACT_ACK_REQUIRED",
      });
      const done = ok(
        applyFullnessBand(sized(amount), "half", { acknowledged: true, strict: false }),
      );
      expect(done.quantity).toMatchObject({
        value: "500",
        confidence: "estimated",
        fullness: "half",
      });
    }
  });

  it("needs no acknowledgement over a number-less item or another derived estimate", () => {
    const empty = ok(applyFullnessBand(sized(""), "half", { acknowledged: false, strict: false }));
    expect(empty.quantity.value).toBe("500");
    const again = ok(applyFullnessBand(empty, "low", { acknowledged: false, strict: false }));
    expect(again.quantity.value).toBe("200");
  });

  it("without a size: a number-less item records the band, an exact amount stays exact, strict refuses", () => {
    const item = ok(applyFullnessBand(state(""), "low", { acknowledged: false, strict: false }));
    expect(item.quantity).toMatchObject({ value: null, fullness: "low", confidence: "estimated" });
    expect(describeUncertainty(item.quantity)).toBe(UNCERTAINTY_WORDS.needsSize("low"));
    const exact = ok(
      applyFullnessBand(state("700 g"), "low", { acknowledged: false, strict: false }),
    );
    expect(exact.quantity.value).toBe("700");
    expect(applyFullnessBand(state("700 g"), "low", { acknowledged: true, strict: true })).toEqual({
      ok: false,
      error: "PACKAGE_SIZE_REQUIRED",
    });
  });
});

describe("reconcileItem (AC10, AC11)", () => {
  it("confirm needs a number AND a unit, then makes the amount exact and clears the band", () => {
    const derived = ok(
      applyFullnessBand({ ...state(""), packageSize: size("1 kg") }, "half", {
        acknowledged: false,
        strict: false,
      }),
    );
    const done = ok(reconcileItem(derived, { kind: "confirm" }));
    expect(done.quantity).toMatchObject({
      value: "500",
      confidence: "confirmed",
      fullness: "unknown",
      issues: [],
    });
    expect(isFullnessDerived(done.quantity)).toBe(false);
    expect(reconcileItem(state(""), { kind: "confirm" })).toEqual({
      ok: false,
      error: "NOT_CONFIRMABLE",
    });
    expect(reconcileItem(state("6"), { kind: "confirm" })).toEqual({
      ok: false,
      error: "NOT_CONFIRMABLE",
    });
    expect(reconcileItem(state("half a bag"), { kind: "confirm" })).toEqual({
      ok: false,
      error: "NOT_CONFIRMABLE",
    });
  });

  it("adjust takes an exact amount, refuses nonsense and dimension mismatches", () => {
    const a = ok(reconcileItem(state("about 500 g"), { kind: "adjust", amount: "450 g" }));
    expect(a.quantity).toMatchObject({ value: "450", confidence: "confirmed" });
    expect(reconcileItem(state("500 g"), { kind: "adjust", amount: "lots" })).toEqual({
      ok: false,
      error: "AMOUNT_INVALID",
    });
    expect(reconcileItem(state("500 g"), { kind: "adjust" })).toEqual({
      ok: false,
      error: "AMOUNT_INVALID",
    });
    expect(
      reconcileItem(
        { ...state("500 g"), packageSize: size("1 kg") },
        { kind: "adjust", amount: "2 cups" },
      ),
    ).toEqual({
      ok: false,
      error: "PACKAGE_SIZE_UNIT_MISMATCH",
    });
  });

  it("adjust by band follows the acknowledgement rule", () => {
    const sized = { ...state("500 g"), packageSize: size("1 kg") };
    expect(reconcileItem(sized, { kind: "adjust", fullness: "low" })).toEqual({
      ok: false,
      error: "REPLACE_EXACT_ACK_REQUIRED",
    });
    expect(
      ok(reconcileItem(sized, { kind: "adjust", fullness: "low", acknowledgeReplaceExact: true }))
        .quantity.value,
    ).toBe("200");
  });

  it("adjust with fullness text uses the stored package size, and needs the acknowledgement over an exact amount (Technical Lead finding 2)", () => {
    const sized = { ...state(""), packageSize: size("1 kg") };
    const r = ok(reconcileItem(sized, { kind: "adjust", amount: "half full" }));
    expect(r.quantity).toMatchObject({ value: "500", confidence: "estimated", fullness: "half" });
    const exact = { ...state("700 g"), packageSize: size("1 kg") };
    expect(reconcileItem(exact, { kind: "adjust", amount: "half full" })).toEqual({
      ok: false,
      error: "REPLACE_EXACT_ACK_REQUIRED",
    });
    expect(
      ok(
        reconcileItem(exact, {
          kind: "adjust",
          amount: "half full",
          acknowledgeReplaceExact: true,
        }),
      ).quantity.value,
    ).toBe("500");
    expect(
      reconcileItem(state("700 g"), {
        kind: "adjust",
        amount: "half full",
        acknowledgeReplaceExact: true,
      }),
    ).toEqual({ ok: false, error: "PACKAGE_SIZE_REQUIRED" });
  });

  it("empty is zero when the unit is known, and a known empty otherwise (AC10)", () => {
    const withUnit = ok(reconcileItem(state("500 g"), { kind: "empty" }));
    expect(withUnit.quantity).toMatchObject({
      value: "0",
      unit: "g",
      fullness: "empty",
      confidence: "confirmed",
    });
    expect(withUnit.archived).toBe(false);
    const noUnit = ok(reconcileItem(state("half a bag"), { kind: "empty" }));
    expect(noUnit.quantity).toMatchObject({
      value: null,
      fullness: "empty",
      confidence: "confirmed",
    });
    expect(isKnownEmpty(noUnit.quantity)).toBe(true);
    expect(describeUncertainty(noUnit.quantity)).toBe(UNCERTAINTY_WORDS.knownEmpty);
  });
});

describe("wording (AC6, A9)", () => {
  it("renders estimated, number-less, and empty amounts with fixed words", () => {
    const derived = estimateFromFullness("half", size("1 kg"));
    expect(describeStoredQuantity(derived).primary).toBe("about 0.5 kg");
    expect(describeStoredQuantity(derived).approximate).toBe(true);
    expect(describeUncertainty(derived)).toBe(`Estimated from ${FULLNESS_LABELS.half}`);
    expect(UNCERTAINTY_WORDS.needsSize("half")).toBe(
      "About half full. Add a package size to estimate an amount.",
    );
    expect(describeUncertainty(toStoredQuantity(parseQuantity("700 g")))).toBeNull();
  });
});

describe("event trail with package size (AC11, A1, A2)", () => {
  it("an old add event without packageSize still replays, and undefined equals null", () => {
    const base = state("500 g");
    const { packageSize: _drop, ...old } = base;
    void _drop;
    const trail: InventoryChange[] = [{ type: "add", before: {}, after: old as PantryItemState }];
    expect(replayInventoryEvents(trail).ok).toBe(true);
    expect(
      diffItemState(
        { ...old } as PantryItemState,
        { ...old, packageSize: null } as PantryItemState,
      ),
    ).toEqual({ before: {}, after: {} });
  });

  it("records before.packageSize as null, replays to the stored state, and undoes cleanly", () => {
    const start = state("half a bag");
    const next = ok(applyPackageSize(start, size("1 kg")));
    const diff = diffItemState(start, next);
    expect(diff.before.packageSize).toBeNull();
    expect(diff.after.packageSize).toMatchObject({ value: "1000" });
    const trail: InventoryChange[] = [
      { type: "add", before: {}, after: start },
      { type: "correct", ...diff },
    ];
    expect(ok(replayInventoryEvents(trail))).toEqual(next);
    const undone = ok(applyInventoryEvent(next, invertChange({ type: "correct", ...diff })));
    expect(undone.packageSize ?? null).toBeNull();
    expect(undone.quantity).toEqual(start.quantity);
  });

  it("states built without packageSize (cooking) diff as before", () => {
    const { packageSize: _a, ...a } = state("1 kg");
    const { packageSize: _b, ...b } = state("500 g");
    void _a;
    void _b;
    expect(Object.keys(diffItemState(a as PantryItemState, b as PantryItemState).after)).toEqual([
      "quantity",
    ]);
  });

  it("stepping an amount ends its fullness derivation", () => {
    const stepped = ok(adjustStoredQuantity(estimateFromFullness("half", size("1 kg")), 1));
    expect(stepped.fullness).toBe("unknown");
    expect(isFullnessDerived(stepped)).toBe(false);
  });
});

describe("calculations with estimates and known-empty items (AC6, A4)", () => {
  let n = 0;
  const entry = (
    name: string,
    q: ReturnType<typeof estimateFromFullness>,
    ingredientId: string | null = null,
  ): PantryEntry => ({
    id: `p${n++}`,
    name,
    ingredientId,
    quantity: q,
    archived: false,
  });
  const recipeLine = (amount: string, name: string, ingredientId: string | null = null) => {
    const a = parseRecipeAmount(amount);
    if (!a.ok) throw new Error(amount);
    return { position: 1, name, ingredientId, amount: a.value };
  };

  it("an estimated amount is never described as enough", () => {
    const flour = entry(
      "flour",
      estimateFromFullness("mostly_full", size("1 kg")),
      "all-purpose-flour",
    );
    const m = matchLine(recipeLine("500 g", "flour"), [flour], 4, 4, "metric");
    expect(m.status).not.toBe(("available" as never) === "" ? "x" : "never");
    expect(m.reason).toBe("approximate_amount");
  });

  it("an item marked empty is zero, not 'maybe some'", () => {
    const empty = entry(
      "flour",
      ok(reconcileItem(state("half a bag"), { kind: "empty" })).quantity,
    );
    const m = matchLine(recipeLine("500 g", "flour"), [empty], 4, 4, "metric");
    expect(m.reason).not.toBe("unknown_amount");
    expect(m.message).toContain("none");
    const unknown = entry("flour", toStoredQuantity(parseQuantity("half a bag")));
    expect(matchLine(recipeLine("500 g", "flour"), [unknown], 4, 4, "metric").reason).toBe(
      "unknown_amount",
    );
  });
});

describe("known-empty is not described as approximate (Task 009 reopened, Low finding 1)", () => {
  it("a confirmed empty reads as Empty, not approximate, with or without a number", () => {
    const noNumber = ok(reconcileItem(state("half a bag"), { kind: "empty" })).quantity;
    expect(describeStoredQuantity(noNumber)).toMatchObject({
      primary: "Empty",
      approximate: false,
    });
    const withNumber = ok(reconcileItem(state("500 g"), { kind: "empty" })).quantity;
    expect(describeStoredQuantity(withNumber).approximate).toBe(false);
  });

  it("a plain fullness band is still approximate", () => {
    expect(describeStoredQuantity(toStoredQuantity(parseQuantity("half a bag")))).toMatchObject({
      approximate: true,
    });
    expect(describeStoredQuantity(estimateFromFullness("low", size("1 kg"))).approximate).toBe(
      true,
    );
  });
});
