// Writes of recipe content: ingredient line preparation, immutable version insert, and private-recipe
// creation. Shared by `recipes.create`/`update`/`copy` and the Task 016 import. Moved unchanged from
// recipes.ts (behavior-identical) so the import module can use it without an import cycle.
import { TRPCError } from "@trpc/server";
import { and, count, eq } from "drizzle-orm";
import {
  ingredients,
  recipeEquipment,
  recipeIngredients,
  recipeSteps,
  recipeVersions,
  recipes,
  type Db,
} from "@smartpantry/database";
import {
  matchIngredient,
  normalizeRecipeAmount,
  parseRecipeAmount,
  type EquipmentRequirement,
  type IngredientRef,
} from "@smartpantry/domain";
import { assertFound } from "./authz";
import { MAX_PRIVATE_RECIPES, type recipeContentInput } from "./validation";
import type { z } from "zod";

export type Content = z.output<typeof recipeContentInput>;
export type Access = { householdId: string; profileId: string };

export const fail = (code: TRPCError["code"], message: string) => new TRPCError({ code, message });

async function loadIngredientCatalog(tx: Db): Promise<IngredientRef[]> {
  const rows = await tx.select().from(ingredients).orderBy(ingredients.name);
  return rows.map((r) => ({ id: r.id, name: r.name, category: r.category, aliases: r.aliases }));
}

/** Parses every amount (rejecting ambiguous or invalid ones) and resolves ingredient links. */
export async function prepareLines(tx: Db, content: Content) {
  const catalog = await loadIngredientCatalog(tx);
  return content.ingredients.map((line, index) => {
    const parsed = parseRecipeAmount(line.amount);
    if (!parsed.ok) throw fail("BAD_REQUEST", `AMOUNT_${parsed.error.toUpperCase()}:${index + 1}`);
    let ingredientId: string | null = null;
    if (line.ingredientId === undefined) {
      ingredientId = matchIngredient(line.name, catalog).exact?.id ?? null;
    } else if (line.ingredientId !== null) {
      if (!catalog.some((c) => c.id === line.ingredientId))
        throw fail("BAD_REQUEST", "UNKNOWN_INGREDIENT");
      ingredientId = line.ingredientId;
    }
    const a = parsed.value;
    const norm = normalizeRecipeAmount(a);
    return {
      position: index + 1,
      amountText: line.amount,
      amountKind: a.kind,
      amountLow: a.low,
      amountHigh: a.high,
      amountUnit: a.unit,
      unitWord: a.unitWord,
      amountApproximate: a.approximate,
      normalizedLow: norm.low,
      normalizedHigh: norm.high,
      normalizedUnit: norm.unit as "g" | "ml" | "each" | null,
      name: line.name,
      preparation: line.preparation && line.preparation !== "" ? line.preparation : null,
      ingredientId,
    };
  });
}

/** Inserts a new immutable version and points the recipe at it. */
export async function writeVersion(
  tx: Db,
  access: Access,
  recipeId: string,
  versionNumber: number,
  content: Content,
  requirements: readonly EquipmentRequirement[] = [],
): Promise<void> {
  const lines = await prepareLines(tx, content);
  const [version] = await tx
    .insert(recipeVersions)
    .values({
      recipeId,
      versionNumber,
      title: content.title,
      description: content.description || null,
      baseServings: content.baseServings,
      prepMinutes: content.prepMinutes ?? null,
      cookMinutes: content.cookMinutes ?? null,
      toolsNote: content.toolsNote || null,
      sourceLabel: content.sourceLabel || null,
      sourceAttribution: content.sourceAttribution || null,
      dietaryTags: [...new Set(content.dietaryTags)],
      isPrototypeContent: false,
      createdBy: access.profileId,
    })
    .returning({ id: recipeVersions.id });
  const versionId = assertFound(version).id;
  await tx.insert(recipeIngredients).values(lines.map((l) => ({ ...l, versionId })));
  await tx
    .insert(recipeSteps)
    .values(content.steps.map((instruction, i) => ({ versionId, position: i + 1, instruction })));
  // Requirements belong to this version (immutable like its lines); they are user data, so a copy
  // of a curated recipe does not carry the curated "unreviewed" provenance.
  if (requirements.length > 0)
    await tx.insert(recipeEquipment).values(
      requirements.map((r) => ({
        versionId,
        equipmentTypeId: r.typeId,
        requirement: r.requirement,
        source: "user" as const,
      })),
    );
  await tx
    .update(recipes)
    .set({ currentVersionId: versionId, updatedAt: new Date() })
    .where(eq(recipes.id, recipeId));
}

export async function createPrivate(
  tx: Db,
  access: Access,
  content: Content,
  copiedFrom: string | null,
  requirements: readonly EquipmentRequirement[] = [],
) {
  const [{ n } = { n: 0 }] = await tx
    .select({ n: count() })
    .from(recipes)
    .where(and(eq(recipes.householdId, access.householdId), eq(recipes.visibility, "private")));
  if (n >= MAX_PRIVATE_RECIPES) throw fail("BAD_REQUEST", "LIST_LIMIT_REACHED");
  const [row] = await tx
    .insert(recipes)
    .values({
      visibility: "private",
      householdId: access.householdId,
      createdBy: access.profileId,
      copiedFromRecipeId: copiedFrom,
    })
    .returning({ id: recipes.id });
  const id = assertFound(row).id;
  await writeVersion(tx, access, id, 1, content, requirements);
  return { id, versionNumber: 1 };
}
