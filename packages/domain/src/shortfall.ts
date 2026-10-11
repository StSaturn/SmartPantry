import { convertAmount, type ConvertOptions } from "./convert";
import { D } from "./decimal";
import { createQuantity, isUncertain, type Quantity } from "./quantity";

export type ShortfallStatus = "covered" | "short" | "unknown";

export type ShortfallReason =
  | "required_unknown"
  | "required_estimated"
  | "available_unknown"
  | "available_estimated"
  | "unit_incompatible"
  | "density_missing";

export interface Shortfall {
  /** In the required quantity's unit. For `unknown`, the full required amount as an upper bound. */
  readonly amount: Quantity;
  readonly status: ShortfallStatus;
  /** True when any input was estimated, inferred, unresolved, or missing. */
  readonly uncertain: boolean;
  readonly reasons: readonly ShortfallReason[];
}

/**
 * Computes how much of `required` is still needed given `available`
 * (`null` means the item is known to be absent). The amount is never below zero.
 */
export function computeShortfall(
  required: Quantity,
  available: Quantity | null,
  options: ConvertOptions = {},
): Shortfall {
  if (required.value === null || required.unit === null) {
    return { amount: required, status: "unknown", uncertain: true, reasons: ["required_unknown"] };
  }
  const reasons: ShortfallReason[] = [];
  if (isUncertain(required)) reasons.push("required_estimated");

  if (available === null) {
    return { amount: required, status: "short", uncertain: reasons.length > 0, reasons };
  }
  if (available.value === null || available.unit === null) {
    return {
      amount: required,
      status: "unknown",
      uncertain: true,
      reasons: [...reasons, "available_unknown"],
    };
  }
  if (isUncertain(available)) reasons.push("available_estimated");

  const have = convertAmount(available.value, available.unit, required.unit, options);
  if (!have.ok) {
    const reason = have.error === "density_missing" ? "density_missing" : "unit_incompatible";
    return { amount: required, status: "unknown", uncertain: true, reasons: [...reasons, reason] };
  }

  const diff = required.value.minus(have.value);
  const covered = diff.lessThanOrEqualTo(0);
  const amount = createQuantity({
    value: covered ? new D(0) : diff,
    unit: required.unit,
    originalText: required.originalText,
    confidence: reasons.length > 0 ? "estimated" : "confirmed",
  });
  return {
    amount,
    status: covered ? "covered" : "short",
    uncertain: reasons.length > 0,
    reasons,
  };
}
