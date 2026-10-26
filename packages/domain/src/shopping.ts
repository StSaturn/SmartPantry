import { D, type Dec } from "./decimal";
import { analyzeLine, type MatchLineInput, type PantryEntry } from "./matching";
import { normalizeName } from "./pantry";
import { createQuantity } from "./quantity";
import {
  formatBaseAmount,
  normalizeRecipeAmount,
  parseRecipeAmount,
  type MeasurementSystem,
  type RecipeAmountError,
} from "./recipe";
import { err, ok, type Result } from "./result";
import { computeShortfall } from "./shortfall";
import { BASE_UNIT, dimensionOf, type UnitId } from "./units";

// ---------------------------------------------------------------------------
// Shortfall preview (task 007). Pure and read-only.
// ---------------------------------------------------------------------------

export type ShortfallKind =
  /** A confirmed shortfall; pre-selected for the shopping list. */
  | "short"
  /** The pantry amount is uncertain; the full need is offered, unchecked. */
  | "approximate"
  /** A text line ("to taste") the pantry does not have; offered without an amount. */
  | "text"
  /** The pantry already covers it; never offered. */
  | "covered";

export interface BaseAmount {
  /** Decimal string in the base unit (g, ml, each). */
  value: string;
  unit: UnitId;
}

export interface ShortfallLine {
  position: number;
  name: string;
  ingredientId: string | null;
  kind: ShortfallKind;
  /** Amount to buy in base units; null for text and covered lines. */
  amount: BaseAmount | null;
  /** A noun kept after a bare count ("large"), shown after the number. */
  unitWord: string | null;
  /** Ready to show: "2 cups", "up to 2 cups", or the author's text for text lines. */
  display: string;
  /** Why the line looks the way it does. */
  note: string;
  preselected: boolean;
  /** The scaled amount the recipe needs. */
  required: string;
}

export interface ShortfallPreview {
  /** Lines the user can choose to add (everything except covered). */
  offered: ShortfallLine[];
  covered: ShortfallLine[];
  summary: string;
}

/**
 * What to buy for a recipe at a serving count. Amounts use exact decimal math
 * and the task 002 shortfall function, are never negative, and covered lines are
 * never offered. A range is bought up to its high end. Approximate, unknown, or
 * incomparable pantry amounts offer the full requirement, labeled and unchecked.
 */
export function previewShortfall(
  lines: readonly MatchLineInput[],
  pantry: readonly PantryEntry[],
  baseServings: number,
  targetServings: number,
  system: MeasurementSystem,
): ShortfallPreview {
  const offered: ShortfallLine[] = [];
  const covered: ShortfallLine[] = [];
  for (const line of lines) {
    const { match, need, totals } = analyzeLine(line, pantry, baseServings, targetServings, system);
    const common = {
      position: line.position,
      name: line.name,
      ingredientId: line.ingredientId,
      unitWord: line.amount.unitWord,
      required: match.required,
    };

    if (match.isText) {
      if (match.status === "missing") {
        offered.push({
          ...common,
          kind: "text",
          amount: null,
          display: match.required,
          note: "Not in your pantry. The recipe gives no exact amount.",
          preselected: false,
        });
      } else {
        covered.push({
          ...common,
          kind: "covered",
          amount: null,
          display: match.required,
          note: match.message,
          preselected: false,
        });
      }
      continue;
    }
    if (match.status === "available" || need === null) {
      covered.push({
        ...common,
        kind: "covered",
        amount: null,
        display: match.required,
        note: match.message,
        preselected: false,
      });
      continue;
    }

    const have = totals?.confirmed ?? new D(0);
    const shortfall = computeShortfall(
      createQuantity({ value: need.high, unit: need.unit }),
      createQuantity({ value: have, unit: need.unit }),
    );
    const buy: Dec = shortfall.amount.value ?? need.high;
    const amount: BaseAmount = { value: buy.toString(), unit: need.unit };
    const text = formatBaseAmount(buy, need.unit, system);
    const word = line.amount.unitWord ? ` ${line.amount.unitWord}` : "";
    if (match.status === "missing") {
      offered.push({
        ...common,
        kind: "short",
        amount,
        display: `${text}${word}`,
        note: match.message,
        preselected: true,
      });
    } else {
      offered.push({
        ...common,
        kind: "approximate",
        amount,
        display: `up to ${text}${word}`,
        note: `${match.message} You may not need all of this.`,
        preselected: false,
      });
    }
  }
  const short = offered.filter((l) => l.kind === "short").length;
  const other = offered.length - short;
  const parts = [`${short} to buy`];
  if (other > 0) parts.push(`${other} to check`);
  parts.push(`${covered.length} covered by your pantry`);
  return { offered, covered, summary: `${parts.join(", ")}.` };
}

// ---------------------------------------------------------------------------
// Shopping list items: quantities and merging (D21)
// ---------------------------------------------------------------------------

export interface ShoppingQuantity {
  /** Decimal string in the base unit, or null for an item with no amount. */
  value: string | null;
  unit: UnitId | null;
  /** A noun kept after a bare count ("large"). */
  unitWord: string | null;
  /** The amount is "up to" or "about", not exact. */
  approximate: boolean;
  /** What the user typed for a manual item or edit; kept as written. */
  originalText: string;
}

export interface ShoppingSource {
  recipeId: string;
  title: string;
  servings: number;
}

export interface MergeableItem {
  id: string;
  name: string;
  ingredientId: string | null;
  quantity: ShoppingQuantity;
  checked: boolean;
}

export const NO_QUANTITY: ShoppingQuantity = {
  value: null,
  unit: null,
  unitWord: null,
  approximate: false,
  originalText: "",
};

/** Reads typed amount text. Ranges and unreadable text are kept as text, never scaled or summed. */
export function quantityFromAmountText(text: string): Result<ShoppingQuantity, RecipeAmountError> {
  if (text.trim() === "") return ok({ ...NO_QUANTITY });
  const parsed = parseRecipeAmount(text);
  if (!parsed.ok) return err(parsed.error);
  const a = parsed.value;
  if (a.kind === "text" || a.kind === "range" || a.low === null) {
    return ok({ ...NO_QUANTITY, originalText: text.trim() });
  }
  const norm = normalizeRecipeAmount(a);
  return ok({
    value: norm.low,
    unit: norm.unit,
    unitWord: a.unitWord,
    approximate: a.approximate,
    originalText: text.trim(),
  });
}

export function quantityFromBase(
  amount: BaseAmount,
  options: { unitWord?: string | null; approximate?: boolean } = {},
): ShoppingQuantity {
  return {
    value: amount.value,
    unit: amount.unit,
    unitWord: options.unitWord ?? null,
    approximate: options.approximate ?? false,
    originalText: "",
  };
}

export function describeShoppingQuantity(q: ShoppingQuantity, system: MeasurementSystem): string {
  if (q.value === null || q.unit === null) return q.originalText;
  const text = formatBaseAmount(new D(q.value), q.unit, system);
  const word = q.unitWord ? ` ${q.unitWord}` : "";
  return `${q.approximate ? "about " : ""}${text}${word}`;
}

/** Adds two quantities of the same kind exactly; null when they must stay separate lines. */
export function mergeQuantities(a: ShoppingQuantity, b: ShoppingQuantity): ShoppingQuantity | null {
  const aNumeric = a.value !== null && a.unit !== null;
  const bNumeric = b.value !== null && b.unit !== null;
  if (!aNumeric && !bNumeric) return a;
  if (!aNumeric || !bNumeric) return null;
  if (a.unit !== b.unit || dimensionOf(a.unit!) !== dimensionOf(b.unit!)) return null;
  if (BASE_UNIT[dimensionOf(a.unit!)] !== a.unit) return null;
  if ((a.unitWord ?? null) !== (b.unitWord ?? null)) return null;
  return {
    value: new D(a.value!).plus(new D(b.value!)).toString(),
    unit: a.unit,
    unitWord: a.unitWord,
    approximate: a.approximate || b.approximate,
    originalText: "",
  };
}

function sameIdentity(
  item: { name: string; ingredientId: string | null },
  incoming: { name: string; ingredientId: string | null },
): boolean {
  if (item.ingredientId !== null && incoming.ingredientId !== null) {
    return item.ingredientId === incoming.ingredientId;
  }
  const a = normalizeName(item.name);
  return a !== "" && a === normalizeName(incoming.name);
}

/**
 * The unchecked item an addition should merge into, or null for a new line.
 * Checked items are never merged into, mass is never merged with volume, and an
 * item with an incompatible quantity stays separate.
 */
export function findMergeTarget<T extends MergeableItem>(
  items: readonly T[],
  incoming: { name: string; ingredientId: string | null; quantity: ShoppingQuantity },
): T | null {
  for (const item of items) {
    if (item.checked) continue;
    if (!sameIdentity(item, incoming)) continue;
    if (mergeQuantities(item.quantity, incoming.quantity) !== null) return item;
  }
  return null;
}

/** Records one contributing recipe once per recipe and serving count. */
export function addSource(
  sources: readonly ShoppingSource[],
  source: ShoppingSource,
): ShoppingSource[] {
  if (sources.some((s) => s.recipeId === source.recipeId && s.servings === source.servings)) {
    return [...sources];
  }
  return [...sources, source];
}

/**
 * The canonical add-from-recipe request: recipe, servings as sent, and the sorted unique positions.
 * Order and duplicates in the positions never make a request different.
 */
export function canonicalShoppingAddInput(
  recipeId: string,
  servings: number,
  positions: readonly number[],
): string {
  const sorted = [...new Set(positions)].sort((a, b) => a - b);
  return `${recipeId}|${servings}|${sorted.join(",")}`;
}
