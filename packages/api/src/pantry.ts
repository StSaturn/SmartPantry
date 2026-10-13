import { TRPCError } from "@trpc/server";
import { and, desc, eq, isNull, count, or } from "drizzle-orm";
import {
  cookingDeductions,
  ingredients,
  inventoryEvents,
  pantryItems,
  storageLocations,
  type Db,
} from "@smartpantry/database";
import {
  adjustStoredQuantity,
  applyInventoryEvent,
  classifyEdit,
  diffItemState,
  invertChange,
  matchIngredient,
  parseQuantity,
  resolveAmbiguousOunce,
  toStoredQuantity,
  withFullness,
  type FullnessBand,
  type IngredientRef,
  type InventoryChange,
  type InventoryEventType,
  type PantryCategory,
  type PantryItemState,
  type StoredQuantity,
} from "@smartpantry/domain";
import { assertFound } from "./authz";
import { authedProcedure, householdProcedure, router } from "./trpc";
import {
  MAX_PANTRY_ITEMS,
  adjustItemInput,
  byIdInput,
  createItemInput,
  listItemsInput,
  undoInput,
  updateItemInput,
} from "./validation";

type ItemRow = typeof pantryItems.$inferSelect;

export interface PantryItemDTO {
  id: string;
  name: string;
  category: PantryCategory;
  locationId: string;
  ingredientId: string | null;
  /** False for free-text items that match no seeded ingredient. */
  linked: boolean;
  quantity: StoredQuantity;
  expiryDate: string | null;
  notes: string | null;
  archived: boolean;
  updatedAt: string;
}

const err = (code: TRPCError["code"], message: string) => new TRPCError({ code, message });

function rowToState(row: ItemRow): PantryItemState {
  return {
    name: row.name,
    category: row.category,
    locationId: row.locationId,
    ingredientId: row.ingredientId,
    quantity: {
      value: row.quantityValue, // decimal string, never converted to a number
      unit: row.quantityUnit,
      displayUnit: row.displayUnit,
      fullness: row.fullness,
      originalText: row.originalText,
      confidence: row.confidence,
      issues: row.quantityIssues as StoredQuantity["issues"],
    },
    expiryDate: row.expiryDate,
    notes: row.notes,
    archived: row.archivedAt !== null,
  };
}

function toDTO(row: ItemRow): PantryItemDTO {
  const s = rowToState(row);
  return {
    id: row.id,
    ...s,
    linked: s.ingredientId !== null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function stateColumns(s: PantryItemState, now: Date) {
  return {
    name: s.name,
    category: s.category,
    locationId: s.locationId,
    ingredientId: s.ingredientId,
    quantityValue: s.quantity.value,
    quantityUnit: s.quantity.unit,
    displayUnit: s.quantity.displayUnit,
    fullness: s.quantity.fullness,
    originalText: s.quantity.originalText,
    confidence: s.quantity.confidence,
    quantityIssues: s.quantity.issues,
    expiryDate: s.expiryDate,
    notes: s.notes,
    archivedAt: s.archived ? now : null,
    updatedAt: now,
  };
}

function buildQuantity(
  amount: string,
  fullness: string | undefined,
  ounceKind: "mass" | "fluid" | undefined,
): StoredQuantity {
  let q = parseQuantity(amount);
  if (ounceKind !== undefined) {
    const resolved = resolveAmbiguousOunce(q, ounceKind);
    if (resolved.ok) q = resolved.value;
  }
  return toStoredQuantity(withFullness(q, fullness as FullnessBand | undefined));
}

async function loadIngredients(tx: Db): Promise<IngredientRef[]> {
  const rows = await tx.select().from(ingredients).orderBy(ingredients.name);
  return rows.map((r) => ({ id: r.id, name: r.name, category: r.category, aliases: r.aliases }));
}

async function requireLocation(tx: Db, householdId: string, locationId: string) {
  const rows = await tx
    .select({ id: storageLocations.id })
    .from(storageLocations)
    .where(and(eq(storageLocations.id, locationId), eq(storageLocations.householdId, householdId)));
  assertFound(rows[0]);
}

async function recordEvent(
  tx: Db,
  access: { householdId: string; profileId: string },
  itemId: string,
  type: InventoryEventType,
  change: Pick<InventoryChange, "before" | "after">,
  state: PantryItemState,
  revertsEventId: string | null = null,
  at: Date,
): Promise<string> {
  const touchesQuantity = change.after.quantity !== undefined;
  const [row] = await tx
    .insert(inventoryEvents)
    .values({
      householdId: access.householdId,
      actorUserId: access.profileId,
      pantryItemId: itemId,
      eventType: type,
      payload: { before: change.before, after: change.after },
      revertsEventId,
      // Explicit, like cooking events: the database default is the transaction START time,
      // which is taken before a request waits for the item lock and so can sort an edit
      // before the change it actually followed.
      occurredAt: at,
      createdAt: at,
      quantityValue: touchesQuantity ? state.quantity.value : null,
      quantityUnit: touchesQuantity ? state.quantity.unit : null,
      originalText: touchesQuantity ? state.quantity.originalText : null,
      confidence: touchesQuantity ? state.quantity.confidence : null,
    })
    .returning({ id: inventoryEvents.id });
  return assertFound(row).id;
}

async function lockItem(tx: Db, householdId: string, id: string): Promise<ItemRow> {
  const rows = await tx
    .select()
    .from(pantryItems)
    .where(and(eq(pantryItems.id, id), eq(pantryItems.householdId, householdId)))
    .for("update");
  return assertFound(rows[0]);
}

/** Persists a new state for an item and writes the event in the same transaction. */
async function commitChange(
  tx: Db,
  access: { householdId: string; profileId: string },
  row: ItemRow,
  next: PantryItemState,
  type: InventoryEventType,
  change: Pick<InventoryChange, "before" | "after">,
  revertsEventId: string | null = null,
): Promise<{ item: PantryItemDTO; eventId: string }> {
  // Taken after the caller locked the item, and used for both the row and its event.
  const now = new Date();
  const [updated] = await tx
    .update(pantryItems)
    .set(stateColumns(next, now))
    .where(and(eq(pantryItems.id, row.id), eq(pantryItems.householdId, access.householdId)))
    .returning();
  const eventId = await recordEvent(tx, access, row.id, type, change, next, revertsEventId, now);
  return { item: toDTO(assertFound(updated)), eventId };
}

const ingredientsRouter = router({
  /** Shared seed list (no household data). The client matches names with the domain package. */
  list: authedProcedure.query(async ({ ctx }) => loadIngredients(ctx.tx as Db)),
});

export const pantryRouter = router({
  list: householdProcedure.input(listItemsInput).query(async ({ ctx, input }) => {
    const rows = await ctx.tx
      .select()
      .from(pantryItems)
      .where(
        input.includeArchived
          ? eq(pantryItems.householdId, ctx.householdId)
          : and(eq(pantryItems.householdId, ctx.householdId), isNull(pantryItems.archivedAt)),
      )
      .orderBy(pantryItems.name)
      .limit(MAX_PANTRY_ITEMS);
    return rows.map(toDTO);
  }),

  create: householdProcedure.input(createItemInput).mutation(async ({ ctx, input }) => {
    await requireLocation(ctx.tx, ctx.householdId, input.locationId);
    const [{ n } = { n: 0 }] = await ctx.tx
      .select({ n: count() })
      .from(pantryItems)
      .where(eq(pantryItems.householdId, ctx.householdId));
    if (n >= MAX_PANTRY_ITEMS) throw err("BAD_REQUEST", "LIST_LIMIT_REACHED");

    const catalog = await loadIngredients(ctx.tx);
    let ingredient: IngredientRef | null = null;
    if (input.ingredientId !== undefined && input.ingredientId !== null) {
      ingredient = catalog.find((i) => i.id === input.ingredientId) ?? null;
      if (!ingredient) throw err("BAD_REQUEST", "UNKNOWN_INGREDIENT");
    } else if (input.ingredientId === undefined) {
      ingredient = matchIngredient(input.name, catalog).exact; // exact name/alias only
    }

    const state: PantryItemState = {
      name: input.name,
      category: input.category ?? ingredient?.category ?? "other",
      locationId: input.locationId,
      ingredientId: ingredient?.id ?? null,
      quantity: buildQuantity(input.amount, input.fullness, input.ounceKind),
      expiryDate: input.expiryDate ?? null,
      notes: input.notes && input.notes !== "" ? input.notes : null,
      archived: false,
    };
    const now = new Date();
    const [row] = await ctx.tx
      .insert(pantryItems)
      .values({
        householdId: ctx.householdId,
        createdBy: ctx.profileId,
        ...stateColumns(state, now),
      })
      .returning();
    const created = assertFound(row);
    const eventId = await recordEvent(
      ctx.tx,
      ctx,
      created.id,
      "add",
      { before: {}, after: state },
      state,
      null,
      now,
    );
    return { item: toDTO(created), eventId };
  }),

  update: householdProcedure.input(updateItemInput).mutation(async ({ ctx, input }) => {
    const row = await lockItem(ctx.tx, ctx.householdId, input.id);
    if (row.archivedAt !== null) throw err("CONFLICT", "ARCHIVED");
    const prev = rowToState(row);
    const next: PantryItemState = { ...prev };
    if (input.name !== undefined) next.name = input.name;
    if (input.category !== undefined) next.category = input.category;
    if (input.locationId !== undefined && input.locationId !== prev.locationId) {
      await requireLocation(ctx.tx, ctx.householdId, input.locationId);
      next.locationId = input.locationId;
    }
    if (input.ingredientId !== undefined) {
      if (input.ingredientId === null) next.ingredientId = null;
      else {
        const found = (await loadIngredients(ctx.tx)).find((i) => i.id === input.ingredientId);
        if (!found) throw err("BAD_REQUEST", "UNKNOWN_INGREDIENT");
        next.ingredientId = found.id;
      }
    }
    if (input.amount !== undefined) {
      next.quantity = buildQuantity(input.amount, input.fullness, input.ounceKind);
    } else if (input.fullness !== undefined && prev.quantity.value === null) {
      // Only a number-less item can take a fullness band; an exact amount stays exact.
      next.quantity = {
        ...prev.quantity,
        fullness: input.fullness as FullnessBand,
        confidence: "estimated",
        issues: ["fullness_only"],
      };
    }
    if (input.expiryDate !== undefined) next.expiryDate = input.expiryDate;
    if (input.notes !== undefined)
      next.notes = input.notes && input.notes !== "" ? input.notes : null;

    const diff = diffItemState(prev, next);
    if (Object.keys(diff.after).length === 0) return { item: toDTO(row), eventId: null };
    return commitChange(ctx.tx, ctx, row, next, classifyEdit(diff.after), diff);
  }),

  adjust: householdProcedure.input(adjustItemInput).mutation(async ({ ctx, input }) => {
    const row = await lockItem(ctx.tx, ctx.householdId, input.id);
    if (row.archivedAt !== null) throw err("CONFLICT", "ARCHIVED");
    const prev = rowToState(row);
    const adjusted = adjustStoredQuantity(prev.quantity, input.direction === "up" ? 1 : -1);
    if (!adjusted.ok) throw err("BAD_REQUEST", "NOT_ADJUSTABLE");
    const next = { ...prev, quantity: adjusted.value };
    const diff = diffItemState(prev, next);
    if (Object.keys(diff.after).length === 0) return { item: toDTO(row), eventId: null };
    return commitChange(ctx.tx, ctx, row, next, "adjust", diff);
  }),

  archive: householdProcedure.input(byIdInput).mutation(async ({ ctx, input }) => {
    const row = await lockItem(ctx.tx, ctx.householdId, input.id);
    if (row.archivedAt !== null) return { item: toDTO(row), eventId: null };
    const next = { ...rowToState(row), archived: true };
    return commitChange(ctx.tx, ctx, row, next, "archive", {
      before: { archived: false },
      after: { archived: true },
    });
  }),

  restore: householdProcedure.input(byIdInput).mutation(async ({ ctx, input }) => {
    const row = await lockItem(ctx.tx, ctx.householdId, input.id);
    if (row.archivedAt === null) return { item: toDTO(row), eventId: null };
    const next = { ...rowToState(row), archived: false };
    return commitChange(ctx.tx, ctx, row, next, "restore", {
      before: { archived: true },
      after: { archived: false },
    });
  }),

  /** Undoes the item's most recent change. Older changes are not undone out of order. */
  undo: householdProcedure.input(undoInput).mutation(async ({ ctx, input }) => {
    const found = await ctx.tx
      .select()
      .from(inventoryEvents)
      .where(
        and(
          eq(inventoryEvents.id, input.eventId),
          eq(inventoryEvents.householdId, ctx.householdId),
        ),
      );
    const event = assertFound(found[0]);
    if (event.pantryItemId === null) throw err("NOT_FOUND", "NOT_FOUND");
    // A cook owns its events: its consume events and the corrections written by its undo.
    const owned = await ctx.tx
      .select({ id: cookingDeductions.id })
      .from(cookingDeductions)
      .where(
        and(
          eq(cookingDeductions.householdId, ctx.householdId),
          or(
            eq(cookingDeductions.consumeEventId, event.id),
            eq(cookingDeductions.revertEventId, event.id),
          ),
        ),
      )
      .limit(1);
    if (owned.length > 0) throw err("CONFLICT", "USE_COOK_UNDO");
    const row = await lockItem(ctx.tx, ctx.householdId, event.pantryItemId);
    const latest = await ctx.tx
      .select({ id: inventoryEvents.id })
      .from(inventoryEvents)
      .where(
        and(
          eq(inventoryEvents.pantryItemId, row.id),
          eq(inventoryEvents.householdId, ctx.householdId),
        ),
      )
      .orderBy(desc(inventoryEvents.occurredAt), desc(inventoryEvents.createdAt))
      .limit(1);
    if (latest[0]?.id !== event.id) throw err("CONFLICT", "NOT_LATEST");

    const payload = event.payload as {
      before?: Partial<PantryItemState>;
      after?: Partial<PantryItemState>;
    };
    const inverse = invertChange({
      type: event.eventType as InventoryChange["type"],
      before: payload.before ?? {},
      after: payload.after ?? {},
    });
    const next = applyInventoryEvent(rowToState(row), inverse);
    if (!next.ok) throw err("CONFLICT", "CANNOT_UNDO");
    return commitChange(ctx.tx, ctx, row, next.value, inverse.type, inverse, event.id);
  }),

  events: householdProcedure.input(byIdInput).query(async ({ ctx, input }) => {
    await lockItemRead(ctx.tx, ctx.householdId, input.id);
    const rows = await ctx.tx
      .select()
      .from(inventoryEvents)
      .where(
        and(
          eq(inventoryEvents.pantryItemId, input.id),
          eq(inventoryEvents.householdId, ctx.householdId),
        ),
      )
      .orderBy(inventoryEvents.occurredAt, inventoryEvents.createdAt);
    return rows.map((e) => ({
      id: e.id,
      type: e.eventType,
      occurredAt: e.occurredAt.toISOString(),
      byMe: e.actorUserId === ctx.profileId,
      changed: Object.keys((e.payload as { after?: object }).after ?? {}),
      revertsEventId: e.revertsEventId,
    }));
  }),
});

async function lockItemRead(tx: Db, householdId: string, id: string) {
  const rows = await tx
    .select({ id: pantryItems.id })
    .from(pantryItems)
    .where(and(eq(pantryItems.id, id), eq(pantryItems.householdId, householdId)));
  assertFound(rows[0]);
}

export { ingredientsRouter };
