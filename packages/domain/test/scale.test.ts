import { describe, expect, it } from "vitest";
import { D } from "../src/decimal";
import { parseQuantity } from "../src/parse";
import { createQuantity } from "../src/quantity";
import { scaleAmount, scaleServings } from "../src/scale";

const scale = (text: string, base: number, target: number) => {
  const r = scaleServings(parseQuantity(text), base, target);
  if (!r.ok) throw new Error(r.error);
  return r.value;
};

describe("serving scaling", () => {
  it("scales 1/3 cup from 4 to 6 servings to exactly 1/2 cup", () => {
    const q = scale("1/3 cup", 4, 6);
    expect(q.value?.equals("0.5")).toBe(true);
    expect(q.value?.toString()).toBe("0.5");
    expect(q.unit).toBe("cup");
  });

  it("is exact for common recipe changes", () => {
    expect(scale("2 cups", 4, 6).value?.toString()).toBe("3");
    expect(scale("1 egg", 4, 6).value?.toString()).toBe("1.5");
    expect(scale("1 1/2 cups", 4, 8).value?.toString()).toBe("3");
    expect(scale("3/4 tsp", 4, 2).value?.toString()).toBe("0.375");
    expect(scale("2/3 cup", 6, 9).value?.toString()).toBe("1");
    expect(scale("500 g", 4, 1).value?.toString()).toBe("125");
    expect(scale("0.1 cup", 1, 3).value?.toString()).toBe("0.3");
  });

  it("keeps full precision when the result does not terminate", () => {
    const q = scale("1/3 cup", 4, 5); // 5/12
    expect(q.value?.toFixed(10)).toBe("0.4166666667");
    expect(q.value?.toString().length).toBeGreaterThan(30);
  });

  it("returns the same amount when servings do not change", () => {
    expect(scale("1/3 cup", 4, 4).value?.equals(new D(1).div(3))).toBe(true);
    expect(scale("1 1/2 cups", 4, 4).value?.toString()).toBe("1.5");
  });

  it("round-trips: scaling up then back gives the original", () => {
    for (const text of ["1/3 cup", "2/3 cup", "1 1/2 tsp", "7 g", "0.125 kg", "5/12 cup"]) {
      const original = parseQuantity(text);
      for (const [a, b] of [
        [4, 6],
        [3, 7],
        [2, 12],
        [1, 5],
      ] as const) {
        const up = scaleServings(original, a, b);
        expect(up.ok).toBe(true);
        if (!up.ok) continue;
        const back = scaleServings(up.value, b, a);
        expect(back.ok && back.value.value?.minus(original.value!).abs().lessThan("1e-30")).toBe(
          true,
        );
      }
    }
  });

  it("preserves unit, original text, confidence and issues", () => {
    const q = scale("about 2 cups flour", 4, 8);
    expect(q.value?.toString()).toBe("4");
    expect(q.unit).toBe("cup");
    expect(q.originalText).toBe("about 2 cups flour");
    expect(q.confidence).toBe("estimated");
  });

  it("does not mutate its input", () => {
    const q = parseQuantity("1/3 cup");
    const before = q.value!.toString();
    scaleServings(q, 4, 6);
    expect(q.value!.toString()).toBe(before);
  });

  it("leaves amounts with no number unchanged rather than inventing one", () => {
    for (const text of ["half a bag", "to taste", "2-3 cups", "1 pinch", "8 oz"]) {
      const q = parseQuantity(text);
      const r = scaleServings(q, 4, 6);
      if (q.value === null) expect(r).toEqual({ ok: true, value: q });
    }
    const half = scale("half a bag", 4, 6);
    expect(half.value).toBeNull();
    expect(half.fullness).toBe("half");
  });

  it("scales zero to zero", () => {
    expect(scale("0 cups", 4, 6).value?.toString()).toBe("0");
  });

  it("scaleAmount works on bare decimals", () => {
    const r = scaleAmount(new D("2.5"), 5, 10);
    expect(r.ok && r.value.toString()).toBe("5");
  });
});

describe("serving validation (whole numbers only in Phase 1)", () => {
  const q = createQuantity({ value: "1", unit: "cup" });

  it.each([0, -1, -4, 1.5, 0.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 60])(
    "rejects target servings %s",
    (n) => {
      expect(scaleServings(q, 4, n)).toEqual({ ok: false, error: "invalid_target_servings" });
    },
  );

  it.each([0, -2, 2.5, Number.NaN])("rejects base servings %s", (n) => {
    expect(scaleServings(q, n, 4)).toEqual({ ok: false, error: "invalid_base_servings" });
  });

  it("rejects bad servings even when the quantity has no value", () => {
    expect(scaleServings(parseQuantity("half a bag"), 4, 0)).toEqual({
      ok: false,
      error: "invalid_target_servings",
    });
  });

  it("scaleAmount rejects them too", () => {
    expect(scaleAmount(new D(1), 4, 0)).toEqual({ ok: false, error: "invalid_target_servings" });
    expect(scaleAmount(new D(1), 0, 4)).toEqual({ ok: false, error: "invalid_base_servings" });
  });
});
