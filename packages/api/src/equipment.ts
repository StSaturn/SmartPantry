import { TRPCError } from "@trpc/server";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import {
  equipmentTypes,
  householdEquipment,
  recipeEquipment,
  type Db,
} from "@smartpantry/database";
import {
  chooseEquipmentState,
  isEquipmentTypeId,
  type EquipmentChoiceState,
  type EquipmentRequirement,
  type HouseholdEquipmentEntry,
} from "@smartpantry/domain";
import { householdProcedure, router } from "./trpc";
import { equipmentSetInput } from "./validation";

// Equipment: a shared read-only type list and this household's answers about it. Nothing here
// is ever logged or put in an error message beyond a stable code. "Not sure" is the absence of a row.

export interface EquipmentEntryDTO {
  id: string;
  name: string;
  group: string;
  state: EquipmentChoiceState;
  preferred: boolean;
}

export interface RequirementRow extends EquipmentRequirement {
  versionId: string;
  source: "curated_unreviewed" | "user";
}

/** The household's recorded answers (one query). Types it has not answered about are absent. */
export async function loadHouseholdEquipment(
  tx: Db,
  householdId: string,
): Promise<HouseholdEquipmentEntry[]> {
  const rows = await tx
    .select({
      typeId: householdEquipment.equipmentTypeId,
      state: householdEquipment.state,
      preferred: householdEquipment.preferred,
    })
    .from(householdEquipment)
    .where(eq(householdEquipment.householdId, householdId));
  return rows;
}

/** The requirement rows of every given recipe version in ONE query (no per-recipe query). */
export async function loadRequirements(
  tx: Db,
  versionIds: readonly string[],
): Promise<Map<string, RequirementRow[]>> {
  const byVersion = new Map<string, RequirementRow[]>();
  if (versionIds.length === 0) return byVersion;
  const rows = await tx
    .select({
      versionId: recipeEquipment.versionId,
      typeId: recipeEquipment.equipmentTypeId,
      requirement: recipeEquipment.requirement,
      source: recipeEquipment.source,
    })
    .from(recipeEquipment)
    .where(inArray(recipeEquipment.versionId, [...versionIds]));
  for (const r of rows) byVersion.set(r.versionId, [...(byVersion.get(r.versionId) ?? []), r]);
  return byVersion;
}

const bad = (message: string) => new TRPCError({ code: "BAD_REQUEST", message });

async function mergedList(tx: Db, householdId: string): Promise<EquipmentEntryDTO[]> {
  const types = await tx.select().from(equipmentTypes).orderBy(asc(equipmentTypes.sortOrder));
  const mine = new Map(
    (await loadHouseholdEquipment(tx, householdId)).map((h) => [h.typeId, h] as const),
  );
  return types.map((t) => {
    const h = mine.get(t.id);
    return {
      id: t.id,
      name: t.name,
      group: t.groupKey,
      state: h ? h.state : "unsure",
      preferred: h?.preferred ?? false,
    };
  });
}

export const equipmentRouter = router({
  /** The shared list of project-authored types (names and groups only). */
  types: householdProcedure.query(async ({ ctx }) => {
    const rows = await ctx.tx.select().from(equipmentTypes).orderBy(asc(equipmentTypes.sortOrder));
    return rows.map((t) => ({ id: t.id, name: t.name, group: t.groupKey }));
  }),

  /** Every type merged with this household's answer. */
  list: householdProcedure.query(({ ctx }) => mergedList(ctx.tx, ctx.householdId)),

  /**
   * One explicit choice for one type. Not sure removes the record. Setting the value a type already
   * has changes no row (and not `updated_at`). Last write wins.
   */
  set: householdProcedure.input(equipmentSetInput).mutation(async ({ ctx, input }) => {
    if (!isEquipmentTypeId(input.typeId)) throw bad("EQUIPMENT_UNKNOWN_TYPE");
    const choice = chooseEquipmentState({
      state: input.state,
      preferred: input.preferred === true,
    });
    if (!choice.ok) throw bad(choice.error);
    const { state, preferred } = choice.value;
    if (state === "unsure") {
      await ctx.tx
        .delete(householdEquipment)
        .where(
          and(
            eq(householdEquipment.householdId, ctx.householdId),
            eq(householdEquipment.equipmentTypeId, input.typeId),
          ),
        );
    } else {
      await ctx.tx
        .insert(householdEquipment)
        .values({
          householdId: ctx.householdId,
          equipmentTypeId: input.typeId,
          state,
          preferred,
        })
        .onConflictDoUpdate({
          target: [householdEquipment.householdId, householdEquipment.equipmentTypeId],
          set: { state, preferred, updatedAt: new Date() },
          setWhere: sql`${householdEquipment.state} is distinct from ${state} or ${householdEquipment.preferred} is distinct from ${preferred}`,
        });
    }
    // A conditional upsert returns no row when nothing changed, so re-read the merged entry.
    const list = await mergedList(ctx.tx, ctx.householdId);
    return list.find((e) => e.id === input.typeId)!;
  }),
});
