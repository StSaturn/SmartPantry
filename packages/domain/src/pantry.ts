import { D } from "./decimal";
import { convertAmount } from "./convert";
import { formatAmount } from "./format";
import {
  createQuantity,
  FULLNESS_BANDS,
  type Confidence,
  type FullnessBand,
  type Quantity,
  type QuantityIssue,
} from "./quantity";
import { err, ok, type Result } from "./result";
import { BASE_UNIT, UNITS, dimensionOf, isUnitId, type UnitId } from "./units";

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export const PANTRY_CATEGORIES = [
  "produce",
  "dairy_eggs",
  "meat_seafood",
  "bakery",
  "grains_pasta",
  "baking",
  "canned_jarred",
  "condiments_sauces",
  "spices",
  "oils_vinegars",
  "snacks",
  "beverages",
  "frozen",
  "other",
] as const;
export type PantryCategory = (typeof PANTRY_CATEGORIES)[number];

export const CATEGORY_LABELS: Readonly<Record<PantryCategory, string>> = {
  produce: "Produce",
  dairy_eggs: "Dairy and eggs",
  meat_seafood: "Meat and seafood",
  bakery: "Bakery",
  grains_pasta: "Grains and pasta",
  baking: "Baking",
  canned_jarred: "Canned and jarred",
  condiments_sauces: "Condiments and sauces",
  spices: "Spices",
  oils_vinegars: "Oils and vinegars",
  snacks: "Snacks",
  beverages: "Beverages",
  frozen: "Frozen",
  other: "Other",
};

// ---------------------------------------------------------------------------
// Stored quantity: normalized to a base unit, original text and confidence kept
// ---------------------------------------------------------------------------

/**
 * Persistence shape of a quantity. `value`/`unit` are normalized to the base
 * unit of the dimension (g, ml, each). `displayUnit` remembers the unit the
 * user used so it can be shown and stepped in familiar terms. The value is a
 * decimal string and is never turned into a binary float.
 */
export interface StoredQuantity {
  value: string | null;
  unit: UnitId | null;
  displayUnit: UnitId | null;
  fullness: FullnessBand;
  originalText: string;
  confidence: Confidence;
  issues: QuantityIssue[];
}

export function toStoredQuantity(q: Quantity): StoredQuantity {
  if (q.value !== null && q.unit !== null) {
    const base = BASE_UNIT[dimensionOf(q.unit)];
    const value = q.value.times(UNITS[q.unit].toBase).div(UNITS[base].toBase);
    return {
      value: value.toString(),
      unit: base,
      displayUnit: q.unit,
      fullness: q.fullness,
      originalText: q.originalText,
      confidence: q.confidence,
      issues: [...q.issues],
    };
  }
  return {
    value: q.value === null ? null : q.value.toString(),
    unit: q.unit,
    displayUnit: q.unit,
    fullness: q.fullness,
    originalText: q.originalText,
    confidence: q.confidence,
    issues: [...q.issues],
  };
}

/** Applies an explicit fullness choice to a quantity that has no number. Never invents an amount. */
export function withFullness(q: Quantity, band: FullnessBand | undefined): Quantity {
  if (band === undefined || band === "unknown" || q.value !== null) return q;
  return createQuantity({
    unit: q.unit,
    fullness: band,
    originalText: q.originalText,
    confidence: "estimated",
    issues: q.issues.includes("fullness_only") ? q.issues : [...q.issues, "fullness_only"],
  });
}

export const FULLNESS_LABELS: Readonly<Record<FullnessBand, string>> = {
  unopened: "Unopened",
  mostly_full: "About three-quarters full",
  half: "About half full",
  low: "Running low",
  empty: "Empty",
  unknown: "Amount unknown",
};

export interface QuantityDescription {
  /** What to show as the main amount. */
  primary: string;
  /** True when the amount is not an exact, confirmed number. */
  approximate: boolean;
  /** The normalized amount (g, ml, each) when it differs from what is shown. */
  normalized: string | null;
}

export function describeStoredQuantity(s: StoredQuantity): QuantityDescription {
  if (s.value !== null && s.unit !== null) {
    const shownUnit = s.displayUnit ?? s.unit;
    const value = new D(s.value);
    const inShown = convertAmount(value, s.unit, shownUnit);
    const shown = inShown.ok ? inShown.value : value;
    const unit = UNITS[shownUnit];
    const label = shown.lessThanOrEqualTo(1) ? unit.label.one : unit.label.other;
    const approximate = s.confidence !== "confirmed" || s.issues.length > 0;
    const amount = formatAmount(shown, { fractions: unit.system !== "metric" });
    const primary = `${approximate ? "about " : ""}${amount}${label === "" ? "" : ` ${label}`}`;
    const base = UNITS[s.unit];
    const normalized =
      shownUnit === s.unit
        ? null
        : `${formatAmount(value, { fractions: false })} ${value.lessThanOrEqualTo(1) ? base.label.one : base.label.other}`.trim();
    return { primary, approximate, normalized };
  }
  if (s.fullness !== "unknown") {
    // The user said it is empty: that is a known zero, not an approximation.
    const knownEmpty = s.fullness === "empty" && s.confidence === "confirmed";
    return { primary: FULLNESS_LABELS[s.fullness], approximate: !knownEmpty, normalized: null };
  }
  const text = s.originalText.trim();
  return { primary: text !== "" ? text : "Amount unknown", approximate: true, normalized: null };
}

// ---------------------------------------------------------------------------
// Quick adjust (+/-)
// ---------------------------------------------------------------------------

const FULLNESS_ORDER: readonly FullnessBand[] = ["empty", "low", "half", "mostly_full", "unopened"];

export type AdjustError = "not_adjustable";

/**
 * Steps an amount by one display unit (2 lb -> 3 lb), or moves an approximate
 * item one fullness band. Never goes below zero or past the ends of the scale.
 * Unknown amounts cannot be adjusted: nothing is guessed.
 */
export function adjustStoredQuantity(
  s: StoredQuantity,
  direction: 1 | -1,
): Result<StoredQuantity, AdjustError> {
  if (s.value !== null && s.unit !== null) {
    const shownUnit = s.displayUnit ?? s.unit;
    const step = new D(UNITS[shownUnit].toBase).div(UNITS[s.unit].toBase);
    let next = new D(s.value).plus(step.times(direction));
    if (next.isNegative()) next = new D(0);
    // Stepping the number ends any fullness derivation, so a later size change cannot overwrite it.
    const updated: StoredQuantity = {
      ...s,
      value: next.toString(),
      issues: [],
      fullness: "unknown",
    };
    updated.originalText = describeStoredQuantity({ ...updated, originalText: "" }).primary;
    return ok(updated);
  }
  const index = FULLNESS_ORDER.indexOf(s.fullness);
  if (index === -1) return err("not_adjustable");
  const band = FULLNESS_ORDER[
    Math.min(FULLNESS_ORDER.length - 1, Math.max(0, index + direction))
  ] as FullnessBand;
  return ok({
    ...s,
    fullness: band,
    confidence: "estimated",
    issues: ["fullness_only"],
    originalText: FULLNESS_LABELS[band],
  });
}

export function isStoredQuantityValid(s: StoredQuantity): boolean {
  if (s.value !== null) {
    try {
      const v = new D(s.value);
      if (!v.isFinite() || v.isNegative()) return false;
    } catch {
      return false;
    }
  }
  if (s.unit !== null && !isUnitId(s.unit)) return false;
  if (s.displayUnit !== null && !isUnitId(s.displayUnit)) return false;
  return FULLNESS_BANDS.includes(s.fullness);
}

// ---------------------------------------------------------------------------
// Inventory events and the pantry-item projection
// ---------------------------------------------------------------------------

/** How big one package is, in the base unit, plus what the user typed (Task 009). */
export interface PackageSize {
  /** Exact decimal string in the base unit (g, ml, each). */
  value: string;
  unit: UnitId;
  /** The unit the user typed, so it is shown back in familiar terms. */
  displayUnit: UnitId;
  originalText: string;
}

export interface PantryItemState {
  name: string;
  category: PantryCategory;
  locationId: string;
  ingredientId: string | null;
  quantity: StoredQuantity;
  expiryDate: string | null;
  notes: string | null;
  archived: boolean;
  /**
   * Optional so code that builds states without it (cooking) is unchanged. `undefined` and
   * `null` both mean "no package size" and are normalised to `null` wherever states are compared.
   */
  packageSize?: PackageSize | null;
}

export type InventoryEventType = "add" | "adjust" | "consume" | "archive" | "restore" | "correct";

/** A change expressed as the fields it touched, before and after. */
export interface InventoryChange {
  type: InventoryEventType;
  before: Partial<PantryItemState>;
  after: Partial<PantryItemState>;
}

export type EventError = "invalid_event" | "missing_base_state";

/** What an `add` event must carry. Old events never carried `packageSize`, so it is not required. */
const REQUIRED_ADD_KEYS: ReadonlyArray<keyof PantryItemState> = [
  "name",
  "category",
  "locationId",
  "ingredientId",
  "quantity",
  "expiryDate",
  "notes",
  "archived",
];

/** What a diff compares. */
const DIFF_KEYS: ReadonlyArray<keyof PantryItemState> = [...REQUIRED_ADD_KEYS, "packageSize"];

/** Folds one event into the state. `add` must carry the whole item. */
export function applyInventoryEvent(
  state: PantryItemState | null,
  change: InventoryChange,
): Result<PantryItemState, EventError> {
  if (change.type === "add") {
    const after = change.after;
    if (state !== null || REQUIRED_ADD_KEYS.some((k) => after[k] === undefined))
      return err("invalid_event");
    return ok(after as PantryItemState);
  }
  if (state === null) return err("missing_base_state");
  return ok({ ...state, ...change.after });
}

/** The current state is the projection of its events, oldest first. */
export function replayInventoryEvents(
  changes: readonly InventoryChange[],
): Result<PantryItemState, EventError> {
  let state: PantryItemState | null = null;
  for (const change of changes) {
    const next = applyInventoryEvent(state, change);
    if (!next.ok) return next;
    state = next.value;
  }
  return state === null ? err("missing_base_state") : ok(state);
}

/** Only the fields that actually differ, so the trail shows what changed. */
export function diffItemState(
  prev: PantryItemState,
  next: PantryItemState,
): { before: Partial<PantryItemState>; after: Partial<PantryItemState> } {
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  for (const key of DIFF_KEYS) {
    // undefined and null both mean "no package size"; events always record null, never undefined.
    const a = key === "packageSize" ? (prev.packageSize ?? null) : prev[key];
    const b = key === "packageSize" ? (next.packageSize ?? null) : next[key];
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      before[key] = a;
      after[key] = b;
    }
  }
  return { before: before as Partial<PantryItemState>, after: after as Partial<PantryItemState> };
}

/** The change that undoes `change`. Undoing an add archives the item. */
export function invertChange(change: InventoryChange): InventoryChange {
  switch (change.type) {
    case "add":
      return { type: "archive", before: { archived: false }, after: { archived: true } };
    case "archive":
      return { type: "restore", before: change.after, after: change.before };
    case "restore":
      return { type: "archive", before: change.after, after: change.before };
    default:
      return { type: "correct", before: change.after, after: change.before };
  }
}

/** Classifies an edit: a quantity-only change is an adjustment, anything else a correction. */
export function classifyEdit(after: Partial<PantryItemState>): "adjust" | "correct" {
  const keys = Object.keys(after);
  return keys.length === 1 && keys[0] === "quantity" ? "adjust" : "correct";
}

// ---------------------------------------------------------------------------
// Ingredient matching (aliases) and duplicate hints
// ---------------------------------------------------------------------------

export interface IngredientRef {
  id: string;
  name: string;
  category: PantryCategory;
  aliases: readonly string[];
}

function singularize(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && /(ches|shes|sses|xes|zes|oes)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

/** Lowercased, accent- and punctuation-free, with each word singularized. */
export function normalizeName(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter((w) => w !== "")
    .map(singularize)
    .join(" ");
}

export interface IngredientMatch {
  /** Set only when the typed name equals an ingredient name or alias. */
  exact: IngredientRef | null;
  /** Up to `limit` plausible ingredients, best first. Never includes free guesses. */
  suggestions: IngredientRef[];
}

export function matchIngredient(
  input: string,
  ingredients: readonly IngredientRef[],
  limit = 5,
): IngredientMatch {
  const query = normalizeName(input);
  if (query === "") return { exact: null, suggestions: [] };
  const tokens = query.split(" ");
  const scored: Array<{ ref: IngredientRef; score: number }> = [];
  let exact: IngredientRef | null = null;
  for (const ref of ingredients) {
    const names = [ref.name, ...ref.aliases].map(normalizeName);
    if (names.includes(query)) {
      exact ??= ref;
      scored.push({ ref, score: 0 });
      continue;
    }
    let best = Infinity;
    for (const n of names) {
      if (n.startsWith(query)) best = Math.min(best, 1);
      else if (tokens.every((t) => n.split(" ").some((w) => w.startsWith(t))))
        best = Math.min(best, 2);
    }
    if (best !== Infinity) scored.push({ ref, score: best });
  }
  scored.sort((a, b) => a.score - b.score || a.ref.name.localeCompare(b.ref.name));
  return { exact, suggestions: scored.slice(0, limit).map((s) => s.ref) };
}

export interface DuplicateCandidate {
  name: string;
  ingredientId: string | null;
}
export interface DuplicateCheckItem extends DuplicateCandidate {
  id: string;
  archived: boolean;
}

/** Active items that look like the candidate: same linked ingredient or same normalized name. */
export function findDuplicates<T extends DuplicateCheckItem>(
  items: readonly T[],
  candidate: DuplicateCandidate,
  ignoreId?: string,
): T[] {
  const name = normalizeName(candidate.name);
  if (name === "") return [];
  return items.filter(
    (item) =>
      !item.archived &&
      item.id !== ignoreId &&
      ((candidate.ingredientId !== null && item.ingredientId === candidate.ingredientId) ||
        normalizeName(item.name) === name),
  );
}
