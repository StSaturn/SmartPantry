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

const packageFields = {
  /** Exact package size text such as "500 g". Blank clears it on update. */
  packageSize: z.string().max(60, "Use 60 characters or fewer."),
  packageOunceKind: itemFields.ounceKind,
};

export const createItemInput = z.object({
  name: itemNameSchema,
  locationId: itemFields.locationId,
  packageSize: packageFields.packageSize.optional(),
  packageOunceKind: packageFields.packageOunceKind.optional(),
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
  packageSize: packageFields.packageSize.optional(),
  packageOunceKind: packageFields.packageOunceKind.optional(),
  /** Required when a fullness band would replace a numeric amount (T009-D4). */
  acknowledgeReplaceExact: z.boolean().optional(),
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

export const reconcileInput = z.object({
  id: idSchema,
  /** The `updatedAt` the screen showed; a different value means the item changed since. */
  expectedUpdatedAt: z.string().datetime(),
  action: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("confirm") }),
    z.object({
      kind: z.literal("adjust"),
      amount: itemFields.amount.optional(),
      fullness: itemFields.fullness.optional(),
      ounceKind: itemFields.ounceKind.optional(),
      acknowledgeReplaceExact: z.boolean().optional(),
    }),
    z.object({ kind: z.literal("empty") }),
  ]),
});

// ---- Recipes ---------------------------------------------------------------

import { RECIPE_DIETARY_TAGS, extractStepRefs } from "@smartpantry/domain";

export const MAX_PRIVATE_RECIPES = 200;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer.`)
    .refine(
      (v) => !/[\p{Cc}]/u.test(v.replace(/[\n\r\t]/g, "")),
      "Remove special control characters.",
    )
    .nullable()
    .optional();

const minutes = z.number().int("Use whole minutes.").min(0).max(1440).nullable().optional();

export const recipeIngredientInput = z.object({
  amount: z.string().max(100, "Use 100 characters or fewer.").default(""),
  name: itemNameSchema,
  preparation: optionalText(120),
  ingredientId: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .max(80)
    .nullable()
    .optional(),
});

/** One piece of equipment a recipe version needs. The domain checks the type id and the 20-type limit. */
export const recipeEquipmentInput = z.object({
  typeId: z.string().min(1).max(80),
  requirement: z.enum(["required", "optional"]),
});

const recipeContentObject = z.object({
  title: itemNameSchema,
  description: optionalText(500),
  /** Whole numbers only in Phase 1 (roadmap D13). */
  baseServings: z.number().int("Servings must be a whole number.").min(1).max(100),
  prepMinutes: minutes,
  cookMinutes: minutes,
  toolsNote: optionalText(200),
  sourceLabel: optionalText(120),
  sourceAttribution: optionalText(300),
  dietaryTags: z.array(z.enum(RECIPE_DIETARY_TAGS)).max(RECIPE_DIETARY_TAGS.length).default([]),
  ingredients: z.array(recipeIngredientInput).min(1, "Add at least one ingredient.").max(60),
  steps: z
    .array(
      z
        .string()
        .trim()
        .min(1, "Steps cannot be empty.")
        .max(1000, "Use 1000 characters or fewer.")
        .refine(
          (v) => !/[\p{Cc}]/u.test(v.replace(/[\n\r\t]/g, "")),
          "Remove special control characters.",
        ),
    )
    .min(1, "Add at least one step.")
    .max(40),
  /**
   * Optional. On create, omitted records no requirements. On update, omitted keeps the current
   * version's requirements and an explicit empty array clears them.
   */
  equipment: z.array(recipeEquipmentInput).max(1000).optional(),
});

const stepRefsValid = (r: { steps: string[]; ingredients: unknown[] }) =>
  r.steps.every((s) => extractStepRefs(s).every((n) => n >= 1 && n <= r.ingredients.length));
const stepRefsMessage = {
  message: "A step refers to an ingredient that does not exist.",
  path: ["steps"],
};

export const recipeContentInput = recipeContentObject.refine(stepRefsValid, stepRefsMessage);
export const updateRecipeInput = recipeContentObject
  .extend({ id: idSchema })
  .refine(stepRefsValid, stepRefsMessage);

export const getRecipeInput = z.object({
  id: idSchema,
  versionNumber: z.number().int().min(1).optional(),
});
export const listRecipesInput = z
  .object({ scope: z.enum(["all", "curated", "mine"]).default("all") })
  .default({ scope: "all" });

// ---- Equipment --------------------------------------------------------------

/** `typeId` is a bounded string checked against the catalog by the domain, so errors are stable codes. */
export const equipmentSetInput = z.object({
  typeId: z.string().min(1).max(80),
  state: z.enum(["have", "unavailable", "unsure"]),
  /** Omitted means false. Only valid with `have`. */
  preferred: z.boolean().optional(),
});

// ---- Suggestions ------------------------------------------------------------

const servingsField = z.number().int("Servings must be a whole number.").min(1).max(100);

export const suggestionsListInput = z
  .object({
    /** One serving count for every recipe; omit to use each recipe's own. */
    servings: servingsField.optional(),
    maxMinutes: z.number().int().min(1).max(1440).optional(),
    includeHidden: z.boolean().default(false),
  })
  .default({ includeHidden: false });

export const suggestionsExplainInput = z.object({
  id: idSchema,
  servings: servingsField.optional(),
});

// ---- Shopping list ----------------------------------------------------------

export const MAX_SHOPPING_ITEMS = 500;

const shoppingAmount = z.string().max(100, "Use 100 characters or fewer.");

export const shoppingPreviewInput = z.object({
  recipeId: idSchema,
  servings: servingsField.optional(),
});

export const addFromRecipeInput = z.object({
  /** Client-generated per confirmation; a repeat with the same key adds nothing (task 019). */
  idempotencyKey: idSchema,
  recipeId: idSchema,
  servings: servingsField,
  /** The ingredient lines the user confirmed; nothing is added without them. */
  positions: z.array(z.number().int().min(1).max(60)).min(1, "Choose at least one item.").max(60),
});

export const addManualInput = z.object({
  name: itemNameSchema,
  amount: shoppingAmount.optional(),
});

export const updateShoppingItemInput = z.object({
  id: idSchema,
  name: itemNameSchema.optional(),
  amount: shoppingAmount.optional(),
});

export const setCheckedInput = z.object({ id: idSchema, checked: z.boolean() });

// ---- Cooking (task 008) ------------------------------------------------------

export const MAX_COOK_ALLOCATIONS = 200;

/**
 * A plain decimal: no sign, no exponent, no leading zeros. Up to 38 decimal places so an
 * exact proposal (for example a third of a cup, held to 40 significant digits) round-trips.
 */
const decimalAmount = z
  .string()
  .regex(/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,38})?$/, "Enter an amount as a plain number.");

export const cookingPreviewInput = z.object({
  recipeId: idSchema,
  servings: servingsField.optional(),
});

export const cookAllocationInput = z.object({
  position: z.number().int().min(1).max(60),
  pantryItemId: idSchema,
  /** In the item's own base unit (g, ml, or each). */
  value: decimalAmount,
  unit: z.enum(["g", "ml", "each"]),
});

export const confirmCookInput = z.object({
  /** Created when the review page opens and reused for retries. */
  idempotencyKey: idSchema,
  recipeVersionId: idSchema,
  servings: servingsField,
  allocations: z
    .array(cookAllocationInput)
    .min(1, "Choose at least one item.")
    .max(MAX_COOK_ALLOCATIONS),
});
