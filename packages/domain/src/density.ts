import { D } from "./decimal";
import { err, ok, type Result } from "./result";

/**
 * A reviewed density for one ingredient. Volume<->mass conversion is allowed
 * only through an explicit entry like this; nothing is ever guessed.
 */
export interface DensityEntry {
  readonly ingredientId: string;
  /** Exact decimal string, grams per milliliter. Must be greater than zero. */
  readonly gramsPerMilliliter: string;
  /** Where the number came from. */
  readonly source: string;
  readonly reviewedBy: string;
  /** ISO date (YYYY-MM-DD). */
  readonly reviewedOn: string;
}

export interface DensityRegistry {
  lookup(ingredientId: string): DensityEntry | undefined;
  readonly size: number;
}

export type DensityRegistryError =
  | { code: "invalid_entry"; ingredientId: string; reason: string }
  | { code: "duplicate_ingredient"; ingredientId: string };

export function createDensityRegistry(
  entries: readonly DensityEntry[],
): Result<DensityRegistry, DensityRegistryError> {
  const byId = new Map<string, DensityEntry>();
  for (const entry of entries) {
    const reason = validateEntry(entry);
    if (reason !== null)
      return err({ code: "invalid_entry", ingredientId: entry.ingredientId, reason });
    if (byId.has(entry.ingredientId)) {
      return err({ code: "duplicate_ingredient", ingredientId: entry.ingredientId });
    }
    byId.set(entry.ingredientId, entry);
  }
  return ok({ lookup: (id) => byId.get(id), size: byId.size });
}

function validateEntry(entry: DensityEntry): string | null {
  if (entry.ingredientId.trim() === "") return "ingredientId is required";
  if (entry.source.trim() === "") return "source is required";
  if (entry.reviewedBy.trim() === "") return "reviewedBy is required";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.reviewedOn)) return "reviewedOn must be YYYY-MM-DD";
  let density;
  try {
    density = new D(entry.gramsPerMilliliter);
  } catch {
    return "gramsPerMilliliter must be a decimal string";
  }
  if (!density.isFinite() || !density.greaterThan(0))
    return "gramsPerMilliliter must be greater than zero";
  return null;
}

/**
 * Production density table. Intentionally EMPTY during Phase 1 (roadmap D7):
 * no volume<->mass conversion happens until an entry is reviewed and added
 * here by the founder. Test fixtures must live under test/ and never here.
 */
export const PRODUCTION_DENSITIES: readonly DensityEntry[] = [];

const production = createDensityRegistry(PRODUCTION_DENSITIES);
if (!production.ok) throw new Error("Invalid production density table");
export const productionDensityRegistry: DensityRegistry = production.value;
