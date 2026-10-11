import { describe, expect, it } from "vitest";
import { convertQuantity } from "../src/convert";
import { parseQuantity, resolveAmbiguousOunce } from "../src/parse";

const p = (text: string) => {
  const q = parseQuantity(text);
  return {
    value: q.value === null ? null : q.value.toString(),
    unit: q.unit,
    fullness: q.fullness,
    confidence: q.confidence,
    issues: [...q.issues],
  };
};

describe("numbers: decimals, fractions and mixed numbers", () => {
  it.each([
    ["2 lb", "2", "lb"],
    ["2.5 kg", "2.5", "kg"],
    ["500g", "500", "g"],
    [".5 l", "0.5", "l"],
    ["1,000 g", "1000", "g"],
    ["1/2 tsp", "0.5", "tsp"],
    ["3/4 cup", "0.75", "cup"],
    ["1 1/2 cups", "1.5", "cup"],
    ["2 3/4 cups", "2.75", "cup"],
    ["1½ cups", "1.5", "cup"],
    ["1 ½ cups", "1.5", "cup"],
    ["¾ cup", "0.75", "cup"],
    ["two tablespoons", "2", "tbsp"],
    ["  1 1/2   Cups  ", "1.5", "cup"],
    ["2 cups flour", "2", "cup"],
    ["1 lb of rice", "1", "lb"],
    ["2 garlic cloves", "2", "each"],
  ])("parses %j", (text, value, unit) => {
    const q = p(text);
    expect(q.value).toBe(value);
    expect(q.unit).toBe(unit);
  });

  it("keeps an exact repeating fraction as a 40-digit decimal", () => {
    const q = parseQuantity("1/3 cup");
    expect(q.value?.toString()).toMatch(/^0\.3{30,}$/);
    expect(q.confidence).toBe("confirmed");
    expect(q.issues).toEqual([]);
  });

  it("does not confuse a unit letter with the start of a word", () => {
    const q = p("2 garlic");
    expect(q.unit).toBe("each"); // not grams
    expect(q.issues).toEqual(["assumed_count"]);
  });
});

describe("a dozen and basic counts", () => {
  it("understands dozens", () => {
    expect(p("a dozen")).toMatchObject({
      value: "1",
      unit: "dozen",
      confidence: "confirmed",
      issues: [],
    });
    expect(p("2 dozen")).toMatchObject({ value: "2", unit: "dozen" });
    expect(p("1 doz")).toMatchObject({ value: "1", unit: "dozen" });
    expect(p("half a dozen")).toMatchObject({ value: "0.5", unit: "dozen" });
  });

  it("converts dozens to counts", () => {
    const r = convertQuantity(parseQuantity("a dozen"), "each");
    expect(r.ok && r.value.value?.toString()).toBe("12");
    const half = convertQuantity(parseQuantity("half a dozen"), "each");
    expect(half.ok && half.value.value?.toString()).toBe("6");
  });

  it("treats a number followed by a noun as an inferred count", () => {
    expect(p("3 eggs")).toMatchObject({
      value: "3",
      unit: "each",
      confidence: "inferred",
      issues: ["assumed_count"],
    });
    expect(p("two eggs")).toMatchObject({ value: "2", unit: "each", confidence: "inferred" });
    expect(p("4 each")).toMatchObject({
      value: "4",
      unit: "each",
      confidence: "confirmed",
      issues: [],
    });
    expect(p("6 pcs")).toMatchObject({ value: "6", unit: "each" });
  });

  it("keeps a bare number without inventing a unit", () => {
    expect(p("12")).toMatchObject({ value: "12", unit: null, issues: ["missing_unit"] });
  });
});

describe("mass ounce versus fluid ounce", () => {
  it.each(["8 oz", "8 oz.", "8 ounce", "8 ounces", "8OZ"])("never guesses for %j", (text) => {
    expect(p(text)).toMatchObject({ value: "8", unit: null, issues: ["ambiguous_unit"] });
  });

  it.each(["8 fl oz", "8 fl. oz.", "8 floz", "8 fluid ounces", "8 fluid oz"])(
    "reads %j as fluid ounces",
    (text) => {
      expect(p(text)).toMatchObject({ value: "8", unit: "fl_oz", issues: [] });
    },
  );

  it.each(["8 oz wt", "8 weight ounces", "8 oz by weight", "8 ounces weight"])(
    "reads %j as mass ounces",
    (text) => {
      expect(p(text)).toMatchObject({ value: "8", unit: "oz", issues: [] });
    },
  );

  it("lets the user resolve the ambiguity explicitly, and only then", () => {
    const ambiguous = parseQuantity("8 oz");
    const mass = resolveAmbiguousOunce(ambiguous, "mass");
    const fluid = resolveAmbiguousOunce(ambiguous, "fluid");
    expect(mass.ok && mass.value.unit).toBe("oz");
    expect(mass.ok && mass.value.issues).toEqual([]);
    expect(mass.ok && mass.value.originalText).toBe("8 oz");
    expect(fluid.ok && fluid.value.unit).toBe("fl_oz");
    expect(ambiguous.unit).toBeNull(); // original untouched
    expect(resolveAmbiguousOunce(parseQuantity("8 fl oz"), "mass")).toEqual({
      ok: false,
      error: "not_ambiguous",
    });
    expect(resolveAmbiguousOunce(parseQuantity("2 cups"), "fluid")).toEqual({
      ok: false,
      error: "not_ambiguous",
    });
  });

  it("cannot be converted while unresolved", () => {
    expect(convertQuantity(parseQuantity("8 oz"), "g")).toEqual({
      ok: false,
      error: "unit_missing",
    });
  });
});

describe("estimates, relative amounts and fullness phrases", () => {
  it.each(["about 2 cups", "~2 cups", "approx. 2 cups", "Roughly 2 cups", "around 2 cups"])(
    "marks %j as estimated but keeps the number",
    (text) => {
      expect(p(text)).toMatchObject({ value: "2", unit: "cup", confidence: "estimated" });
    },
  );

  it("does not invent a number for 'half a bag'", () => {
    const q = parseQuantity("half a bag");
    expect(q.value).toBeNull();
    expect(q.unit).toBeNull();
    expect(q.fullness).toBe("half");
    expect(q.confidence).toBe("estimated");
    expect(q.issues).toEqual(["fullness_only"]);
    expect(q.originalText).toBe("half a bag");
  });

  it("treats 'half a cup' as a real number because a cup is a unit", () => {
    expect(p("half a cup")).toMatchObject({ value: "0.5", unit: "cup", confidence: "confirmed" });
    expect(p("half cup of milk")).toMatchObject({ value: "0.5", unit: "cup" });
  });

  it.each([
    ["half full", "half"],
    ["half", "half"],
    ["mostly full", "mostly_full"],
    ["almost full jar", "mostly_full"],
    ["low", "low"],
    ["almost empty", "low"],
    ["running low", "low"],
    ["empty", "empty"],
    ["unopened", "unopened"],
    ["sealed", "unopened"],
  ])("maps %j to fullness %s with no value", (text, band) => {
    expect(p(text)).toMatchObject({
      value: null,
      unit: null,
      fullness: band,
      confidence: "estimated",
    });
  });

  it("does not mistake descriptions for fullness", () => {
    expect(p("low sodium broth").issues).toEqual(["unparseable"]);
  });
});

describe("ambiguous or unparseable input", () => {
  it.each(["", "   ", "\n"])("flags %j as empty", (text) => {
    expect(p(text)).toMatchObject({ value: null, unit: null, issues: ["empty"] });
  });

  it.each([
    "abc xyz",
    "some flour",
    "a few",
    "a couple of",
    "a little",
    "an egg",
    "lots",
    "???",
    "🍞",
  ])("does not guess at %j", (text) => {
    expect(p(text)).toMatchObject({
      value: null,
      unit: null,
      issues: ["unparseable"],
      confidence: "estimated",
    });
  });

  it("rejects negative amounts and zero denominators", () => {
    expect(p("-2 cups")).toMatchObject({ value: null, issues: ["invalid_amount"] });
    expect(p("1/0 cup")).toMatchObject({ value: null, issues: ["invalid_amount"] });
    expect(p("1 1/0 cup")).toMatchObject({ value: null, issues: ["invalid_amount"] });
  });

  it("does not turn a range into a single number", () => {
    expect(p("2-3 cups")).toMatchObject({
      value: null,
      unit: "cup",
      issues: ["range"],
      confidence: "estimated",
    });
    expect(p("2 to 3 lb")).toMatchObject({ value: null, unit: "lb", issues: ["range"] });
  });

  it.each([
    ["2 cans", "can"],
    ["1 pinch", "pinch"],
    ["2 T", "T"],
    ["2 c", "c"],
    ["1 bag", "bag"],
    ["a bag", "bag"],
  ])("leaves the unit empty for non-convertible %j", (text) => {
    expect(p(text)).toMatchObject({ unit: null, issues: ["unrecognized_unit"] });
  });

  it("flags leftover numbers in the text as unparsed", () => {
    expect(p("1 cup (240 ml)")).toMatchObject({
      value: "1",
      unit: "cup",
      confidence: "estimated",
      issues: ["unparsed_text"],
    });
  });

  it("zero is a valid amount", () => {
    expect(p("0 cups")).toMatchObject({ value: "0", unit: "cup", confidence: "confirmed" });
  });

  it("never throws and always preserves the original text", () => {
    const nasty = [
      "1/",
      "//",
      "1e9 cups",
      "NaN",
      "Infinity cups",
      "1..2 g",
      "1 1/ 2",
      "९ cups",
      `${"9".repeat(1000)} g`,
      "\u0000",
      "((((",
      "1 cup".repeat(200),
    ];
    for (const text of nasty) {
      const q = parseQuantity(text);
      expect(q.originalText).toBe(text);
      if (q.value !== null) expect(q.value.isFinite() && !q.value.isNegative()).toBe(true);
    }
  });

  it("preserves the exact original text, including case and spacing", () => {
    expect(parseQuantity("  1 1/2   Cups ").originalText).toBe("  1 1/2   Cups ");
    expect(parseQuantity("1½ CUPS").originalText).toBe("1½ CUPS");
  });
});
