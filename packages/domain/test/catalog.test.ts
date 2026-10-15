import { describe, expect, it } from "vitest";
import {
  CATALOG_WORDING,
  DEFAULT_CATALOG_LIMITS,
  PROVIDER_REGISTRY,
  cleanProductText,
  providerPackageSize,
  truncateToUtcHour,
} from "../src";

describe("providerPackageSize (Task 011, AC13)", () => {
  it("converts the provider's weight codes exactly", () => {
    expect(providerPackageSize("16 ONZ")).toMatchObject({
      text: "16 oz",
      ounceKind: "mass",
      unit: "g",
      value: "453.59237",
    });
    expect(providerPackageSize("13.5200 LBR")).toMatchObject({
      text: "13.52 lb",
      ounceKind: null,
      unit: "g",
      value: "6132.5688424",
    });
    expect(providerPackageSize("112 GRM")).toMatchObject({
      text: "112 g",
      unit: "g",
      value: "112",
    });
    expect(providerPackageSize("1.5 KGM")).toMatchObject({ text: "1.5 kg", value: "1500" });
    expect(providerPackageSize("250 MLT")).toMatchObject({
      text: "250 ml",
      unit: "ml",
      value: "250",
    });
    expect(providerPackageSize("2 LTR")).toMatchObject({ text: "2 l", unit: "ml", value: "2000" });
    expect(providerPackageSize("12 FLO")).toMatchObject({
      text: "12 fl oz",
      ounceKind: "fluid",
      unit: "ml",
    });
  });

  it("leaves the size out when it cannot be converted exactly", () => {
    for (const bad of [
      "",
      "16",
      "ONZ",
      "16 oz",
      "16 onz",
      "16 XYZ",
      "0 ONZ",
      "0.0 GRM",
      "-5 GRM",
      "about 16 ONZ",
      "16 ONZ/454 GRM",
      "1/2 LBR",
      "1e3 GRM",
      "16  ONZ",
      "1234567890123 GRM",
      "16 ONZ extra",
      "12 EACH",
    ]) {
      expect(providerPackageSize(bad), bad).toBeNull();
    }
  });

  it("strips control characters before matching and keeps the provider text", () => {
    expect(providerPackageSize(" 16 ONZ\u0000 ")?.providerText).toBe("16 ONZ");
  });
});

describe("cleanProductText", () => {
  it("trims and strips control characters only", () => {
    expect(cleanProductText("  Cheerios\u0007 Cereal \n")).toBe("Cheerios Cereal");
    expect(cleanProductText("A\u2028B\u2029C")).toBe("ABC"); // line separators too
    expect(cleanProductText("A  B")).toBe("A  B"); // no whitespace collapsing
    expect(cleanProductText("MiXeD Case")).toBe("MiXeD Case"); // case preserved
  });
});

describe("catalog constants", () => {
  it("keeps the wording verbatim (AC3, AC4, AC14)", () => {
    expect(CATALOG_WORDING.prefillLabel).toBe("From a product database, not confirmed");
    expect(CATALOG_WORDING.notice).toBe(
      "Product details come from a public database and may be wrong. Check the package.",
    );
    expect(CATALOG_WORDING.notFound).toBe(
      "No product found for this barcode. You can enter it yourself.",
    );
    expect(CATALOG_WORDING.unavailable).toBe(
      "Barcode lookup is not available right now. You can enter the item yourself.",
    );
  });

  it("registers USDA FoodData Central with its citation", () => {
    expect(PROVIDER_REGISTRY.usda_fdc).toMatchObject({
      label: "USDA FoodData Central",
      citation: "Source: USDA FoodData Central",
    });
  });

  it("uses the approved defaults", () => {
    expect(DEFAULT_CATALOG_LIMITS).toEqual({
      positiveTtlMs: 30 * 24 * 3_600_000,
      negativeTtlMs: 24 * 3_600_000,
      timeoutMs: 3000,
      householdCapPerHour: 30,
      globalBudgetPerHour: 500,
    });
  });

  it("truncates to the UTC hour", () => {
    expect(truncateToUtcHour(new Date("2026-10-15T10:30:12.345Z")).toISOString()).toBe(
      "2026-10-15T10:00:00.000Z",
    );
  });
});
