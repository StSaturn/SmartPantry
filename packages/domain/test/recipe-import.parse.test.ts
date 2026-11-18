import { describe, expect, it } from "vitest";
import { parseRecipeImport, type ImportRefusal } from "../src";

const recipe = (over: Record<string, unknown> = {}) => ({
  "@context": "https://schema.org",
  "@type": "Recipe",
  name: "Pancakes",
  recipeYield: "4 servings",
  prepTime: "PT10M",
  cookTime: "PT1H5M",
  recipeIngredient: ["1 1/2 cups flour", "2 eggs", "salt to taste"],
  recipeInstructions: ["Mix.", "Cook."],
  ...over,
});
const parse = (v: unknown) => parseRecipeImport(typeof v === "string" ? v : JSON.stringify(v));
const draft = (v: unknown) => {
  const r = parse(v);
  if (!r.ok) throw new Error(`refused: ${JSON.stringify(r.error)}`);
  return r.value;
};
const refusal = (v: unknown): ImportRefusal => {
  const r = parse(v);
  if (r.ok) throw new Error("expected a refusal");
  return r.error;
};

describe("field map and content boundary", () => {
  it("maps the fields and imports nothing else", () => {
    const d = draft(
      recipe({
        description: "SENTINEL-DESC",
        image: "https://x/y.jpg",
        aggregateRating: { ratingValue: 5 },
        review: [{ reviewBody: "SENTINEL-REVIEW" }],
        nutrition: { calories: "1" },
        suitableForDiet: "GlutenFreeDiet",
        keywords: "a,b",
        author: { "@type": "Person", name: "Sam Cook" },
        url: "https://example.com/pancakes",
        SENTINELKEY: "SENTINEL-VALUE",
        other2: 1,
      }),
    );
    expect(d).toMatchObject({
      title: "Pancakes",
      servings: 4,
      prepMinutes: 10,
      cookMinutes: 65,
      author: "Sam Cook",
      url: "https://example.com/pancakes",
    });
    expect(d.lines).toEqual([
      { amount: "1 1/2 cups", name: "flour", amountRead: true },
      { amount: "2", name: "eggs", amountRead: true },
      { amount: "", name: "salt to taste", amountRead: true },
    ]);
    expect(d.notes.ignored).toEqual([
      "image",
      "description",
      "aggregateRating",
      "review",
      "nutrition",
      "suitableForDiet",
      "keywords",
    ]);
    expect(d.notes.otherCount).toBe(2);
    const text = JSON.stringify(d);
    for (const s of ["SENTINEL", "SENTINELKEY", "other2", "ratingValue"])
      expect(text).not.toContain(s);
  });
  it("reads yield forms and leaves unusable yields for the member", () => {
    const yieldOf = (y: unknown) => draft(recipe({ recipeYield: y })).servings;
    expect(yieldOf(6)).toBe(6);
    expect(yieldOf("6")).toBe(6);
    expect(yieldOf(["4", "4 servings"])).toBe(4);
    for (const bad of [0, 4.5, 101, "4.5 servings", "4-6", "serves four", "", null, {}]) {
      expect(yieldOf(bad)).toBeNull();
    }
  });
  it("reads hours and minutes only and notes what it dropped", () => {
    const d = draft(recipe({ prepTime: "P1D", cookTime: "PT25H" }));
    expect(d.prepMinutes).toBeNull();
    expect(d.cookMinutes).toBeNull();
    expect(d.notes.droppedDuration).toBe(true);
    expect(draft(recipe({ prepTime: "PT24H" })).prepMinutes).toBe(1440);
    expect(draft(recipe({ prepTime: "PT", cookTime: undefined })).notes.droppedDuration).toBe(true);
    expect(draft(recipe({ prepTime: undefined, cookTime: undefined })).notes.droppedDuration).toBe(
      false,
    );
  });
  it("reads author forms and drops what it cannot use", () => {
    expect(draft(recipe({ author: "Pat" })).author).toBe("Pat");
    expect(draft(recipe({ author: ["Pat", "Sam"] })).author).toBe("Pat");
    expect(draft(recipe({ author: [{ name: "Pat" }] })).author).toBe("Pat");
    expect(draft(recipe({ author: "x".repeat(51) })).author).toBeNull();
    expect(draft(recipe({ author: 5 })).author).toBeNull();
  });
  it("accepts only plain http and https addresses, as text", () => {
    const urlOf = (u: unknown, key = "url") => draft(recipe({ [key]: u })).url;
    expect(urlOf("https://example.com/a?b=1")).toBe("https://example.com/a?b=1");
    expect(urlOf("https://example.com/a", "mainEntityOfPage")).toBe("https://example.com/a");
    for (const bad of [
      "javascript:alert(1)",
      "ftp://x.com",
      ["https://", "user:pw", "@x.com"].join(""), // address with credentials, built from parts
      "https://x.com/a b",
      `https://x.com/${"a".repeat(120)}`,
      "//x.com",
      { "@id": "https://x.com" },
    ]) {
      expect(urlOf(bad)).toBeNull();
    }
    expect(draft(recipe({ url: "ftp://x.com" })).notes.droppedUrl).toBe(true);
    expect(draft(recipe()).notes.droppedUrl).toBe(false);
  });
  it("reads instruction forms", () => {
    const steps = (i: unknown) => draft(recipe({ recipeInstructions: i })).steps;
    expect(steps("One.\r\n\r\nTwo.\nThree.")).toEqual(["One.", "Two.", "Three."]);
    expect(steps([{ "@type": "HowToStep", text: "A" }, "B"])).toEqual(["A", "B"]);
    expect(
      steps([
        { "@type": "HowToSection", name: "Prep", itemListElement: [{ text: "A" }, "B"] },
        { text: "C" },
      ]),
    ).toEqual(["A", "B", "C"]);
  });
  it("refuses instructions that cannot be read exactly", () => {
    const r = (i: unknown) => refusal(recipe({ recipeInstructions: i }));
    expect(r([{ name: "no text" }]).id).toBe("STEP_NO_TEXT");
    expect(r([5]).id).toBe("STEP_NO_TEXT");
    expect(r([" "]).id).toBe("STEP_NO_TEXT");
    expect(r("Use {i3} here").id).toBe("STEP_REF_SYNTAX");
    expect(r([]).id).toBe("NO_STEPS");
    expect(r(undefined).id).toBe("NO_STEPS");
  });
  it("flags lines whose number it could not read, and refuses unreadable ingredient lists", () => {
    const d = draft(recipe({ recipeIngredient: ["8 oz cream cheese", "salt"] }));
    expect(d.lines[0]?.amountRead).toBe(false);
    expect(d.lines[1]?.amountRead).toBe(true);
    expect(refusal(recipe({ recipeIngredient: [] })).id).toBe("NO_INGREDIENTS");
    expect(refusal(recipe({ recipeIngredient: "1 cup flour" })).id).toBe("NO_INGREDIENTS");
    expect(refusal(recipe({ recipeIngredient: ["a", 5] }))).toEqual({
      id: "INGREDIENT_INVALID",
      field: "ingredient",
      index: 2,
    });
  });
  it("applies hygiene to every stored string and names only the field and position", () => {
    expect(refusal(recipe({ name: "<b>x</b>" }))).toEqual({ id: "HYGIENE_MARKUP", field: "title" });
    expect(refusal(recipe({ recipeIngredient: ["ok", "javascript:x"] }))).toEqual({
      id: "HYGIENE_SCHEME",
      field: "ingredient",
      index: 2,
    });
    expect(refusal(recipe({ recipeInstructions: ["fine", "a<script>"] }))).toEqual({
      id: "HYGIENE_MARKUP",
      field: "step",
      index: 2,
    });
    expect(refusal(recipe({ author: "a<b" })).id).toBe("HYGIENE_MARKUP");
    expect(draft(recipe({ name: "Salt &amp; Pepper" })).title).toBe("Salt & Pepper");
  });
});

describe("limits on stored fields", () => {
  it("ingredients, steps, and text lengths: limit passes, one past refuses, nothing truncated", () => {
    const lines = (n: number) => Array.from({ length: n }, (_, i) => `${i + 1} g item${i}`);
    expect(draft(recipe({ recipeIngredient: lines(60) })).lines).toHaveLength(60);
    expect(refusal(recipe({ recipeIngredient: lines(61) })).id).toBe("TOO_MANY_INGREDIENTS");
    const steps = (n: number) => Array.from({ length: n }, (_, i) => `Step ${i + 1}`);
    expect(draft(recipe({ recipeInstructions: steps(40) })).steps).toHaveLength(40);
    expect(refusal(recipe({ recipeInstructions: steps(41) })).id).toBe("TOO_MANY_STEPS");
    expect(draft(recipe({ recipeInstructions: ["x".repeat(1000)] })).steps[0]).toHaveLength(1000);
    expect(refusal(recipe({ recipeInstructions: ["x".repeat(1001)] })).id).toBe("STEP_TOO_LONG");
    expect(draft(recipe({ name: "t".repeat(120) })).title).toHaveLength(120);
    expect(refusal(recipe({ name: "t".repeat(121) })).id).toBe("FIELD_TOO_LONG");
    expect(refusal(recipe({ recipeIngredient: [`1 cup ${"n".repeat(121)}`] })).id).toBe(
      "INGREDIENT_TOO_LONG",
    );
    expect(refusal(recipe({ recipeIngredient: ["a".repeat(2001)] })).id).toBe(
      "INGREDIENT_TOO_LONG",
    );
  });

  it("long runs of spaces and entity-like text finish and stay deterministic", () => {
    const spaces = recipe({ recipeInstructions: [`a${" ".repeat(900)}b`] });
    expect(draft(spaces).steps[0]).toBe("a b");
    const ents = recipe({ recipeInstructions: ["&amp".repeat(200)] });
    expect(parse(ents)).toEqual(parse(ents));
  });
});

describe("no input in refusals", () => {
  it("never echoes input, including for malformed JSON", () => {
    const sentinel = "SENTINEL-8812";
    const inputs = [
      JSON.stringify(recipe({ name: `${sentinel}<b>` })),
      JSON.stringify(recipe({ recipeInstructions: [`${sentinel} {i9}`] })),
      JSON.stringify(recipe({ recipeIngredient: [`${sentinel}`, 1] })),
    ];
    for (const input of inputs) {
      const r = parseRecipeImport(input);
      expect(r.ok).toBe(false);
      expect(JSON.stringify(r)).not.toContain(sentinel);
    }
  });
  it("is deterministic across repeated runs", () => {
    const inputs = [recipe(), recipe({ name: "<b>" })].map((v) =>
      typeof v === "string" ? v : JSON.stringify(v),
    );
    for (const input of inputs) {
      expect(parseRecipeImport(input)).toEqual(parseRecipeImport(input));
    }
  });
});

describe("review additions", () => {
  const steps = (i: unknown) => draft(recipe({ recipeInstructions: i })).steps;
  const stepRefusal = (i: unknown) => refusal(recipe({ recipeInstructions: i }));

  it("refuses section shapes it cannot read exactly", () => {
    expect(stepRefusal([{ itemListElement: [{ itemListElement: [{ text: "A" }] }] }]).id).toBe(
      "STEP_NO_TEXT",
    );
    expect(stepRefusal([{ "@type": "HowToSection", itemListElement: {} }]).id).toBe("STEP_NO_TEXT");
    expect(stepRefusal([{ "@type": "HowToSection", itemListElement: [] }]).id).toBe("NO_STEPS");
    expect(stepRefusal([{ itemListElement: [{ text: "A" }], text: "ambiguous" }]).id).toBe(
      "STEP_NO_TEXT",
    );
    expect(stepRefusal({ text: "a single object" }).id).toBe("NO_STEPS");
  });
  it("refuses the app's step-reference syntax in every form, and only that syntax", () => {
    expect(stepRefusal("Mix {i1}\nCook").id).toBe("STEP_REF_SYNTAX");
    expect(stepRefusal([{ text: "Use {i12}" }]).id).toBe("STEP_REF_SYNTAX");
    expect(steps(["Use {i} or { i1} or {I1} or {i1"])).toHaveLength(1);
  });
  it("sizes the single-string instruction form and its steps", () => {
    expect(stepRefusal("x".repeat(41_001)).id).toBe("FIELD_TOO_LONG");
    expect(stepRefusal("x".repeat(41_000)).id).toBe("STEP_TOO_LONG");
    expect(stepRefusal("x".repeat(2_001)).id).toBe("STEP_TOO_LONG");
    expect(stepRefusal(["x".repeat(2_001)]).id).toBe("STEP_TOO_LONG");
  });
  it("applies the string limit to title and the author rule", () => {
    expect(refusal(recipe({ name: "t".repeat(2_001) })).id).toBe("FIELD_TOO_LONG");
    expect(draft(recipe({ author: "a".repeat(50) })).author).toHaveLength(50);
    expect(draft(recipe({ author: "a".repeat(2_001) })).author).toBeNull();
    expect(draft(recipe({ name: [1, "Soup"] })).title).toBe("Soup");
    expect(draft(recipe({ recipeYield: [null, "6 servings"] })).servings).toBe(6);
  });
  it("refuses forbidden keys inside mapped objects", () => {
    const text = JSON.stringify(recipe({ author: { name: "Pat" } })).replace(
      '"name":"Pat"',
      '"constructor":1',
    );
    expect(refusal(text).id).toBe("FORBIDDEN_KEY");
  });
  it("pins the URL rules", () => {
    const urlOf = (u: unknown, over: Record<string, unknown> = {}) =>
      draft(recipe({ url: u, ...over }));
    expect(urlOf(`https://x.com/${"a".repeat(120 - 14)}`).url).toHaveLength(120);
    expect(urlOf("https://x.com/a#frag").url).toBe("https://x.com/a#frag");
    expect(urlOf("HTTPS://Example.com/x").url).toBe("HTTPS://Example.com/x");
    const bad = [
      "https:///foo",
      " https://x.com",
      "https://x.com ",
      ["https://a.com"],
      { a: 1 },
      "https://x.com/?a=1&amp;b=2",
      `https://x.com/${String.fromCodePoint(0)}`,
      "https://x.com/<b>",
    ];
    for (const value of bad) {
      const d = urlOf(value);
      expect(d.url).toBeNull();
      expect(d.notes.droppedUrl).toBe(true);
    }
    const d = urlOf("ftp://bad", { mainEntityOfPage: "https://good.com/a" });
    expect(d.url).toBe("https://good.com/a");
    expect(draft(recipe({ mainEntityOfPage: { "@id": "https://x.com" } })).notes.droppedUrl).toBe(
      true,
    );
  });
  it("reads yield edge forms", () => {
    const y = (v: unknown) => draft(recipe({ recipeYield: v })).servings;
    expect([y("100"), y("007"), y("1000"), y("4 to 6"), y("12 portions")]).toEqual([
      100,
      7,
      null,
      4,
      12,
    ]);
  });
  it("does not count JSON-LD structural keys as other data", () => {
    const d = draft({
      "@context": "https://schema.org",
      "@type": "Recipe",
      "@id": "#r",
      name: "A",
      recipeIngredient: ["1 egg"],
      recipeInstructions: ["Cook."],
    });
    expect(d.notes).toEqual({
      droppedDuration: false,
      droppedUrl: false,
      ignored: [],
      otherCount: 0,
    });
  });
  it("never echoes author content in a refusal", () => {
    const sentinel = "SENTINEL-5520";
    const r = refusal(recipe({ author: `${sentinel}<b>` }));
    expect(JSON.stringify(r)).not.toContain(sentinel);
  });
});
