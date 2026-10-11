import { describe, expect, it } from "vitest";
import { D } from "../src/decimal";
import { formatAmount, formatQuantity } from "../src/format";
import { parseQuantity } from "../src/parse";
import { createQuantity, fromDTO, toDTO } from "../src/quantity";
import { scaleServings } from "../src/scale";

const fmt = (text: string) => formatQuantity(parseQuantity(text));

describe("human-readable formatting", () => {
  it("shows cooking fractions for US units", () => {
    expect(fmt("1.5 cups")).toBe("1 1/2 cups");
    expect(fmt("1/2 cup")).toBe("1/2 cup");
    expect(fmt("1 cup")).toBe("1 cup");
    expect(fmt("2 cups")).toBe("2 cups");
    expect(fmt("1/3 cup")).toBe("1/3 cup");
    expect(fmt("2/3 tsp")).toBe("2/3 tsp");
    expect(fmt("3/4 lb")).toBe("3/4 lb");
    expect(fmt("2 1/8 tbsp")).toBe("2 1/8 tbsp");
    expect(fmt("1 fl oz")).toBe("1 fl oz");
    expect(fmt("2 gallons")).toBe("2 gallons");
  });

  it("shows decimals for metric units and rounds to two places", () => {
    expect(fmt("500 g")).toBe("500 g");
    expect(fmt("0.5 kg")).toBe("0.5 kg");
    expect(formatQuantity(createQuantity({ value: "354.88235475", unit: "ml" }))).toBe("354.88 ml");
    expect(fmt("1000 ml")).toBe("1000 ml");
  });

  it("rounds near-fractions for display only", () => {
    expect(formatAmount(new D("0.4999999999"), { fractions: true })).toBe("1/2");
    expect(formatAmount(new D("1.999"), { fractions: true })).toBe("2");
    expect(formatAmount(new D("2.003"), { fractions: true })).toBe("2");
    expect(formatAmount(new D("0.45"), { fractions: true })).toBe("0.45");
    expect(formatAmount(new D("0.001"))).toBe("<0.01");
    expect(formatAmount(new D("0"))).toBe("0");
  });

  it("formats counts without a noisy label", () => {
    expect(fmt("4 each")).toBe("4");
    expect(fmt("2 dozen")).toBe("2 dozen");
    expect(fmt("1 dozen")).toBe("1 dozen");
    expect(fmt("half a dozen")).toBe("1/2 dozen");
  });

  it("flags estimates and unknowns instead of hiding them", () => {
    expect(fmt("about 2 cups")).toBe("about 2 cups");
    expect(fmt("3 eggs")).toBe("about 3");
    expect(fmt("8 oz")).toBe("8 (unit unknown)");
    expect(fmt("half a bag")).toBe("half a bag");
    expect(formatQuantity(createQuantity())).toBe("unknown amount");
  });

  it("does not change the stored precision", () => {
    const original = parseQuantity("1/3 cup");
    const storedBefore = original.value!.toString();
    const shown = formatQuantity(original);
    expect(shown).toBe("1/3 cup");
    expect(original.value!.toString()).toBe(storedBefore);
    expect(storedBefore.length).toBeGreaterThan(30);

    const scaled = scaleServings(parseQuantity("1/3 cup"), 4, 5);
    if (!scaled.ok) throw new Error("scale failed");
    const full = scaled.value.value!.toString();
    formatQuantity(scaled.value);
    formatQuantity(scaled.value, { fractions: false });
    expect(scaled.value.value!.toString()).toBe(full);
    expect(full).not.toBe(scaled.value.value!.toDecimalPlaces(2).toString());
  });

  it("formats a scaled amount from its exact value", () => {
    const r = scaleServings(parseQuantity("1/3 cup"), 4, 6);
    expect(r.ok && formatQuantity(r.value)).toBe("1/2 cup");
  });

  it("can force decimals", () => {
    expect(formatQuantity(parseQuantity("1.5 cups"), { fractions: false })).toBe("1.5 cups");
  });
});

describe("quantity storage shape", () => {
  it("serializes decimals as strings and loses no precision", () => {
    const q = parseQuantity("about 1/3 cup");
    const dto = toDTO(q);
    expect(typeof dto.value).toBe("string");
    expect(dto.value).toBe(q.value!.toString());
    const back = fromDTO(JSON.parse(JSON.stringify(dto)));
    expect(back.ok && back.value.value!.equals(q.value!)).toBe(true);
    expect(back.ok && back.value.originalText).toBe("about 1/3 cup");
    expect(back.ok && back.value.confidence).toBe("estimated");
  });

  it("round-trips a quantity with no value", () => {
    const q = parseQuantity("half a bag");
    const back = fromDTO(toDTO(q));
    expect(back.ok && back.value).toEqual(q);
  });

  it("rejects invalid stored data", () => {
    const base = toDTO(parseQuantity("2 cups"));
    expect(fromDTO({ ...base, value: "-1" }).ok).toBe(false);
    expect(fromDTO({ ...base, value: "abc" }).ok).toBe(false);
    expect(fromDTO({ ...base, unit: "furlong" as never }).ok).toBe(false);
    expect(fromDTO({ ...base, confidence: "sure" as never }).ok).toBe(false);
    expect(fromDTO({ ...base, fullness: "overflowing" as never }).ok).toBe(false);
  });

  it("createQuantity rejects negative and non-finite values", () => {
    expect(() => createQuantity({ value: "-1" })).toThrow(RangeError);
    expect(() => createQuantity({ value: "Infinity" })).toThrow(RangeError);
  });
});
