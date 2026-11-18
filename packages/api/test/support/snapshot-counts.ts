import type { TestDb } from "@smartpantry/database/testing";

/** Tables whose row counts an import must leave alone (or change only for the new recipe). */
export const COUNTED_TABLES = [
  "recipes",
  "recipe_versions",
  "recipe_ingredients",
  "recipe_steps",
  "recipe_equipment",
  "pantry_items",
  "inventory_events",
  "shopping_lists",
  "shopping_list_items",
  "shopping_add_requests",
  "cooking_records",
  "cooking_deductions",
  "household_equipment",
  "dietary_restrictions",
  "food_dislikes",
  "preference_profiles",
] as const;

/** Tables that are shared reference data or identity, deliberately not counted (guarded in A1c). */
export const UNCOUNTED_TABLES = [
  "catalog_budget_hours",
  "catalog_household_hours",
  "catalog_products",
  "equipment_types",
  "household_members",
  "households",
  "ingredients",
  "storage_locations",
  "user_profiles",
];

export type Counts = Record<string, number>;

export async function snapshotCounts(t: TestDb): Promise<Counts> {
  const out: Counts = {};
  for (const table of COUNTED_TABLES) {
    const r = await t.pg.query<{ n: string }>(`select count(*)::text as n from public.${table}`);
    out[table] = Number(r.rows[0]?.n ?? 0);
  }
  return out;
}
