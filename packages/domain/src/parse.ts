import { D, type Dec } from "./decimal";
import {
  createQuantity,
  type Confidence,
  type FullnessBand,
  type Quantity,
  type QuantityIssue,
} from "./quantity";
import { err, ok, type Result } from "./result";
import { UNITS, UNIT_IDS, type UnitId } from "./units";

const UNICODE_FRACTIONS: Readonly<Record<string, string>> = {
  "½": "1/2",
  "⅓": "1/3",
  "⅔": "2/3",
  "¼": "1/4",
  "¾": "3/4",
  "⅕": "1/5",
  "⅖": "2/5",
  "⅗": "3/5",
  "⅘": "4/5",
  "⅙": "1/6",
  "⅚": "5/6",
  "⅛": "1/8",
  "⅜": "3/8",
  "⅝": "5/8",
  "⅞": "7/8",
};

const NUMBER_WORDS: Readonly<Record<string, number>> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

/** Words that name a package or a vague measure, not a convertible unit. */
const NON_CONVERTIBLE_WORDS = new Set([
  "bag",
  "box",
  "jar",
  "can",
  "bottle",
  "container",
  "package",
  "pkg",
  "carton",
  "pinch",
  "dash",
  "handful",
  "bunch",
  "stick",
  "slice",
]);

const CONTAINER_PATTERN = "bag|box|jar|can|bottle|container|package|carton";

const FULLNESS_PHRASES: ReadonlyArray<readonly [FullnessBand, string]> = [
  ["mostly_full", "(?:mostly|almost|nearly) full"],
  ["low", "low|running low|(?:almost|nearly) empty|a little left"],
  ["empty", "empty|none|none left|all gone"],
  ["unopened", "unopened|sealed|never opened|brand new"],
  ["half", "half(?: full)?"],
];

const FULLNESS_REGEXES = FULLNESS_PHRASES.map(
  ([band, core]) =>
    [band, new RegExp(`^(?:it(?:'s| is) )?(?:${core})(?: (?:${CONTAINER_PATTERN}))?$`)] as const,
);

/** Every accepted unit spelling, longest first so "fl oz" wins over any shorter match. */
const ALIASES: ReadonlyArray<readonly [string, UnitId]> = UNIT_IDS.flatMap((id) =>
  UNITS[id].aliases.map((alias) => [alias, id] as const),
).sort((a, b) => b[0].length - a[0].length);

const QUALIFIER = /^(?:about|approx|approximately|around|roughly|circa|ca|~)\s*/;
const AMBIGUOUS_OUNCE = /^(?:oz|ounce|ounces)(?![a-z])/;

function normalize(text: string): string {
  let s = text.trim().toLowerCase();
  for (const [glyph, fraction] of Object.entries(UNICODE_FRACTIONS)) {
    s = s.split(glyph).join(` ${fraction} `);
  }
  return s
    .replace(/(?<=[a-z])\./g, " ")
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

interface ReadNumber {
  readonly value: Dec | null;
  readonly consumed: number;
  readonly kind: "number" | "article" | "half";
  readonly invalid?: boolean;
}

function readNumber(s: string): ReadNumber | null {
  const mixed = /^(\d+) (\d+)\s*\/\s*(\d+)(?![\d.])/.exec(s);
  if (mixed) {
    const [, whole, n, d] = mixed as unknown as [string, string, string, string];
    if (Number(d) === 0)
      return { value: null, consumed: mixed[0].length, kind: "number", invalid: true };
    return {
      value: new D(whole).plus(new D(n).div(d)),
      consumed: mixed[0].length,
      kind: "number",
    };
  }
  const fraction = /^(\d+)\s*\/\s*(\d+)(?![\d.])/.exec(s);
  if (fraction) {
    const [, n, d] = fraction as unknown as [string, string, string];
    if (Number(d) === 0)
      return { value: null, consumed: fraction[0].length, kind: "number", invalid: true };
    return { value: new D(n).div(d), consumed: fraction[0].length, kind: "number" };
  }
  const decimal = /^(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+)/.exec(s);
  if (decimal) {
    return {
      value: new D(decimal[0].replace(/,/g, "")),
      consumed: decimal[0].length,
      kind: "number",
    };
  }
  const word =
    /^(half|an|a|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?![a-z])/.exec(s);
  if (word) {
    const w = word[1] as string;
    if (w === "half") return { value: new D("0.5"), consumed: word[0].length, kind: "half" };
    if (w === "a" || w === "an")
      return { value: new D(1), consumed: word[0].length, kind: "article" };
    return { value: new D(NUMBER_WORDS[w] as number), consumed: word[0].length, kind: "number" };
  }
  return null;
}

interface UnitMatch {
  readonly unit: UnitId | null;
  readonly issues: QuantityIssue[];
  readonly confidence: Confidence | null;
  readonly known: boolean;
  readonly assumedCount: boolean;
}

function matchUnit(rest: string): UnitMatch {
  for (const [alias, unit] of ALIASES) {
    if (rest.startsWith(alias) && !/^[a-z]/.test(rest.slice(alias.length))) {
      const tail = rest
        .slice(alias.length)
        .trim()
        .replace(/^of\b\s*/, "");
      const issues: QuantityIssue[] = /[^a-z\s,'&-]/.test(tail) ? ["unparsed_text"] : [];
      return {
        unit,
        issues,
        confidence: issues.length > 0 ? "estimated" : null,
        known: true,
        assumedCount: false,
      };
    }
  }
  if (AMBIGUOUS_OUNCE.test(rest)) {
    return {
      unit: null,
      issues: ["ambiguous_unit"],
      confidence: null,
      known: true,
      assumedCount: false,
    };
  }
  const first = /^[a-z]+/.exec(rest)?.[0] ?? "";
  if (
    first.length === 1 ||
    NON_CONVERTIBLE_WORDS.has(first) ||
    NON_CONVERTIBLE_WORDS.has(first.replace(/s$/, ""))
  ) {
    return {
      unit: null,
      issues: ["unrecognized_unit"],
      confidence: null,
      known: true,
      assumedCount: false,
    };
  }
  if (/^[a-z][a-z\s,'&-]*$/.test(rest)) {
    return {
      unit: "each",
      issues: ["assumed_count"],
      confidence: "inferred",
      known: false,
      assumedCount: true,
    };
  }
  return {
    unit: null,
    issues: ["unparsed_text"],
    confidence: "estimated",
    known: false,
    assumedCount: false,
  };
}

function build(
  originalText: string,
  init: {
    value?: Dec | null;
    unit?: UnitId | null;
    fullness?: FullnessBand;
    confidence?: Confidence;
    issues?: QuantityIssue[];
  },
): Quantity {
  return createQuantity({ ...init, originalText });
}

function unparseable(originalText: string, issue: QuantityIssue = "unparseable"): Quantity {
  return build(originalText, { confidence: "estimated", issues: [issue] });
}

/**
 * Parses free text such as "1 1/2 cups", "2 lb", "a dozen", "about 3 tbsp" or
 * "half a bag". It never throws, always preserves the original text, never
 * invents a number, and never guesses between mass and fluid ounces: a bare
 * "oz" yields no unit and an `ambiguous_unit` issue. "oz wt" means mass and
 * "fl oz" means volume.
 */
export function parseQuantity(text: string): Quantity {
  const s = normalize(text);
  if (s === "") return unparseable(text, "empty");

  let rest = s;
  let confidence: Confidence = "confirmed";
  const qualifier = QUALIFIER.exec(rest);
  if (qualifier) {
    confidence = "estimated";
    rest = rest.slice(qualifier[0].length);
  }

  for (const [band, regex] of FULLNESS_REGEXES) {
    if (regex.test(rest)) {
      return build(text, { fullness: band, confidence: "estimated", issues: ["fullness_only"] });
    }
  }
  if (/^-\s*\d/.test(rest)) return unparseable(text, "invalid_amount");

  const first = readNumber(rest);
  if (first === null) return unparseable(text);
  if (first.invalid) return unparseable(text, "invalid_amount");

  let after = rest.slice(first.consumed).trim();
  let isRange = false;
  if (first.kind === "number") {
    const rangeStart = /^(?:-|to\b)\s*/.exec(after);
    if (rangeStart) {
      const second = readNumber(after.slice(rangeStart[0].length));
      if (second !== null && second.kind === "number" && !second.invalid) {
        isRange = true;
        after = after.slice(rangeStart[0].length + second.consumed).trim();
      }
    }
  }
  if (first.kind === "half") after = after.replace(/^(?:of\s+)?(?:(?:an?|the)\s+)?/, "");

  const issues: QuantityIssue[] = [];
  let unit: UnitId | null = null;

  if (after === "") {
    if (first.kind === "article") return unparseable(text);
    if (first.kind === "half") {
      return build(text, { fullness: "half", confidence: "estimated", issues: ["fullness_only"] });
    }
    issues.push("missing_unit");
  } else {
    const match = matchUnit(after);
    if (first.kind === "article" && !match.known) return unparseable(text);
    if (first.kind === "half" && match.unit === null) {
      // "half a bag": a relative amount of a package, not a number of anything.
      return build(text, { fullness: "half", confidence: "estimated", issues: ["fullness_only"] });
    }
    if (first.kind === "half" && match.assumedCount) {
      return build(text, { fullness: "half", confidence: "estimated", issues: ["fullness_only"] });
    }
    unit = match.unit;
    issues.push(...match.issues);
    if (match.confidence === "inferred" && confidence === "confirmed") confidence = "inferred";
    else if (match.confidence === "estimated") confidence = "estimated";
  }

  if (isRange) {
    return build(text, { unit, confidence: "estimated", issues: [...issues, "range"] });
  }
  return build(text, { value: first.value, unit, confidence, issues });
}

export type OunceKind = "mass" | "fluid";

/**
 * Applies the user's explicit choice to an ambiguous ounce. Never guesses:
 * fails unless the quantity carries `ambiguous_unit` and has no unit.
 */
export function resolveAmbiguousOunce(
  q: Quantity,
  kind: OunceKind,
): Result<Quantity, "not_ambiguous"> {
  if (!q.issues.includes("ambiguous_unit") || q.unit !== null) return err("not_ambiguous");
  return ok({
    ...q,
    unit: kind === "mass" ? "oz" : "fl_oz",
    issues: q.issues.filter((issue) => issue !== "ambiguous_unit"),
  });
}
