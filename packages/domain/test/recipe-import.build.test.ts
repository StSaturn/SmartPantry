import { describe, expect, it } from "vitest";
import {
  IMPORT_MARKER,
  IMPORT_NOTICE,
  IMPORT_RESPONSIBILITY,
  IMPORT_WORDING,
  buildImportRecipe,
  composeImportAttribution,
  describeImportRefusal,
  hasImportMarker,
  parseRecipeImport,
  type ImportAttestation,
} from "../src";

const compose = (a: ImportAttestation | null) => composeImportAttribution(a);
const permission = (over: Partial<Extract<ImportAttestation, { kind: "permission" }>> = {}) =>
  ({
    kind: "permission",
    sourceTitle: "Grandma's Cookbook",
    permissionNote: "Written permission from the author",
    ...over,
  }) as ImportAttestation;

describe("composeImportAttribution goldens", () => {
  it("own", () => {
    expect(compose({ kind: "own" })).toEqual({
      ok: true,
      value: {
        sourceLabel: "My recipe",
        sourceAttribution: "Imported. Confirmed by the member as their own recipe.",
      },
    });
  });
  it("permission with and without optional parts", () => {
    expect(compose(permission())).toEqual({
      ok: true,
      value: {
        sourceLabel: "Grandma's Cookbook",
        sourceAttribution: "Imported. Permission: Written permission from the author.",
      },
    });
    const full = compose(permission({ author: "Pat Cook", url: "https://example.com/a" }));
    expect(full).toEqual({
      ok: true,
      value: {
        sourceLabel: "Grandma's Cookbook",
        sourceAttribution:
          "Imported. By Pat Cook. Original: https://example.com/a. Permission: Written permission from the author.",
      },
    });
  });
  it("the worst case is exactly 290 characters and every part is bounded", () => {
    const url = `https://x.com/${"a".repeat(106)}`;
    const r = compose(
      permission({
        sourceTitle: "t".repeat(120),
        author: "a".repeat(50),
        url,
        permissionNote: "n".repeat(80),
      }),
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(url).toHaveLength(120);
      expect(r.value.sourceAttribution).toHaveLength(290);
      expect(r.value.sourceLabel).toHaveLength(120);
    }
    for (const bad of [
      permission({ sourceTitle: "t".repeat(121) }),
      permission({ author: "a".repeat(51) }),
      permission({ permissionNote: "n".repeat(81) }),
    ]) {
      const x = compose(bad);
      expect(x.ok).toBe(false);
      if (!x.ok) expect(x.error.id).toBe("FIELD_TOO_LONG");
    }
  });
  it("refuses a missing attestation, title, short note, bad address, and hostile text", () => {
    const id = (a: ImportAttestation | null) => {
      const r = compose(a);
      return r.ok ? "ok" : r.error.id;
    };
    expect(id(null)).toBe("ATTESTATION_REQUIRED");
    expect(id(permission({ sourceTitle: "  " }))).toBe("SOURCE_TITLE_REQUIRED");
    expect(id(permission({ permissionNote: "short" }))).toBe("NOTE_TOO_SHORT");
    expect(id(permission({ url: "javascript:alert(1)" }))).toBe("HYGIENE_SCHEME");
    expect(id(permission({ url: "ftp://x.com/a" }))).toBe("URL_INVALID");
    expect(id(permission({ url: "https://x.com/a b" }))).toBe("URL_INVALID");
    expect(id(permission({ sourceTitle: "<b>x</b>" }))).toBe("HYGIENE_MARKUP");
    expect(id(permission({ permissionNote: "see data: elsewhere ok" }))).toBe("HYGIENE_SCHEME");
    expect(id(permission({ author: "a<b" }))).toBe("HYGIENE_MARKUP");
  });
  it("always starts with the marker", () => {
    for (const a of [{ kind: "own" } as const, permission()]) {
      const r = compose(a);
      expect(r.ok && hasImportMarker(r.value.sourceAttribution)).toBe(true);
    }
    expect(hasImportMarker(null)).toBe(false);
    expect(hasImportMarker("Imported")).toBe(false);
    expect(hasImportMarker(`${IMPORT_MARKER} x`)).toBe(true);
  });
});

describe("buildImportRecipe", () => {
  const parsed = (extra: Record<string, unknown> = {}) => {
    const r = parseRecipeImport(
      JSON.stringify({
        "@type": "Recipe",
        name: "Pancakes",
        recipeYield: "4",
        prepTime: "PT10M",
        recipeIngredient: ["1 1/2 cups flour", "2 eggs"],
        recipeInstructions: ["Mix.", "Cook."],
        ...extra,
      }),
    );
    if (!r.ok) throw new Error("parse failed");
    return r.value;
  };
  const attribution = { sourceLabel: "My recipe", sourceAttribution: "Imported. x" };

  it("builds exactly the fields the recipe model takes, with the rest empty", () => {
    const r = buildImportRecipe(parsed(), {}, attribution);
    expect(r).toEqual({
      ok: true,
      value: {
        title: "Pancakes",
        description: null,
        baseServings: 4,
        prepMinutes: 10,
        cookMinutes: null,
        toolsNote: null,
        sourceLabel: "My recipe",
        sourceAttribution: "Imported. x",
        dietaryTags: [],
        ingredients: [
          { amount: "1 1/2 cups", name: "flour" },
          { amount: "2", name: "eggs" },
        ],
        steps: ["Mix.", "Cook."],
      },
    });
  });
  it("applies title and servings edits, with hygiene", () => {
    const d = parsed({ recipeYield: "lots" });
    const noServings = buildImportRecipe(d, {}, attribution);
    expect(noServings.ok ? "ok" : noServings.error.id).toBe("SERVINGS_REQUIRED");
    const fixed = buildImportRecipe(d, { title: "  Better  pancakes ", servings: 6 }, attribution);
    expect(fixed.ok && [fixed.value.title, fixed.value.baseServings]).toEqual([
      "Better pancakes",
      6,
    ]);
    for (const servings of [0, 101, 2.5]) {
      const r = buildImportRecipe(d, { servings }, attribution);
      expect(r.ok ? "ok" : r.error.id).toBe("SERVINGS_REQUIRED");
    }
    const hostile = buildImportRecipe(d, { title: "<script>", servings: 2 }, attribution);
    expect(hostile.ok ? "ok" : hostile.error.id).toBe("HYGIENE_MARKUP");
    const blank = buildImportRecipe(d, { title: "   ", servings: 2 }, attribution);
    expect(blank.ok ? "ok" : blank.error.id).toBe("TITLE_REQUIRED");
  });
});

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
  it("adds the field and position but nothing else", () => {
    expect(
      describeImportRefusal({ id: "INGREDIENT_TOO_LONG", field: "ingredient", index: 3 }),
    ).toBe("An ingredient line is too long. (Ingredient 3)");
    expect(describeImportRefusal({ id: "EMPTY" })).toBe("Paste the recipe data first.");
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

describe("untrusted input", () => {
  const bad = (v: unknown) => composeImportAttribution(v);
  it("never throws on wrong types and treats unknown kinds as no attestation", () => {
    for (const v of [
      null,
      undefined,
      5,
      "own",
      [],
      { kind: "Own" },
      { kind: "" },
      { kind: 5 },
      {},
    ]) {
      const r = bad(v);
      expect(r.ok ? "ok" : r.error.id).toBe("ATTESTATION_REQUIRED");
    }
    const r = bad({ kind: "permission", sourceTitle: 5, permissionNote: {} });
    expect(r.ok ? "ok" : r.error.id).toBe("SOURCE_TITLE_REQUIRED");
    const r2 = bad({ kind: "permission", sourceTitle: "Book", permissionNote: [1] });
    expect(r2.ok ? "ok" : r2.error.id).toBe("NOTE_TOO_SHORT");
    const r3 = bad({
      kind: "permission",
      sourceTitle: "Book",
      permissionNote: "Written permission",
      author: 5,
      url: {},
    });
    expect(r3.ok).toBe(true);
  });
  it("does not read inherited properties", () => {
    const proto = { author: "Inherited Author" };
    const a = Object.assign(Object.create(proto) as object, {
      kind: "permission",
      sourceTitle: "Book",
      permissionNote: "Written permission",
    });
    const r = bad(a);
    expect(r.ok && r.value.sourceAttribution).toBe("Imported. Permission: Written permission.");
  });
  it("omits blank optional parts and measures after normalization", () => {
    const base = { kind: "permission", sourceTitle: "Book", permissionNote: "Written permission" };
    const blank = bad({ ...base, author: "  ", url: " " });
    expect(blank.ok && blank.value.sourceAttribution).toBe(
      "Imported. Permission: Written permission.",
    );
    const entityOnly = bad({ ...base, author: "&nbsp;" });
    expect(entityOnly.ok && entityOnly.value.sourceAttribution).toBe(
      "Imported. Permission: Written permission.",
    );
    expect(bad({ ...base, author: "&amp;".repeat(10) }).ok).toBe(true);
    const long = bad({ ...base, author: `${"a".repeat(49)}&amp;&amp;` });
    expect(long.ok ? "ok" : long.error.id).toBe("FIELD_TOO_LONG");
  });
  it("pins the note boundaries and the single trailing period", () => {
    const note = (n: string) => bad({ kind: "permission", sourceTitle: "Book", permissionNote: n });
    expect(note("n".repeat(9)).ok).toBe(false);
    expect(note("n".repeat(10)).ok).toBe(true);
    expect(note("n".repeat(80)).ok).toBe(true);
    expect(note("n".repeat(81)).ok).toBe(false);
    expect(note(`  ${"n".repeat(80)}  `).ok).toBe(true);
    const dotted = note("Approved by the author.");
    expect(dotted.ok && dotted.value.sourceAttribution).toBe(
      "Imported. Permission: Approved by the author.",
    );
  });
  it("refuses an address with padding and one over 120 characters", () => {
    const withUrl = (url: string) =>
      bad({ kind: "permission", sourceTitle: "Book", permissionNote: "Written permission", url });
    expect(withUrl(" https://x.com/a").ok).toBe(false);
    expect(withUrl(`https://x.com/${"a".repeat(107)}`).ok).toBe(false);
  });
  it("buildImportRecipe refuses wrong types instead of throwing", () => {
    const d = parseRecipeImport(
      JSON.stringify({
        "@type": "Recipe",
        name: "A",
        recipeYield: "2",
        recipeIngredient: ["1 egg"],
        recipeInstructions: ["Cook."],
      }),
    );
    if (!d.ok) throw new Error("parse failed");
    const att = { sourceLabel: "My recipe", sourceAttribution: "Imported. x" };
    expect(buildImportRecipe(d.value, {}, null).ok).toBe(false);
    expect(buildImportRecipe(d.value, { title: 5 }, att).ok).toBe(false);
    expect(buildImportRecipe(d.value, { servings: "3" }, att).ok).toBe(false);
  });
  it("shows a label and the limit for a too-long value, and no braces except the reserved-syntax hint", () => {
    expect(describeImportRefusal({ id: "FIELD_TOO_LONG", field: "permissionNote" })).toBe(
      "A value is too long. (Permission note, at most 80 characters)",
    );
    for (const [id, sentence] of Object.entries(IMPORT_WORDING)) {
      if (id !== "STEP_REF_SYNTAX" && id !== "NOT_DATA") expect(sentence).not.toMatch(/[{}]/);
    }
  });
});
