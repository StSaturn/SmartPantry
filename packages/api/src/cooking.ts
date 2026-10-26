import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, isNull, or, sql } from "drizzle-orm";
import {
  cookingDeductions,
  cookingRecords,
  inventoryEvents,
  pantryItems,
  preferenceProfiles,
  recipeIngredients,
  recipeVersions,
  recipes,
  type Db,
} from "@smartpantry/database";
import {
  D,
  applyInventoryEvent,
  canonicalCookInput,
  describeStoredQuantity,
  diffItemState,
  formatBaseAmount,
  invertChange,
  mergeAllocations,
  proposeDeductions,
  validateCook,
  type DeductionItem,
  type DeductionPreview,
  type LockedItem,
  type MeasurementSystem,
  type PantryItemState,
  type StoredQuantity,
  type UnitId,
} from "@smartpantry/domain";
import { assertFound } from "./authz";
import { toMatchLines } from "./suggestions";
import { householdProcedure, router } from "./trpc";
import { byIdInput, confirmCookInput, cookingPreviewInput } from "./validation";

// A proposal changes nothing. Only `confirm` writes, and only what the user approved.
// Pantry and recipe contents are never logged; failures carry stable codes only.

type ItemRow = typeof pantryItems.$inferSelect;
type EventRow = typeof inventoryEvents.$inferSelect;
type CookRow = typeof cookingRecords.$inferSelect;
type Access = { householdId: string; profileId: string };

const fail = (code: TRPCError["code"], message: string) => new TRPCError({ code, message });

const compareId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function quantityOf(row: ItemRow): StoredQuantity {
  return {
    value: row.quantityValue, // decimal string, never a number
    unit: row.quantityUnit,
    displayUnit: row.displayUnit,
    fullness: row.fullness,
    originalText: row.originalText,
    confidence: row.confidence,
    issues: row.quantityIssues as StoredQuantity["issues"],
  };
}

function stateOf(row: ItemRow): PantryItemState {
  return {
    name: row.name,
    category: row.category,
    locationId: row.locationId,
    ingredientId: row.ingredientId,
    quantity: quantityOf(row),
    expiryDate: row.expiryDate,
    notes: row.notes,
    archived: row.archivedAt !== null,
  };
}

function quantityColumns(q: StoredQuantity) {
  return {
    quantityValue: q.value,
    quantityUnit: q.unit,
    displayUnit: q.displayUnit,
    fullness: q.fullness,
    originalText: q.originalText,
    confidence: q.confidence,
    quantityIssues: q.issues,
  };
}

/** True when Postgres gave up waiting for a row lock (SQLSTATE 55P03). */
function isLockTimeout(e: unknown): boolean {
  const cause = (e as { cause?: { code?: string; message?: string } } | undefined)?.cause;
  const code = cause?.code ?? (e as { code?: string } | undefined)?.code;
  return code === "55P03" || /lock timeout/i.test(String(cause?.message ?? ""));
}

/** One item at a time, in the order given (ascending id), so competing requests cannot deadlock. */
async function lockItemsInOrder(tx: Db, householdId: string, ids: readonly string[]) {
  const locked = new Map<string, ItemRow>();
  for (const id of ids) {
    let rows: ItemRow[];
    try {
      rows = await tx
        .select()
        .from(pantryItems)
        .where(and(eq(pantryItems.id, id), eq(pantryItems.householdId, householdId)))
        .for("update");
    } catch (e) {
      if (isLockTimeout(e)) throw fail("CONFLICT", "BUSY");
      throw e;
    }
    locked.set(id, assertFound(rows[0]));
  }
  return locked;
}

/** Any lock wait that times out becomes a retryable BUSY, wherever in the request it happened. */
export async function busy<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (isLockTimeout(e)) throw fail("CONFLICT", "BUSY");
    throw e;
  }
}

export const setLockTimeout = (tx: Db) => tx.execute(sql`set local lock_timeout = '5s'`);

// ---- Reading --------------------------------------------------------------------

async function measurementSystemOf(tx: Db, householdId: string): Promise<MeasurementSystem> {
  const [prefs] = await tx
    .select({ system: preferenceProfiles.measurementSystem })
    .from(preferenceProfiles)
    .where(eq(preferenceProfiles.householdId, householdId));
  return (prefs?.system ?? "us_customary") as MeasurementSystem;
}

/** A recipe version the household may read: curated, or its own. */
async function readableVersion(tx: Db, householdId: string, versionId: string) {
  const found = await tx
    .select({ recipe: recipes, version: recipeVersions })
    .from(recipeVersions)
    .innerJoin(recipes, eq(recipes.id, recipeVersions.recipeId))
    .where(
      and(
        eq(recipeVersions.id, versionId),
        or(eq(recipes.visibility, "curated"), eq(recipes.householdId, householdId)),
      ),
    );
  return assertFound(found[0]);
}

async function versionLines(tx: Db, versionId: string) {
  return tx
    .select()
    .from(recipeIngredients)
    .where(eq(recipeIngredients.versionId, versionId))
    .orderBy(asc(recipeIngredients.position));
}

export interface CookItemInfo {
  id: string;
  name: string;
  unit: UnitId;
  /** What the pantry holds now, a decimal string in `unit`. */
  available: string;
  display: string;
}

export interface CookingPreviewDTO {
  recipeId: string;
  recipeVersionId: string;
  title: string;
  baseServings: number;
  servings: number;
  measurementSystem: MeasurementSystem;
  lines: DeductionPreview["lines"];
  items: CookItemInfo[];
  summary: string;
}

export interface CookDeductionDTO {
  pantryItemId: string;
  name: string;
  eventId: string;
  /** What was used, in the user's measurement system. */
  amount: string;
  before: string;
  after: string;
}

export interface CookingRecordDTO {
  id: string;
  recipeVersionId: string;
  recipeId: string;
  title: string;
  servings: number;
  cookedAt: string;
  undone: boolean;
  undoneAt: string | null;
  deductions: CookDeductionDTO[];
  canUndo: boolean;
  /** Why undo is not available now. */
  undoBlockedReason: "changed" | "archived" | "undone" | null;
}

const sameValue = (a: string | null, b: string | null) =>
  a !== null && b !== null && new D(a).equals(new D(b));

async function latestEventId(tx: Db, householdId: string, itemId: string) {
  const rows = await tx
    .select({ id: inventoryEvents.id })
    .from(inventoryEvents)
    .where(
      and(eq(inventoryEvents.pantryItemId, itemId), eq(inventoryEvents.householdId, householdId)),
    )
    .orderBy(
      desc(inventoryEvents.occurredAt),
      desc(inventoryEvents.createdAt),
      desc(inventoryEvents.id),
    )
    .limit(1);
  return rows[0]?.id ?? null;
}

/** The consume events a cook wrote, found through its deduction rows, in item id order. */
async function consumeEventsOf(tx: Db, householdId: string, cookId: string): Promise<EventRow[]> {
  const rows = await tx
    .select({ event: inventoryEvents })
    .from(cookingDeductions)
    .innerJoin(inventoryEvents, eq(inventoryEvents.id, cookingDeductions.consumeEventId))
    .where(
      and(
        eq(cookingDeductions.cookingRecordId, cookId),
        eq(cookingDeductions.householdId, householdId),
      ),
    )
    .orderBy(asc(cookingDeductions.pantryItemId));
  return rows.map((r) => r.event);
}

type Payload = { before?: Partial<PantryItemState>; after?: Partial<PantryItemState> };

async function toRecordDTO(tx: Db, householdId: string, cook: CookRow): Promise<CookingRecordDTO> {
  const { recipe, version } = await readableVersion(tx, householdId, cook.recipeVersionId);
  const system = await measurementSystemOf(tx, householdId);
  const events = await consumeEventsOf(tx, householdId, cook.id);
  const deductions: CookDeductionDTO[] = [];
  let reason: CookingRecordDTO["undoBlockedReason"] = cook.undoneAt ? "undone" : null;
  for (const e of events) {
    if (e.pantryItemId === null) continue;
    const [item] = await tx
      .select()
      .from(pantryItems)
      .where(and(eq(pantryItems.id, e.pantryItemId), eq(pantryItems.householdId, householdId)));
    if (item === undefined) continue;
    const payload = e.payload as Payload;
    const before = payload.before?.quantity;
    const after = payload.after?.quantity;
    if (before?.value == null || after?.value == null || before.unit == null) continue;
    deductions.push({
      pantryItemId: item.id,
      name: item.name,
      eventId: e.id,
      amount: formatBaseAmount(new D(before.value).minus(after.value), before.unit, system),
      before: describeStoredQuantity(before).primary,
      after: describeStoredQuantity(after).primary,
    });
    if (reason === null) {
      if (item.archivedAt !== null) reason = "archived";
      else if (
        (await latestEventId(tx, householdId, item.id)) !== e.id ||
        !sameValue(item.quantityValue, after.value)
      )
        reason = "changed";
    }
  }
  return {
    id: cook.id,
    recipeVersionId: cook.recipeVersionId,
    recipeId: recipe.id,
    title: version.title,
    servings: cook.servings,
    cookedAt: cook.cookedAt.toISOString(),
    undone: cook.undoneAt !== null,
    undoneAt: cook.undoneAt?.toISOString() ?? null,
    deductions,
    canUndo: reason === null,
    undoBlockedReason: reason,
  };
}

// ---- Router ---------------------------------------------------------------------

export const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

export const cookingRouter = router({
  /** The review step. Read-only: nothing is saved until `confirm` is called. */
  preview: householdProcedure.input(cookingPreviewInput).query(async ({ ctx, input }) => {
    const found = await ctx.tx
      .select({ recipe: recipes, version: recipeVersions })
      .from(recipes)
      .innerJoin(recipeVersions, eq(recipeVersions.id, recipes.currentVersionId))
      .where(
        and(
          eq(recipes.id, input.recipeId),
          or(eq(recipes.visibility, "curated"), eq(recipes.householdId, ctx.householdId)),
        ),
      );
    const { recipe, version } = assertFound(found[0]);
    const lines = await versionLines(ctx.tx, version.id);
    const system = await measurementSystemOf(ctx.tx, ctx.householdId);
    const rows = await ctx.tx
      .select()
      .from(pantryItems)
      .where(and(eq(pantryItems.householdId, ctx.householdId), isNull(pantryItems.archivedAt)));
    const items: DeductionItem[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      ingredientId: r.ingredientId,
      archived: false,
      quantity: quantityOf(r),
      expiryDate: r.expiryDate,
      createdAt: r.createdAt.toISOString(),
    }));
    const servings = input.servings ?? version.baseServings;
    const preview = proposeDeductions(
      toMatchLines(lines),
      items,
      version.baseServings,
      servings,
      system,
    );
    const used = new Set(preview.lines.flatMap((l) => l.allocations.map((a) => a.pantryItemId)));
    const info: CookItemInfo[] = items
      .filter((i) => used.has(i.id))
      .map((i) => ({
        id: i.id,
        name: i.name,
        unit: i.quantity.unit as UnitId,
        available: i.quantity.value as string,
        display: describeStoredQuantity(i.quantity).primary,
      }));
    const dto: CookingPreviewDTO = {
      recipeId: recipe.id,
      recipeVersionId: version.id,
      title: version.title,
      baseServings: version.baseServings,
      servings,
      measurementSystem: system,
      lines: preview.lines,
      items: info,
      summary: preview.summary,
    };
    return dto;
  }),

  /** Applies exactly what the user approved, once per idempotency key. */
  confirm: householdProcedure.input(confirmCookInput).mutation(({ ctx, input }) =>
    busy(async () => {
      const tx = ctx.tx;
      await setLockTimeout(tx);
      const access: Access = { householdId: ctx.householdId, profileId: ctx.profileId };

      // Shape, duplicates, merge: pure checks that need no data.
      const pairKeys = new Set<string>();
      for (const a of input.allocations) {
        const key = `${a.position}:${a.pantryItemId}`;
        if (pairKeys.has(key)) throw fail("BAD_REQUEST", "DUPLICATE_ALLOCATION");
        pairKeys.add(key);
      }
      const merged = mergeAllocations(input.allocations);
      if (!merged.ok)
        throw fail(
          "BAD_REQUEST",
          merged.error === "unit_mismatch" ? "UNIT_MISMATCH" : "AMOUNT_INVALID",
        );
      const totals = merged.value;
      const fingerprint = sha256(canonicalCookInput(input.recipeVersionId, input.servings, totals));

      // A repeated request returns the original record and writes nothing.
      const replay = async (): Promise<CookRow | null> => {
        const rows = await tx
          .select()
          .from(cookingRecords)
          .where(
            and(
              eq(cookingRecords.householdId, access.householdId),
              eq(cookingRecords.idempotencyKey, input.idempotencyKey),
            ),
          );
        const existing = rows[0];
        if (existing === undefined) return null;
        if (existing.requestFingerprint !== fingerprint) throw fail("CONFLICT", "KEY_REUSED");
        return existing;
      };
      const first = await replay();
      if (first !== null) {
        return { record: await toRecordDTO(tx, access.householdId, first), replayed: true };
      }

      // The version must be readable and every named position must exist in it.
      const { version } = await readableVersion(tx, access.householdId, input.recipeVersionId);
      const lines = await versionLines(tx, version.id);
      const lineIngredient = new Map<number, string | null>(
        toMatchLines(lines).map((l) => [l.position, l.ingredientId]),
      );
      for (const a of input.allocations)
        if (!lineIngredient.has(a.position)) throw fail("BAD_REQUEST", "BAD_POSITION");

      // Claim the key. A concurrent request with the same key waits here for this one to
      // finish: after a commit it takes the replay branch, after a rollback it owns the key.
      const claim = () =>
        tx
          .insert(cookingRecords)
          .values({
            householdId: access.householdId,
            recipeVersionId: version.id,
            servings: input.servings,
            createdBy: access.profileId,
            idempotencyKey: input.idempotencyKey,
            requestFingerprint: fingerprint,
          })
          .onConflictDoNothing({
            target: [cookingRecords.householdId, cookingRecords.idempotencyKey],
          })
          .returning();
      let claimed = (await claim())[0];
      if (claimed === undefined) {
        const raced = await replay();
        if (raced !== null) {
          return { record: await toRecordDTO(tx, access.householdId, raced), replayed: true };
        }
        claimed = (await claim())[0];
        if (claimed === undefined) throw fail("INTERNAL_SERVER_ERROR", "INTERNAL");
      }
      const cook = claimed;

      // Lock every named item in ascending id order, then validate on the locked rows.
      const ids = totals.map((t) => t.pantryItemId);
      const rows = await lockItemsInOrder(tx, access.householdId, ids);
      const locked = new Map<string, LockedItem>(
        [...rows.values()].map((r) => [
          r.id,
          {
            id: r.id,
            ingredientId: r.ingredientId,
            archived: r.archivedAt !== null,
            quantity: quantityOf(r),
          },
        ]),
      );
      const checked = validateCook(
        totals,
        locked,
        input.allocations.map((a) => ({ position: a.position, pantryItemId: a.pantryItemId })),
        lineIngredient,
      );
      if (!checked.ok) {
        const map = {
          not_found: fail("NOT_FOUND", "NOT_FOUND"),
          archived: fail("CONFLICT", "ARCHIVED"),
          not_deductible: fail("BAD_REQUEST", "NOT_DEDUCTIBLE"),
          unit_mismatch: fail("BAD_REQUEST", "UNIT_MISMATCH"),
          not_positive: fail("BAD_REQUEST", "AMOUNT_NOT_POSITIVE"),
          too_precise: fail("BAD_REQUEST", "AMOUNT_TOO_PRECISE"),
          exceeds_quantity: fail("BAD_REQUEST", "EXCEEDS_QUANTITY"),
        } as const;
        throw map[checked.error.error];
      }

      // Timestamps are taken now, after the locks, because Postgres now() is the transaction start.
      const now = new Date();
      for (const step of checked.value) {
        const row = assertFound(rows.get(step.pantryItemId));
        const prev = stateOf(row);
        const next: PantryItemState = { ...prev, quantity: step.after };
        const diff = diffItemState(prev, next);
        await tx
          .update(pantryItems)
          .set({ ...quantityColumns(step.after), updatedAt: now })
          .where(and(eq(pantryItems.id, row.id), eq(pantryItems.householdId, access.householdId)));
        const [consume] = await tx
          .insert(inventoryEvents)
          .values({
            householdId: access.householdId,
            actorUserId: access.profileId,
            pantryItemId: row.id,
            eventType: "consume",
            payload: { before: diff.before, after: diff.after },
            quantityValue: step.after.value,
            quantityUnit: step.after.unit,
            originalText: step.after.originalText,
            confidence: step.after.confidence,
            occurredAt: now,
            createdAt: now,
          })
          .returning({ id: inventoryEvents.id });
        // The database checks, at commit, that these rows match the event and the pantry.
        await tx.insert(cookingDeductions).values({
          householdId: access.householdId,
          cookingRecordId: cook.id,
          pantryItemId: row.id,
          consumeEventId: assertFound(consume).id,
          unit: step.after.unit as "g" | "ml" | "each",
          beforeValue: step.before.value as string,
          afterValue: step.after.value as string,
        });
      }
      return { record: await toRecordDTO(tx, access.householdId, cook), replayed: false };
    }),
  ),

  /** The confirmation and undo screen. */
  get: householdProcedure.input(byIdInput).query(async ({ ctx, input }) => {
    const rows = await ctx.tx
      .select()
      .from(cookingRecords)
      .where(and(eq(cookingRecords.id, input.id), eq(cookingRecords.householdId, ctx.householdId)));
    return toRecordDTO(ctx.tx, ctx.householdId, assertFound(rows[0]));
  }),

  /** Whole-cook undo: all of it or none of it. */
  undo: householdProcedure.input(byIdInput).mutation(({ ctx, input }) =>
    busy(async () => {
      const tx = ctx.tx;
      await setLockTimeout(tx);
      const access: Access = { householdId: ctx.householdId, profileId: ctx.profileId };
      const readCook = async (lock: boolean): Promise<CookRow | undefined> => {
        const query = tx
          .select()
          .from(cookingRecords)
          .where(
            and(
              eq(cookingRecords.id, input.id),
              eq(cookingRecords.householdId, access.householdId),
            ),
          );
        if (!lock) return (await query)[0];
        try {
          return (await query.for("update"))[0];
        } catch (e) {
          if (isLockTimeout(e)) throw fail("CONFLICT", "BUSY");
          throw e;
        }
      };
      const current = assertFound(await readCook(false));
      if (current.undoneAt !== null) {
        return { record: await toRecordDTO(tx, access.householdId, current), changed: false };
      }
      // The update policy only exposes a cook that is not yet undone, so a cook undone by a
      // request that held the lock first comes back empty here: report it, change nothing.
      const cook = await readCook(true);
      if (cook === undefined) {
        const done = assertFound(await readCook(false));
        return { record: await toRecordDTO(tx, access.householdId, done), changed: false };
      }

      const events = await consumeEventsOf(tx, access.householdId, cook.id);
      const itemIds = events.map((e) => e.pantryItemId).filter((id): id is string => id !== null);
      itemIds.sort(compareId);
      const rows = await lockItemsInOrder(tx, access.householdId, itemIds);

      // Refuse unless every item is exactly as this cook left it.
      for (const e of events) {
        const row = assertFound(rows.get(e.pantryItemId as string));
        if (row.archivedAt !== null) throw fail("CONFLICT", "ARCHIVED");
        const after = (e.payload as Payload).after?.quantity;
        if (
          (await latestEventId(tx, access.householdId, row.id)) !== e.id ||
          !sameValue(row.quantityValue, after?.value ?? null)
        )
          throw fail("CONFLICT", "NOT_LATEST");
      }

      const now = new Date();
      for (const e of [...events].sort((a, b) =>
        compareId(a.pantryItemId ?? "", b.pantryItemId ?? ""),
      )) {
        const row = assertFound(rows.get(e.pantryItemId as string));
        const payload = e.payload as Payload;
        const inverse = invertChange({
          type: "consume",
          before: payload.before ?? {},
          after: payload.after ?? {},
        });
        const next = applyInventoryEvent(stateOf(row), inverse);
        if (!next.ok) throw fail("CONFLICT", "CANNOT_UNDO");
        await tx
          .update(pantryItems)
          .set({ ...quantityColumns(next.value.quantity), updatedAt: now })
          .where(and(eq(pantryItems.id, row.id), eq(pantryItems.householdId, access.householdId)));
        const [correction] = await tx
          .insert(inventoryEvents)
          .values({
            householdId: access.householdId,
            actorUserId: access.profileId,
            pantryItemId: row.id,
            eventType: inverse.type,
            payload: { before: inverse.before, after: inverse.after },
            revertsEventId: e.id,
            quantityValue: next.value.quantity.value,
            quantityUnit: next.value.quantity.unit,
            originalText: next.value.quantity.originalText,
            confidence: next.value.quantity.confidence,
            occurredAt: now,
            createdAt: now,
          })
          .returning({ id: inventoryEvents.id });
        await tx
          .update(cookingDeductions)
          .set({ revertEventId: assertFound(correction).id })
          .where(
            and(
              eq(cookingDeductions.consumeEventId, e.id),
              eq(cookingDeductions.householdId, access.householdId),
            ),
          );
      }
      const [updated] = await tx
        .update(cookingRecords)
        .set({ undoneAt: now, undoneBy: access.profileId })
        .where(
          and(eq(cookingRecords.id, cook.id), eq(cookingRecords.householdId, access.householdId)),
        )
        .returning();
      return {
        record: await toRecordDTO(tx, access.householdId, assertFound(updated)),
        changed: true,
      };
    }),
  ),
});
