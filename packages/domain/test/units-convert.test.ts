import { describe, expect, it } from "vitest";
import { areCompatible, convertAmount, convertQuantity } from "../src/convert";
import { D } from "../src/decimal";
import { createDensityRegistry, productionDensityRegistry } from "../src/density";
import { createQuantity } from "../src/quantity";
import { UNITS, UNIT_IDS, dimensionOf, type UnitId } from "../src/units";
import { TEST_ONLY_DENSITIES } from "./fixtures/test-densities";

const conv = (v: string, from: UnitId, to: UnitId) => {
  const r = convertAmount(new D(v), from, to);
  if (!r.ok) throw new Error(`unexpected ${r.error}`);
  return r.value.toString();
};

describe("unit registry", () => {
  it("covers US customary and metric mass and volume, and counts", () => {
    const systems = (d: string) =>
      new Set(UNIT_IDS.filter((id) => dimensionOf(id) === d).map((id) => UNITS[id].system));
    expect(systems("mass")).toEqual(new Set(["metric", "us"]));
    expect(systems("volume")).toEqual(new Set(["metric", "us"]));
    expect(systems("count")).toEqual(new Set(["none"]));
  });

  it("stores every conversion constant as an exact decimal string", () => {
    for (const id of UNIT_IDS) expect(UNITS[id].toBase).toMatch(/^\d+(\.\d+)?$/);
  });

  it("keeps mass ounce and fluid ounce as different units in different dimensions", () => {
    expect(dimensionOf("oz")).toBe("mass");
    expect(dimensionOf("fl_oz")).toBe("volume");
    expect(UNITS.oz.toBase).not.toBe(UNITS.fl_oz.toBase);
  });

  it("does not list a bare 'oz' as an alias of either ounce", () => {
    const all = UNIT_IDS.flatMap((id) => UNITS[id].aliases);
    expect(all).not.toContain("oz");
    expect(all).not.toContain("ounce");
  });
});

describe("conversion within a dimension", () => {
  it("converts reference values exactly", () => {
    expect(conv("1.5", "cup", "ml")).toBe("354.88235475");
    expect(conv("1", "lb", "g")).toBe("453.59237");
    expect(conv("1", "lb", "oz")).toBe("16");
    expect(conv("1", "kg", "g")).toBe("1000");
    expect(conv("250", "mg", "g")).toBe("0.25");
    expect(conv("1", "l", "ml")).toBe("1000");
    expect(conv("1", "gallon", "fl_oz")).toBe("128");
    expect(conv("1", "gallon", "quart")).toBe("4");
    expect(conv("1", "quart", "pint")).toBe("2");
    expect(conv("1", "pint", "cup")).toBe("2");
    expect(conv("1", "cup", "fl_oz")).toBe("8");
    expect(conv("1", "cup", "tbsp")).toBe("16");
    expect(conv("1", "tbsp", "tsp")).toBe("3");
    expect(conv("1", "dozen", "each")).toBe("12");
  });

  it("round-trips every pair of compatible units to within 1e-30", () => {
    for (const a of UNIT_IDS) {
      for (const b of UNIT_IDS) {
        if (!areCompatible(a, b)) continue;
        const there = convertAmount(new D("3.7"), a, b);
        expect(there.ok).toBe(true);
        if (!there.ok) continue;
        const back = convertAmount(there.value, b, a);
        expect(back.ok && back.value.minus("3.7").abs().lessThan("1e-30")).toBe(true);
      }
    }
  });

  it("converts a quantity and keeps original text, confidence and issues", () => {
    const q = createQuantity({
      value: "2",
      unit: "cup",
      originalText: "about 2 Cups",
      confidence: "estimated",
      issues: ["unparsed_text"],
    });
    const r = convertQuantity(q, "tbsp");
    expect(r.ok && r.value.value?.toString()).toBe("32");
    expect(r.ok && r.value.unit).toBe("tbsp");
    expect(r.ok && r.value.originalText).toBe("about 2 Cups");
    expect(r.ok && r.value.confidence).toBe("estimated");
    expect(r.ok && r.value.issues).toEqual(["unparsed_text"]);
    expect(q.unit).toBe("cup"); // input untouched
  });
});

describe("incompatible units", () => {
  it("rejects count against mass or volume, even when a density is supplied", () => {
    const densities = createDensityRegistry(TEST_ONLY_DENSITIES);
    if (!densities.ok) throw new Error("fixture invalid");
    const opts = { ingredientId: "test-only-water", densities: densities.value };
    for (const [from, to] of [
      ["dozen", "g"],
      ["each", "ml"],
      ["cup", "each"],
      ["lb", "dozen"],
    ] as const) {
      const r = convertAmount(new D(1), from, to, opts);
      expect(r).toEqual({ ok: false, error: "incompatible_dimensions" });
    }
  });

  it("reports missing value or unit instead of guessing", () => {
    expect(convertQuantity(createQuantity({ unit: "cup" }), "ml")).toEqual({
      ok: false,
      error: "value_missing",
    });
    expect(convertQuantity(createQuantity({ value: "1" }), "ml")).toEqual({
      ok: false,
      error: "unit_missing",
    });
  });
});

describe("mass ounce versus fluid ounce", () => {
  it("converts each ounce in its own dimension", () => {
    expect(conv("1", "oz", "g")).toBe("28.349523125");
    expect(conv("1", "fl_oz", "ml")).toBe("29.5735295625");
    expect(conv("16", "oz", "lb")).toBe("1");
  });

  it("refuses to equate a mass ounce with a fluid ounce without a density", () => {
    expect(convertAmount(new D(1), "oz", "fl_oz")).toEqual({ ok: false, error: "density_missing" });
    expect(convertAmount(new D(1), "fl_oz", "oz")).toEqual({ ok: false, error: "density_missing" });
  });
});

describe("density registry (test-only fixtures)", () => {
  const registry = createDensityRegistry(TEST_ONLY_DENSITIES);
  if (!registry.ok) throw new Error("fixture invalid");
  const densities = registry.value;

  it("converts volume to mass and back using a reviewed entry", () => {
    const toMass = convertAmount(new D(100), "ml", "g", {
      ingredientId: "test-only-syrup",
      densities,
    });
    expect(toMass.ok && toMass.value.toString()).toBe("150");
    const toVolume = convertAmount(new D(300), "g", "ml", {
      ingredientId: "test-only-syrup",
      densities,
    });
    expect(toVolume.ok && toVolume.value.toString()).toBe("200");
    const viaUnits = convertAmount(new D(1), "l", "kg", {
      ingredientId: "test-only-syrup",
      densities,
    });
    expect(viaUnits.ok && viaUnits.value.toString()).toBe("1.5");
  });

  it("fails when the ingredient has no entry or none is named", () => {
    expect(convertAmount(new D(1), "cup", "g", { ingredientId: "unknown", densities })).toEqual({
      ok: false,
      error: "density_missing",
    });
    expect(convertAmount(new D(1), "cup", "g", { densities })).toEqual({
      ok: false,
      error: "density_missing",
    });
  });

  it("looks entries up by ingredient and reports size", () => {
    expect(densities.size).toBe(2);
    expect(densities.lookup("test-only-water")?.gramsPerMilliliter).toBe("1");
    expect(densities.lookup("nope")).toBeUndefined();
  });

  it("rejects duplicates and invalid entries", () => {
    const base = TEST_ONLY_DENSITIES[0]!;
    expect(createDensityRegistry([base, base])).toEqual({
      ok: false,
      error: { code: "duplicate_ingredient", ingredientId: base.ingredientId },
    });
    for (const bad of [
      { ...base, gramsPerMilliliter: "0" },
      { ...base, gramsPerMilliliter: "-1" },
      { ...base, gramsPerMilliliter: "heavy" },
      { ...base, source: " " },
      { ...base, reviewedBy: "" },
      { ...base, reviewedOn: "yesterday" },
      { ...base, ingredientId: "" },
    ]) {
      const r = createDensityRegistry([bad]);
      expect(r.ok).toBe(false);
      expect(!r.ok && r.error.code).toBe("invalid_entry");
    }
  });
});

describe("production density table", () => {
  it("is empty in Phase 1, so no volume<->mass conversion is possible", () => {
    expect(productionDensityRegistry.size).toBe(0);
    expect(convertAmount(new D(1), "cup", "g", { ingredientId: "test-only-water" })).toEqual({
      ok: false,
      error: "density_missing",
    });
  });
});
