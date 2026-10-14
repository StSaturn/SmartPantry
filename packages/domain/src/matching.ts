import { convertAmount } from "./convert";
import { D, type Dec } from "./decimal";
import { normalizeName, type StoredQuantity } from "./pantry";
import { isKnownEmpty } from "./reconcile";
import {
  formatBaseAmount,
  renderRecipeAmount,
  type MeasurementSystem,
  type RecipeAmount,
} from "./recipe";
import { scaleAmount } from "./scale";
import { BASE_UNIT, UNITS, dimensionOf, type UnitId } from "./units";

// ---------------------------------------------------------------------------
// Pantry matching (task 006). Pure and read-only: it never changes pantry data.
// ---------------------------------------------------------------------------

export type LineStatus = "available" | "missing" | "uncertain";

export type LineReason =
  | "enough"
  | "insufficient"
  | "not_in_pantry"
  | "text_in_pantry"
  | "range_low_only"
  | "approximate_amount"
  | "unknown_amount"
  | "cannot_compare"
  | "name_match_only";

export interface PantryEntry {
  id: string;
  name: string;
  ingredientId: string | null;
  quantity: StoredQuantity;
  archived: boolean;
}

export interface MatchLineInput {
  position: number;
  name: string;
  ingredientId: string | null;
  amount: RecipeAmount;
}

export interface LineMatch {
  position: number;
  name: string;
  status: LineStatus;
  reason: LineReason;
  /** A sentence the user can read, including both amounts when they are known. */
  message: string;
  /** The scaled amount the recipe needs, as the author would write it. */
  required: string;
  /** How the match was found; a name match is never better than `uncertain`. */
  matchedBy: "ingredient" | "name" | "none";
  /** Text amounts ("to taste") are weighted half in the score. */
  isText: boolean;
  pantryItemIds: string[];
}

export interface MatchCounts {
  available: number;
  uncertain: number;
  missing: number;
  total: number;
}

export interface RecipeMatch {
  lines: LineMatch[];
  counts: MatchCounts;
  /** 0..1, shown with the counts and never hidden. */
  score: number;
  /** "6 of 8 ingredients available, 1 uncertain, 1 missing." */
  summary: string;
}

interface Candidate {
  item: PantryEntry;
  by: "ingredient" | "name";
}

/** D16: linked ids match by id; any pair with an unlinked side matches only by equal normalized name. */
function findCandidates(line: MatchLineInput, pantry: readonly PantryEntry[]): Candidate[] {
  const lineName = normalizeName(line.name);
  const out: Candidate[] = [];
  for (const item of pantry) {
    if (item.archived) continue;
    if (line.ingredientId !== null && item.ingredientId !== null) {
      if (line.ingredientId === item.ingredientId) out.push({ item, by: "ingredient" });
    } else if (lineName !== "" && normalizeName(item.name) === lineName) {
      out.push({ item, by: "name" });
    }
  }
  return out;
}

function requiredBase(
  amount: RecipeAmount,
  base: number,
  target: number,
): { unit: UnitId; low: Dec; high: Dec } | null {
  if (amount.low === null) return null;
  const low = scaleAmount(new D(amount.low), base, target);
  const high = amount.high === null ? low : scaleAmount(new D(amount.high), base, target);
  if (!low.ok || !high.ok) return null;
  const unit = amount.unit ?? "each";
  const baseUnit = BASE_UNIT[dimensionOf(unit)];
  const factor = new D(UNITS[unit].toBase).div(UNITS[baseUnit].toBase);
  return { unit: baseUnit, low: low.value.times(factor), high: high.value.times(factor) };
}

/**
 * Classifies one recipe line against the pantry at a serving count.
 * Amounts are compared in decimal arithmetic after the task 002 conversion; a
 * comparison that cannot be made safely is `uncertain`, never guessed.
 */
export function matchLine(
  line: MatchLineInput,
  pantry: readonly PantryEntry[],
  baseServings: number,
  targetServings: number,
  system: MeasurementSystem,
): LineMatch {
  const rendered = renderRecipeAmount(line.amount, baseServings, targetServings, system);
  const required = rendered.ok ? rendered.value : line.amount.text;
  const isText = line.amount.kind === "text" || line.amount.low === null;
  const candidates = findCandidates(line, pantry);
  const base = {
    position: line.position,
    name: line.name,
    required,
    isText,
    pantryItemIds: candidates.map((c) => c.item.id),
  };
  const nameOnly = candidates.length > 0 && candidates.every((c) => c.by === "name");
  const matchedBy: LineMatch["matchedBy"] =
    candidates.length === 0 ? "none" : nameOnly ? "name" : "ingredient";

  if (candidates.length === 0) {
    return {
      ...base,
      status: "missing",
      reason: "not_in_pantry",
      matchedBy,
      message: required === "" ? "Not in your pantry." : `Not in your pantry. Needs ${required}.`,
    };
  }

  const nameNote = " Matched by name only, so it is not confirmed to be the same ingredient.";
  if (isText) {
    return nameOnly
      ? {
          ...base,
          status: "uncertain",
          reason: "name_match_only",
          matchedBy,
          message: `Something with this name is in your pantry.${nameNote}`,
        }
      : {
          ...base,
          status: "available",
          reason: "text_in_pantry",
          matchedBy,
          message: "In your pantry. The recipe gives no exact amount.",
        };
  }

  const need = requiredBase(line.amount, baseServings, targetServings);
  if (need === null) {
    return {
      ...base,
      status: "uncertain",
      reason: "cannot_compare",
      matchedBy,
      message: "The recipe amount could not be compared.",
    };
  }

  const { confirmed, estimated, unknownItems, crossItems } = sumPantry(line, candidates, need.unit);

  const haveText = (v: Dec) => formatBaseAmount(v, need.unit, system);
  const needHigh = need.high;
  const needLow = need.low;
  const rangeNote = line.amount.kind === "range";
  const withNameNote = (m: string) => (nameOnly ? `${m}${nameNote}` : m);
  const cap = (
    status: LineStatus,
    reason: LineReason,
  ): { status: LineStatus; reason: LineReason } =>
    nameOnly && status !== "missing"
      ? { status: "uncertain", reason: "name_match_only" }
      : { status, reason };

  if (confirmed.greaterThanOrEqualTo(needHigh)) {
    const r = cap("available", "enough");
    return {
      ...base,
      ...r,
      matchedBy,
      message: withNameNote(`Enough: needs ${required}, you have ${haveText(confirmed)}.`),
    };
  }
  if (confirmed.plus(estimated).greaterThanOrEqualTo(needHigh)) {
    return {
      ...base,
      status: "uncertain",
      reason: "approximate_amount",
      matchedBy,
      message: withNameNote(
        `Probably enough: needs ${required}, but part of your pantry amount is approximate (about ${haveText(confirmed.plus(estimated))}).`,
      ),
    };
  }
  if (unknownItems > 0 || crossItems > 0) {
    const reason: LineReason = unknownItems > 0 ? "unknown_amount" : "cannot_compare";
    const why =
      unknownItems > 0
        ? "Your pantry has this, but without an exact amount."
        : "Your pantry amount is in a different kind of unit, such as weight versus volume, and cannot be compared without a reviewed density.";
    return {
      ...base,
      status: "uncertain",
      reason,
      matchedBy,
      message: withNameNote(`Needs ${required}. ${why}`),
    };
  }
  const have = confirmed.plus(estimated);
  if (rangeNote && have.greaterThanOrEqualTo(needLow)) {
    return {
      ...base,
      status: "uncertain",
      reason: "range_low_only",
      matchedBy,
      message: withNameNote(
        `Needs ${required}. You have ${haveText(have)}, enough for the low end only.`,
      ),
    };
  }
  if (estimated.greaterThan(0)) {
    return {
      ...base,
      status: "uncertain",
      reason: "approximate_amount",
      matchedBy,
      message: withNameNote(
        `Needs ${required}. Your pantry amount is approximate (about ${haveText(have)}).`,
      ),
    };
  }
  if (nameOnly) {
    return {
      ...base,
      status: "uncertain",
      reason: "name_match_only",
      matchedBy,
      message: withNameNote(
        `Needs ${required}; you have about ${have.isZero() ? "none" : haveText(have)}.`,
      ),
    };
  }
  return {
    ...base,
    status: "missing",
    reason: "insufficient",
    matchedBy,
    message: `Needs ${required}, but you have ${have.isZero() ? "none" : haveText(have)}.`,
  };
}

export interface PantryTotals {
  /** Exact (confirmed or counted) amounts in the requirement's base unit. */
  confirmed: Dec;
  /** Amounts the user marked approximate, in the same unit. */
  estimated: Dec;
  /** Candidate items with no usable number or unit. */
  unknownItems: number;
  /** Candidate items in a unit that cannot be compared (mass versus volume without a density). */
  crossItems: number;
}

/** Totals the candidate pantry items against a requirement's base unit using exact conversion. */
function sumPantry(
  line: MatchLineInput,
  candidates: readonly Candidate[],
  needUnit: UnitId,
): PantryTotals {
  let confirmed = new D(0);
  let estimated = new D(0);
  let unknownItems = 0;
  let crossItems = 0;
  for (const { item } of candidates) {
    const q = item.quantity;
    if (q.value === null || q.unit === null) {
      // Marked empty by the user: zero, not "maybe some".
      if (isKnownEmpty(q)) continue;
      unknownItems += 1;
      continue;
    }
    const converted = convertAmount(new D(q.value), q.unit, needUnit, {
      ...(line.ingredientId === null ? {} : { ingredientId: line.ingredientId }),
    });
    if (!converted.ok) {
      crossItems += 1;
      continue;
    }
    if (q.confidence === "estimated") estimated = estimated.plus(converted.value);
    else confirmed = confirmed.plus(converted.value);
  }
  return { confirmed, estimated, unknownItems, crossItems };
}

export interface LineAnalysis {
  match: LineMatch;
  /** Scaled requirement in base units; null for text lines. */
  need: { unit: UnitId; low: Dec; high: Dec } | null;
  totals: PantryTotals | null;
}

/** The match plus the exact numbers behind it, for the shortfall calculation. */
export function analyzeLine(
  line: MatchLineInput,
  pantry: readonly PantryEntry[],
  baseServings: number,
  targetServings: number,
  system: MeasurementSystem,
): LineAnalysis {
  const match = matchLine(line, pantry, baseServings, targetServings, system);
  const need =
    line.amount.kind === "text" ? null : requiredBase(line.amount, baseServings, targetServings);
  if (need === null || match.pantryItemIds.length === 0) return { match, need, totals: null };
  const candidates = findCandidates(line, pantry);
  return { match, need, totals: sumPantry(line, candidates, need.unit) };
}

const VALUE: Readonly<Record<LineStatus, number>> = { available: 1, uncertain: 0.5, missing: 0 };

/** D17: available 1, uncertain 0.5, missing 0; text lines weigh half. */
export function scoreMatches(lines: readonly LineMatch[]): number {
  let weighted = 0;
  let weights = 0;
  for (const l of lines) {
    const w = l.isText ? 0.5 : 1;
    weighted += w * VALUE[l.status];
    weights += w;
  }
  return weights === 0 ? 0 : weighted / weights;
}

export function countMatches(lines: readonly LineMatch[]): MatchCounts {
  const c = { available: 0, uncertain: 0, missing: 0, total: lines.length };
  for (const l of lines) c[l.status] += 1;
  return c;
}

export function summarizeMatch(counts: MatchCounts): string {
  const parts = [`${counts.available} of ${counts.total} ingredients available`];
  if (counts.uncertain > 0) parts.push(`${counts.uncertain} uncertain`);
  if (counts.missing > 0) parts.push(`${counts.missing} missing`);
  return `${parts.join(", ")}.`;
}

export function matchRecipe(
  lines: readonly MatchLineInput[],
  pantry: readonly PantryEntry[],
  baseServings: number,
  targetServings: number,
  system: MeasurementSystem,
): RecipeMatch {
  const matched = lines.map((l) => matchLine(l, pantry, baseServings, targetServings, system));
  const counts = countMatches(matched);
  return { lines: matched, counts, score: scoreMatches(matched), summary: summarizeMatch(counts) };
}

// ---------------------------------------------------------------------------
// Exclusions (hard) and dislikes (soft): ingredient-name matching only
// ---------------------------------------------------------------------------

export interface NamedIngredientText {
  /** The recipe line's own name. */
  name: string;
  /** The linked canonical ingredient's name and aliases, when linked. */
  canonicalNames?: readonly string[];
}

export interface LabelHit {
  label: string;
  ingredient: string;
}

/**
 * Finds labels (an allergy, an exclusion, a dislike) that appear as whole words
 * in an ingredient's name or its canonical names and aliases. This looks at
 * names only: it cannot see ingredients inside other ingredients and is not a
 * safety guarantee. "nut" does not match "peanut"; "peanuts" matches "peanut butter".
 */
export function findLabelHits(
  labels: readonly string[],
  ingredients: readonly NamedIngredientText[],
): LabelHit[] {
  const hits: LabelHit[] = [];
  for (const label of labels) {
    const tokens = normalizeName(label).split(" ").filter(Boolean);
    if (tokens.length === 0) continue;
    for (const ing of ingredients) {
      const texts = [ing.name, ...(ing.canonicalNames ?? [])];
      const matched = texts.some((t) => {
        const words = new Set(normalizeName(t).split(" "));
        return tokens.every((tok) => words.has(tok));
      });
      if (matched) hits.push({ label, ingredient: ing.name });
    }
  }
  return hits;
}

/** D17 assumption: each disliked ingredient line lowers the score by 0.1, never below zero. */
export function applyDislikePenalty(score: number, dislikedLines: number): number {
  return Math.max(0, score - 0.1 * dislikedLines);
}

// ---------------------------------------------------------------------------
// Time filter
// ---------------------------------------------------------------------------

export interface TimeInfo {
  totalMinutes: number | null;
  timeGiven: boolean;
}

export function totalTime(prep: number | null, cook: number | null): TimeInfo {
  if (prep === null && cook === null) return { totalMinutes: null, timeGiven: false };
  return { totalMinutes: (prep ?? 0) + (cook ?? 0), timeGiven: true };
}

/** Recipes without time data are kept (and labeled), never silently dropped. */
export function withinTimeLimit(time: TimeInfo, maxMinutes: number | null): boolean {
  if (maxMinutes === null || !time.timeGiven) return true;
  return (time.totalMinutes ?? 0) <= maxMinutes;
}

/** Best first: score, then shorter time (unknown last), then title. */
export function compareSuggestions(
  a: { score: number; totalMinutes: number | null; title: string },
  b: { score: number; totalMinutes: number | null; title: string },
): number {
  if (b.score !== a.score) return b.score - a.score;
  const at = a.totalMinutes ?? Number.POSITIVE_INFINITY;
  const bt = b.totalMinutes ?? Number.POSITIVE_INFINITY;
  if (at !== bt) return at < bt ? -1 : 1;
  return a.title.localeCompare(b.title);
}
