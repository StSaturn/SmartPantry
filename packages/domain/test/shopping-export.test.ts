import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  NO_QUANTITY,
  describeShoppingQuantity,
  formatShoppingListText,
  quantityFromAmountText,
  quantityFromBase,
  type MeasurementSystem,
  type ShoppingExportInput,
  type ShoppingExportItem,
  type ShoppingQuantity,
} from "../src";

const qty = (text: string): ShoppingQuantity => {
  const r = quantityFromAmountText(text);
  if (!r.ok) throw new Error(text);
  return r.value;
};
const item = (
  name: string,
  quantity: ShoppingQuantity = NO_QUANTITY,
  checked = false,
): ShoppingExportItem => ({ name, quantity, checked });
const run = (items: ShoppingExportItem[], over: Partial<ShoppingExportInput> = {}) =>
  formatShoppingListText({
    items,
    measurementSystem: "us_customary",
    generatedOn: "2026-10-20",
    savedOn: null,
    ...over,
  });
const text = (items: ShoppingExportItem[], over: Partial<ShoppingExportInput> = {}): string => {
  const r = run(items, over);
  if (!r.ok) throw new Error(r.error.code);
  return r.value.text;
};
/** The item line for a single hostile name. */
const lineFor = (name: string, quantity: ShoppingQuantity = NO_QUANTITY): string =>
  text([item(name, quantity)]).split("\n")[2]!;

describe("quantity text per ShoppingQuantity shape (AC2)", () => {
  const exact = qty("2 cups");
  const approximate = quantityFromBase({ value: "473.176473", unit: "ml" }, { approximate: true });
  const unitWord = qty("3 large");
  const textOnly = qty("a few");
  const rows: [string, ShoppingQuantity, MeasurementSystem, string][] = [
    ["exact", exact, "us_customary", "- Flour: 2 cups"],
    ["exact", exact, "metric", "- Flour: 473 ml"],
    ["approximate", approximate, "us_customary", "- Flour: about 2 cups"],
    ["approximate", approximate, "metric", "- Flour: about 473 ml"],
    ["unitWord", unitWord, "us_customary", "- Flour: 3 large"],
    ["unitWord", unitWord, "metric", "- Flour: 3 large"],
    ["text-only", textOnly, "us_customary", "- Flour: a few"],
    ["text-only", textOnly, "metric", "- Flour: a few"],
    ["range kept as text", qty("2-3 cups"), "metric", "- Flour: 2-3 cups"],
    ["no quantity", NO_QUANTITY, "us_customary", "- Flour"],
    ["no quantity", NO_QUANTITY, "metric", "- Flour"],
  ];
  it.each(rows)("%s in %s", (_shape, quantity, measurementSystem, expected) => {
    expect(text([item("Flour", quantity)], { measurementSystem }).split("\n")[2]).toBe(expected);
  });

  it("uses exactly what describeShoppingQuantity returns", () => {
    for (const quantity of [exact, approximate, unitWord, textOnly, NO_QUANTITY]) {
      for (const system of ["us_customary", "metric"] as const) {
        const described = describeShoppingQuantity(quantity, system);
        const expected = described === "" ? "- X" : `- X: ${described}`;
        expect(text([item("X", quantity)], { measurementSystem: system }).split("\n")[2]).toBe(
          expected,
        );
      }
    }
  });
});

describe("layout, counts, and determinism (AC1, AC3)", () => {
  const items = [
    item("Milk", quantityFromBase({ value: "500", unit: "ml" }, { approximate: true })),
    item("Eggs", qty("12"), true),
    item("Flour", qty("2 cups")),
    item("Bread", qty("1 loaf"), true),
    item("Salt"),
  ];
  const golden = [
    "Shopping list, 2026-10-20",
    "",
    "- Milk: about 500 ml",
    "- Flour: 473 ml",
    "- Salt",
  ].join("\n");

  it("matches the fixed golden text, in input order, unchecked only", () => {
    const r = run(items, { measurementSystem: "metric" });
    expect(r).toEqual({
      ok: true,
      value: { text: golden, includedCount: 3, omittedCheckedCount: 2 },
    });
  });
  it("adds the saved line before the blank line when savedOn is set", () => {
    expect(text(items, { savedOn: "2026-10-18", measurementSystem: "metric" })).toBe(
      golden.replace("\n\n", "\nSaved copy from 2026-10-18. It may be out of date.\n\n"),
    );
  });
  it("is byte-identical on repeated calls and has no trailing newline", () => {
    const a = text(items);
    expect(text(items)).toBe(a);
    expect(a.endsWith("\n")).toBe(false);
  });
  it("does not mutate its input", () => {
    const copy = JSON.parse(JSON.stringify(items));
    text(items);
    expect(items).toEqual(copy);
  });
  it("does not treat savedOn later than generatedOn as an error", () => {
    expect(run(items, { savedOn: "2026-10-21" }).ok).toBe(true);
  });
});

describe("empty and all-checked lists", () => {
  it("gives empty text and counts for an empty list", () => {
    expect(run([])).toEqual({
      ok: true,
      value: { text: "", includedCount: 0, omittedCheckedCount: 0 },
    });
  });
  it("gives empty text, no header, when every item is checked", () => {
    expect(
      run([item("A", NO_QUANTITY, true), item("B", NO_QUANTITY, true)], { savedOn: "2026-10-18" }),
    ).toEqual({
      ok: true,
      value: { text: "", includedCount: 0, omittedCheckedCount: 2 },
    });
  });
});

describe("neutralization (AC4)", () => {
  const rows: [string, string, string][] = [
    ["tab and newline", "a\tb\nc", "- a b c"],
    ["CRLF and vertical tab", "a\r\nb\vc\fd", "- a b c d"],
    ["leading and trailing whitespace", "  \t milk \n ", "- milk"],
    ["NEL, NBSP, ideographic space", "a\u0085b\u00A0c\u3000d", "- a b c d"],
    ["U+2028 and U+2029 runs", "a\u2028\u2028\u2029b", "- a b"],
    [
      "Unicode spaces 2000-200A, 1680, 202F, 205F",
      "a\u2000\u2003\u200A\u1680\u202F\u205Fb",
      "- a b",
    ],
    ["C0 and DEL and C1 controls", "a\u0000\u0001\u001F\u007F\u0080\u009Fb", "- a b"],
    ["bidi override and isolate controls", "a\u202Ab\u202Ec\u2066d\u2069e", "- abcde"],
    ["U+200B, U+FEFF, U+2060", "a\u200Bb\uFEFFc\u2060d", "- abcd"],
    ["a Tags block character", "a\u{E0041}b\u{E007F}c\u{E0000}d", "- abcd"],
    ["U+200E and U+200F are kept", "a\u200Eb\u200Fc", "- a\u200Eb\u200Fc"],
    ["U+061C is kept", "a\u061Cb", "- a\u061Cb"],
    ["ZWNJ and U+00AD are kept", "a\u200Cb\u00ADc", "- a\u200Cb\u00ADc"],
    ["U+034F and U+180E are kept", "a\u034Fb\u180Ec", "- a\u034Fb\u180Ec"],
    ["emoji ZWJ sequence and variation selector", "👩\u200D🍳 ❤\uFE0F", "- 👩\u200D🍳 ❤\uFE0F"],
    ["right-to-left letters", "חלב עיזים", "- חלב עיזים"],
    ["doubled space left by a removed invisible", "a \u200B b", "- a  b"],
    ["invisible between spaces at the start", "\u200B a", "- a"],
    ["invisible then space at the end", "a \u200B", "- a"],
    ["plain double space collapses", "a  b", "- a b"],
    ["leading dash", "- milk", "- - milk"],
    ["leading star", "* milk", "- * milk"],
    ["leading hash", "# milk", "- # milk"],
    ["leading number", "1. milk", "- 1. milk"],
    ["script tag stays as text", "<script>alert(1)</script>", "- <script>alert(1)</script>"],
    ["empty name", "", "- (no name)"],
    ["whitespace-only name", " \t\n ", "- (no name)"],
    ["invisible-only name", "\u200B\uFEFF", "- (no name)"],
    ["spaces around an invisible make no name", " \u200B ", "- (no name)"],
  ];
  it.each(rows)("%s", (_label, name, expected) => {
    expect(lineFor(name)).toBe(expected);
  });

  it("keeps a 500-character name whole on one line", () => {
    const name = "x".repeat(500);
    expect(lineFor(name)).toBe(`- ${name}`);
  });
  it("neutralizes the quantity text the same way", () => {
    expect(lineFor("Milk", { ...NO_QUANTITY, originalText: " 2\n\tlitres\u200B " })).toBe(
      "- Milk: 2 litres",
    );
  });
  it("gives a bare name for a whitespace-only or invisible-only quantity", () => {
    expect(lineFor("Milk", { ...NO_QUANTITY, originalText: " \t\u2028 " })).toBe("- Milk");
    expect(lineFor("Milk", { ...NO_QUANTITY, originalText: " \u200B " })).toBe("- Milk");
    expect(lineFor("Milk", { ...NO_QUANTITY, originalText: "\u200B" })).toBe("- Milk");
  });
  it("keeps one logical line per item whatever the names hold", () => {
    const names = ["a\nb", "c\r\nd", "e\u2028f", "g\u0085h", "i\u2029j"];
    const out = text(names.map((n) => item(n)));
    expect(out.split("\n")).toHaveLength(2 + names.length);
    expect(out).not.toMatch(/[\u2028\u2029\u0085\r]/);
  });
});

describe("probes at the class and calendar boundaries", () => {
  it.each([
    ["U+00A1 is kept", "a\u00A1b", "- a\u00A1b"],
    ["U+2065 is kept", "a\u2065b", "- a\u2065b"],
    ["U+E0080 is kept", "a\u{E0080}b", "- a\u{E0080}b"],
    ["U+202B and U+202D are removed", "a\u202Bb\u202Dc", "- abc"],
    ["U+2001 and U+2002 are spaces", "a\u2001\u2002b", "- a b"],
    ["U+2009 is a space", "a\u2009b", "- a b"],
    ["U+00AD is kept", "a\u00ADb", "- a\u00ADb"],
  ])("%s", (_label, name, expected) => {
    expect(lineFor(name)).toBe(expected);
  });
  const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  it.each(days.map((d, i) => [i + 1, d] as const))("month %i has %i days", (month, d) => {
    const mm = String(month).padStart(2, "0");
    const at = (day: number) =>
      run([item("A")], { generatedOn: `2025-${mm}-${String(day).padStart(2, "0")}` }).ok;
    expect(at(d)).toBe(true);
    expect(at(d + 1)).toBe(false);
  });
  it("rejects 2100-02-29 (not a leap year) and accepts 2400-02-29", () => {
    expect(run([item("A")], { generatedOn: "2100-02-29" }).ok).toBe(false);
    expect(run([item("A")], { generatedOn: "2400-02-29" }).ok).toBe(true);
  });
});

describe("date validation (AC20)", () => {
  const bad = (generatedOn: string, savedOn: string | null = null) =>
    run([item("A")], { generatedOn, savedOn });
  it.each([
    "2026-00-10",
    "2026-13-10",
    "2026-10-00",
    "2026-04-31",
    "2026-02-30",
    "2023-02-29",
    "1900-02-29",
    "0000-01-01",
    "",
    "2026-1-1",
    "20261020",
    "2026-10-20 ",
    "2026-10-20\n",
    "2026-10-20T00:00",
    "Hello world",
    "<b>2026-10-20</b>",
    "+2026-10-20",
    "２０２６-10-20",
  ])("rejects generatedOn %j", (value) => {
    expect(bad(value)).toEqual({ ok: false, error: { code: "invalid_generated_on" } });
  });
  it.each(["2024-02-29", "2000-02-29", "2026-04-30", "2026-12-31", "0001-01-01", "9999-12-31"])(
    "accepts %s",
    (value) => {
      expect(bad(value).ok).toBe(true);
      expect(bad("2026-10-20", value).ok).toBe(true);
    },
  );
  it("rejects an invalid savedOn", () => {
    expect(bad("2026-10-20", "2026-02-30")).toEqual({
      ok: false,
      error: { code: "invalid_saved_on" },
    });
    expect(bad("2026-10-20", "")).toEqual({ ok: false, error: { code: "invalid_saved_on" } });
    expect(bad("2026-10-20", "free text\nShopping list")).toEqual({
      ok: false,
      error: { code: "invalid_saved_on" },
    });
  });
  it("checks generatedOn before savedOn", () => {
    expect(bad("nope", "also nope")).toEqual({
      ok: false,
      error: { code: "invalid_generated_on" },
    });
  });
  it("errors for an invalid date even with no exportable item", () => {
    expect(run([], { generatedOn: "2026-02-30" })).toEqual({
      ok: false,
      error: { code: "invalid_generated_on" },
    });
    expect(run([item("A", NO_QUANTITY, true)], { savedOn: "2026-13-01" })).toEqual({
      ok: false,
      error: { code: "invalid_saved_on" },
    });
  });
  it("never throws", () => {
    expect(() => run([item("A")], { generatedOn: "9".repeat(10_000) })).not.toThrow();
  });
});

describe("module purity (AC5)", () => {
  const sourceOf = (file: string): string =>
    readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
  const importsOf = (src: string): string[] =>
    [...src.matchAll(/(?:from|import)\s*["']([^"']+)["']/g)].map((m) => m[1]!).sort();
  const banned: [string, RegExp][] = [
    ["new Date", /\bnew\s+Date\b/],
    ["Date.now", /\bDate\.now\b/],
    ["Date", /\bDate\b/],
    ["Intl", /\bIntl\b/],
    ["toLocale", /\btoLocale\w*/],
    ["navigator", /\bnavigator\b/],
    ["process", /\bprocess\b/],
    ["fetch", /\bfetch\b/],
    ["localStorage", /\blocalStorage\b/],
    ["console", /\bconsole\b/],
  ];

  it("imports exactly the allowed modules", () => {
    expect(importsOf(sourceOf("shopping-export.ts"))).toEqual([
      "./recipe",
      "./result",
      "./shopping",
    ]);
    expect(importsOf(sourceOf("shopping-export-copy.ts"))).toEqual([]);
  });
  it.each(["shopping-export.ts", "shopping-export-copy.ts"])(
    "%s uses no clock, locale, or I/O",
    (file) => {
      const src = sourceOf(file);
      for (const [name, pattern] of banned) expect(src, `${file}: ${name}`).not.toMatch(pattern);
    },
  );
  it("the guard itself matches whole words only", () => {
    expect("function isValidDate() {}").not.toMatch(banned[2]![1]);
    expect("const d = new Date(1)").toMatch(banned[0]![1]);
    expect("Date.now()").toMatch(banned[1]![1]);
  });
  it("the import reader sees import specifiers", () => {
    expect(importsOf('import type { A } from "./a";\nimport { b } from "./b";')).toEqual([
      "./a",
      "./b",
    ]);
  });
});
