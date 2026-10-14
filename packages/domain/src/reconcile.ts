import { quantityFromFullness } from "./fullness";
import { parseQuantity, resolveAmbiguousOunce, type OunceKind } from "./parse";
import {
  FULLNESS_LABELS,
  toStoredQuantity,
  withFullness,
  type PackageSize,
  type PantryItemState,
  type StoredQuantity,
} from "./pantry";
import { createQuantity, type FullnessBand, type Quantity } from "./quantity";
import { err, ok, type Result } from "./result";
import { BASE_UNIT, UNITS, dimensionOf } from "./units";

export type { PackageSize };

// ---------------------------------------------------------------------------
// Task 009: package size, fullness-derived estimates, and reconciliation.
// Pure and exact: decimals are strings, nothing is guessed, mass and volume are
// never converted (D7).
// ---------------------------------------------------------------------------

/** Package sizes are refused beyond this many significant digits, so estimates stay exact. */
const MAX_SIGNIFICANT_DIGITS = 30;

export type PackageSizeError =
  | "PACKAGE_SIZE_INVALID"
  | "PACKAGE_SIZE_NOT_EXACT"
  | "PACKAGE_SIZE_NOT_POSITIVE"
  | "PACKAGE_SIZE_AMBIGUOUS_OUNCE";

/**
 * Parses a package size such as "500 g", "1 l", or "12 each". Only an exact,
 * positive number with a known unit is accepted. A bare "oz" needs the user's
 * explicit choice (`ounceKind`). Blank input is not handled here: callers treat
 * it as "clear the size".
 */
export function parsePackageSize(
  text: string,
  ounceKind?: OunceKind,
): Result<PackageSize, PackageSizeError> {
  let q: Quantity = parseQuantity(text);
  let ounceResolved = false;
  if (q.issues.includes("ambiguous_unit") && q.unit === null) {
    if (ounceKind === undefined) return err("PACKAGE_SIZE_AMBIGUOUS_OUNCE");
    const resolved = resolveAmbiguousOunce(q, ounceKind);
    if (!resolved.ok) return err("PACKAGE_SIZE_INVALID");
    q = resolved.value;
    ounceResolved = true;
  }
  // Text that is not a number with a unit at all is simply invalid, whatever its confidence.
  const unparseable: readonly string[] = [
    "empty",
    "unparseable",
    "invalid_amount",
    "missing_unit",
    "unrecognized_unit",
    "unparsed_text",
    "assumed_count",
    "fullness_only",
  ];
  if (q.issues.some((i) => unparseable.includes(i))) return err("PACKAGE_SIZE_INVALID");
  if (q.confidence === "estimated" || q.issues.includes("range")) {
    return err("PACKAGE_SIZE_NOT_EXACT");
  }
  if (q.value === null || q.unit === null || q.issues.length > 0 || q.confidence !== "confirmed") {
    return err("PACKAGE_SIZE_INVALID");
  }
  // The parser tolerates trailing words ("500 g flour"); a package size must be just number and unit.
  const norm = text.trim().toLowerCase().replace(/\.$/, "").replace(/\s+/g, " ");
  const at = norm.search(/[a-z]/);
  const unitText = at === -1 ? "" : norm.slice(at);
  const spellings: readonly string[] = ounceResolved ? ["oz"] : UNITS[q.unit].aliases;
  if (!spellings.includes(unitText)) return err("PACKAGE_SIZE_INVALID");
  if (q.value.lessThanOrEqualTo(0)) return err("PACKAGE_SIZE_NOT_POSITIVE");
  const base = BASE_UNIT[dimensionOf(q.unit)];
  const value = q.value.times(UNITS[q.unit].toBase).div(UNITS[base].toBase);
  // Keep every stored amount exact: refuse more digits than the working precision can hold (QA-2).
  if (value.toString().replace(/^0\.?0*|\./g, "").length > MAX_SIGNIFICANT_DIGITS) {
    return err("PACKAGE_SIZE_INVALID");
  }
  return ok({
    value: value.toString(),
    unit: base,
    displayUnit: q.unit,
    originalText: text.trim(),
  });
}

function sizeToQuantity(size: PackageSize): Quantity {
  return createQuantity({ value: size.value, unit: size.unit, originalText: size.originalText });
}

/** The estimate for a fullness band, or the uncertain quantity when no size is known (AC2, AC3). */
export function estimateFromFullness(band: FullnessBand, size: PackageSize | null): StoredQuantity {
  // Empty is not an estimate: the user is saying there is none. It is a confirmed zero, with a
  // number only when the unit is known, so every path to "empty" behaves the same.
  if (band === "empty") {
    return {
      value: size === null ? null : "0",
      unit: size === null ? null : size.unit,
      displayUnit: size === null ? null : size.displayUnit,
      fullness: "empty",
      confidence: "confirmed",
      issues: [],
      originalText: FULLNESS_LABELS.empty,
    };
  }
  const q = toStoredQuantity(
    quantityFromFullness(band, size === null ? null : sizeToQuantity(size), FULLNESS_LABELS[band]),
  );
  if (q.value !== null && size !== null) q.displayUnit = size.displayUnit;
  return q;
}

/** True when the amount came from a fullness band and a package size, so it may be recomputed. */
export function isFullnessDerived(q: StoredQuantity): boolean {
  return (
    q.fullness !== "unknown" &&
    q.confidence === "estimated" &&
    q.value !== null &&
    q.unit !== null &&
    q.issues.length === 0
  );
}

/** The user said the item is empty: it counts as zero even without a number. */
export function isKnownEmpty(q: { fullness: FullnessBand; confidence: string }): boolean {
  return q.fullness === "empty" && q.confidence === "confirmed";
}

/** Fixed wording for uncertainty, asserted verbatim by tests (design A9). */
export const UNCERTAINTY_WORDS = {
  knownEmpty: "Empty",
  estimatedFrom: (band: FullnessBand) => `Estimated from ${FULLNESS_LABELS[band]}`,
  needsSize: (band: FullnessBand) =>
    `${FULLNESS_LABELS[band]}. Add a package size to estimate an amount.`,
} as const;

/** The extra line explaining an uncertain amount, or null when the amount needs none. */
export function describeUncertainty(q: StoredQuantity): string | null {
  if (isKnownEmpty(q)) return UNCERTAINTY_WORDS.knownEmpty;
  if (isFullnessDerived(q)) return UNCERTAINTY_WORDS.estimatedFrom(q.fullness);
  if (q.value === null && q.fullness !== "unknown") return UNCERTAINTY_WORDS.needsSize(q.fullness);
  return null;
}

/** Builds a stored quantity from the user's amount text, with the explicit ounce choice and band. */
export function buildStoredQuantity(
  amount: string,
  fullness: FullnessBand | undefined,
  ounceKind: OunceKind | undefined,
): StoredQuantity {
  let q = parseQuantity(amount);
  if (ounceKind !== undefined) {
    const resolved = resolveAmbiguousOunce(q, ounceKind);
    if (resolved.ok) q = resolved.value;
  }
  const built = toStoredQuantity(withFullness(q, fullness));
  // "Empty" (chosen or typed) is a known zero on every path, not an estimate (QA-1).
  if (built.value === null && built.fullness === "empty") {
    return { ...built, confidence: "confirmed", issues: [], originalText: FULLNESS_LABELS.empty };
  }
  return built;
}

export type PackageSizeApplyError = "PACKAGE_SIZE_UNIT_MISMATCH";
export type FullnessApplyError = "REPLACE_EXACT_ACK_REQUIRED" | "PACKAGE_SIZE_REQUIRED";
export type ReconcileError =
  PackageSizeApplyError | FullnessApplyError | "NOT_CONFIRMABLE" | "AMOUNT_INVALID";

/** D7: a package size and a numeric amount must be in the same dimension. A unit-less item cannot conflict. */
export function dimensionsAgree(q: StoredQuantity, size: PackageSize | null): boolean {
  if (size === null || q.value === null || q.unit === null) return true;
  return dimensionOf(q.unit) === dimensionOf(size.unit);
}

/**
 * Sets or clears the package size. A fullness-derived amount is recomputed (or
 * removed when the size is cleared); an exact or typed approximate amount is
 * never touched; a mismatched dimension is refused.
 */
export function applyPackageSize(
  state: PantryItemState,
  size: PackageSize | null,
): Result<PantryItemState, PackageSizeApplyError> {
  const q = state.quantity;
  const next: PantryItemState = { ...state, packageSize: size };
  if (isKnownEmpty(q)) return ok(next);
  if (isFullnessDerived(q)) {
    if (size === null) {
      next.quantity = {
        ...q,
        value: null,
        unit: null,
        displayUnit: null,
        confidence: "estimated",
        issues: ["package_size_unknown"],
      };
    } else {
      next.quantity = { ...estimateFromFullness(q.fullness, size), originalText: q.originalText };
    }
    return ok(next);
  }
  if (!dimensionsAgree(q, size)) return err("PACKAGE_SIZE_UNIT_MISMATCH");
  if (size !== null && q.value === null && q.fullness !== "unknown") {
    next.quantity = estimateFromFullness(q.fullness, size);
  }
  return ok(next);
}

/**
 * An explicit fullness choice. With a known size it yields the estimate; over a
 * numeric amount that is not itself fullness-derived it needs the user's
 * acknowledgement (T009-D4). Without a size, a number-less item records the
 * band only; an exact amount stays exact unless `strict` (reconcile), which
 * then refuses.
 */
export function applyFullnessBand(
  state: PantryItemState,
  band: FullnessBand,
  options: { acknowledged: boolean; strict: boolean },
): Result<PantryItemState, FullnessApplyError> {
  if (band === "unknown") return ok(state);
  const q = state.quantity;
  const size = state.packageSize ?? null;
  if (size !== null) {
    if (q.value !== null && !isFullnessDerived(q) && !options.acknowledged) {
      return err("REPLACE_EXACT_ACK_REQUIRED");
    }
    return ok({ ...state, quantity: estimateFromFullness(band, size) });
  }
  if (q.value === null) {
    return ok({
      ...state,
      quantity: {
        ...q,
        fullness: band,
        confidence: band === "empty" ? "confirmed" : "estimated",
        issues: band === "empty" ? [] : ["fullness_only"],
      },
    });
  }
  return options.strict ? err("PACKAGE_SIZE_REQUIRED") : ok(state);
}

export type ReconcileAction =
  | { kind: "confirm" }
  | {
      kind: "adjust";
      amount?: string;
      fullness?: FullnessBand;
      ounceKind?: OunceKind;
      acknowledgeReplaceExact?: boolean;
    }
  | { kind: "empty" };

/** One reconciliation step on one item. Returns the new state; callers diff it and write one event. */
export function reconcileItem(
  state: PantryItemState,
  action: ReconcileAction,
): Result<PantryItemState, ReconcileError> {
  const q = state.quantity;
  if (action.kind === "confirm") {
    if (q.value === null || q.unit === null) return err("NOT_CONFIRMABLE");
    return ok({
      ...state,
      quantity: { ...q, confidence: "confirmed", fullness: "unknown", issues: [] },
    });
  }
  if (action.kind === "empty") {
    const quantity: StoredQuantity =
      q.unit !== null
        ? {
            ...q,
            value: "0",
            fullness: "empty",
            confidence: "confirmed",
            issues: [],
            originalText: FULLNESS_LABELS.empty,
          }
        : {
            value: null,
            unit: null,
            displayUnit: null,
            fullness: "empty",
            confidence: "confirmed",
            issues: [],
            originalText: FULLNESS_LABELS.empty,
          };
    return ok({ ...state, quantity });
  }
  // adjust
  if (
    action.fullness !== undefined &&
    action.fullness !== "unknown" &&
    action.amount === undefined
  ) {
    return applyFullnessBand(state, action.fullness, {
      acknowledged: action.acknowledgeReplaceExact === true,
      strict: true,
    });
  }
  if (action.amount === undefined) return err("AMOUNT_INVALID");
  const built = buildStoredQuantity(action.amount, undefined, action.ounceKind);
  if (built.value === null && built.fullness === "unknown") return err("AMOUNT_INVALID");
  if (built.value === null) {
    // Text such as "half full": a fullness choice, so it follows the same rules as the band selector.
    return applyFullnessBand(state, built.fullness, {
      acknowledged: action.acknowledgeReplaceExact === true,
      strict: true,
    });
  }
  const next = { ...state, quantity: built };
  if (!dimensionsAgree(built, state.packageSize ?? null)) return err("PACKAGE_SIZE_UNIT_MISMATCH");
  return ok(next);
}
