import { D, type Dec } from "./decimal";
import type { Quantity } from "./quantity";
import { UNITS } from "./units";

const FRACTION_STEPS: ReadonlyArray<readonly [string, number]> = [
  ["1/8", 1 / 8],
  ["1/4", 1 / 4],
  ["1/3", 1 / 3],
  ["3/8", 3 / 8],
  ["1/2", 1 / 2],
  ["5/8", 5 / 8],
  ["2/3", 2 / 3],
  ["3/4", 3 / 4],
  ["7/8", 7 / 8],
];
const FRACTION_TOLERANCE = 0.01;

export interface FormatAmountOptions {
  /** Show cooking fractions (1 1/2) when the value is close to one; otherwise decimals. */
  fractions?: boolean;
}

/**
 * Human-readable amount. Display only: the input is never modified and callers
 * keep the full-precision value for storage and arithmetic.
 */
export function formatAmount(value: Dec, options: FormatAmountOptions = {}): string {
  if (options.fractions === true) {
    const whole = value.floor();
    const rest = value.minus(whole).toNumber();
    if (rest <= FRACTION_TOLERANCE) return whole.toFixed(0);
    if (1 - rest <= FRACTION_TOLERANCE) return whole.plus(1).toFixed(0);
    let best: string | null = null;
    let bestDistance = FRACTION_TOLERANCE;
    for (const [label, fraction] of FRACTION_STEPS) {
      const distance = Math.abs(rest - fraction);
      if (distance <= bestDistance) {
        best = label;
        bestDistance = distance;
      }
    }
    if (best !== null) return whole.isZero() ? best : `${whole.toFixed(0)} ${best}`;
  }
  const rounded = value.toDecimalPlaces(2, D.ROUND_HALF_UP);
  if (rounded.isZero() && value.greaterThan(0)) return "<0.01";
  return rounded.toString();
}

export function formatQuantity(q: Quantity, options: FormatAmountOptions = {}): string {
  if (q.value === null)
    return q.originalText.trim() !== "" ? q.originalText.trim() : "unknown amount";
  const prefix = q.confidence === "confirmed" ? "" : "about ";
  if (q.unit === null) return `${prefix}${formatAmount(q.value, options)} (unit unknown)`;
  const unit = UNITS[q.unit];
  const fractions = options.fractions ?? unit.system !== "metric";
  const amount = formatAmount(q.value, { fractions });
  const label = q.value.lessThanOrEqualTo(1) ? unit.label.one : unit.label.other;
  return `${prefix}${amount}${label === "" ? "" : ` ${label}`}`;
}
