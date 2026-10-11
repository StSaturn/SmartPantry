import type { DensityEntry } from "../../src/density";

/**
 * TEST-ONLY fixture densities. These are not real ingredient data, are not
 * reviewed, and must never be imported from src/ or copied into production.
 */
export const TEST_ONLY_DENSITIES: readonly DensityEntry[] = [
  {
    ingredientId: "test-only-water",
    gramsPerMilliliter: "1",
    source: "TEST FIXTURE - not real data",
    reviewedBy: "test",
    reviewedOn: "2000-01-01",
  },
  {
    ingredientId: "test-only-syrup",
    gramsPerMilliliter: "1.5",
    source: "TEST FIXTURE - not real data",
    reviewedBy: "test",
    reviewedOn: "2000-01-01",
  },
];
