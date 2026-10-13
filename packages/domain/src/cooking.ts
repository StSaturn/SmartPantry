import { convertAmount } from "./convert";
import { D, type Dec } from "./decimal";
import { analyzeLine, type MatchLineInput, type PantryEntry } from "./matching";
import { describeStoredQuantity, type StoredQuantity } from "./pantry";
import { formatBaseAmount, type MeasurementSystem } from "./recipe";
import { err, ok, type Result } from "./result";
import { isUnitId, type UnitId } from "./units";

// ---------------------------------------------------------------------------
// Post-cooking deductions (task 008). Pure: nothing here reads or writes data.
// A proposal is only a proposal; the API applies nothing without confirmation.
// ---------------------------------------------------------------------------

/** A pantry item with what allocation order needs: expiry first, then age. */
export interface DeductionItem extends PantryEntry {
  /** ISO date (YYYY-MM-DD) or null. Items with no expiry are allocated last. */
  expiryDate: string | null;
  /** ISO timestamp, used only to order items with the same expiry. */
  createdAt: string;
}

export type DeductionKind =
  /** The pantry holds enough: proposed at the scaled amount and pre-selected. */
  | "deduct"
  /** The pantry holds less than needed: proposed at the amount held, not pre-selected. */
  | "short"
  /** Pantry items exist but none can be deducted safely (approximate, unknown, name-only, incomparable). */
  | "uncertain"
  /** Nothing to deduct: a text line, or the ingredient is not in the pantry. */
  | "none";

export type BlockedReason =
  "name_match_only" | "approximate_amount" | "unknown_amount" | "cannot_compare" | "empty";

/** Stored quantities are normalized to these base units (see `toStoredQuantity`). */
export type BaseUnit = "g" | "ml" | "each";

export interface ProposedAllocation {
  pantryItemId: string;
  name: string;
  /** Decimal string in the item's own base unit (g, ml, each). */
  value: string;
  unit: BaseUnit;
  /** Ready to show in the user's measurement system. */
  display: string;
  expiryDate: string | null;
}

export interface BlockedItem {
  pantryItemId: string;
  name: string;
  reason: BlockedReason;
  /** What the pantry holds, as the user would read it ("about 2 cups", "half a bag"). */
  display: string;
}

export interface DeductionLine {
  position: number;
  name: string;
  ingredientId: string | null;
  kind: DeductionKind;
  /** The scaled amount the recipe needs, as the author would write it. */
  required: string;
  note: string;
  preselected: boolean;
  allocations: ProposedAllocation[];
  blocked: BlockedItem[];
}

export interface DeductionPreview {
  lines: DeductionLine[];
  summary: string;
}

const ZERO = new D(0);

/** The plain decimal an amount must be written as: no sign, exponent, hex, or leading zeros. */
const PLAIN_DECIMAL = /^(0|[1-9][0-9]{0,11})(\.[0-9]{1,38})?$/;

/** Whether an item holds an exact, positive, comparable number the user can deduct from. */
export function isDeductibleItem(item: Pick<DeductionItem, "archived" | "quantity">): boolean {
  const q = item.quantity;
  if (item.archived || q.value === null || q.unit === null) return false;
  if (q.confidence === "estimated") return false;
  return new D(q.value).greaterThan(ZERO);
}

/** Why a candidate item cannot be deducted, or null when it can (apart from comparability). */
function blockedReason(
  line: MatchLineInput,
  item: DeductionItem,
): Exclude<BlockedReason, "cannot_compare"> | null {
  if (line.ingredientId === null || item.ingredientId !== line.ingredientId)
    return "name_match_only";
  const q = item.quantity;
  if (q.value === null || q.unit === null)
    return q.fullness !== "unknown" ? "approximate_amount" : "unknown_amount";
  if (q.confidence === "estimated") return "approximate_amount";
  if (!new D(q.value).greaterThan(ZERO)) return "empty";
  return null;
}

/** Earliest expiry first, then oldest, then id, with no expiry last. */
function allocationOrder(a: DeductionItem, b: DeductionItem): number {
  if (a.expiryDate !== b.expiryDate) {
    if (a.expiryDate === null) return 1;
    if (b.expiryDate === null) return -1;
    return a.expiryDate < b.expiryDate ? -1 : 1;
  }
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

const compact = (v: Dec) => v.toString();

/** A proposal is cut (never rounded up) to 38 decimal places so it can never exceed what is held. */
const MAX_DECIMALS = 38;
const proposalValue = (v: Dec) => v.toDecimalPlaces(MAX_DECIMALS, D.ROUND_DOWN).toString();

/**
 * Proposes what to deduct after cooking a recipe at a serving count.
 * Exact decimal arithmetic, never negative, same dimension only. A range line
 * deducts its high end. Two lines that use the same ingredient share one running
 * balance so the preview never proposes more than an item holds.
 */
export function proposeDeductions(
  lines: readonly MatchLineInput[],
  items: readonly DeductionItem[],
  baseServings: number,
  targetServings: number,
  system: MeasurementSystem,
): DeductionPreview {
  const byId = new Map(items.map((i) => [i.id, i]));
  /** Running balance per item, in the item's own unit. */
  const remaining = new Map<string, Dec>();
  for (const item of items) {
    if (isDeductibleItem(item)) remaining.set(item.id, new D(item.quantity.value as string));
  }

  const out: DeductionLine[] = [];
  for (const line of lines) {
    const { match, need } = analyzeLine(line, items, baseServings, targetServings, system);
    const common = {
      position: line.position,
      name: line.name,
      ingredientId: line.ingredientId,
      required: match.required,
      allocations: [] as ProposedAllocation[],
      blocked: [] as BlockedItem[],
    };

    if (match.isText || need === null) {
      out.push({
        ...common,
        kind: "none",
        note: "The recipe gives no exact amount, so nothing is proposed.",
        preselected: false,
      });
      continue;
    }

    const candidates: DeductionItem[] = [];
    const usable: DeductionItem[] = [];
    for (const id of match.pantryItemIds) {
      const item = byId.get(id);
      if (item === undefined || item.archived) continue;
      candidates.push(item);
      const reason = blockedReason(line, item);
      const unit = item.quantity.unit;
      const comparable =
        reason === null && unit !== null
          ? convertAmount(ZERO, unit, need.unit, {
              ...(line.ingredientId === null ? {} : { ingredientId: line.ingredientId }),
            }).ok
          : false;
      if (reason === null && comparable) usable.push(item);
      else
        common.blocked.push({
          pantryItemId: item.id,
          name: item.name,
          reason: reason ?? "cannot_compare",
          display: describeStoredQuantity(item.quantity).primary,
        });
    }

    if (usable.length === 0) {
      out.push({
        ...common,
        kind: candidates.length > 0 ? "uncertain" : "none",
        note:
          candidates.length > 0
            ? "Your pantry has this ingredient, but not as an exact amount that can be deducted. Update the pantry item to change it."
            : "Not in your pantry, so nothing is proposed.",
        preselected: false,
      });
      continue;
    }

    usable.sort(allocationOrder);
    let needLeft = need.high; // in need.unit
    let allocatedTotal = ZERO;
    for (const item of usable) {
      if (needLeft.lessThanOrEqualTo(ZERO)) break;
      const unit = item.quantity.unit as UnitId;
      const options = line.ingredientId === null ? {} : { ingredientId: line.ingredientId };
      const left = remaining.get(item.id) ?? ZERO;
      const leftInNeed = convertAmount(left, unit, need.unit, options);
      if (!leftInNeed.ok || leftInNeed.value.lessThanOrEqualTo(ZERO)) continue;
      const takeInNeed = D.min(needLeft, leftInNeed.value);
      const takeInItem = convertAmount(takeInNeed, need.unit, unit, options);
      if (!takeInItem.ok) continue;
      const proposed = takeInItem.value.toDecimalPlaces(MAX_DECIMALS, D.ROUND_DOWN);
      remaining.set(item.id, left.minus(proposed));
      needLeft = needLeft.minus(takeInNeed);
      allocatedTotal = allocatedTotal.plus(takeInNeed);
      common.allocations.push({
        pantryItemId: item.id,
        name: item.name,
        value: proposalValue(takeInItem.value),
        unit: unit as BaseUnit,
        display: formatBaseAmount(takeInItem.value, unit, system),
        expiryDate: item.expiryDate,
      });
    }

    const enough = needLeft.lessThanOrEqualTo(ZERO);
    if (enough) {
      out.push({
        ...common,
        kind: "deduct",
        note: `Uses ${common.allocations.map((a) => `${a.display} of ${a.name}`).join(" and ")}.`,
        preselected: true,
      });
    } else if (common.allocations.length === 0) {
      out.push({
        ...common,
        kind: "short",
        note: "Nothing is left to deduct after the earlier ingredients in this recipe.",
        preselected: false,
      });
    } else {
      const have = formatBaseAmount(allocatedTotal, need.unit, system);
      out.push({
        ...common,
        kind: "short",
        note: `The recipe needs ${match.required}, but your pantry holds only ${have}. This is proposed at the amount held and is not selected.`,
        preselected: false,
      });
    }
  }

  const count = (k: DeductionKind) => out.filter((l) => l.kind === k).length;
  const parts = [`${count("deduct")} to deduct`];
  if (count("short") > 0) parts.push(`${count("short")} with less in the pantry than needed`);
  if (count("uncertain") > 0) parts.push(`${count("uncertain")} that cannot be deducted`);
  return { lines: out, summary: `${parts.join(", ")}.` };
}

// ---------------------------------------------------------------------------
// Confirming: merge, validate, and apply (T008-A13)
// ---------------------------------------------------------------------------

export interface Allocation {
  position: number;
  pantryItemId: string;
  /** Decimal string in the item's base unit. */
  value: string;
  unit: UnitId;
}

export interface ItemTotal {
  pantryItemId: string;
  /** Plain decimal, no exponent, no trailing zeros. */
  value: string;
  unit: UnitId;
}

export type MergeError = "unit_mismatch" | "invalid_amount";

/**
 * Sums every allocation per pantry item before any validation, so several
 * individually valid lines cannot overdraw one item. Sorted by item id.
 */
export function mergeAllocations(
  allocations: readonly Pick<Allocation, "pantryItemId" | "value" | "unit">[],
): Result<ItemTotal[], MergeError> {
  const sums = new Map<string, { total: Dec; unit: UnitId }>();
  for (const a of allocations) {
    if (!PLAIN_DECIMAL.test(a.value)) return err("invalid_amount");
    const value = new D(a.value);
    const seen = sums.get(a.pantryItemId);
    if (seen === undefined) sums.set(a.pantryItemId, { total: value, unit: a.unit });
    else if (seen.unit !== a.unit) return err("unit_mismatch");
    else seen.total = seen.total.plus(value);
  }
  return ok(
    [...sums.entries()]
      .sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))
      .map(([pantryItemId, { total, unit }]) => ({
        pantryItemId,
        value: compact(total),
        unit,
      })),
  );
}

/** The canonical request: version, servings, and the final per-item totals sorted by item id. */
export function canonicalCookInput(
  recipeVersionId: string,
  servings: number,
  totals: readonly ItemTotal[],
): string {
  const parts = [...totals]
    .sort((a, b) =>
      a.pantryItemId < b.pantryItemId ? -1 : a.pantryItemId > b.pantryItemId ? 1 : 0,
    )
    .map((t) => `${t.pantryItemId}:${compact(new D(t.value))}:${t.unit}`);
  return `${recipeVersionId}|${servings}|${parts.join(",")}`;
}

/** A pantry row as read under the lock. */
export interface LockedItem {
  id: string;
  ingredientId: string | null;
  archived: boolean;
  quantity: StoredQuantity;
}

export type CookError =
  | "not_found"
  | "archived"
  | "not_deductible"
  | "unit_mismatch"
  | "not_positive"
  | "too_precise"
  | "exceeds_quantity";

export interface CookFailure {
  error: CookError;
  pantryItemId: string;
}

export interface CookStep {
  pantryItemId: string;
  before: StoredQuantity;
  after: StoredQuantity;
}

/**
 * Validates the merged totals against the locked rows, in item id order, and
 * returns the new quantities. For each item the checks run in a fixed order:
 * found, not archived, a deductible candidate for every line that named it,
 * unit matches the item, amount above zero, amount not above what it holds.
 */
export function validateCook(
  totals: readonly ItemTotal[],
  locked: ReadonlyMap<string, LockedItem>,
  pairs: readonly { position: number; pantryItemId: string }[],
  lineIngredient: ReadonlyMap<number, string | null>,
): Result<CookStep[], CookFailure> {
  const steps: CookStep[] = [];
  for (const total of [...totals].sort((a, b) =>
    a.pantryItemId < b.pantryItemId ? -1 : a.pantryItemId > b.pantryItemId ? 1 : 0,
  )) {
    const fail = (error: CookError) => err({ error, pantryItemId: total.pantryItemId });
    const item = locked.get(total.pantryItemId);
    if (item === undefined) return fail("not_found");
    if (item.archived) return fail("archived");
    if (!isDeductibleItem(item)) return fail("not_deductible");
    for (const pair of pairs) {
      if (pair.pantryItemId !== item.id) continue;
      const ingredient = lineIngredient.get(pair.position);
      if (ingredient === undefined || ingredient === null || ingredient !== item.ingredientId)
        return fail("not_deductible");
    }
    const q = item.quantity;
    if (!isUnitId(total.unit) || total.unit !== q.unit) return fail("unit_mismatch");
    const amount = new D(total.value);
    if (!amount.greaterThan(ZERO)) return fail("not_positive");
    const have = new D(q.value as string);
    if (amount.greaterThan(have)) return fail("exceeds_quantity");
    // At 40 significant digits an amount far smaller than the quantity can vanish when subtracted.
    // Refuse it rather than record a deduction that changed nothing.
    const after = deductQuantity(q, amount);
    if (!new D(after.value as string).lessThan(have)) return fail("too_precise");
    steps.push({ pantryItemId: item.id, before: q, after });
  }
  return ok(steps);
}

/** Reduces a stored quantity by an amount in its own unit. The caller has checked it fits. */
export function deductQuantity(stored: StoredQuantity, amount: Dec): StoredQuantity {
  const next = new D(stored.value as string).minus(amount);
  const value = next.isNegative() ? ZERO : next;
  const updated: StoredQuantity = { ...stored, value: value.toString(), issues: [] };
  updated.originalText = describeStoredQuantity({ ...updated, originalText: "" }).primary;
  return updated;
}
