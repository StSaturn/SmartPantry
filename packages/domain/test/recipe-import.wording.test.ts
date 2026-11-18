import { describe, expect, it } from "vitest";
import {
  IMPORT_NOTICE,
  IMPORT_RESPONSIBILITY,
  IMPORT_WORDING,
  describeImportRefusal,
} from "../src";

describe("wording", () => {
  it("has plain wording for every cause, with no input and no safety claim", () => {
    const text = Object.values(IMPORT_WORDING).join(" ");
    for (const word of ["safe ", "allergen-free", "allergen-friendly", "guarantee", "verified"]) {
      expect(text.toLowerCase()).not.toContain(word);
    }
    for (const sentence of Object.values(IMPORT_WORDING)) {
      expect(sentence.length).toBeGreaterThan(10);
      expect(sentence.endsWith(".")).toBe(true);
    }
  });
  it("covers every cause the import steps and the API can report", () => {
    const ids = [
      "EMPTY",
      "TOO_LARGE",
      "NOT_DATA_PAGE",
      "NOT_JSON",
      "TOO_DEEP",
      "TOO_MUCH_DATA",
      "FORBIDDEN_KEY",
      "NO_RECIPE",
      "MANY_RECIPES",
      "STEP_REF_SYNTAX",
      "ATTESTATION_REQUIRED",
      "ATTRIBUTION_REQUIRED",
      "TOO_MANY_REQUESTS",
      "IMPORT_INVALID",
      "IMPORT_FAILED",
    ] as const;
    for (const id of ids) expect(IMPORT_WORDING[id]).toBeTruthy();
    expect(Object.keys(IMPORT_WORDING)).toHaveLength(40);
  });
  it("adds the member label and position, and the limit for a too-long value", () => {
    expect(
      describeImportRefusal({ id: "INGREDIENT_TOO_LONG", field: "ingredient", index: 3 }),
    ).toBe("An ingredient line is too long. (Ingredient 3)");
    expect(describeImportRefusal({ id: "EMPTY" })).toBe("Paste the recipe data first.");
    expect(describeImportRefusal({ id: "FIELD_TOO_LONG", field: "permissionNote" })).toBe(
      "A value is too long. (Permission note, at most 80 characters)",
    );
    expect(describeImportRefusal({ id: "FIELD_TOO_LONG", field: "mystery" })).toBe(
      "A value is too long. (mystery)",
    );
  });
  it("shows braces only where the sentence names the reserved or data syntax", () => {
    for (const [id, sentence] of Object.entries(IMPORT_WORDING)) {
      if (id !== "STEP_REF_SYNTAX" && id !== "NOT_DATA") expect(sentence).not.toMatch(/[{}]/);
    }
  });
  it("keeps the fixed notices", () => {
    expect(IMPORT_NOTICE).toBe(
      "Imported as written. Not checked for allergens, nutrition, or food safety.",
    );
    expect(IMPORT_RESPONSIBILITY).toBe(
      "Only import a recipe you created or have permission to store.",
    );
  });
});
