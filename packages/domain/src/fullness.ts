import { D } from "./decimal";
import { createQuantity, type FullnessBand, type Quantity } from "./quantity";

/** Approved starting values (roadmap D5). Exact decimal strings. */
export const FULLNESS_FRACTIONS: Readonly<Record<Exclude<FullnessBand, "unknown">, string>> = {
  unopened: "1",
  mostly_full: "0.75",
  half: "0.5",
  low: "0.2",
  empty: "0",
};

/**
 * Turns a fullness band into an amount, but only when the package size is a
 * known number in a known unit. Otherwise the result has no value and is
 * flagged `package_size_unknown`; nothing is guessed.
 */
export function quantityFromFullness(
  band: FullnessBand,
  packageSize: Quantity | null,
  originalText = "",
): Quantity {
  if (band === "unknown") {
    return createQuantity({
      fullness: band,
      originalText,
      confidence: "estimated",
      issues: ["fullness_only"],
    });
  }
  if (packageSize === null || packageSize.value === null || packageSize.unit === null) {
    return createQuantity({
      fullness: band,
      originalText,
      confidence: "estimated",
      issues: ["package_size_unknown"],
    });
  }
  return createQuantity({
    value: packageSize.value.times(new D(FULLNESS_FRACTIONS[band])),
    unit: packageSize.unit,
    fullness: band,
    originalText,
    confidence: "estimated",
  });
}
