import { D, recoverSimpleFraction, type Dec } from "./decimal";
import type { Quantity } from "./quantity";
import { err, ok, type Result } from "./result";

export type ScaleError = "invalid_base_servings" | "invalid_target_servings";

function isValidServings(n: number): boolean {
  return Number.isSafeInteger(n) && n > 0;
}

/**
 * scaled = base x target / base_servings, in decimal arithmetic. Phase 1
 * servings are positive whole numbers (roadmap D13). A value such as 1/3 that
 * was stored as a rounded repeating decimal is scaled as the exact fraction,
 * so 1/3 cup for 4 servings becomes exactly 1/2 cup for 6.
 */
export function scaleAmount(
  value: Dec,
  baseServings: number,
  targetServings: number,
): Result<Dec, ScaleError> {
  if (!isValidServings(baseServings)) return err("invalid_base_servings");
  if (!isValidServings(targetServings)) return err("invalid_target_servings");
  const fraction = recoverSimpleFraction(value);
  if (fraction !== null) {
    const numerator = new D(fraction.numerator.toString()).times(targetServings);
    const denominator = new D(fraction.denominator.toString()).times(baseServings);
    return ok(numerator.div(denominator));
  }
  return ok(value.times(targetServings).div(baseServings));
}

/**
 * Scales a quantity. A quantity with no numeric value ("to taste", "half a
 * bag") is returned unchanged: it is never given an invented number.
 */
export function scaleServings(
  q: Quantity,
  baseServings: number,
  targetServings: number,
): Result<Quantity, ScaleError> {
  if (!isValidServings(baseServings)) return err("invalid_base_servings");
  if (!isValidServings(targetServings)) return err("invalid_target_servings");
  if (q.value === null) return ok(q);
  const scaled = scaleAmount(q.value, baseServings, targetServings);
  if (!scaled.ok) return scaled;
  return ok({ ...q, value: scaled.value });
}
