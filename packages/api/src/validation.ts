import { z } from "zod";
import { MEASUREMENT_SYSTEMS, RESTRICTION_KINDS } from "@smartpantry/database";

export const MAX_ENTRIES_PER_LIST = 50;

/** A short free-text label: trimmed, 1–80 characters, no control characters. */
export const labelSchema = z
  .string()
  .trim()
  .min(1, "Enter a value.")
  .max(80, "Use 80 characters or fewer.")
  .refine((v) => !/\p{Cc}/u.test(v), "Remove special control characters.")
  .transform((v) => v.replace(/\s+/g, " "));

export const measurementSystemSchema = z.enum(MEASUREMENT_SYSTEMS);
export const restrictionKindSchema = z.enum(RESTRICTION_KINDS);
export const idSchema = z.uuid();

export const addRestrictionInput = z.object({ kind: restrictionKindSchema, label: labelSchema });
export const addDislikeInput = z.object({ label: labelSchema });
export const setMeasurementInput = z.object({ measurementSystem: measurementSystemSchema });
export const byIdInput = z.object({ id: idSchema });

// ---- Pantry ---------------------------------------------------------------

import { PANTRY_CATEGORIES, FULLNESS_BANDS } from "@smartpantry/domain";

export const MAX_PANTRY_ITEMS = 1000;

const noControl = (v: string) => !/\p{Cc}/u.test(v);

const itemNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(120, "Use 120 characters or fewer.")
  .refine(noControl, "Remove special control characters.")
  .transform((v) => v.replace(/\s+/g, " "));

const isRealDate = (v: string) => {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD.")
  .refine(isRealDate, "Enter a real date.");

const notesSchema = z
  .string()
  .trim()
  .max(500, "Use 500 characters or fewer.")
  .refine(
    (v) => !/[\p{Cc}]/u.test(v.replace(/[\n\r\t]/g, "")),
    "Remove special control characters.",
  );

const itemFields = {
  amount: z.string().max(200, "Use 200 characters or fewer."),
  fullness: z.enum(FULLNESS_BANDS as [string, ...string[]]),
  ounceKind: z.enum(["mass", "fluid"]),
  locationId: idSchema,
  category: z.enum(PANTRY_CATEGORIES),
  ingredientId: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .max(80)
    .nullable(),
  expiryDate: dateSchema.nullable(),
  notes: notesSchema.nullable(),
};

export const createItemInput = z.object({
  name: itemNameSchema,
  locationId: itemFields.locationId,
  amount: itemFields.amount.default(""),
  fullness: itemFields.fullness.optional(),
  ounceKind: itemFields.ounceKind.optional(),
  category: itemFields.category.optional(),
  ingredientId: itemFields.ingredientId.optional(),
  expiryDate: itemFields.expiryDate.optional(),
  notes: itemFields.notes.optional(),
});

export const updateItemInput = z.object({
  id: idSchema,
  name: itemNameSchema.optional(),
  locationId: itemFields.locationId.optional(),
  amount: itemFields.amount.optional(),
  fullness: itemFields.fullness.optional(),
  ounceKind: itemFields.ounceKind.optional(),
  category: itemFields.category.optional(),
  ingredientId: itemFields.ingredientId.optional(),
  expiryDate: itemFields.expiryDate.optional(),
  notes: itemFields.notes.optional(),
});

export const adjustItemInput = z.object({ id: idSchema, direction: z.enum(["up", "down"]) });
export const listItemsInput = z.object({ includeArchived: z.boolean().default(false) }).default({
  includeArchived: false,
});
export const undoInput = z.object({ eventId: idSchema });
