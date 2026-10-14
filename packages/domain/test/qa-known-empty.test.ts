// Independent QA probes (owner: Independent QA) for Task 009 reopened Low finding 1: a confirmed
// empty is never described as approximate, with or without a number, while estimates still are.
import { describe, expect, it } from "vitest";
import {
  describeStoredQuantity,
  describeUncertainty,
  estimateFromFullness,
  matchLine,
  parsePackageSize,
  parseQuantity,
  parseRecipeAmount,
  toStoredQuantity,
  type PantryEntry,
  type StoredQuantity,
} from "../src";

const base = toStoredQuantity(parseQuantity("half a bag"));
const empty = (over: Partial<StoredQuantity> = {}): StoredQuantity => ({
  ...base,
  value: null,
  unit: null,
  displayUnit: null,
  fullness: "empty",
  confidence: "confirmed",
  issues: [],
  originalText: "Empty",
  ...over,
});

describe("QA describeStoredQuantity and known-empty", () => {
  it("confirmed empty, no number: Empty, not approximate, no normalized text", () => {
    expect(describeStoredQuantity(empty())).toEqual({
      primary: "Empty",
      approximate: false,
      normalized: null,
    });
    expect(describeUncertainty(empty())).toBe("Empty");
  });
  it("confirmed empty, original text blank or typed 'empty': still Empty", () => {
    expect(describeStoredQuantity(empty({ originalText: "" })).primary).toBe("Empty");
    expect(describeStoredQuantity(empty({ originalText: "empty" })).approximate).toBe(false);
  });
  it("empty that is only estimated is still approximate", () => {
    expect(describeStoredQuantity(empty({ confidence: "estimated" })).approximate).toBe(true);
    expect(describeStoredQuantity(empty({ confidence: "unknown" as never })).approximate).toBe(
      true,
    );
  });
  it("other bands stay approximate even when confirmed", () => {
    for (const fullness of ["unopened", "mostly_full", "half", "low"] as const) {
      expect(describeStoredQuantity(empty({ fullness })).approximate).toBe(true);
    }
  });
  it("a confirmed zero with a number is not 'about' or approximate", () => {
    const zero = empty({ value: "0", unit: "g", displayUnit: "g" });
    const d = describeStoredQuantity(zero);
    expect(d.approximate).toBe(false);
    expect(d.primary).not.toMatch(/about/);
  });
  it("estimates from a band are approximate", () => {
    const s = parsePackageSize("1 kg");
    if (!s.ok) throw new Error("size");
    expect(describeStoredQuantity(estimateFromFullness("half", s.value)).approximate).toBe(true);
  });
});

describe("QA matching message for a known-empty pantry item", () => {
  const a = parseRecipeAmount("500 g");
  if (!a.ok) throw new Error("amount");
  const line = { position: 1, name: "flour", ingredientId: null, amount: a.value };
  const entry = (q: StoredQuantity): PantryEntry => ({
    id: "p",
    name: "flour",
    ingredientId: null,
    quantity: q,
    archived: false,
  });
  it("is treated as none (zero), never as an unknown or approximate amount", () => {
    const m = matchLine(line, [entry(empty())], 4, 4, "metric");
    expect(m.reason).not.toBe("unknown_amount");
    expect(m.reason).not.toBe("approximate_amount");
    expect(m.message).not.toMatch(/approximate|unknown/i);
    expect(m.message).toContain("none");
  });
  it("an estimated empty is NOT treated as zero", () => {
    const m = matchLine(line, [entry(empty({ confidence: "estimated" }))], 4, 4, "metric");
    expect(m.reason).toBe("unknown_amount");
  });
});
