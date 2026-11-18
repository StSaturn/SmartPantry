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

  it("is deterministic and bounded on long runs of spaces and entity-like text", () => {
    const spaces = `a${" ".repeat(100_000)}b`;
    const entities = "&amp".repeat(25_000);
    for (const input of [spaces, entities]) {
      expect(norm(input)).toBe(norm(input));
    }
    expect(norm(spaces)).toBe("a b");
  });
});
