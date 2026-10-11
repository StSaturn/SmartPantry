import { D, type Dec } from "./decimal";
import { productionDensityRegistry, type DensityRegistry } from "./density";
import type { Quantity } from "./quantity";
import { err, ok, type Result } from "./result";
import { UNITS, type UnitId } from "./units";

export type ConversionError =
  "value_missing" | "unit_missing" | "incompatible_dimensions" | "density_missing";

export interface ConvertOptions {
  /** Needed only for volume<->mass. */
  ingredientId?: string;
  /** Defaults to the production registry, which is empty in Phase 1. */
  densities?: DensityRegistry;
}

/** Converts a bare amount between units; same-dimension, or mass<->volume with a reviewed density. */
export function convertAmount(
  value: Dec,
  from: UnitId,
  to: UnitId,
  options: ConvertOptions = {},
): Result<Dec, ConversionError> {
  const a = UNITS[from];
  const b = UNITS[to];
  if (a.dimension === b.dimension) {
    return ok(value.times(a.toBase).div(b.toBase));
  }
  const crossesMassVolume =
    (a.dimension === "mass" && b.dimension === "volume") ||
    (a.dimension === "volume" && b.dimension === "mass");
  if (!crossesMassVolume) return err("incompatible_dimensions");

  const entry =
    options.ingredientId === undefined
      ? undefined
      : (options.densities ?? productionDensityRegistry).lookup(options.ingredientId);
  if (entry === undefined) return err("density_missing");

  const density = new D(entry.gramsPerMilliliter);
  const base = value.times(a.toBase);
  const converted = a.dimension === "volume" ? base.times(density) : base.div(density);
  return ok(converted.div(b.toBase));
}

/** Converts a quantity, keeping its original text, confidence, fullness and issues. */
export function convertQuantity(
  q: Quantity,
  to: UnitId,
  options: ConvertOptions = {},
): Result<Quantity, ConversionError> {
  if (q.unit === null) return err("unit_missing");
  if (q.value === null) return err("value_missing");
  const converted = convertAmount(q.value, q.unit, to, options);
  if (!converted.ok) return converted;
  return ok({ ...q, value: converted.value, unit: to });
}

export function areCompatible(a: UnitId, b: UnitId): boolean {
  return UNITS[a].dimension === UNITS[b].dimension;
}
