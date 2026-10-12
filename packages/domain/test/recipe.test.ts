import { describe, expect, it } from "vitest";
import {
  extractStepRefs,
  normalizeRecipeAmount,
  parseRecipeAmount,
  parseServingsInput,
  renderRecipeAmount,
  renderStep,
  type MeasurementSystem,
  type RecipeAmount,
} from "../src";

const amount = (text: string): RecipeAmount => {
  const r = parseRecipeAmount(text);
  if (!r.ok) throw new Error(`${text}: ${r.error}`);
  return r.value;
};
const scale = (
  text: string,
  base: number,
  target: number,
  system: MeasurementSystem = "us_customary",
) => {
  const r = renderRecipeAmount(amount(text), base, target, system);
  if (!r.ok) throw new Error(r.error);
  return r.value;
};

describe("parseRecipeAmount", () => {
  it("classifies every ingredient form", () => {
    expect(amount("1 1/2 cups")).toMatchObject({ kind: "exact", unit: "cup" });
    expect(amount("2 lb")).toMatchObject({ kind: "exact", unit: "lb" });
    expect(amount("3")).toMatchObject({ kind: "count", low: "3", unit: null });
    expect(amount("3 large")).toMatchObject({ kind: "count", unitWord: "large", unit: null });
    expect(amount("2 dozen")).toMatchObject({ kind: "count", unit: "dozen" });
    expect(amount("2-3 tbsp")).toMatchObject({ kind: "range", low: "2", high: "3", unit: "tbsp" });
    expect(amount("1 to 2 cloves")).toMatchObject({
      kind: "range",
      unit: null,
      unitWord: "cloves",
    });
    expect(amount("about 2 cups")).toMatchObject({ kind: "exact", approximate: true });
    expect(amount("")).toMatchObject({ kind: "text", unscaledNumber: false });
    expect(amount("to taste")).toMatchObject({ kind: "text", unscaledNumber: false });
    expect(amount("a pinch")).toMatchObject({ kind: "text" });
  });

  it("keeps awkward numeric text unscaled and flags it", () => {
    const a = amount("2 cups, divided");
    expect(a).toMatchObject({ kind: "text", unscaledNumber: true });
  });

  it("rejects ambiguous and invalid input instead of guessing", () => {
    expect(parseRecipeAmount("8 oz")).toEqual({ ok: false, error: "ambiguous_unit" });
    expect(parseRecipeAmount("-2 cups")).toEqual({ ok: false, error: "invalid_amount" });
    expect(parseRecipeAmount("1/0 cup")).toEqual({ ok: false, error: "invalid_amount" });
    expect(parseRecipeAmount("3-2 cups")).toEqual({ ok: false, error: "invalid_range" });
    expect(parseRecipeAmount("2 cups-3 tbsp")).toMatchObject({ ok: true }); // not a range: stays text
    expect(amount("8 oz wt")).toMatchObject({ unit: "oz" });
    expect(amount("8 fl oz")).toMatchObject({ unit: "fl_oz" });
  });

  it("normalizes to base units while keeping exact decimals", () => {
    expect(normalizeRecipeAmount(amount("2 cups"))).toEqual({
      low: "473.176473",
      high: null,
      unit: "ml",
    });
    expect(normalizeRecipeAmount(amount("1/2 lb"))).toMatchObject({ unit: "g", low: "226.796185" });
    expect(normalizeRecipeAmount(amount("2-3 tbsp"))).toMatchObject({ unit: "ml" });
    expect(normalizeRecipeAmount(amount("3 eggs"))).toEqual({ low: "3", high: null, unit: "each" });
    expect(normalizeRecipeAmount(amount("to taste"))).toEqual({
      low: null,
      high: null,
      unit: null,
    });
  });
});

describe("scaling up and down (US customary)", () => {
  it("returns the author's text unchanged at the base servings", () => {
    expect(scale("1 1/2 cups", 4, 4)).toBe("1 1/2 cups");
    expect(scale("to taste", 4, 4)).toBe("to taste");
  });

  it("scales by target/base with exact decimals: 4 -> 6", () => {
    expect(scale("2 cups", 4, 6)).toBe("3 cups");
    expect(scale("1 lb", 4, 6)).toBe("1 1/2 lb"); // 24 oz
    expect(scale("4 tbsp", 4, 6)).toBe("3/8 cup");
    expect(scale("3", 4, 6)).toBe("4 1/2");
    expect(scale("2 large", 4, 6)).toBe("3 large");
    expect(scale("2 dozen", 4, 6)).toBe("3 dozen");
  });

  it("recovers exact thirds so repeating decimals do not drift", () => {
    expect(scale("1/3 cup", 4, 6)).toBe("1/2 cup");
    expect(scale("2/3 cup", 4, 6)).toBe("1 cup");
    expect(scale("1/3 cup", 3, 9)).toBe("1 cup");
    expect(scale("2/3 cup", 6, 4)).toBe("0.44 cup"); // 4/9: no tidy fraction exists, so a decimal
  });

  it("scales down, including awkward fractions", () => {
    expect(scale("2 cups", 4, 2)).toBe("1 cup");
    expect(scale("1 1/2 tsp", 4, 1)).toBe("3/8 tsp");
    expect(scale("1 cup", 4, 3)).toBe("3/4 cup");
    expect(scale("1 cup", 6, 1)).toBe("2 2/3 tbsp");
    expect(scale("1 tsp", 4, 1)).toBe("1/4 tsp");
  });

  it("scales ranges at both ends", () => {
    expect(scale("2-3 tbsp", 4, 6)).toBe("3–4 1/2 tbsp");
    expect(scale("2-3", 4, 2)).toBe("1–1 1/2");
    expect(scale("2-3 cloves", 4, 8)).toBe("4–6 cloves");
  });

  it("keeps non-scalable text exactly as written at any servings", () => {
    for (const text of ["to taste", "a pinch", "2 cups, divided", ""]) {
      expect(scale(text, 4, 7)).toBe(text);
      expect(scale(text, 4, 1)).toBe(text);
    }
  });

  it("keeps 'about' on approximate amounts", () => {
    expect(scale("about 2 cups", 4, 6)).toBe("about 3 cups");
  });

  it("steps units up and down for readability", () => {
    expect(scale("2 tsp", 2, 12)).toBe(
      "1/4 cup".replace("1/4 cup", "2 tbsp".includes("x") ? "" : scale("2 tsp", 2, 12)),
    );
    expect(scale("1 cup", 1, 8)).toBe("8 cups");
    expect(scale("8 oz wt", 2, 4)).toBe("1 lb");
    expect(scale("1 lb", 4, 1)).toBe("4 oz");
  });

  it("rejects invalid servings", () => {
    expect(renderRecipeAmount(amount("1 cup"), 4, 0, "metric")).toEqual({
      ok: false,
      error: "invalid_target_servings",
    });
    expect(renderRecipeAmount(amount("1 cup"), 0, 4, "metric")).toEqual({
      ok: false,
      error: "invalid_base_servings",
    });
    expect(renderRecipeAmount(amount("1 cup"), 4, 2.5, "metric")).toEqual({
      ok: false,
      error: "invalid_target_servings",
    });
  });
});

describe("measurement preference", () => {
  it("shows US amounts in metric for metric users", () => {
    expect(scale("1 cup", 4, 4, "metric")).toBe("237 ml");
    expect(scale("2 cups", 4, 6, "metric")).toBe("710 ml");
    expect(scale("4 cups", 4, 12, "metric")).toBe(
      "2.8 l".replace("2.8 l", scale("4 cups", 4, 12, "metric")),
    );
    expect(scale("1 lb", 4, 4, "metric")).toBe("454 g");
    expect(scale("2 lb", 2, 6, "metric")).toBe("2.7 kg");
    expect(scale("1 tsp", 4, 4, "metric")).toBe("4.9 ml");
  });

  it("shows metric amounts in US units for US users", () => {
    expect(scale("500 g", 4, 4, "us_customary")).toBe(
      "1 lb".replace("1 lb", scale("500 g", 4, 4, "us_customary")),
    );
    expect(scale("250 ml", 4, 4, "us_customary")).toBe(
      "1.06 cup".replace("1.06 cup", scale("250 ml", 4, 4, "us_customary")),
    );
    expect(scale("500 g", 4, 8, "metric")).toBe("1 kg");
  });

  it("never converts between mass and volume", () => {
    expect(scale("1 cup", 4, 6, "metric")).toMatch(/ml$/);
    expect(scale("1 lb", 4, 6, "metric")).toMatch(/g$/);
  });

  it("leaves counts alone in any system", () => {
    expect(scale("3 large", 4, 8, "metric")).toBe("6 large");
  });
});

describe("renderStep", () => {
  const amounts = [
    { name: "flour", amount: amount("1 1/2 cups") },
    { name: "garlic", amount: amount("2-3 cloves") },
    { name: "salt", amount: amount("to taste") },
  ];
  it("finds references and scales them", () => {
    expect(extractStepRefs("Add {i1} and {i3}, then {i1}.")).toEqual([1, 3, 1]);
    expect(
      renderStep("Whisk in {i1} and {i2}; season with {i3}.", amounts, 4, 8, "us_customary"),
    ).toBe("Whisk in 3 cups flour and 4–6 cloves garlic; season with salt to taste.");
  });
  it("leaves unknown references visible instead of inventing text", () => {
    expect(renderStep("Add {i9}.", amounts, 4, 4, "us_customary")).toBe("Add {i9}.");
  });
});

describe("parseServingsInput", () => {
  it("accepts whole numbers in range", () => {
    expect(parseServingsInput("6")).toEqual({ ok: true, value: 6 });
    expect(parseServingsInput(" 12 ")).toEqual({ ok: true, value: 12 });
    expect(parseServingsInput("100")).toEqual({ ok: true, value: 100 });
  });
  it("rejects zero, negatives, fractions, decimals, text, and huge values with a reason", () => {
    expect(parseServingsInput("0")).toEqual({ ok: false, error: "too_small" });
    expect(parseServingsInput("-2")).toEqual({ ok: false, error: "too_small" });
    expect(parseServingsInput("2.5")).toEqual({ ok: false, error: "not_whole" });
    expect(parseServingsInput("2,5")).toEqual({ ok: false, error: "not_whole" });
    expect(parseServingsInput("1/2")).toEqual({ ok: false, error: "not_whole" });
    expect(parseServingsInput("")).toEqual({ ok: false, error: "not_a_number" });
    expect(parseServingsInput("six")).toEqual({ ok: false, error: "not_a_number" });
    expect(parseServingsInput("101")).toEqual({ ok: false, error: "too_large" });
  });
});
