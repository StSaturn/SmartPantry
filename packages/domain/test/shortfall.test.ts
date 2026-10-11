import { describe, expect, it } from "vitest";
import { createDensityRegistry } from "../src/density";
import { parseQuantity } from "../src/parse";
import { createQuantity, type Quantity } from "../src/quantity";
import { quantityFromFullness } from "../src/fullness";
import { computeShortfall } from "../src/shortfall";
import { TEST_ONLY_DENSITIES } from "./fixtures/test-densities";

const need = (text: string): Quantity => parseQuantity(text);

describe("shortfall arithmetic", () => {
  it("have 2, need 5 -> short by 3", () => {
    const s = computeShortfall(need("5 cups"), need("2 cups"));
    expect(s.status).toBe("short");
    expect(s.amount.value?.toString()).toBe("3");
    expect(s.amount.unit).toBe("cup");
    expect(s.uncertain).toBe(false);
    expect(s.reasons).toEqual([]);
  });

  it("have 5, need 2 -> clamps at zero and is covered", () => {
    const s = computeShortfall(need("2 cups"), need("5 cups"));
    expect(s.status).toBe("covered");
    expect(s.amount.value?.toString()).toBe("0");
    expect(s.amount.value?.isNegative()).toBe(false);
  });

  it("exactly enough -> zero, covered", () => {
    const s = computeShortfall(need("2 cups"), need("2 cups"));
    expect(s.status).toBe("covered");
    expect(s.amount.value?.isZero()).toBe(true);
  });

  it("never returns a negative amount, over many combinations", () => {
    for (const r of [0, 1, 2.5, 10]) {
      for (const a of [0, 1, 2.5, 10, 100]) {
        const s = computeShortfall(
          createQuantity({ value: String(r), unit: "g" }),
          createQuantity({ value: String(a), unit: "g" }),
        );
        expect(s.amount.value?.isNegative()).toBe(false);
      }
    }
  });

  it("nothing in the pantry means the full requirement is short", () => {
    const s = computeShortfall(need("5 cups"), null);
    expect(s.status).toBe("short");
    expect(s.amount.value?.toString()).toBe("5");
    expect(s.uncertain).toBe(false);
  });

  it("converts compatible units before subtracting, in decimal", () => {
    const covered = computeShortfall(need("1 lb"), need("500 g"));
    expect(covered.status).toBe("covered");
    const short = computeShortfall(need("2 lb"), need("500 g"));
    expect(short.status).toBe("short");
    expect(short.amount.unit).toBe("lb");
    expect(short.amount.value?.toFixed(6)).toBe("0.897689");
    const exact = computeShortfall(need("1.5 cups"), need("8 tbsp"));
    expect(exact.amount.value?.toString()).toBe("1");
  });

  it("subtracts without floating-point error", () => {
    const s = computeShortfall(need("0.3 kg"), need("0.1 kg"));
    expect(s.amount.value?.toString()).toBe("0.2");
  });

  it("works for counts and dozens", () => {
    const s = computeShortfall(need("1 dozen"), need("4 eggs"));
    expect(s.status).toBe("short");
    expect(s.amount.value?.toString()).toBe("0.6666666666666666666666666666666666666667");
  });
});

describe("uncertainty propagation", () => {
  it("an estimated pantry amount makes the shortfall uncertain", () => {
    const s = computeShortfall(need("5 cups"), need("about 2 cups"));
    expect(s.status).toBe("short");
    expect(s.amount.value?.toString()).toBe("3");
    expect(s.uncertain).toBe(true);
    expect(s.reasons).toEqual(["available_estimated"]);
    expect(s.amount.confidence).toBe("estimated");
  });

  it("an estimated requirement makes the shortfall uncertain", () => {
    const s = computeShortfall(need("about 5 cups"), need("2 cups"));
    expect(s.uncertain).toBe(true);
    expect(s.reasons).toEqual(["required_estimated"]);
  });

  it("covered-but-uncertain stays flagged", () => {
    const s = computeShortfall(need("2 cups"), need("about 5 cups"));
    expect(s.status).toBe("covered");
    expect(s.uncertain).toBe(true);
  });

  it("an inferred count is treated as uncertain", () => {
    const s = computeShortfall(need("6 eggs"), need("2 eggs"));
    expect(s.amount.value?.toString()).toBe("4");
    expect(s.uncertain).toBe(true);
    expect(s.reasons).toEqual(["required_estimated", "available_estimated"]);
  });

  it("an unknown pantry amount yields unknown status and the full requirement as an upper bound", () => {
    for (const text of ["half a bag", "some", "8 oz", "2-3 cups", "12"]) {
      const s = computeShortfall(need("5 cups"), need(text));
      expect(s.status).toBe("unknown");
      expect(s.uncertain).toBe(true);
      expect(s.amount.value?.toString()).toBe("5");
      expect(s.reasons).toContain("available_unknown");
    }
  });

  it("an unknown requirement is never reported as covered", () => {
    for (const text of ["to taste", "1 pinch", "8 oz", "a few"]) {
      const s = computeShortfall(need(text), need("5 cups"));
      expect(s.status).toBe("unknown");
      expect(s.uncertain).toBe(true);
      expect(s.reasons).toEqual(["required_unknown"]);
    }
  });

  it("incompatible units cannot be compared and are flagged", () => {
    const s = computeShortfall(need("2 cups"), need("1 dozen"));
    expect(s.status).toBe("unknown");
    expect(s.reasons).toContain("unit_incompatible");
    expect(s.amount.value?.toString()).toBe("2");
  });

  it("volume against mass is unknown without a density (production table is empty)", () => {
    const s = computeShortfall(need("2 cups"), need("500 g"), { ingredientId: "test-only-water" });
    expect(s.status).toBe("unknown");
    expect(s.reasons).toContain("density_missing");
  });

  it("volume against mass works when a reviewed (fixture) density is supplied", () => {
    const reg = createDensityRegistry(TEST_ONLY_DENSITIES);
    if (!reg.ok) throw new Error("fixture invalid");
    const s = computeShortfall(need("500 ml"), need("200 g"), {
      ingredientId: "test-only-water",
      densities: reg.value,
    });
    expect(s.status).toBe("short");
    expect(s.amount.value?.toString()).toBe("300");
    expect(s.amount.unit).toBe("ml");
  });
});

describe("fullness values (roadmap D5)", () => {
  const pkg = createQuantity({ value: "1000", unit: "g", originalText: "1 kg bag" });

  it.each([
    ["unopened", "1000"],
    ["mostly_full", "750"],
    ["half", "500"],
    ["low", "200"],
    ["empty", "0"],
  ] as const)("%s of a known 1000 g package is %s g", (band, grams) => {
    const q = quantityFromFullness(band, pkg, "my words");
    expect(q.value?.toString()).toBe(grams);
    expect(q.unit).toBe("g");
    expect(q.fullness).toBe(band);
    expect(q.confidence).toBe("estimated");
    expect(q.originalText).toBe("my words");
    expect(q.issues).toEqual([]);
  });

  it("applies to package sizes in any unit, in decimal", () => {
    const q = quantityFromFullness("low", createQuantity({ value: "1.5", unit: "l" }));
    expect(q.value?.toString()).toBe("0.3");
    expect(q.unit).toBe("l");
  });

  it("marks the quantity uncertain when the package size is unknown", () => {
    const noPackage = quantityFromFullness("half", null, "half a bag");
    expect(noPackage.value).toBeNull();
    expect(noPackage.unit).toBeNull();
    expect(noPackage.fullness).toBe("half");
    expect(noPackage.issues).toEqual(["package_size_unknown"]);
    expect(noPackage.originalText).toBe("half a bag");

    const noValue = quantityFromFullness("half", createQuantity({ unit: "g" }));
    expect(noValue.value).toBeNull();
    expect(noValue.issues).toEqual(["package_size_unknown"]);

    const noUnit = quantityFromFullness("half", createQuantity({ value: "500" }));
    expect(noUnit.value).toBeNull();
    expect(noUnit.issues).toEqual(["package_size_unknown"]);

    const ambiguousSize = quantityFromFullness("half", parseQuantity("16 oz"));
    expect(ambiguousSize.value).toBeNull();
  });

  it("even 'unopened' and 'empty' need a package size", () => {
    expect(quantityFromFullness("unopened", null).value).toBeNull();
    expect(quantityFromFullness("empty", null).value).toBeNull();
  });

  it("an unknown band never produces an amount", () => {
    const q = quantityFromFullness("unknown", pkg);
    expect(q.value).toBeNull();
    expect(q.issues).toEqual(["fullness_only"]);
  });

  it("feeds shortfall as a known-but-estimated amount, or as unknown without a package size", () => {
    const withSize = computeShortfall(need("800 g"), quantityFromFullness("half", pkg));
    expect(withSize.status).toBe("short");
    expect(withSize.amount.value?.toString()).toBe("300");
    expect(withSize.uncertain).toBe(true);

    const withoutSize = computeShortfall(need("800 g"), quantityFromFullness("half", null));
    expect(withoutSize.status).toBe("unknown");
    expect(withoutSize.amount.value?.toString()).toBe("800");
  });
});
