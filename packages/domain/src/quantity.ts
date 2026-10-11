import { D, type Dec } from "./decimal";
import { err, ok, type Result } from "./result";
import { isUnitId, type UnitId } from "./units";

export type Confidence = "confirmed" | "estimated" | "inferred";
export type FullnessBand = "unopened" | "mostly_full" | "half" | "low" | "empty" | "unknown";

export const FULLNESS_BANDS: readonly FullnessBand[] = [
  "unopened",
  "mostly_full",
  "half",
  "low",
  "empty",
  "unknown",
];

/** Reasons a quantity is not a clean, fully known amount. */
export type QuantityIssue =
  | "empty"
  | "unparseable"
  | "invalid_amount"
  | "ambiguous_unit"
  | "unrecognized_unit"
  | "missing_unit"
  | "assumed_count"
  | "range"
  | "fullness_only"
  | "unparsed_text"
  | "package_size_unknown";

export interface Quantity {
  /** Decimal amount, or null when no number is known. Never negative. */
  readonly value: Dec | null;
  /** Unit, or null when unknown or unresolved. */
  readonly unit: UnitId | null;
  readonly fullness: FullnessBand;
  /** Exactly what the user entered (or "" for system-built quantities). */
  readonly originalText: string;
  readonly confidence: Confidence;
  readonly issues: readonly QuantityIssue[];
}

export interface QuantityInit {
  value?: string | number | Dec | null;
  unit?: UnitId | null;
  fullness?: FullnessBand;
  originalText?: string;
  confidence?: Confidence;
  issues?: readonly QuantityIssue[];
}

/** Builds a quantity from trusted code. Throws RangeError on a negative or non-finite value. */
export function createQuantity(init: QuantityInit = {}): Quantity {
  let value: Dec | null = null;
  if (init.value !== undefined && init.value !== null) {
    value = new D(init.value);
    if (!value.isFinite() || value.isNegative()) {
      throw new RangeError("Quantity value must be a finite, non-negative number");
    }
  }
  return {
    value,
    unit: init.unit ?? null,
    fullness: init.fullness ?? "unknown",
    originalText: init.originalText ?? "",
    confidence: init.confidence ?? "confirmed",
    issues: init.issues ?? [],
  };
}

/** True unless the amount is a known number in a known unit, stated with full confidence and no issues. */
export function isUncertain(q: Quantity): boolean {
  return q.value === null || q.unit === null || q.confidence !== "confirmed" || q.issues.length > 0;
}

/** Storage/transport shape: decimals travel as strings so no precision is lost. */
export interface QuantityDTO {
  value: string | null;
  unit: UnitId | null;
  fullness: FullnessBand;
  originalText: string;
  confidence: Confidence;
  issues: QuantityIssue[];
}

export function toDTO(q: Quantity): QuantityDTO {
  return {
    value: q.value === null ? null : q.value.toString(),
    unit: q.unit,
    fullness: q.fullness,
    originalText: q.originalText,
    confidence: q.confidence,
    issues: [...q.issues],
  };
}

export function fromDTO(dto: QuantityDTO): Result<Quantity, "invalid_quantity"> {
  if (dto.unit !== null && !isUnitId(dto.unit)) return err("invalid_quantity");
  if (!FULLNESS_BANDS.includes(dto.fullness)) return err("invalid_quantity");
  if (!["confirmed", "estimated", "inferred"].includes(dto.confidence))
    return err("invalid_quantity");
  try {
    return ok(
      createQuantity({
        value: dto.value,
        unit: dto.unit,
        fullness: dto.fullness,
        originalText: dto.originalText,
        confidence: dto.confidence,
        issues: dto.issues,
      }),
    );
  } catch {
    return err("invalid_quantity");
  }
}
