import { describe, expect, it } from "vitest";
import { normalizeImportText } from "../src";

const c = (code: number) => String.fromCodePoint(code);
const norm = (s: string) => {
  const r = normalizeImportText(s);
  return r.ok ? r.value : r.error;
};

describe("normalizeImportText: normalization", () => {
  it("applies NFC, collapses whitespace including line breaks and tabs, and trims", () => {
    expect(norm(`  Cafe${c(0x301)} \t au\r\n lait  `)).toBe(`Caf${c(0xe9)} au lait`);
  });

  it("decodes exactly the five named entities, once", () => {
    expect(norm("Salt &amp; pepper &quot;fresh&quot; it&#39;s &apos;ok&apos;")).toBe(
      "Salt & pepper \"fresh\" it's 'ok'",
    );
    expect(norm("a&nbsp;b")).toBe("a b");
    expect(norm(`a${c(0xa0)}b`)).toBe("a b");
  });

  it("never double-decodes", () => {
    expect(norm("&amp;#39;")).toBe("&#39;");
    expect(norm("&amp;lt;")).toBe("&lt;");
    expect(norm("&amp;#60;script")).toBe("&#60;script");
  });

  it("leaves other entities, including &lt; and &gt;, as literal text", () => {
    expect(norm("&lt;b&gt; &eacute;")).toBe("&lt;b&gt; &eacute;");
  });

  it("accepts ordinary text with punctuation, digits, and a less-than before a digit", () => {
    expect(norm("1 1/2 cups flour, sifted (about 190 g)")).toBe(
      "1 1/2 cups flour, sifted (about 190 g)",
    );
    expect(norm("Bake at 180C for <5 minutes")).toBe("Bake at 180C for <5 minutes");
  });
});

const inside = (code: number) => `a${c(code)}b`;

describe("normalizeImportText: refusals", () => {
  it.each([
    ["control character", inside(0x01), "HYGIENE_CONTROL"],
    ["NUL", inside(0x00), "HYGIENE_CONTROL"],
    ["C1 control", inside(0x85), "HYGIENE_CONTROL"],
    ["vertical tab", inside(0x0b), "HYGIENE_CONTROL"],
    ["lone high surrogate", `a${String.fromCharCode(0xd800)}b`, "HYGIENE_SURROGATE"],
    ["lone low surrogate", `a${String.fromCharCode(0xdc00)}b`, "HYGIENE_SURROGATE"],
    ["zero-width space", inside(0x200b), "HYGIENE_INVISIBLE"],
    ["soft hyphen", inside(0xad), "HYGIENE_INVISIBLE"],
    ["bidi override", inside(0x202e), "HYGIENE_INVISIBLE"],
    ["bidi isolate", inside(0x2066), "HYGIENE_INVISIBLE"],
    ["byte-order mark", inside(0xfeff), "HYGIENE_INVISIBLE"],
    ["word joiner", inside(0x2060), "HYGIENE_INVISIBLE"],
    ["variation selector", inside(0xfe0f), "HYGIENE_INVISIBLE"],
    ["tag character", inside(0xe0041), "HYGIENE_INVISIBLE"],
    ["line separator", inside(0x2028), "HYGIENE_INVISIBLE"],
    ["paragraph separator", inside(0x2029), "HYGIENE_INVISIBLE"],
    ["script tag", "<script>alert(1)</script>", "HYGIENE_MARKUP"],
    ["event handler tag", 'x <img src=x onerror="a()">', "HYGIENE_MARKUP"],
    ["closing tag", "text</b>", "HYGIENE_MARKUP"],
    ["comment", "a <!-- b --> c", "HYGIENE_MARKUP"],
    ["processing instruction", "a <?php ?> c", "HYGIENE_MARKUP"],
    ["non-Latin letter tag", `<${c(0xe9)}>`, "HYGIENE_MARKUP"],
    ["prose less-than letter", "x<y", "HYGIENE_MARKUP"],
    ["javascript scheme", "javascript:alert(1)", "HYGIENE_SCHEME"],
    ["javascript after space", "see JavaScript : x", "HYGIENE_SCHEME"],
    ["data scheme", "data:text/html;base64,AAAA", "HYGIENE_SCHEME"],
    ["data after quote", 'x="data:y"', "HYGIENE_SCHEME"],
    ["vbscript", "vbscript:msgbox", "HYGIENE_SCHEME"],
  ])("refuses %s", (_label, input, id) => {
    expect(norm(input)).toBe(id);
  });

  it("cannot produce markup by decoding: none of the five entities decodes to '<'", () => {
    for (const e of ["&amp;", "&quot;", "&#39;", "&apos;", "&nbsp;"]) {
      expect(norm(`${e}script`)).not.toBe("HYGIENE_MARKUP");
    }
  });

  it("does not catch scheme words inside ordinary words", () => {
    expect(norm("metadata: none")).toBe("metadata: none");
    // A bare "data:" at a token start is a documented false positive and is refused.
    expect(norm("update data: weekly")).toBe("HYGIENE_SCHEME");
  });

  it("never returns any part of the input in a refusal", () => {
    const r = normalizeImportText("SENTINEL-4471 <script>");
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toContain("SENTINEL");
  });

  it("is deterministic on long runs of spaces and entity-like text", () => {
    const spaces = `a${" ".repeat(100_000)}b`;
    const entities = "&amp".repeat(25_000);
    for (const input of [spaces, entities]) {
      expect(norm(input)).toBe(norm(input));
    }
    expect(norm(spaces)).toBe("a b");
  });
});

describe("normalizeImportText: range edges and pinned decisions", () => {
  // The spec ranges, hard-coded here on purpose (not read from the implementation).
  const spec: Array<[number, number]> = [
    [0x00ad, 0x00ad],
    [0x061c, 0x061c],
    [0x180e, 0x180e],
    [0x200b, 0x200f],
    [0x2028, 0x202e],
    [0x2060, 0x2064],
    [0x2066, 0x2069],
    [0xfe00, 0xfe0f],
    [0xfeff, 0xfeff],
    [0xe0000, 0xe007f],
  ];
  it("refuses every code point of every listed range", () => {
    for (const [lo, hi] of spec) {
      for (let code = lo; code <= hi; code++) {
        expect(norm(inside(code))).toBe("HYGIENE_INVISIBLE");
      }
    }
  });
  it("accepts the code points just outside the ranges (pinned by design)", () => {
    for (const code of [
      0xac, 0xae, 0x61b, 0x61d, 0x200a, 0x2010, 0x202f, 0x2065, 0x206a, 0xfdff, 0xfe10, 0xe0080,
    ]) {
      expect(norm(inside(code))).toBe(inside(code));
    }
  });
  it("collapses only space, tab, CR and LF; other spaces pass through", () => {
    expect(norm(`a${c(0x2003)}${c(0x2003)}b`)).toBe(`a${c(0x2003)}${c(0x2003)}b`);
  });
  it("returns an empty string for whitespace-only input (callers enforce non-empty)", () => {
    expect(norm("  \t\r\n ")).toBe("");
    expect(norm("&nbsp;")).toBe("");
  });
  it("matches schemes case-insensitively after every token-start character", () => {
    for (const lead of ["", " ", "(", "[", '"', "'", ">", "="]) {
      expect(norm(`${lead}JAVASCRIPT:x`)).toBe("HYGIENE_SCHEME");
    }
    expect(norm("a javascript :x")).toBe("HYGIENE_SCHEME");
    expect(norm(`a${c(0xa0)}javascript:x`)).toBe("HYGIENE_SCHEME");
    expect(norm("&quot;javascript:x")).toBe("HYGIENE_SCHEME");
  });
  it("accepts scheme text not at a token start, by design", () => {
    for (const text of [
      "|javascript:x",
      "{javascript:x",
      "a,javascript:x",
      "-data:x",
      "java\tscript:x",
    ]) {
      expect(norm(text)).not.toBe("HYGIENE_SCHEME");
    }
  });
  it("treats '<' as markup only before a letter, slash, bang or question mark", () => {
    expect(norm("a <")).toBe("a <");
    expect(norm("<5")).toBe("<5");
    expect(norm("< script")).toBe("< script");
    expect(norm("<script")).toBe("HYGIENE_MARKUP");
  });
});
