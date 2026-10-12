import { D, type Dec } from "./decimal";
import { formatAmount } from "./format";
import { parseQuantity } from "./parse";
import { err, ok, type Result } from "./result";
import { scaleAmount, type ScaleError } from "./scale";
import { BASE_UNIT, UNITS, dimensionOf, type UnitId } from "./units";

// ---------------------------------------------------------------------------
// Dietary tags (author-supplied metadata only; never verified, never a claim)
// ---------------------------------------------------------------------------

export const RECIPE_DIETARY_TAGS = [
  "vegetarian",
  "vegan",
  "gluten_free",
  "dairy_free",
  "nut_free",
  "egg_free",
] as const;
export type RecipeDietaryTag = (typeof RECIPE_DIETARY_TAGS)[number];

export const DIETARY_TAG_LABELS: Readonly<Record<RecipeDietaryTag, string>> = {
  vegetarian: "Vegetarian",
  vegan: "Vegan",
  gluten_free: "Gluten-free",
  dairy_free: "Dairy-free",
  nut_free: "Nut-free",
  egg_free: "Egg-free",
};

// ---------------------------------------------------------------------------
// Servings input (roadmap D13: whole numbers only in Phase 1)
// ---------------------------------------------------------------------------

export const MIN_SERVINGS = 1;
export const MAX_SERVINGS = 100;

export type ServingsInputError = "not_a_number" | "not_whole" | "too_small" | "too_large";

export const SERVINGS_ERROR_MESSAGES: Readonly<Record<ServingsInputError, string>> = {
  not_a_number: "Enter the number of servings as a whole number.",
  not_whole: "Servings must be a whole number, such as 4 or 6.",
  too_small: `Servings must be at least ${MIN_SERVINGS}.`,
  too_large: `Servings can be at most ${MAX_SERVINGS}.`,
};

/** Validates what a person typed into the servings stepper. */
export function parseServingsInput(text: string): Result<number, ServingsInputError> {
  const s = text.trim();
  if (s === "") return err("not_a_number");
  if (/^-?\d+$/.test(s)) {
    const n = Number(s);
    if (!Number.isSafeInteger(n) || n < MIN_SERVINGS) return err("too_small");
    if (n > MAX_SERVINGS) return err("too_large");
    return ok(n);
  }
  if (/^-?\d*[.,]\d+$/.test(s) || /^-?\d+\s*\/\s*\d+$/.test(s)) return err("not_whole");
  return err("not_a_number");
}

// ---------------------------------------------------------------------------
// Recipe ingredient amounts
// ---------------------------------------------------------------------------

export type AmountKind =
  /** One number with a measuring unit (1 1/2 cups). */
  | "exact"
  /** A span with a shared unit (2-3 tbsp, 2-3 with no unit). */
  | "range"
  /** A bare count, optionally followed by a word (3, 3 large). */
  | "count"
  /** No number to scale: "to taste", "a pinch", or text that cannot be scaled safely. */
  | "text";

export interface RecipeAmount {
  /** Exactly what the author typed. Never altered. */
  text: string;
  kind: AmountKind;
  /** Decimal string in the typed unit (or a bare number). Null for text. */
  low: string | null;
  /** Upper end of a range; null otherwise. */
  high: string | null;
  /** The unit the author used; null for bare counts and text. */
  unit: UnitId | null;
  /** A noun kept after a bare count ("large" in "3 large"), shown after the number. */
  unitWord: string | null;
  /** The author wrote "about", "roughly", and so on. */
  approximate: boolean;
  /** Text contains digits but could not be scaled; the UI should say so. */
  unscaledNumber: boolean;
}

export type RecipeAmountError = "ambiguous_unit" | "invalid_amount" | "invalid_range";

const APPROX = /^(?:about|approx\.?|approximately|around|roughly|circa|ca\.?|~)\s*/i;
const NUMBER = String.raw`(?:\d+\s+\d+\s*/\s*\d+|\d+\s*/\s*\d+|\d+(?:\.\d+)?|\.\d+)`;
const RANGE = new RegExp(String.raw`^\s*(${NUMBER})\s*(?:-|–|—|\bto\b)\s*(${NUMBER})\s*(.*)$`, "i");

function textAmount(text: string): RecipeAmount {
  return {
    text,
    kind: "text",
    low: null,
    high: null,
    unit: null,
    unitWord: null,
    approximate: false,
    unscaledNumber: /\d/.test(text),
  };
}

const LEADING_NUMBER = new RegExp(String.raw`^\s*(?:${NUMBER})\s*(.*)$`, "i");

/** What follows the number, lowercased with a trailing period removed. */
function restAfterNumber(body: string): string {
  const m = LEADING_NUMBER.exec(body);
  return (m?.[1] ?? "").trim().toLowerCase().replace(/\.$/, "").replace(/\s+/g, " ");
}

function isAliasOf(unit: UnitId, rest: string): boolean {
  return UNITS[unit].aliases.includes(rest);
}

/** The noun that follows a bare number: "3 large" -> "large". Null when none. */
function leftoverWord(text: string): string | null {
  const m = new RegExp(String.raw`^\s*(?:${APPROX.source})?${NUMBER}\s+(.+?)\s*$`, "i").exec(text);
  return m?.[1] && /^[\p{L}][\p{L}\s'-]*$/u.test(m[1]) ? m[1] : null;
}

/**
 * Reads an ingredient amount the way a cook writes it. Never guesses: a bare
 * "oz" is rejected (use "oz wt" or "fl oz"), and anything that is not a clean
 * number stays as text and is never scaled.
 */
export function parseRecipeAmount(text: string): Result<RecipeAmount, RecipeAmountError> {
  const trimmed = text.trim();
  if (trimmed === "") return ok(textAmount(text));
  const approximate = APPROX.test(trimmed);
  const body = trimmed.replace(APPROX, "");

  const range = RANGE.exec(body);
  if (range) {
    const [, a, b, rest = ""] = range as unknown as [string, string, string, string?];
    const low = parseQuantity(`${a} ${rest}`.trim());
    const high = parseQuantity(`${b} ${rest}`.trim());
    if (low.issues.includes("ambiguous_unit")) return err("ambiguous_unit");
    if (low.value === null || high.value === null || low.unit !== high.unit) {
      return err("invalid_range");
    }
    if (low.value.greaterThan(high.value)) return err("invalid_range");
    const counted = low.issues.includes("assumed_count");
    const restText = rest.trim().toLowerCase().replace(/\.$/, "");
    if (low.issues.includes("unrecognized_unit") || low.issues.includes("unparsed_text")) {
      return ok(textAmount(text));
    }
    if (!counted && low.unit !== null && !isAliasOf(low.unit, restText))
      return ok(textAmount(text));
    if (counted && leftoverWord(`${a} ${rest}`) === null && restText !== "")
      return ok(textAmount(text));
    return ok({
      text,
      kind: "range",
      low: low.value.toString(),
      high: high.value.toString(),
      unit: counted ? null : low.unit,
      unitWord: counted ? leftoverWord(`${a} ${rest}`) : null,
      approximate,
      unscaledNumber: false,
    });
  }

  const q = parseQuantity(body);
  if (q.issues.includes("ambiguous_unit")) return err("ambiguous_unit");
  if (q.issues.includes("invalid_amount")) return err("invalid_amount");
  if (
    q.value === null ||
    q.issues.includes("unparsed_text") ||
    q.issues.includes("range") ||
    q.issues.includes("unrecognized_unit")
  ) {
    return ok(textAmount(text));
  }
  const counted = q.issues.includes("assumed_count");
  const bare = q.unit === null;
  const rest = restAfterNumber(body);
  // Anything after the number that is not the unit itself ("cups, divided") stays text.
  if (!bare && !counted && q.unit !== null && !isAliasOf(q.unit, rest)) return ok(textAmount(text));
  if (counted && leftoverWord(body) === null) return ok(textAmount(text));
  if (bare || counted || (q.unit !== null && dimensionOf(q.unit) === "count")) {
    return ok({
      text,
      kind: "count",
      low: q.value.toString(),
      high: null,
      unit: counted || bare ? null : q.unit,
      unitWord: counted ? leftoverWord(body) : null,
      approximate,
      unscaledNumber: false,
    });
  }
  return ok({
    text,
    kind: "exact",
    low: q.value.toString(),
    high: null,
    unit: q.unit,
    unitWord: null,
    approximate,
    unscaledNumber: false,
  });
}

/** The stored columns of an ingredient line, as the API returns them. */
export interface StoredRecipeAmount {
  amountText: string;
  amountKind: AmountKind;
  amountLow: string | null;
  amountHigh: string | null;
  amountUnit: UnitId | null;
  unitWord: string | null;
  amountApproximate: boolean;
}

/** Rebuilds the amount from storage without re-parsing, so scaling uses the exact stored decimals. */
export function recipeAmountFromStored(r: StoredRecipeAmount): RecipeAmount {
  return {
    text: r.amountText,
    kind: r.amountKind,
    low: r.amountLow,
    high: r.amountHigh,
    unit: r.amountUnit,
    unitWord: r.unitWord,
    approximate: r.amountApproximate,
    unscaledNumber: r.amountKind === "text" && /\d/.test(r.amountText),
  };
}

/** Base-unit (g, ml, each) equivalents for storage and later matching. */
export interface NormalizedAmount {
  low: string | null;
  high: string | null;
  unit: UnitId | null;
}

export function normalizeRecipeAmount(a: RecipeAmount): NormalizedAmount {
  if (a.low === null) return { low: null, high: null, unit: null };
  if (a.unit === null) return { low: a.low, high: a.high, unit: "each" };
  const base = BASE_UNIT[dimensionOf(a.unit)];
  const factor = new D(UNITS[a.unit].toBase).div(UNITS[base].toBase);
  return {
    low: new D(a.low).times(factor).toString(),
    high: a.high === null ? null : new D(a.high).times(factor).toString(),
    unit: base,
  };
}

// ---------------------------------------------------------------------------
// Scaling and display
// ---------------------------------------------------------------------------

export type MeasurementSystem = "us_customary" | "metric";

const US_ML = {
  tbspLimit: new D(UNITS.tbsp.toBase), // below one tablespoon: teaspoons
  cupLimit: new D(UNITS.cup.toBase).div(4), // below a quarter cup: tablespoons
};

function pickUnit(baseValue: Dec, from: UnitId, system: MeasurementSystem): UnitId {
  const dimension = dimensionOf(from);
  if (dimension === "count") return from;
  if (dimension === "volume") {
    if (system === "metric") return baseValue.lessThan(1000) ? "ml" : "l";
    if (baseValue.lessThan(US_ML.tbspLimit)) return "tsp";
    if (baseValue.lessThan(US_ML.cupLimit)) return "tbsp";
    return "cup";
  }
  if (system === "metric") return baseValue.lessThan(1000) ? "g" : "kg";
  return baseValue.lessThan(new D(UNITS.lb.toBase)) ? "oz" : "lb";
}

function formatMetric(value: Dec): string {
  if (value.greaterThanOrEqualTo(10)) return value.toDecimalPlaces(0, D.ROUND_HALF_UP).toString();
  if (value.lessThan("0.1")) return formatAmount(value, { fractions: false });
  return value.toDecimalPlaces(1, D.ROUND_HALF_UP).toString();
}

function formatNumberWithUnit(value: Dec, unit: UnitId): string {
  const def = UNITS[unit];
  const text =
    def.system === "metric" ? formatMetric(value) : formatAmount(value, { fractions: true });
  const label = value.lessThanOrEqualTo(1) ? def.label.one : def.label.other;
  return label === "" ? text : `${text} ${label}`;
}

function systemOf(system: MeasurementSystem): "us" | "metric" {
  return system === "metric" ? "metric" : "us";
}

/** Formats an amount held in a base unit (g, ml, each) in the user's measurement system. */
export function formatBaseAmount(value: Dec, baseUnit: UnitId, system: MeasurementSystem): string {
  if (dimensionOf(baseUnit) === "count") return formatAmount(value, { fractions: true });
  const inBase = value.times(UNITS[baseUnit].toBase);
  const target = pickUnit(inBase, baseUnit, system);
  return formatNumberWithUnit(inBase.div(UNITS[target].toBase), target);
}

/**
 * Renders an ingredient amount for a serving count. Text amounts come back
 * exactly as written. At the recipe's own serving count and in the author's
 * own measurement system, the author's text is returned unchanged.
 */
export function renderRecipeAmount(
  a: RecipeAmount,
  baseServings: number,
  targetServings: number,
  system: MeasurementSystem,
): Result<string, ScaleError> {
  if (a.kind === "text" || a.low === null) return ok(a.text.trim());
  const unitSystem = a.unit === null ? "none" : UNITS[a.unit].system;
  const sameSystem = unitSystem === "none" || unitSystem === systemOf(system);
  // "oz wt" is how an author disambiguates; show plain "oz" by computing it.
  if (baseServings === targetServings && sameSystem && a.unit !== "oz") return ok(a.text.trim());

  const low = scaleAmount(new D(a.low), baseServings, targetServings);
  if (!low.ok) return low;
  const high = a.high === null ? null : scaleAmount(new D(a.high), baseServings, targetServings);
  if (high && !high.ok) return high;
  const lowValue = low.value;
  const highValue = high && high.ok ? high.value : null;
  const prefix = a.approximate ? "about " : "";

  if (a.unit === null) {
    const word = a.unitWord ? ` ${a.unitWord}` : "";
    const nums = (v: Dec) => formatAmount(v, { fractions: true });
    return ok(
      highValue === null
        ? `${prefix}${nums(lowValue)}${word}`
        : `${prefix}${nums(lowValue)}–${nums(highValue)}${word}`,
    );
  }
  if (dimensionOf(a.unit) === "count") {
    return ok(
      highValue === null
        ? `${prefix}${formatNumberWithUnit(lowValue, a.unit)}`
        : `${prefix}${formatAmount(lowValue, { fractions: true })}–${formatNumberWithUnit(highValue, a.unit)}`,
    );
  }

  const authored = UNITS[a.unit];
  const baseOf = (v: Dec) => v.times(authored.toBase);
  // Size the unit by the lower end so a range stays in readable units.
  const target = pickUnit(baseOf(lowValue), a.unit, system);
  const to = UNITS[target];
  const inTarget = (v: Dec) => baseOf(v).div(to.toBase);
  if (highValue === null) {
    return ok(`${prefix}${formatNumberWithUnit(inTarget(lowValue), target)}`);
  }
  const lowText =
    to.system === "metric"
      ? formatMetric(inTarget(lowValue))
      : formatAmount(inTarget(lowValue), { fractions: true });
  return ok(`${prefix}${lowText}–${formatNumberWithUnit(inTarget(highValue), target)}`);
}

// ---------------------------------------------------------------------------
// Steps may reference an ingredient's amount with {i3} (1-based)
// ---------------------------------------------------------------------------

const STEP_REF = /\{i(\d+)\}/g;

export function extractStepRefs(text: string): number[] {
  return [...text.matchAll(STEP_REF)].map((m) => Number(m[1]));
}

export interface RecipeLine {
  amount: RecipeAmount;
  /** The ingredient's name as written ("garlic cloves"). */
  name: string;
}

/**
 * Replaces {iN} tokens with the scaled amount and name of ingredient N, such as
 * "1 1/2 cups flour" or "salt to taste". Unknown references stay visible.
 */
export function renderStep(
  text: string,
  lines: readonly RecipeLine[],
  baseServings: number,
  targetServings: number,
  system: MeasurementSystem,
): string {
  return text.replace(STEP_REF, (token, n: string) => {
    const line = lines[Number(n) - 1];
    if (!line) return token;
    const rendered = renderRecipeAmount(line.amount, baseServings, targetServings, system);
    if (!rendered.ok) return token;
    const amount = rendered.value;
    if (amount === "") return line.name;
    return line.amount.kind === "text" ? `${line.name} ${amount}` : `${amount} ${line.name}`;
  });
}
