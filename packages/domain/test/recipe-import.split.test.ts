import { describe, expect, it } from "vitest";
import { parseRecipeAmount, splitIngredientLine } from "../src";

const c = (code: number) => String.fromCodePoint(code);
const split = (line: string) => splitIngredientLine(line);

describe("splitIngredientLine goldens", () => {
  it.each([
    ["1 1/2 cups flour", "1 1/2 cups", "flour", true],
    ["2-3 tbsp honey", "2-3 tbsp", "honey", true],
    ["3 eggs", "3", "eggs", true],
    ["1 large egg", "1", "large egg", true],
    ["1 red onion", "1", "red onion", true],
    ["3 medium ripe bananas", "3", "medium ripe bananas", true],
    ["1 pinch salt", "1", "pinch salt", true],
    ["2 cups of sugar", "2 cups", "sugar", true],
    ["about 2 cups flour", "about 2 cups", "flour", true],
    ["2 to 3 cloves garlic", "2 to 3", "cloves garlic", true],
    ["500 g plain flour", "500 g", "plain flour", true],
    ["1.5 l milk", "1.5 l", "milk", true],
    ["salt to taste", "", "salt to taste", true],
    ["fresh basil", "", "fresh basil", true],
    ["8 oz cream cheese", "", "8 oz cream cheese", false],
    ["1 cup", "", "1 cup", false],
    ["(14 oz) can tomatoes", "", "(14 oz) can tomatoes", false],
    ["3", "", "3", false],
  ])("%s", (line, amount, name, amountRead) => {
    expect(split(line)).toEqual({ amount, name, amountRead });
  });

  it("maps vulgar fractions to ASCII in the stored amount", () => {
    expect(split(`${c(0xbd)} cup milk`)).toEqual({
      amount: "1/2 cup",
      name: "milk",
      amountRead: true,
    });
    expect(split(`1${c(0xbd)} cups flour`)).toEqual({
      amount: "1 1/2 cups",
      name: "flour",
      amountRead: true,
    });
    expect(split(`1${c(0x2153)} cups water`).amount).toBe("1 1/3 cups");
    expect(split(`11${c(0xbc)} cups water`).amount).toBe("11 1/4 cups");
  });

  it("keeps the original line as the name when nothing is read", () => {
    expect(split(`${c(0xbd)} oz cheese`).name).toBe(`${c(0xbd)} oz cheese`);
  });

  it("every accepted amount re-parses with the existing amount parser", () => {
    for (const line of [
      "1 1/2 cups flour",
      "2-3 tbsp honey",
      "3 eggs",
      "about 2 cups flour",
      `1${c(0xbd)} cups flour`,
      "500 g plain flour",
    ]) {
      const { amount, amountRead } = split(line);
      expect(amountRead).toBe(true);
      const parsed = parseRecipeAmount(amount);
      expect(parsed.ok).toBe(true);
      if (parsed.ok) expect(parsed.value.kind).not.toBe("text");
    }
  });

  it("is deterministic and tolerates very long lines", () => {
    const long = `2 cups ${"x".repeat(50_000)}`;
    expect(split(long)).toEqual(split(long));
    expect(split(long).amount).toBe("2 cups");
  });
});

describe("splitIngredientLine pinned behavior", () => {
  it("leaves fractions in the name untouched; only the consumed amount is rewritten", () => {
    expect(split(`1 onion, cut 2${c(0xbd)} cm`)).toEqual({
      amount: "1",
      name: `onion, cut 2${c(0xbd)} cm`,
      amountRead: true,
    });
  });
  it("keeps a parenthetical after a read amount in the name", () => {
    expect(split("1 (14 oz) can tomatoes")).toEqual({
      amount: "1",
      name: "(14 oz) can tomatoes",
      amountRead: true,
    });
  });
  it("leaves a unit the amount grammar does not know at the start of the name", () => {
    expect(split("1 T oil")).toEqual({ amount: "1", name: "T oil", amountRead: true });
    expect(split("2 c flour")).toEqual({ amount: "2", name: "c flour", amountRead: true });
  });
  it("flags a number that is not at the start of the line", () => {
    expect(split("Kosher salt (about 1 tsp)").amountRead).toBe(false);
    expect(split("2% milk").amountRead).toBe(false);
  });
  it("reads only the first amount of a compound quantity", () => {
    expect(split("2 cups plus 2 tbsp flour")).toEqual({
      amount: "2 cups",
      name: "plus 2 tbsp flour",
      amountRead: true,
    });
  });
  it("returns whitespace-only input unchanged and read (callers enforce non-empty)", () => {
    expect(split("   ")).toEqual({ amount: "", name: "   ", amountRead: true });
  });
  it("does not let fraction expansion grow the name", () => {
    const line = `1 ${`1${c(0xbd)} `.repeat(25_000)}x`;
    expect(split(line).name.length).toBeLessThanOrEqual(line.length);
  });
});
