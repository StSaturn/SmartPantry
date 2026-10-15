import { TRPCError } from "@trpc/server";
import { and, count, eq } from "drizzle-orm";
import {
  dietaryRestrictions,
  foodDislikes,
  normalizeLabel,
  preferenceProfiles,
  provisionAccount,
  storageLocations,
} from "@smartpantry/database";
import { assertFound } from "./authz";
import { catalogRouter } from "./catalog";
import { cookingRouter } from "./cooking";
import { equipmentRouter } from "./equipment";
import { ingredientsRouter, pantryRouter } from "./pantry";
import { recipesRouter } from "./recipes";
import { shoppingRouter } from "./shopping";
import { suggestionsRouter } from "./suggestions";
import { authedProcedure, createCallerFactory, householdProcedure, router } from "./trpc";
import {
  MAX_ENTRIES_PER_LIST,
  addDislikeInput,
  addRestrictionInput,
  byIdInput,
  setMeasurementInput,
} from "./validation";

const tooMany = () => new TRPCError({ code: "BAD_REQUEST", message: "LIST_LIMIT_REACHED" });

const account = router({
  /** Idempotent first-sign-in provisioning; safe to call on every callback. */
  bootstrap: authedProcedure.mutation(async ({ ctx }) => {
    const { householdId } = await provisionAccount(ctx.tx);
    return { householdId };
  }),
});

const preferences = router({
  get: householdProcedure.query(async ({ ctx }) => {
    const [profile] = await ctx.tx
      .select({ measurementSystem: preferenceProfiles.measurementSystem })
      .from(preferenceProfiles)
      .where(eq(preferenceProfiles.householdId, ctx.householdId));
    const restrictions = await ctx.tx
      .select({
        id: dietaryRestrictions.id,
        kind: dietaryRestrictions.kind,
        label: dietaryRestrictions.label,
      })
      .from(dietaryRestrictions)
      .where(eq(dietaryRestrictions.householdId, ctx.householdId))
      .orderBy(dietaryRestrictions.createdAt);
    const dislikes = await ctx.tx
      .select({ id: foodDislikes.id, label: foodDislikes.label })
      .from(foodDislikes)
      .where(eq(foodDislikes.householdId, ctx.householdId))
      .orderBy(foodDislikes.createdAt);
    return {
      measurementSystem: assertFound(profile).measurementSystem,
      // Hard constraints: never overridable. Soft preferences: may be relaxed.
      restrictions,
      dislikes,
    };
  }),

  setMeasurementSystem: householdProcedure
    .input(setMeasurementInput)
    .mutation(async ({ ctx, input }) => {
      await ctx.tx
        .update(preferenceProfiles)
        .set({ measurementSystem: input.measurementSystem, updatedAt: new Date() })
        .where(eq(preferenceProfiles.householdId, ctx.householdId));
      return { measurementSystem: input.measurementSystem };
    }),

  addRestriction: householdProcedure.input(addRestrictionInput).mutation(async ({ ctx, input }) => {
    const [{ n } = { n: 0 }] = await ctx.tx
      .select({ n: count() })
      .from(dietaryRestrictions)
      .where(eq(dietaryRestrictions.householdId, ctx.householdId));
    if (n >= MAX_ENTRIES_PER_LIST) throw tooMany();
    const normalizedLabel = normalizeLabel(input.label);
    await ctx.tx
      .insert(dietaryRestrictions)
      .values({
        householdId: ctx.householdId,
        kind: input.kind,
        label: input.label,
        normalizedLabel,
        severity: "hard",
      })
      .onConflictDoNothing();
    const row = await ctx.tx
      .select({
        id: dietaryRestrictions.id,
        kind: dietaryRestrictions.kind,
        label: dietaryRestrictions.label,
      })
      .from(dietaryRestrictions)
      .where(
        and(
          eq(dietaryRestrictions.householdId, ctx.householdId),
          eq(dietaryRestrictions.kind, input.kind),
          eq(dietaryRestrictions.normalizedLabel, normalizedLabel),
        ),
      );
    return assertFound(row[0]);
  }),

  removeRestriction: householdProcedure.input(byIdInput).mutation(async ({ ctx, input }) => {
    const removed = await ctx.tx
      .delete(dietaryRestrictions)
      .where(
        and(
          eq(dietaryRestrictions.id, input.id),
          eq(dietaryRestrictions.householdId, ctx.householdId),
        ),
      )
      .returning({ id: dietaryRestrictions.id });
    assertFound(removed[0]);
    return { id: input.id };
  }),

  addDislike: householdProcedure.input(addDislikeInput).mutation(async ({ ctx, input }) => {
    const [{ n } = { n: 0 }] = await ctx.tx
      .select({ n: count() })
      .from(foodDislikes)
      .where(eq(foodDislikes.householdId, ctx.householdId));
    if (n >= MAX_ENTRIES_PER_LIST) throw tooMany();
    const normalizedLabel = normalizeLabel(input.label);
    await ctx.tx
      .insert(foodDislikes)
      .values({ householdId: ctx.householdId, label: input.label, normalizedLabel })
      .onConflictDoNothing();
    const row = await ctx.tx
      .select({ id: foodDislikes.id, label: foodDislikes.label })
      .from(foodDislikes)
      .where(
        and(
          eq(foodDislikes.householdId, ctx.householdId),
          eq(foodDislikes.normalizedLabel, normalizedLabel),
        ),
      );
    return assertFound(row[0]);
  }),

  removeDislike: householdProcedure.input(byIdInput).mutation(async ({ ctx, input }) => {
    const removed = await ctx.tx
      .delete(foodDislikes)
      .where(and(eq(foodDislikes.id, input.id), eq(foodDislikes.householdId, ctx.householdId)))
      .returning({ id: foodDislikes.id });
    assertFound(removed[0]);
    return { id: input.id };
  }),
});

const locationColumns = {
  id: storageLocations.id,
  kind: storageLocations.kind,
  name: storageLocations.name,
};

const storage = router({
  list: householdProcedure.query(({ ctx }) =>
    ctx.tx
      .select(locationColumns)
      .from(storageLocations)
      .where(eq(storageLocations.householdId, ctx.householdId))
      .orderBy(storageLocations.sortOrder),
  ),
  get: householdProcedure.input(byIdInput).query(async ({ ctx, input }) => {
    const rows = await ctx.tx
      .select(locationColumns)
      .from(storageLocations)
      .where(
        and(eq(storageLocations.id, input.id), eq(storageLocations.householdId, ctx.householdId)),
      );
    return assertFound(rows[0]);
  }),
});

export const appRouter = router({
  account,
  preferences,
  storage,
  ingredients: ingredientsRouter,
  pantry: pantryRouter,
  recipes: recipesRouter,
  suggestions: suggestionsRouter,
  shopping: shoppingRouter,
  cooking: cookingRouter,
  equipment: equipmentRouter,
  catalog: catalogRouter,
});
export type AppRouter = typeof appRouter;
export const createCaller = createCallerFactory(appRouter);
