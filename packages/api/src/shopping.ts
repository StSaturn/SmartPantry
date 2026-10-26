import { TRPCError } from "@trpc/server";
import { and, asc, count, eq, or } from "drizzle-orm";
import {
  ingredients,
  preferenceProfiles,
  recipeIngredients,
  recipeVersions,
  recipes,
  shoppingAddRequests,
  shoppingListItems,
  shoppingLists,
  type Db,
} from "@smartpantry/database";
import {
  NO_QUANTITY,
  addSource,
  canonicalShoppingAddInput,
  findMergeTarget,
  matchIngredient,
  mergeQuantities,
  previewShortfall,
  quantityFromAmountText,
  quantityFromBase,
  type IngredientRef,
  type MeasurementSystem,
  type ShoppingQuantity,
  type ShoppingSource,
} from "@smartpantry/domain";
import { assertFound } from "./authz";
import { busy, setLockTimeout, sha256 } from "./cooking";
import { loadHouseholdContext, toMatchLines } from "./suggestions";
import { householdProcedure, router } from "./trpc";
import {
  MAX_SHOPPING_ITEMS,
  addFromRecipeInput,
  addManualInput,
  byIdInput,
  setCheckedInput,
  shoppingPreviewInput,
  updateShoppingItemInput,
} from "./validation";

// Nothing here talks to a store or leaves the household. Contents are never logged.

type ItemRow = typeof shoppingListItems.$inferSelect;
type Access = { householdId: string; profileId: string };

const fail = (code: TRPCError["code"], message: string) => new TRPCError({ code, message });

export interface ShoppingItemDTO {
  id: string;
  name: string;
  ingredientId: string | null;
  quantity: ShoppingQuantity;
  checked: boolean;
  edited: boolean;
  sources: ShoppingSource[];
  updatedAt: string;
}

function quantityOf(row: ItemRow): ShoppingQuantity {
  return {
    value: row.quantityValue, // decimal string
    unit: row.quantityUnit,
    unitWord: row.unitWord,
    approximate: row.approximate,
    originalText: row.originalText,
  };
}

function toDTO(row: ItemRow): ShoppingItemDTO {
  return {
    id: row.id,
    name: row.name,
    ingredientId: row.ingredientId,
    quantity: quantityOf(row),
    checked: row.checked,
    edited: row.edited,
    sources: row.sources,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function quantityColumns(q: ShoppingQuantity) {
  return {
    quantityValue: q.value,
    quantityUnit: q.unit as "g" | "ml" | "each" | null,
    unitWord: q.unitWord,
    approximate: q.approximate,
    originalText: q.originalText,
  };
}

async function loadCatalog(tx: Db): Promise<IngredientRef[]> {
  const rows = await tx.select().from(ingredients);
  return rows.map((r) => ({ id: r.id, name: r.name, category: r.category, aliases: r.aliases }));
}

function parseAmount(text: string | undefined): ShoppingQuantity {
  const parsed = quantityFromAmountText(text ?? "");
  if (!parsed.ok) throw fail("BAD_REQUEST", `AMOUNT_${parsed.error.toUpperCase()}:0`);
  return parsed.value;
}

/** The household's one list, created on first use and locked while it is changed. */
async function lockedList(tx: Db, access: Access) {
  await tx.insert(shoppingLists).values({ householdId: access.householdId }).onConflictDoNothing();
  const rows = await tx
    .select()
    .from(shoppingLists)
    .where(eq(shoppingLists.householdId, access.householdId))
    .for("update");
  return assertFound(rows[0]);
}

async function lockItem(tx: Db, householdId: string, id: string): Promise<ItemRow> {
  const rows = await tx
    .select()
    .from(shoppingListItems)
    .where(and(eq(shoppingListItems.id, id), eq(shoppingListItems.householdId, householdId)))
    .for("update");
  return assertFound(rows[0]);
}

/** Loads a readable recipe's current lines and runs the shortfall for the household. */
async function previewFor(
  tx: Db,
  householdId: string,
  recipeId: string,
  servings: number | undefined,
) {
  const found = await tx
    .select({ recipe: recipes, version: recipeVersions })
    .from(recipes)
    .innerJoin(recipeVersions, eq(recipeVersions.id, recipes.currentVersionId))
    .where(
      and(
        eq(recipes.id, recipeId),
        or(eq(recipes.visibility, "curated"), eq(recipes.householdId, householdId)),
      ),
    );
  const { recipe, version } = assertFound(found[0]);
  const lines = await tx
    .select()
    .from(recipeIngredients)
    .where(eq(recipeIngredients.versionId, version.id))
    .orderBy(asc(recipeIngredients.position));
  const household = await loadHouseholdContext(tx, householdId);
  const target = servings ?? version.baseServings;
  const preview = previewShortfall(
    toMatchLines(lines),
    household.pantry,
    version.baseServings,
    target,
    household.system,
  );
  return { recipe, version, servings: target, preview, system: household.system };
}

export const shoppingRouter = router({
  /** Reads the list without creating it. */
  get: householdProcedure.query(async ({ ctx }) => {
    const [prefs] = await ctx.tx
      .select({ system: preferenceProfiles.measurementSystem })
      .from(preferenceProfiles)
      .where(eq(preferenceProfiles.householdId, ctx.householdId));
    const rows = await ctx.tx
      .select()
      .from(shoppingListItems)
      .where(eq(shoppingListItems.householdId, ctx.householdId))
      .orderBy(
        asc(shoppingListItems.checked),
        asc(shoppingListItems.name),
        asc(shoppingListItems.createdAt),
      );
    return {
      measurementSystem: (prefs?.system ?? "us_customary") as MeasurementSystem,
      items: rows.map(toDTO),
    };
  }),

  /** The review step. Read-only: nothing is saved until addFromRecipe is called. */
  preview: householdProcedure.input(shoppingPreviewInput).query(async ({ ctx, input }) => {
    const r = await previewFor(ctx.tx, ctx.householdId, input.recipeId, input.servings);
    return {
      recipeId: r.recipe.id,
      title: r.version.title,
      baseServings: r.version.baseServings,
      servings: r.servings,
      measurementSystem: r.system,
      offered: r.preview.offered,
      covered: r.preview.covered,
      summary: r.preview.summary,
    };
  }),

  /**
   * Adds exactly the confirmed lines, recomputed on the server, merging where D21 allows.
   * Once per idempotency key: a repeat returns the recorded counts and writes nothing.
   */
  addFromRecipe: householdProcedure.input(addFromRecipeInput).mutation(({ ctx, input }) =>
    busy(async () => {
      const tx = ctx.tx;
      await setLockTimeout(tx);
      const fingerprint = sha256(
        canonicalShoppingAddInput(input.recipeId, input.servings, input.positions),
      );
      // A recorded key is answered from the record alone, before anything is recomputed.
      const replay = async () => {
        const [found] = await tx
          .select()
          .from(shoppingAddRequests)
          .where(
            and(
              eq(shoppingAddRequests.householdId, ctx.householdId),
              eq(shoppingAddRequests.idempotencyKey, input.idempotencyKey),
            ),
          );
        if (found === undefined) return null;
        if (found.requestFingerprint !== fingerprint) throw fail("CONFLICT", "KEY_REUSED");
        return { added: found.added, merged: found.merged, replayed: true };
      };
      const first = await replay();
      if (first !== null) return first;

      const r = await previewFor(tx, ctx.householdId, input.recipeId, input.servings);
      const chosen = [...new Set(input.positions)];
      const selected = chosen.map((position) =>
        r.preview.offered.find((l) => l.position === position),
      );
      if (selected.some((l) => l === undefined)) throw fail("BAD_REQUEST", "NOT_OFFERED");

      const list = await lockedList(tx, ctx);
      // A same-key request that waited on the list lock finds the winner's record here.
      const raced = await replay();
      if (raced !== null) return raced;
      const existing = await tx
        .select()
        .from(shoppingListItems)
        .where(eq(shoppingListItems.listId, list.id))
        .orderBy(asc(shoppingListItems.createdAt));
      const working = existing.map((row) => ({
        row,
        id: row.id,
        name: row.name,
        ingredientId: row.ingredientId,
        quantity: quantityOf(row),
        checked: row.checked,
      }));
      if (working.length + selected.length > MAX_SHOPPING_ITEMS)
        throw fail("BAD_REQUEST", "LIST_LIMIT_REACHED");

      const source: ShoppingSource = {
        recipeId: r.recipe.id,
        title: r.version.title,
        servings: r.servings,
      };
      let added = 0;
      let merged = 0;
      for (const line of selected) {
        if (!line) continue;
        const quantity: ShoppingQuantity = line.amount
          ? quantityFromBase(line.amount, {
              unitWord: line.unitWord,
              approximate: line.kind === "approximate",
            })
          : { ...NO_QUANTITY, originalText: line.display };
        const target = findMergeTarget(working, {
          name: line.name,
          ingredientId: line.ingredientId,
          quantity,
        });
        if (target) {
          const combined = mergeQuantities(target.quantity, quantity);
          if (!combined) continue;
          const sources = addSource(target.row.sources, source);
          const [updated] = await tx
            .update(shoppingListItems)
            .set({ ...quantityColumns(combined), sources, updatedAt: new Date() })
            .where(
              and(
                eq(shoppingListItems.id, target.id),
                eq(shoppingListItems.householdId, ctx.householdId),
              ),
            )
            .returning();
          target.quantity = combined;
          target.row = assertFound(updated);
          merged += 1;
        } else {
          const [row] = await tx
            .insert(shoppingListItems)
            .values({
              householdId: ctx.householdId,
              listId: list.id,
              name: line.name,
              ingredientId: line.ingredientId,
              ...quantityColumns(quantity),
              sources: [source],
              createdBy: ctx.profileId,
            })
            .returning();
          const created = assertFound(row);
          working.push({
            row: created,
            id: created.id,
            name: created.name,
            ingredientId: created.ingredientId,
            quantity,
            checked: false,
          });
          added += 1;
        }
      }
      await tx
        .update(shoppingLists)
        .set({ updatedAt: new Date() })
        .where(eq(shoppingLists.id, list.id));

      await tx.insert(shoppingAddRequests).values({
        householdId: ctx.householdId,
        idempotencyKey: input.idempotencyKey,
        requestFingerprint: fingerprint,
        added,
        merged,
        createdBy: ctx.profileId,
      });
      return { added, merged, replayed: false };
    }),
  ),

  /** A manual item is always its own line. */
  addManual: householdProcedure.input(addManualInput).mutation(async ({ ctx, input }) => {
    const quantity = parseAmount(input.amount);
    const list = await lockedList(ctx.tx, ctx);
    const [{ n } = { n: 0 }] = await ctx.tx
      .select({ n: count() })
      .from(shoppingListItems)
      .where(eq(shoppingListItems.listId, list.id));
    if (n >= MAX_SHOPPING_ITEMS) throw fail("BAD_REQUEST", "LIST_LIMIT_REACHED");
    const ingredientId = matchIngredient(input.name, await loadCatalog(ctx.tx)).exact?.id ?? null;
    const [row] = await ctx.tx
      .insert(shoppingListItems)
      .values({
        householdId: ctx.householdId,
        listId: list.id,
        name: input.name,
        ingredientId,
        ...quantityColumns(quantity),
        sources: [],
        createdBy: ctx.profileId,
      })
      .returning();
    return toDTO(assertFound(row));
  }),

  updateItem: householdProcedure.input(updateShoppingItemInput).mutation(async ({ ctx, input }) => {
    const row = await lockItem(ctx.tx, ctx.householdId, input.id);
    const patch: Partial<typeof shoppingListItems.$inferInsert> = {};
    if (input.name !== undefined && input.name !== row.name) {
      patch.name = input.name;
      patch.ingredientId = matchIngredient(input.name, await loadCatalog(ctx.tx)).exact?.id ?? null;
    }
    if (input.amount !== undefined)
      Object.assign(patch, quantityColumns(parseAmount(input.amount)));
    if (Object.keys(patch).length === 0) return toDTO(row);
    const [updated] = await ctx.tx
      .update(shoppingListItems)
      .set({ ...patch, edited: true, updatedAt: new Date() })
      .where(
        and(eq(shoppingListItems.id, row.id), eq(shoppingListItems.householdId, ctx.householdId)),
      )
      .returning();
    return toDTO(assertFound(updated));
  }),

  /** Checking marks the list only; it never changes the pantry (D23). */
  setChecked: householdProcedure.input(setCheckedInput).mutation(async ({ ctx, input }) => {
    const row = await lockItem(ctx.tx, ctx.householdId, input.id);
    if (row.checked === input.checked) return toDTO(row);
    const [updated] = await ctx.tx
      .update(shoppingListItems)
      .set({
        checked: input.checked,
        checkedAt: input.checked ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(
        and(eq(shoppingListItems.id, row.id), eq(shoppingListItems.householdId, ctx.householdId)),
      )
      .returning();
    return toDTO(assertFound(updated));
  }),

  removeItem: householdProcedure.input(byIdInput).mutation(async ({ ctx, input }) => {
    const removed = await ctx.tx
      .delete(shoppingListItems)
      .where(
        and(eq(shoppingListItems.id, input.id), eq(shoppingListItems.householdId, ctx.householdId)),
      )
      .returning({ id: shoppingListItems.id });
    assertFound(removed[0]);
    return { id: input.id };
  }),

  clearChecked: householdProcedure.mutation(async ({ ctx }) => {
    const removed = await ctx.tx
      .delete(shoppingListItems)
      .where(
        and(
          eq(shoppingListItems.householdId, ctx.householdId),
          eq(shoppingListItems.checked, true),
        ),
      )
      .returning({ id: shoppingListItems.id });
    return { removed: removed.length };
  }),
});
