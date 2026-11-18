// Independent QA probes (owner: Independent QA) for Task 016 permitted recipe import, domain layer.
// Probes the implementers did not write: input smuggling through every typed field, unusual ingredient
// lines, a recipe at every limit at once, JSON-LD shapes, and prototype safety. Pure and deterministic.
import { describe, expect, it } from "vitest";
import {
  IMPORT_LIMITS,
  buildImportRecipe,
  composeImportAttribution,
  hasImportMarker,
  normalizeImportText,
  parseRecipeAmount,
  parseRecipeImport,
  splitIngredientLine,
  type ImportDraft,
} from "../src";

const recipe = (over: Record<string, unknown> = {}) => ({
  "@context": "https://schema.org",
  "@type": "Recipe",
  name: "QA pancakes",
  recipeYield: "4",
  recipeIngredient: ["1 cup flour"],
  recipeInstructions: ["Mix."],
  ...over,
});
const text = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));
const parse = (v: unknown, onNode?: (k: "node" | "graph_member", n: number) => void) =>
  parseRecipeImport(text(v), onNode ? { onNode } : {});
const draftOf = (v: unknown): ImportDraft => {
  const r = parse(v);
  if (!r.ok) throw new Error(`refused: ${JSON.stringify(r.error)}`);
  return r.value;
};
const refusalOf = (v: unknown) => {
  const r = parse(v);
  if (r.ok) throw new Error("expected a refusal");
  return r.error;
};

// Small seeded generator (mulberry32) so the fuzz cases are reproducible.
const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

describe("QA input smuggling through every typed attribution field", () => {
  const own = { kind: "own" } as const;
  const perm = (over: Record<string, unknown> = {}) => ({
    kind: "permission",
    sourceTitle: "Cookbook",
    author: "Pat",
    url: "https://example.com/x",
    permissionNote: "Written permission from the author",
    ...over,
  });
  const NUL = String.fromCharCode(0);
  const hostile: Array<[string, string, string]> = [
    ["markup", "<script>alert(1)</script>", "HYGIENE_MARKUP"],
    ["closing tag", "</b>", "HYGIENE_MARKUP"],
    ["comment opener", "<!--x", "HYGIENE_MARKUP"],
    ["processing instruction", "<?php", "HYGIENE_MARKUP"],
    ["javascript scheme", "javascript:alert(1)", "HYGIENE_SCHEME"],
    ["mixed case scheme", "JaVaScRiPt :x", "HYGIENE_SCHEME"],
    ["data scheme after quote", 'x"data:text/html,x', "HYGIENE_SCHEME"],
    ["vbscript scheme", "(vbscript:x)", "HYGIENE_SCHEME"],
    ["NUL", `a${NUL}b`, "HYGIENE_CONTROL"],
    ["escape control", "a\u001bb", "HYGIENE_CONTROL"],
    ["next line control", "a\u0085b", "HYGIENE_CONTROL"],
    ["lone high surrogate", "a\ud800b", "HYGIENE_SURROGATE"],
    ["lone low surrogate", "a\udc00b", "HYGIENE_SURROGATE"],
    ["zero width space", "a\u200bb", "HYGIENE_INVISIBLE"],
    ["right-to-left override", "a\u202eb", "HYGIENE_INVISIBLE"],
    ["bom", "a\ufeffb", "HYGIENE_INVISIBLE"],
    ["tag character", "a\u{e0041}b", "HYGIENE_INVISIBLE"],
    ["variation selector", "a️b", "HYGIENE_INVISIBLE"],
  ];

  it.each(hostile)(
    "refuses %s in sourceTitle, author, permissionNote, and the title edit, by field name only",
    (_n, value, id) => {
      const note = `${value} padded so the note is long enough`;
      const title = composeImportAttribution(perm({ sourceTitle: value }));
      expect(title).toMatchObject({ ok: false, error: { id, field: "sourceTitle" } });
      expect(composeImportAttribution(perm({ author: value }))).toMatchObject({
        ok: false,
        error: { id, field: "author" },
      });
      expect(composeImportAttribution(perm({ permissionNote: note }))).toMatchObject({
        ok: false,
        error: { id, field: "permissionNote" },
      });
      const draft = draftOf(recipe());
      const attribution = composeImportAttribution(own);
      if (!attribution.ok) throw new Error("own must compose");
      const built = buildImportRecipe(draft, { title: value }, attribution.value);
      expect(built).toMatchObject({ ok: false, error: { id, field: "title" } });
      for (const r of [title, built]) expect(JSON.stringify(r)).not.toContain(value.slice(0, 6));
    },
  );

  it("refuses the same hostile values in the original address, without echoing them", () => {
    // markup and scheme are caught by hygiene first; other bad addresses are URL_INVALID
    for (const [url, id] of [
      ["javascript:alert(1)", "HYGIENE_SCHEME"],
      ["https://example.com/<b>", "HYGIENE_MARKUP"],
      ["ftp://example.com/x", "URL_INVALID"],
      ["data:text/html,x", "HYGIENE_SCHEME"],
      ["//example.com/x", "URL_INVALID"],
      ["https://", "URL_INVALID"],
      ["https:///path", "URL_INVALID"],
      ["https://user:pw@example.com/", "URL_INVALID"],
      ["https://exa mple.com/", "URL_INVALID"],
      [" https://example.com/", "URL_INVALID"],
      ["https://example.com/&amp;x", "URL_INVALID"],
      [`https://example.com/${"a".repeat(101)}`, "URL_INVALID"],
    ] as const) {
      const r = composeImportAttribution(perm({ url }));
      expect(r, url).toMatchObject({ ok: false, error: { id, field: "url" } });
    }
  });

  it("never throws on wrong-typed or inherited input to the composer and builder", () => {
    const weird: unknown[] = [
      null,
      undefined,
      0,
      "own",
      [],
      [{ kind: "own" }],
      { kind: ["own"] },
      { kind: { toString: () => "own" } },
      Object.create({ kind: "own" }),
      Object.create({ kind: "permission", sourceTitle: "x", permissionNote: "0123456789" }),
      { kind: "permission", sourceTitle: 5, permissionNote: {} },
      { kind: "permission", sourceTitle: "ok", permissionNote: ["0123456789"] },
      JSON.parse('{"kind":"own","__proto__":{"kind":"permission"}}'),
    ];
    for (const w of weird) {
      expect(() => composeImportAttribution(w)).not.toThrow();
    }
    // prototype-borne attestation is not an attestation
    expect(composeImportAttribution(Object.create({ kind: "own" }))).toMatchObject({
      ok: false,
      error: { id: "ATTESTATION_REQUIRED" },
    });
    const draft = draftOf(recipe());
    const attribution = { sourceLabel: "My recipe", sourceAttribution: "Imported. x" };
    for (const edits of [
      { title: 5 },
      { title: {} },
      { title: [] },
      { servings: "4" },
      { servings: Number.NaN },
      { servings: Number.POSITIVE_INFINITY },
      { servings: 4.5 },
      { servings: 0 },
      { servings: 101 },
      { servings: -1 },
      { servings: [4] },
    ]) {
      const r = buildImportRecipe(draft, edits, attribution);
      expect(r.ok, JSON.stringify(edits)).toBe(false);
    }
  });

  it("holds the worst-case permission attribution at exactly 290 characters and refuses one more", () => {
    const worst = composeImportAttribution(
      perm({
        author: "a".repeat(50),
        url: `https://${"u".repeat(112)}`,
        permissionNote: "n".repeat(80),
      }),
    );
    expect(worst.ok && worst.value.sourceAttribution.length).toBe(290);
    expect(worst.ok && worst.value.sourceAttribution.startsWith("Imported. By ")).toBe(true);
    for (const over of [
      { author: "a".repeat(51) },
      { url: `https://${"u".repeat(113)}` },
      { permissionNote: "n".repeat(81) },
      { sourceTitle: "t".repeat(121) },
    ]) {
      expect(composeImportAttribution(perm(over)).ok).toBe(false);
    }
  });

  it("composes the marker first for every accepted attestation and keeps the note on one period", () => {
    for (const note of ["Written permission.", "Written permission..", "Written permission"]) {
      const r = composeImportAttribution(perm({ permissionNote: note }));
      if (!r.ok) throw new Error("must compose");
      expect(hasImportMarker(r.value.sourceAttribution)).toBe(true);
      expect(r.value.sourceAttribution.endsWith(".")).toBe(true);
    }
    // marker detection is exact: case, spacing, and a different dot do not count
    for (const s of ["imported.", "Imported", " Imported.", "IMPORTED.", "Imported․", "", null])
      expect(hasImportMarker(s)).toBe(false);
    expect(hasImportMarker("Imported.x")).toBe(true);
  });
});

describe("QA ingredient lines: unusual units, fractions, and unicode", () => {
  const lines = [
    "1 cup",
    "½",
    "½½ cup flour",
    "1 ½ cups flour",
    "1½-2 cups milk",
    "1⁄2 cup milk",
    "０ cups flour",
    "１ cup flour",
    "١ cup flour",
    "0 cups flour",
    "-1 cup flour",
    "+1 cup flour",
    "1/0 cup flour",
    "0/0 flour",
    "1e3 cups flour",
    "1,5 cups flour",
    "1.5.5 cups flour",
    "1 000 cups flour",
    "99999999999999999999 eggs",
    "0.0000001 g salt",
    "1 ounce (28 g) butter",
    "1 (14 oz) can tomatoes",
    "(14 oz) can tomatoes",
    "2 x 400g tins tomatoes",
    "3-4 large eggs",
    "3 to 4 large eggs",
    "one cup flour",
    "a pinch of salt",
    "1 of flour",
    "of",
    "1 of",
    "1 / 2 cup flour",
    "1 1/2 1/2 cup flour",
    "1 2 3 4 5 cups flour",
    "8 oz cream cheese",
    "8 ounces cream cheese",
    "8 fl oz milk",
    "2 T oil",
    "1 tsp. salt",
    "1\u00a0cup flour".replace("\u00a0", " "),
    "ΩΩ 2 cups 日本語",
    "1 cup 😀",
    "2 cups café flour",
    "é 1 cup",
    "1 cup flour, sifted (about 1 tsp)",
    "100% whole wheat flour",
    "2% milk",
    "1 \\ cup flour",
    "1 cup flour \\u0000",
    "{i1} flour",
    "1 cup {i1}",
    "constructor",
    "__proto__ 1 cup",
  ];

  it.each(lines)("splits %j without throwing and keeps the invariants", (line) => {
    const norm = normalizeImportText(line);
    if (!norm.ok) return; // refused by hygiene before the splitter is reached
    const s = splitIngredientLine(norm.value);
    expect(s.name.length).toBeGreaterThan(0);
    if (s.amount !== "") {
      expect(s.amountRead).toBe(true);
      const parsed = parseRecipeAmount(s.amount);
      expect(parsed.ok, `amount ${JSON.stringify(s.amount)} must re-parse`).toBe(true);
      // the name is a suffix of the original text: nothing was invented or dropped from the name
      expect(norm.value.endsWith(s.name) || norm.value.includes(s.name)).toBe(true);
    } else {
      expect(s.name).toBe(norm.value);
    }
  });

  it("is deterministic and total over 4,000 seeded random lines", () => {
    const next = rng(1601);
    const pool = [
      "1",
      "2",
      "½",
      "¼",
      "1/2",
      "3/4",
      "-",
      "–",
      "to",
      "cup",
      "cups",
      "oz",
      "tbsp",
      "g",
      "of",
      "(14",
      "oz)",
      "can",
      "flour",
      "salt",
      "x",
      "0",
      "1.5",
      ".5",
      "1,000",
      "٣",
      "１",
      "pinch",
      "large",
      "😀",
      "é",
    ];
    for (let i = 0; i < 4_000; i++) {
      const n = 1 + Math.floor(next() * 7);
      const line = Array.from({ length: n }, () => pool[Math.floor(next() * pool.length)]).join(
        " ",
      );
      const a = splitIngredientLine(line);
      const b = splitIngredientLine(line);
      expect(b).toEqual(a);
      expect(a.name).not.toBe("");
      if (a.amount !== "") expect(parseRecipeAmount(a.amount).ok, line).toBe(true);
    }
  });

  it("flags rather than guesses a bare ounce and a unit the grammar does not know", () => {
    expect(splitIngredientLine("8 oz cream cheese")).toMatchObject({
      amount: "",
      amountRead: false,
    });
    // a documented limitation: an unknown unit word stays in the name (see W1b record)
    expect(splitIngredientLine("2 T oil")).toMatchObject({ amount: "2", name: "T oil" });
  });
});

describe("QA a recipe at every limit at once", () => {
  const maxLine = (i: number) =>
    `${(i % 9) + 1} ${"x".repeat(IMPORT_LIMITS.maxName - 4)}${String(i).padStart(2, "0")}`.slice(
      0,
      120,
    );
  const maxRecipe = () =>
    recipe({
      name: "T".repeat(IMPORT_LIMITS.maxTitle),
      recipeIngredient: Array.from({ length: IMPORT_LIMITS.maxIngredients }, (_, i) => maxLine(i)),
      recipeInstructions: Array.from({ length: IMPORT_LIMITS.maxSteps }, (_, i) =>
        `${i}`.padEnd(IMPORT_LIMITS.maxStep, "s"),
      ),
      author: { "@type": "Person", name: "A".repeat(IMPORT_LIMITS.maxAuthor) },
      url: `https://${"h".repeat(IMPORT_LIMITS.maxUrl - 8)}`,
      prepTime: "PT24H",
      cookTime: "PT0M",
      recipeYield: "100",
    });

  it("accepts title 120, 60 ingredients of 120, 40 steps of 1,000, author 50, address 120", () => {
    const d = draftOf(maxRecipe());
    expect(d.title).toHaveLength(120);
    expect(d.lines).toHaveLength(60);
    expect(d.steps).toHaveLength(40);
    expect(d.steps.every((s) => s.length === 1000)).toBe(true);
    expect(d.author).toHaveLength(50);
    expect(d.url).toHaveLength(120);
    expect(d.prepMinutes).toBe(1440);
    expect(d.servings).toBe(100);
    expect(d.lines.every((l) => l.amountRead && l.amount !== "")).toBe(true);
    // one past each limit refuses, each with its own id
    const ids = new Set<string>();
    for (const over of [
      { name: "T".repeat(121) },
      { recipeIngredient: Array.from({ length: 61 }, () => "1 egg") },
      { recipeInstructions: Array.from({ length: 41 }, () => "Stir.") },
      { recipeInstructions: ["s".repeat(1001)] },
      { recipeIngredient: [`1 ${"n".repeat(121)}`] },
    ]) {
      const id = refusalOf(recipe(over)).id;
      expect(id).not.toBe("");
      ids.add(id);
    }
    expect(ids.size).toBe(5);
  });

  it("accepts 50 graph members, exactly 5,000 walked nodes, and just under 102,400 bytes together", () => {
    const filler = Array.from({ length: 49 }, (_, i) => ({ "@type": "Thing", name: `m${i}` }));
    // The walked Recipe: count nodes so that the total is exactly the limit.
    const base = maxRecipe();
    const probe: { kind: string; n: number }[] = [];
    const baseGraph = { "@graph": [...filler, base] };
    const r0 = parse(baseGraph, (kind, n) => probe.push({ kind, n }));
    expect(r0.ok).toBe(true);
    const walked = Math.max(...probe.filter((p) => p.kind === "node").map((p) => p.n));
    // the new key and its array add two nodes, then one per string
    const pad = IMPORT_LIMITS.maxNodes - walked - 2;
    expect(pad).toBeGreaterThan(0);
    const at = {
      "@graph": [...filler, { ...base, keywords: Array.from({ length: pad }, () => "k") }],
    };
    const seen: number[] = [];
    const graphSeen: number[] = [];
    const ok = parse(at, (kind, n) => (kind === "node" ? seen : graphSeen).push(n));
    expect(ok.ok, JSON.stringify(ok)).toBe(true);
    expect(Math.max(...seen)).toBe(IMPORT_LIMITS.maxNodes);
    expect(Math.max(...graphSeen)).toBe(50);
    expect(new TextEncoder().encode(JSON.stringify(at)).length).toBeLessThanOrEqual(
      IMPORT_LIMITS.maxBytes,
    );
    // one more node and one more member each refuse, on their own id
    const over = {
      "@graph": [...filler, { ...base, keywords: Array.from({ length: pad + 1 }, () => "k") }],
    };
    expect(refusalOf(over).id).toBe("TOO_MUCH_DATA");
    expect(refusalOf({ "@graph": [...filler, { "@type": "Thing" }, base] }).id).toBe(
      "TOO_MANY_GRAPH_MEMBERS",
    );
    // the walk stops at limit + 1
    const stop: number[] = [];
    parse(over, (kind, n) => kind === "node" && stop.push(n));
    expect(Math.max(...stop)).toBe(IMPORT_LIMITS.maxNodes + 1);
  });

  it("uses UTF-16 units for the limits: 60 emoji fit a 120-unit title, 61 do not", () => {
    expect(draftOf(recipe({ name: "😀".repeat(60) })).title).toHaveLength(120);
    expect(refusalOf(recipe({ name: "😀".repeat(61) })).id).toBe("FIELD_TOO_LONG");
    // 120 composed characters written as 240 units of base plus combining accent compose to 120
    expect(draftOf(recipe({ name: "é".repeat(120) })).title).toHaveLength(120);
  });

  it("measures the title after entity decoding, so 120 ampersand entities fit and 121 do not", () => {
    expect(draftOf(recipe({ name: "&amp;".repeat(120) })).title).toBe("&".repeat(120));
    expect(refusalOf(recipe({ name: "&amp;".repeat(121) })).id).toBe("FIELD_TOO_LONG");
  });
});

describe("QA JSON-LD shapes", () => {
  it("does not look inside a nested @graph or a graph member's own @graph", () => {
    expect(refusalOf({ "@graph": [{ "@graph": [recipe()] }] }).id).toBe("NO_RECIPE");
    expect(refusalOf({ "@type": "WebPage", "@graph": { "@type": "Recipe" } }).id).toBe("NO_RECIPE");
    // a Recipe that also carries a @graph is the Recipe; its graph is just an unknown key
    const d = draftOf(recipe({ "@graph": [{ "@type": "Recipe", name: "SENTINEL-NESTED" }] }));
    expect(JSON.stringify(d)).not.toContain("SENTINEL-NESTED");
    expect(d.notes.otherCount).toBe(1);
  });

  it("handles @type arrays: a Recipe among others, none, prefixed only, and non-string members", () => {
    expect(draftOf(recipe({ "@type": ["Thing", "Recipe", "Article"] })).title).toBe("QA pancakes");
    expect(draftOf(recipe({ "@type": ["http://schema.org/Recipe"] })).title).toBe("QA pancakes");
    expect(refusalOf(recipe({ "@type": ["Thing"] })).id).toBe("NO_RECIPE");
    expect(refusalOf(recipe({ "@type": [] })).id).toBe("NO_RECIPE");
    expect(refusalOf(recipe({ "@type": [1, null, { x: 1 }] })).id).toBe("NO_RECIPE");
    expect(refusalOf(recipe({ "@type": ["schema:Recipe"] })).id).toBe("UNSUPPORTED_TYPE");
    expect(refusalOf(recipe({ "@type": "recipe" })).id).toBe("NO_RECIPE");
    expect(refusalOf(recipe({ "@type": "RECIPE" })).id).toBe("NO_RECIPE");
    expect(refusalOf(recipe({ "@type": "https://schema.org/Recipe/" })).id).toBe("NO_RECIPE");
    expect(refusalOf(recipe({ "@type": "ftp://schema.org/Recipe" })).id).toBe("UNSUPPORTED_TYPE");
  });

  it("takes the last of duplicate keys, deterministically (JSON.parse semantics)", () => {
    const dup = `{"@type":"Recipe","name":"First","name":"Second","recipeIngredient":["1 egg"],"recipeInstructions":["Cook."],"recipeInstructions":["Boil."]}`;
    const d = draftOf(dup);
    expect(d.title).toBe("Second");
    expect(d.steps).toEqual(["Boil."]);
    expect(draftOf(dup)).toEqual(d);
    // a duplicated @type that ends as a non-Recipe makes the input a non-recipe
    expect(
      refusalOf(
        `{"@type":"Recipe","@type":"Article","name":"x","recipeIngredient":["1 egg"],"recipeInstructions":["a"]}`,
      ).id,
    ).toBe("NO_RECIPE");
    // duplicate __proto__ keys still refuse
    expect(refusalOf(`{"@type":"Recipe","__proto__":1,"__proto__":2}`).id).toBe("FORBIDDEN_KEY");
  });

  it("refuses __proto__, constructor, and prototype as keys (also escaped, also deep) but not as strings", () => {
    for (const key of ["__proto__", "constructor", "prototype"]) {
      expect(refusalOf(`{"@type":"Recipe","${key}":{}}`).id, key).toBe("FORBIDDEN_KEY");
      expect(refusalOf(`{"@type":"Recipe","image":{"deep":[{"${key}":1}]}}`).id, key).toBe(
        "FORBIDDEN_KEY",
      );
    }
    // JSON escapes spell the same key
    expect(refusalOf(`{"@type":"Recipe","\\u005f\\u005fproto\\u005f\\u005f":1}`).id).toBe(
      "FORBIDDEN_KEY",
    );
    expect(refusalOf(`{"@type":"Recipe","constru\\u0063tor":1}`).id).toBe("FORBIDDEN_KEY");
    // the same words as values or as parts of other keys are ordinary text
    const d = draftOf(
      recipe({
        name: "__proto__",
        recipeIngredient: ["1 cup constructor", "2 prototype"],
        recipeInstructions: ["Use the constructor and the __proto__ and the prototype."],
        __proto__x: 1,
        constructors: 2,
        myprototype: 3,
      }),
    );
    expect(d.title).toBe("__proto__");
    expect(d.lines.map((l) => l.name)).toEqual(["constructor", "prototype"]);
    expect(d.notes.otherCount).toBe(3);
    // nothing was polluted
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
    expect(Object.keys(Object.prototype)).toEqual([]);
  });

  it("is safe against Object.prototype method names used as keys", () => {
    const d = draftOf(
      recipe({
        hasOwnProperty: "x",
        toString: 1,
        valueOf: 2,
        isPrototypeOf: 3,
        __defineGetter__: 4,
      }),
    );
    expect(d.title).toBe("QA pancakes");
    expect(d.notes.otherCount).toBe(5);
    // a hostile field named like a mapped field on the prototype chain is not read
    const polluted = Object.create({ name: "inherited" }) as Record<string, unknown>;
    expect(parseRecipeImport(JSON.stringify({ ...polluted, "@type": "Recipe" })).ok).toBe(false);
  });

  it("accepts a leading BOM, CRLF line breaks, and tabs; refuses a raw line break inside a string", () => {
    const pretty = JSON.stringify(recipe(), null, 2).replace(/\n/g, "\r\n");
    expect(draftOf(pretty).title).toBe("QA pancakes");
    expect(draftOf(`\ufeff${JSON.stringify(recipe())}`).title).toBe("QA pancakes");
    expect(draftOf(`\ufeff\r\n\t ${JSON.stringify(recipe())}\r\n\r\n`).title).toBe("QA pancakes");
    expect(refusalOf(`{"@type":"Recipe","name":"a\nb"}`).id).toBe("NOT_JSON");
    expect(refusalOf(`{"@type":"Recipe","name":"a\tb"}`).id).toBe("NOT_JSON");
    // BOM bytes count toward the byte limit
    const body = JSON.stringify(recipe({ keywords: "k".repeat(2) }));
    const padded = `\ufeff${body}${" ".repeat(IMPORT_LIMITS.maxBytes - 3 - new TextEncoder().encode(body).length)}`;
    expect(new TextEncoder().encode(padded).length).toBe(IMPORT_LIMITS.maxBytes);
    expect(parseRecipeImport(padded).ok).toBe(true);
    expect(refusalOf(`${padded} `).id).toBe("TOO_LARGE");
    // a BOM is not allowed inside a field
    expect(refusalOf(recipe({ name: "A\ufeffB" })).id).toBe("HYGIENE_INVISIBLE");
  });

  it("refuses non-data roots: scalars, null, empty containers, JSON in a string, prefixed junk", () => {
    for (const t of ["null", "42", '"Recipe"', "true", "{}", "[]", "[[]]", "[{}]", `["{}"]`]) {
      expect(parseRecipeImport(t).ok, t).toBe(false);
    }
    expect(refusalOf("null").id).toBe("NOT_DATA");
    expect(refusalOf('"x"').id).toBe("NOT_DATA");
    expect(refusalOf(`  <script>{"@type":"Recipe"}</script>`).id).toBe("NOT_DATA_PAGE");
    expect(refusalOf(`)]}'\n{"@type":"Recipe"}`).id).toBe("NOT_DATA");
    expect(refusalOf(`{"@type":"Recipe"} trailing`).id).toBe("NOT_JSON");
    expect(refusalOf(`{"@type":"Recipe",}`).id).toBe("NOT_JSON");
    expect(refusalOf(`{'@type':'Recipe'}`).id).toBe("NOT_JSON");
  });

  it("reads recipeInstructions in each legal and illegal shape without silently dropping a step", () => {
    const base = { name: "x", recipeIngredient: ["1 egg"] };
    const steps = (recipeInstructions: unknown) =>
      draftOf(recipe({ ...base, recipeInstructions })).steps;
    expect(steps("A\r\nB\n\nC")).toEqual(["A", "B", "C"]);
    expect(steps([{ "@type": "HowToStep", text: "A" }, "B"])).toEqual(["A", "B"]);
    expect(
      steps([
        { "@type": "HowToSection", name: "ignored", itemListElement: [{ text: "A" }, "B"] },
        "C",
      ]),
    ).toEqual(["A", "B", "C"]);
    for (const bad of [
      [{ "@type": "HowToStep" }],
      [{ text: 5 }],
      [5],
      [null],
      [["nested"]],
      [{ itemListElement: [{ itemListElement: [{ text: "two levels" }] }] }],
      [{ itemListElement: [{ text: "A" }], text: "ambiguous" }],
      {},
      7,
      [],
      "",
      "   \n  ",
    ]) {
      expect(
        parseRecipeImport(text(recipe({ ...base, recipeInstructions: bad }))).ok,
        JSON.stringify(bad),
      ).toBe(false);
    }
  });

  it("keeps recipeYield safe at the edges: never a fraction, a range, or an out of range number", () => {
    const y = (recipeYield: unknown) => draftOf(recipe({ recipeYield })).servings;
    expect([y("4"), y(4), y(["6 servings", "12"]), y(" 8 "), y("100"), y(100), y("1")]).toEqual([
      4, 4, 6, 8, 100, 100, 1,
    ]);
    for (const bad of [
      0,
      "0",
      101,
      "101",
      "1000",
      4.5,
      "4.5",
      "4,5",
      "4/5",
      "4-6",
      "-4",
      "makes 4",
      "",
      null,
      {},
      true,
      1e308,
      Number.MAX_SAFE_INTEGER,
      [],
      [{}],
      "٤",
    ]) {
      expect(y(bad), JSON.stringify(bad)).toBeNull();
    }
    // Observation (Info): the rule is "starts with a whole number", so these read only their first number.
    // The preview shows the number and the member edits it before saving; nothing is silently saved.
    expect([y("4 to 6"), y("1e2"), y("2 dozen")]).toEqual([4, 1, 2]);
  });

  it("drops bad durations visibly and never reads hours above the day", () => {
    const d = (prepTime: unknown) => draftOf(recipe({ prepTime }));
    expect(d("PT90M").prepMinutes).toBe(90);
    expect(d("PT24H").prepMinutes).toBe(1440);
    for (const bad of [
      "PT24H1M",
      "PT1441M",
      "P1D",
      "PT1.5H",
      "PT-5M",
      "pt5m",
      "PT",
      "5",
      5,
      "PT1H30M10S",
      "PT0S",
      {},
      [],
    ]) {
      const x = d(bad);
      expect(x.prepMinutes, JSON.stringify(bad)).toBeNull();
      expect(x.notes.droppedDuration).toBe(true);
    }
  });
});

describe("QA hygiene edges", () => {
  it("decodes entities exactly once and never creates markup or a scheme from an entity", () => {
    expect(normalizeImportText("&amp;lt;b&amp;gt;")).toEqual({ ok: true, value: "&lt;b&gt;" });
    expect(normalizeImportText("&amp;amp;")).toEqual({ ok: true, value: "&amp;" });
    expect(normalizeImportText("&lt;b&gt;")).toEqual({ ok: true, value: "&lt;b&gt;" });
    expect(normalizeImportText("&#60;b&#62;")).toEqual({ ok: true, value: "&#60;b&#62;" });
    expect(normalizeImportText("&AMP;")).toEqual({ ok: true, value: "&AMP;" });
    expect(normalizeImportText("&amp")).toEqual({ ok: true, value: "&amp" });
    // an entity that decodes into a scheme boundary is judged after decoding
    expect(normalizeImportText("&quot;javascript:x")).toMatchObject({
      ok: false,
      error: "HYGIENE_SCHEME",
    });
    expect(normalizeImportText("java&nbsp;script:x")).toMatchObject({ ok: true });
    expect(normalizeImportText("javascript&nbsp;:x")).toMatchObject({
      ok: false,
      error: "HYGIENE_SCHEME",
    });
    expect(normalizeImportText("x&apos;data:y")).toMatchObject({
      ok: false,
      error: "HYGIENE_SCHEME",
    });
    // decoding is idempotent-safe: output of one pass is never decoded again by the same function
    const once = normalizeImportText("&amp;#39;");
    expect(once).toEqual({ ok: true, value: "&#39;" });
  });

  it("normalizes to NFC before judging, so a decomposed letter after < is still markup", () => {
    expect(normalizeImportText("<é")).toMatchObject({ ok: false, error: "HYGIENE_MARKUP" });
    expect(normalizeImportText("a < b")).toEqual({ ok: true, value: "a < b" });
    expect(normalizeImportText("<3 you")).toEqual({ ok: true, value: "<3 you" });
    expect(normalizeImportText("5<6")).toEqual({ ok: true, value: "5<6" });
    expect(normalizeImportText("x<y")).toMatchObject({ ok: false, error: "HYGIENE_MARKUP" });
    expect(normalizeImportText("＜script＞")).toMatchObject({ ok: true }); // fullwidth: plain text
  });

  it("stays linear on 100,000-character adversarial runs", () => {
    const runs = [
      " ".repeat(100_000) + "x",
      "&amp;".repeat(20_000),
      "<".repeat(100_000),
      "data".repeat(25_000),
      "javascript ".repeat(9_000),
      "́".repeat(50_000),
      "a ".repeat(50_000),
    ];
    const start = Date.now();
    for (const r of runs) expect(() => normalizeImportText(r)).not.toThrow();
    expect(Date.now() - start).toBeLessThan(5_000);
  });

  // Documents known gaps in the explicit invisible-character list (Specification AC4 lists a fixed set).
  it("lets a few blank-looking characters through, as the fixed list implies (logged as an observation)", () => {
    for (const c of ["͏", "ᅟ", "ㅤ", "ﾠ", "⠀", "\u3000", "᠋"]) {
      expect(normalizeImportText(`a${c}b`).ok, c.codePointAt(0)?.toString(16)).toBe(true);
    }
  });
});

describe("QA determinism and no mutation of input", () => {
  it("gives identical output for identical input across 200 seeded recipes and never throws", () => {
    const next = rng(16016);
    const words = [
      "flour",
      "1 cup sugar",
      "½ tsp salt",
      "2-3 eggs",
      "(14 oz) can beans",
      "oil",
      "é",
      "😀",
    ];
    for (let i = 0; i < 200; i++) {
      const lines = Array.from(
        { length: 1 + Math.floor(next() * 8) },
        () => words[Math.floor(next() * words.length)],
      );
      const steps = Array.from(
        { length: 1 + Math.floor(next() * 5) },
        (_, k) => `Step ${k} ${words[Math.floor(next() * words.length)]}`,
      );
      const t = JSON.stringify(
        recipe({
          name: `R${i} ${words[i % words.length]}`,
          recipeIngredient: lines,
          recipeInstructions: steps,
        }),
      );
      const a = parseRecipeImport(t);
      const b = parseRecipeImport(t);
      expect(b).toEqual(a);
      expect(a.ok).toBe(true);
    }
  });
});

describe("QA resource exhaustion shapes", () => {
  it("stops a wide object at limit + 1 nodes and never copies its values", () => {
    const wide: Record<string, string> = {};
    for (let i = 0; i < 6_000; i++) wide[`k${i}`] = "v";
    const text = JSON.stringify(recipe({ image: wide }));
    expect(new TextEncoder().encode(text).length).toBeLessThan(IMPORT_LIMITS.maxBytes);
    const seen: number[] = [];
    const r = parseRecipeImport(text, { onNode: (kind, n) => kind === "node" && seen.push(n) });
    expect(r).toEqual({ ok: false, error: { id: "TOO_MUCH_DATA" } });
    expect(Math.max(...seen)).toBe(IMPORT_LIMITS.maxNodes + 1);
  });

  it("collapses 5,000 repeated keys to one without error or growth", () => {
    const dup = `{"@type":"Recipe","name":"x","recipeIngredient":["1 egg"],"recipeInstructions":["a"],${'"keywords":"k",'.repeat(5_000)}"keywords":"last"}`;
    const d = draftOf(dup);
    expect(d.notes.ignored).toEqual(["keywords"]);
  });

  it("refuses deep nesting inside an ignored field before parsing, at any bracket mix", () => {
    for (const open of ["[", '{"a":', '[{"a":']) {
      const text = `{"@type":"Recipe","image":${open.repeat(40)}1`;
      expect(refusalOf(text).id).toBe("TOO_DEEP");
    }
    // brackets inside strings do not count toward depth, escaped quotes do not end the string early
    const inString = JSON.stringify(recipe({ keywords: "[".repeat(5_000) + '\\"[[[[' }));
    expect(parseRecipeImport(inString).ok).toBe(true);
  });

  it("refuses 1,000 graph members as too many without walking any of them", () => {
    const members = Array.from({ length: 1_000 }, () => ({ "@type": "Thing" }));
    const seen: number[] = [];
    const r = parseRecipeImport(JSON.stringify({ "@graph": members }), {
      onNode: (kind, n) => kind === "graph_member" && seen.push(n),
    });
    expect(r).toEqual({ ok: false, error: { id: "TOO_MANY_GRAPH_MEMBERS" } });
    expect(seen).toEqual([]);
  });
});
