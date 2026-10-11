import Decimal from "decimal.js";

/**
 * Decimal constructor used for every stored and calculated quantity. Binary
 * floating point is never used for amounts. Exponent limits are widened so
 * `toString()` always yields plain digits suitable for storage and display.
 */
export const D = Decimal.clone({
  precision: 40,
  rounding: Decimal.ROUND_HALF_UP,
  toExpNeg: -1000,
  toExpPos: 1000,
});

export type Dec = Decimal;

export interface Fraction {
  readonly numerator: bigint;
  readonly denominator: bigint;
}

const RECOVERY_TOLERANCE = new D("1e-25");

/**
 * Recovers a simple fraction from a decimal that is the (rounded) result of
 * dividing small integers, such as 0.3333...3 (40 digits) -> 1/3. Values a
 * user typed as a plain decimal (0.333) are not within tolerance and are left
 * alone, so no precision is invented.
 */
export function recoverSimpleFraction(value: Dec, maxDenominator = 64): Fraction | null {
  if (!value.isFinite()) return null;
  for (let q = 1; q <= maxDenominator; q++) {
    const scaled = value.times(q);
    const rounded = scaled.toDecimalPlaces(0);
    if (scaled.minus(rounded).abs().lessThanOrEqualTo(RECOVERY_TOLERANCE)) {
      const numerator = BigInt(rounded.toFixed(0));
      return { numerator, denominator: BigInt(q) };
    }
  }
  return null;
}
