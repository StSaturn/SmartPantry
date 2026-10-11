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
