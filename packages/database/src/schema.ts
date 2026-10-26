import {
  date,
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// Mirrors migrations/0001–0011. The SQL migration is authoritative;
// this file gives the API layer typed queries. `numeric` is always a string.

export const userProfiles = pgTable("user_profiles", {
  id: uuid("id").primaryKey().defaultRandom(),
  authUserId: uuid("auth_user_id").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const households = pgTable("households", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdBy: uuid("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const householdMembers = pgTable(
  "household_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull(),
    userId: uuid("user_id").notNull(),
    role: text("role", { enum: ["owner"] }).notNull(),
    status: text("status", { enum: ["active"] })
      .notNull()
      .default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("household_members_user_idx").on(t.userId)],
);

export const MEASUREMENT_SYSTEMS = ["us_customary", "metric"] as const;
export type MeasurementSystem = (typeof MEASUREMENT_SYSTEMS)[number];

export const preferenceProfiles = pgTable("preference_profiles", {
  householdId: uuid("household_id").primaryKey(),
  measurementSystem: text("measurement_system", { enum: MEASUREMENT_SYSTEMS })
    .notNull()
    .default("us_customary"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const RESTRICTION_KINDS = ["allergy", "medical", "religious", "other_exclusion"] as const;
export type RestrictionKind = (typeof RESTRICTION_KINDS)[number];

/** Hard constraints. Never overridable by a recipe or suggestion. */
export const dietaryRestrictions = pgTable("dietary_restrictions", {
  id: uuid("id").primaryKey().defaultRandom(),
  householdId: uuid("household_id").notNull(),
  kind: text("kind", { enum: RESTRICTION_KINDS }).notNull(),
  label: text("label").notNull(),
  severity: text("severity", { enum: ["hard"] })
    .notNull()
    .default("hard"),
  normalizedLabel: text("normalized_label").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Soft preferences. */
export const foodDislikes = pgTable("food_dislikes", {
  id: uuid("id").primaryKey().defaultRandom(),
  householdId: uuid("household_id").notNull(),
  label: text("label").notNull(),
  normalizedLabel: text("normalized_label").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const storageLocations = pgTable("storage_locations", {
  id: uuid("id").primaryKey().defaultRandom(),
  householdId: uuid("household_id").notNull(),
  kind: text("kind", { enum: ["pantry", "refrigerator", "freezer", "custom"] }).notNull(),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const PANTRY_CATEGORY_IDS = [
  "produce",
  "dairy_eggs",
  "meat_seafood",
  "bakery",
  "grains_pasta",
  "baking",
  "canned_jarred",
  "condiments_sauces",
  "spices",
  "oils_vinegars",
  "snacks",
  "beverages",
  "frozen",
  "other",
] as const;

const UNIT_IDS = [
  "mg",
  "g",
  "kg",
  "oz",
  "lb",
  "ml",
  "l",
  "tsp",
  "tbsp",
  "fl_oz",
  "cup",
  "pint",
  "quart",
  "gallon",
  "each",
  "dozen",
] as const;
const FULLNESS_IDS = ["unopened", "mostly_full", "half", "low", "empty", "unknown"] as const;

/** Shared, read-only reference data (not household-owned). */
export const ingredients = pgTable("ingredients", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  category: text("category", { enum: PANTRY_CATEGORY_IDS }).notNull(),
  aliases: text("aliases").array().notNull(),
});

export const pantryItems = pgTable("pantry_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  householdId: uuid("household_id").notNull(),
  locationId: uuid("location_id").notNull(),
  name: text("name").notNull(),
  ingredientId: text("ingredient_id"),
  category: text("category", { enum: PANTRY_CATEGORY_IDS }).notNull().default("other"),
  /** Decimal string normalized to the base unit (g, ml, each). Never a JS number. */
  quantityValue: numeric("quantity_value"),
  quantityUnit: text("quantity_unit", { enum: UNIT_IDS }),
  displayUnit: text("display_unit", { enum: UNIT_IDS }),
  fullness: text("fullness", { enum: FULLNESS_IDS }).notNull().default("unknown"),
  originalText: text("original_text").notNull().default(""),
  confidence: text("confidence", { enum: ["confirmed", "estimated", "inferred"] })
    .notNull()
    .default("confirmed"),
  quantityIssues: text("quantity_issues").array().notNull().default([]),
  expiryDate: date("expiry_date", { mode: "string" }),
  notes: text("notes"),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdBy: uuid("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  /** Package size (migration 0008): normalized base unit, null = unknown. Validated by the API. */
  packageSizeValue: numeric("package_size_value"),
  packageSizeUnit: text("package_size_unit", { enum: UNIT_IDS }),
  packageSizeDisplayUnit: text("package_size_display_unit", { enum: UNIT_IDS }),
  packageSizeText: text("package_size_text"),
});

export const inventoryEvents = pgTable("inventory_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  householdId: uuid("household_id").notNull(),
  actorUserId: uuid("actor_user_id").notNull(),
  pantryItemId: uuid("pantry_item_id"),
  payload: jsonb("payload").$type<{ before?: unknown; after?: unknown }>().notNull().default({}),
  revertsEventId: uuid("reverts_event_id"),
  eventType: text("event_type", {
    enum: ["add", "adjust", "consume", "move", "expire", "archive", "restore", "correct"],
  }).notNull(),
  quantityValue: numeric("quantity_value"),
  quantityUnit: text("quantity_unit"),
  originalText: text("original_text"),
  confidence: text("confidence", { enum: ["confirmed", "estimated", "inferred"] }),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---- Recipes (migration 0004) --------------------------------------------

export const RECIPE_DIETARY_TAG_IDS = [
  "vegetarian",
  "vegan",
  "gluten_free",
  "dairy_free",
  "nut_free",
  "egg_free",
] as const;

export const recipes = pgTable("recipes", {
  id: uuid("id").primaryKey().defaultRandom(),
  visibility: text("visibility", { enum: ["private", "curated"] }).notNull(),
  householdId: uuid("household_id"),
  createdBy: uuid("created_by"),
  copiedFromRecipeId: uuid("copied_from_recipe_id"),
  currentVersionId: uuid("current_version_id"),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Immutable: the API role can insert and read versions but never change them. */
export const recipeVersions = pgTable("recipe_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  recipeId: uuid("recipe_id").notNull(),
  versionNumber: integer("version_number").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  baseServings: integer("base_servings").notNull(),
  prepMinutes: integer("prep_minutes"),
  cookMinutes: integer("cook_minutes"),
  toolsNote: text("tools_note"),
  sourceLabel: text("source_label"),
  sourceAttribution: text("source_attribution"),
  dietaryTags: text("dietary_tags", { enum: RECIPE_DIETARY_TAG_IDS }).array().notNull().default([]),
  isPrototypeContent: boolean("is_prototype_content").notNull().default(false),
  createdBy: uuid("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const recipeIngredients = pgTable("recipe_ingredients", {
  id: uuid("id").primaryKey().defaultRandom(),
  versionId: uuid("version_id").notNull(),
  position: integer("position").notNull(),
  amountText: text("amount_text").notNull().default(""),
  amountKind: text("amount_kind", { enum: ["exact", "range", "count", "text"] }).notNull(),
  /** Decimal strings in the authored unit; never converted to JS numbers. */
  amountLow: numeric("amount_low"),
  amountHigh: numeric("amount_high"),
  amountUnit: text("amount_unit", { enum: UNIT_IDS }),
  unitWord: text("unit_word"),
  amountApproximate: boolean("amount_approximate").notNull().default(false),
  normalizedLow: numeric("normalized_low"),
  normalizedHigh: numeric("normalized_high"),
  normalizedUnit: text("normalized_unit", { enum: ["g", "ml", "each"] }),
  name: text("name").notNull(),
  preparation: text("preparation"),
  ingredientId: text("ingredient_id"),
});

export const recipeSteps = pgTable("recipe_steps", {
  id: uuid("id").primaryKey().defaultRandom(),
  versionId: uuid("version_id").notNull(),
  position: integer("position").notNull(),
  instruction: text("instruction").notNull(),
});

// ---- Shopping list (migration 0006) --------------------------------------

export const shoppingLists = pgTable("shopping_lists", {
  id: uuid("id").primaryKey().defaultRandom(),
  householdId: uuid("household_id").notNull().unique(),
  status: text("status", { enum: ["active"] })
    .notNull()
    .default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const shoppingListItems = pgTable("shopping_list_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  householdId: uuid("household_id").notNull(),
  listId: uuid("list_id").notNull(),
  name: text("name").notNull(),
  ingredientId: text("ingredient_id"),
  /** Decimal string in the base unit (g, ml, each). Never a JS number. */
  quantityValue: numeric("quantity_value"),
  quantityUnit: text("quantity_unit", { enum: ["g", "ml", "each"] }),
  unitWord: text("unit_word"),
  approximate: boolean("approximate").notNull().default(false),
  originalText: text("original_text").notNull().default(""),
  checked: boolean("checked").notNull().default(false),
  checkedAt: timestamp("checked_at", { withTimezone: true }),
  edited: boolean("edited").notNull().default(false),
  sources: jsonb("sources")
    .$type<{ recipeId: string; title: string; servings: number }[]>()
    .notNull()
    .default([]),
  createdBy: uuid("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---- Shopping add requests (migration 0011) ---------------------------------

export const shoppingAddRequests = pgTable("shopping_add_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  householdId: uuid("household_id").notNull(),
  idempotencyKey: uuid("idempotency_key").notNull(),
  requestFingerprint: text("request_fingerprint").notNull(),
  added: integer("added").notNull(),
  merged: integer("merged").notNull(),
  createdBy: uuid("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---- Cooking records (migration 0007) -----------------------------------

// created_txid (xid8) is filled in by the database and deliberately not mapped here: clients have
// no insert privilege on it, and Drizzle names every mapped column in an insert.

export const cookingRecords = pgTable("cooking_records", {
  id: uuid("id").primaryKey().defaultRandom(),
  householdId: uuid("household_id").notNull(),
  recipeVersionId: uuid("recipe_version_id").notNull(),
  servings: integer("servings").notNull(),
  cookedAt: timestamp("cooked_at", { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid("created_by").notNull(),
  idempotencyKey: uuid("idempotency_key").notNull(),
  requestFingerprint: text("request_fingerprint").notNull(),
  undoneAt: timestamp("undone_at", { withTimezone: true }),
  undoneBy: uuid("undone_by"),
});

export const cookingDeductions = pgTable("cooking_deductions", {
  id: uuid("id").primaryKey().defaultRandom(),
  householdId: uuid("household_id").notNull(),
  cookingRecordId: uuid("cooking_record_id").notNull(),
  pantryItemId: uuid("pantry_item_id").notNull(),
  consumeEventId: uuid("consume_event_id").notNull(),
  revertEventId: uuid("revert_event_id"),
  unit: text("unit", { enum: ["g", "ml", "each"] }).notNull(),
  /** Decimal strings in the item's base unit. Never JS numbers. */
  beforeValue: numeric("before_value").notNull(),
  afterValue: numeric("after_value").notNull(),
});

export const EQUIPMENT_GROUP_KEYS = [
  "heat_and_appliances",
  "cookware",
  "bakeware",
  "tools",
] as const;

/** Shared, read-only reference data seeded by migration 0009 (not household-owned). */
export const equipmentTypes = pgTable("equipment_types", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  groupKey: text("group_key", { enum: EQUIPMENT_GROUP_KEYS }).notNull(),
  sortOrder: integer("sort_order").notNull(),
});

/** One row per household and type; "Not sure" is the absence of a row. */
export const householdEquipment = pgTable(
  "household_equipment",
  {
    householdId: uuid("household_id").notNull(),
    equipmentTypeId: text("equipment_type_id").notNull(),
    state: text("state", { enum: ["have", "unavailable"] }).notNull(),
    preferred: boolean("preferred").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.householdId, t.equipmentTypeId] })],
);

/** Insert-only requirements of one immutable recipe version. */
export const recipeEquipment = pgTable(
  "recipe_equipment",
  {
    versionId: uuid("version_id").notNull(),
    equipmentTypeId: text("equipment_type_id").notNull(),
    requirement: text("requirement", { enum: ["required", "optional"] }).notNull(),
    source: text("source", { enum: ["curated_unreviewed", "user"] }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.versionId, t.equipmentTypeId] })],
);

// Task 011 (migration 0010): the shared barcode catalog cache. Product data only; no household, user, or
// session link. Written only by the catalog functions of migration 0010, through catalog-store.ts; the API roles
// can read the catalog and nothing else. The counter tables are not exposed to any API role.
export const catalogProducts = pgTable("catalog_products", {
  gtin14: text("gtin14").primaryKey(),
  status: text("status", { enum: ["found", "not_found"] }).notNull(),
  provider: text("provider").notNull(),
  sourceId: text("source_id"),
  name: text("name"),
  brand: text("brand"),
  packageText: text("package_text"),
  packageValue: numeric("package_value"),
  packageUnit: text("package_unit", { enum: ["g", "ml"] }),
  sourceModifiedOn: date("source_modified_on"),
  observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
