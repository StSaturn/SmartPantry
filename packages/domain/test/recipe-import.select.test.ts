import { describe, expect, it, vi } from "vitest";
import { IMPORT_LIMITS, selectImportRecipe, type ImportOptions, type ImportRefusal } from "../src";

const recipe = (over: Record<string, unknown> = {}) => ({
  "@context": "https://schema.org",
  "@type": "Recipe",
  name: "Pancakes",
  recipeIngredient: ["1 cup flour"],
  recipeInstructions: ["Mix."],
  ...over,
});
const select = (v: unknown, opts: ImportOptions = {}) =>
  selectImportRecipe(typeof v === "string" ? v : JSON.stringify(v), opts);
const parse = select;
const parseRecipeImport = (text: string, opts: ImportOptions = {}) =>
  selectImportRecipe(text, opts);
const picked = (v: unknown) => {
  const r = select(v);
  if (!r.ok) throw new Error(`refused: ${JSON.stringify(r.error)}`);
  return r.value;
};
const refusal = (v: unknown): ImportRefusal => {
  const r = select(v);
  if (r.ok) throw new Error("expected a refusal");
  return r.error;
};

describe("shapes", () => {
  it("accepts a Recipe object, a one-element array, and a one-recipe @graph", () => {
    expect(picked(recipe()).name).toBe("Pancakes");
    expect(picked([recipe()]).name).toBe("Pancakes");
    expect(picked({ "@graph": [{ "@type": "WebSite", name: "x" }, recipe()] }).name).toBe(
      "Pancakes",
    );
    expect(picked(recipe({ "@type": ["Thing", "Recipe"] })).name).toBe("Pancakes");
    expect(picked(recipe({ "@type": "https://schema.org/Recipe" })).name).toBe("Pancakes");
  });
  it("refuses zero, many, and unsupported shapes with distinct ids", () => {
    expect(refusal({ "@graph": [{ "@type": "WebSite" }] }).id).toBe("NO_RECIPE");
    expect(refusal({ name: "x" }).id).toBe("NO_RECIPE");
    expect(refusal([]).id).toBe("NO_RECIPE");
    expect(refusal([recipe(), recipe()]).id).toBe("MANY_RECIPES");
    expect(refusal({ "@graph": [recipe(), recipe()] }).id).toBe("MANY_RECIPES");
    expect(refusal(recipe({ "@type": "schema:Recipe" })).id).toBe("UNSUPPORTED_TYPE");
    expect(refusal([{ "@graph": [recipe()] }]).id).toBe("GRAPH_IN_ARRAY");
    expect(refusal([recipe(), { "@type": "Article" }]).id).toBe("ARRAY_NOT_SINGLE");
    expect(refusal([1, 2]).id).toBe("NO_RECIPE");
    expect(refusal([{ "@type": "Article" }, { "@type": "Article" }]).id).toBe("NO_RECIPE");
    expect(refusal([null]).id).toBe("NO_RECIPE");
    expect(refusal({ "@graph": [] }).id).toBe("NO_RECIPE");
    expect(refusal([recipe({ "@type": "schema:Recipe" })]).id).toBe("UNSUPPORTED_TYPE");
    expect(refusal({ "@type": "MyRecipe" }).id).toBe("NO_RECIPE");
    expect(refusal("42").id).toBe("NOT_DATA");
  });
  it("refuses a web page and non-data without parsing it", () => {
    expect(refusal("<html><script>x</script></html>").id).toBe("NOT_DATA_PAGE");
    expect(refusal("  ").id).toBe("EMPTY");
    expect(refusal("hello").id).toBe("NOT_DATA");
    expect(refusal("{not json").id).toBe("NOT_JSON");
  });
});

describe("limits (counted, not timed)", () => {
  const withIgnored = (value: unknown) => recipe({ nutrition: value });
  const maxNode = (v: unknown) => {
    let max = 0;
    parseRecipeImport(JSON.stringify(v), {
      onNode: (k, n) => {
        if (k === "node") max = Math.max(max, n);
      },
    });
    return max;
  };

  it("bytes: exactly the limit passes, one past is refused, multibyte counts as bytes", () => {
    const base = JSON.stringify(withIgnored("")).length;
    const pad = (n: number) => JSON.stringify(withIgnored("x".repeat(n)));
    const fit = IMPORT_LIMITS.maxBytes - base;
    expect(parseRecipeImport(pad(fit)).ok).toBe(true);
    expect(parseRecipeImport(pad(fit + 1))).toEqual({ ok: false, error: { id: "TOO_LARGE" } });
    const two = JSON.stringify(withIgnored("é".repeat(Math.floor(fit / 2))));
    expect(new TextEncoder().encode(two).length).toBeLessThanOrEqual(IMPORT_LIMITS.maxBytes);
    expect(parseRecipeImport(two).ok).toBe(true);
    const over = JSON.stringify(withIgnored("é".repeat(Math.floor(fit / 2) + 1)));
    expect(new TextEncoder().encode(over).length).toBeGreaterThan(IMPORT_LIMITS.maxBytes);
    expect(parseRecipeImport(over)).toEqual({ ok: false, error: { id: "TOO_LARGE" } });
  });

  it("depth: 10 passes, 11 is refused before parsing", () => {
    const nested = (extra: number): unknown => {
      let v: unknown = 1;
      for (let i = 0; i < extra; i++) v = [v];
      return v;
    };
    // The recipe object is depth 1, so nine wrapping arrays reach depth 10 and ten reach depth 11.
    expect(parse(withIgnored(nested(9))).ok).toBe(true);
    expect(refusal(withIgnored(nested(10))).id).toBe("TOO_DEEP");
    expect(refusal("[".repeat(100_000)).id).toBe("TOO_DEEP");
    expect(refusal('{"a":'.repeat(20) + "1" + "}".repeat(20)).id).toBe("TOO_DEEP");
  });

  it("nodes: exactly 5,000 pass, 5,001 are refused, counted by the seam", () => {
    const zeros = (n: number) => withIgnored(Array.from({ length: n }, () => 0));
    const base = maxNode(zeros(0));
    const n = IMPORT_LIMITS.maxNodes - base;
    expect(maxNode(zeros(n))).toBe(IMPORT_LIMITS.maxNodes);
    expect(parse(zeros(n)).ok).toBe(true);
    expect(refusal(zeros(n + 1)).id).toBe("TOO_MUCH_DATA");
    expect(maxNode(zeros(n + 50))).toBe(IMPORT_LIMITS.maxNodes + 1);
  });

  it("graph members: 50 pass, 51 are refused, counted by the seam", () => {
    const graph = (n: number) => ({
      "@graph": [recipe(), ...Array.from({ length: n - 1 }, () => ({ "@type": "Thing" }))],
    });
    let seen = 0;
    const r = parseRecipeImport(JSON.stringify(graph(50)), {
      onNode: (k, c) => {
        if (k === "graph_member") seen = Math.max(seen, c);
      },
    });
    expect(r.ok).toBe(true);
    expect(seen).toBe(50);
    expect(refusal(graph(51)).id).toBe("TOO_MANY_GRAPH_MEMBERS");
  });

  it("graph members that are not the recipe are not walked", () => {
    const huge = { "@type": "Thing", data: Array.from({ length: 20_000 }, () => 0) };
    expect(parse({ "@graph": [recipe(), huge] }).ok).toBe(true);
    const withProto = `${JSON.stringify({ "@graph": [recipe()] }).slice(0, -2)},{"@type":"Thing","__proto__":1}]}`;
    expect(withProto).toContain("__proto__");
    expect(parse(withProto).ok).toBe(true);
  });

  it("forbidden keys anywhere in the recipe refuse it", () => {
    for (const key of ["__proto__", "constructor", "prototype"]) {
      const text = JSON.stringify(recipe({ review: [{ nested: 1 }] })).replace("nested", key);
      expect(refusal(text).id).toBe("FORBIDDEN_KEY");
    }
  });
});

describe("no input in refusals", () => {
  it("never echoes input, including for malformed JSON", () => {
    const sentinel = "SENTINEL-8812";
    const inputs = [
      `{"name": "${sentinel}" oops`,
      `<html>${sentinel}</html>`,
      JSON.stringify({ [sentinel]: 1 }),
      JSON.stringify(recipe({ [sentinel]: 1, review: [{ constructor: 1 }] })),
    ];
    for (const input of inputs) {
      const r = selectImportRecipe(input);
      expect(r.ok).toBe(false);
      expect(JSON.stringify(r)).not.toContain(sentinel);
    }
  });
  it("is deterministic across repeated runs", () => {
    const inputs = [recipe(), [recipe(), recipe()], "{bad"].map((v) =>
      typeof v === "string" ? v : JSON.stringify(v),
    );
    for (const input of inputs)
      expect(selectImportRecipe(input)).toEqual(selectImportRecipe(input));
  });
});

describe("extra boundary cases", () => {
  it("never reaches JSON.parse for input that is too deep or too large", () => {
    const spy = vi.spyOn(JSON, "parse");
    try {
      expect(refusal("[".repeat(50)).id).toBe("TOO_DEEP");
      expect(refusal("x".repeat(IMPORT_LIMITS.maxBytes * 3 + 1)).id).toBe("TOO_LARGE");
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
  it("counts brackets inside strings as text, not depth", () => {
    const text = JSON.stringify(recipe({ nutrition: "[".repeat(500) + '\\"[[[' }));
    expect(select(text).ok).toBe(true);
  });
  it("handles more closing than opening brackets without a depth refusal", () => {
    expect(refusal("{}}}}").id).toBe("NOT_JSON");
  });
  it("counts bytes, not characters, for 2-, 3-, and 4-byte characters and a BOM", () => {
    const base = JSON.stringify(recipe({ nutrition: "" })).length;
    for (const ch of [
      String.fromCodePoint(0xe9),
      String.fromCodePoint(0x20ac),
      String.fromCodePoint(0x1f372),
    ]) {
      const bytes = new TextEncoder().encode(ch).length;
      const fit = Math.floor((IMPORT_LIMITS.maxBytes - base) / bytes);
      const ok = JSON.stringify(recipe({ nutrition: ch.repeat(fit) }));
      expect(new TextEncoder().encode(ok).length).toBeLessThanOrEqual(IMPORT_LIMITS.maxBytes);
      expect(select(ok).ok).toBe(true);
      const over = JSON.stringify(recipe({ nutrition: ch.repeat(fit + 1) }));
      expect(new TextEncoder().encode(over).length).toBeGreaterThan(IMPORT_LIMITS.maxBytes);
      expect(refusal(over).id).toBe("TOO_LARGE");
    }
    expect(select(String.fromCodePoint(0xfeff) + JSON.stringify(recipe())).ok).toBe(true);
  });
  it("is walk-order deterministic when a forbidden key and bulk both appear (first found wins)", () => {
    const bulk = Array.from({ length: 6000 }, () => 0);
    const forbiddenFirst = `{"@type":"Recipe","a":{"__proto__":1},"b":${JSON.stringify(bulk)}}`;
    const bulkFirst = `{"@type":"Recipe","b":${JSON.stringify(bulk)},"a":{"__proto__":1}}`;
    expect(refusal(forbiddenFirst).id).toBe("TOO_MUCH_DATA");
    expect(refusal(bulkFirst).id).toBe("FORBIDDEN_KEY");
    expect(refusal(forbiddenFirst)).toEqual(refusal(forbiddenFirst));
  });
});
