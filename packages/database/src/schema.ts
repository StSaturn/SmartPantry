import { index, integer, numeric, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Mirrors migrations/0001_identity.sql. The SQL migration is authoritative;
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

export const inventoryEvents = pgTable("inventory_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  householdId: uuid("household_id").notNull(),
  actorUserId: uuid("actor_user_id").notNull(),
  eventType: text("event_type", {
    enum: ["add", "adjust", "consume", "move", "expire", "archive", "correct"],
  }).notNull(),
  quantityValue: numeric("quantity_value"),
  quantityUnit: text("quantity_unit"),
  originalText: text("original_text"),
  confidence: text("confidence", { enum: ["confirmed", "estimated", "inferred"] }),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
