import { and, asc, desc, eq, isNull, or } from "drizzle-orm";
import {
  preferenceProfiles,
  recipeIngredients,
  recipeSteps,
  recipeVersions,
  recipes,
  type Db,
} from "@smartpantry/database";
import {
  EQUIPMENT_TYPE_IDS,
  equipmentName,
  hasImportMarker,
  normalizeRequirements,
  type EquipmentRequirement,
  type MeasurementSystem,
  type RecipeDietaryTag,
} from "@smartpantry/domain";
import { assertFound } from "./authz";
import { createPrivate, fail, prepareLines, writeVersion, type Content } from "./recipe-write";
import { loadHouseholdEquipment, loadRequirements } from "./equipment";
import { recipeImportProcedures } from "./recipe-import";
import { householdProcedure, router } from "./trpc";
import {
  byIdInput,
  getRecipeInput,
  listRecipesInput,
  recipeContentInput,
  updateRecipeInput,
} from "./validation";

/** Normalised requirements from user input (required wins, catalog order); specific codes on refusal. */
function requirementsFrom(input: readonly EquipmentRequirement[]): EquipmentRequirement[] {
  const r = normalizeRequirements(input);
  if (!r.ok) throw fail("BAD_REQUEST", r.error);
  return r.value;
}
const requirementKey = (list: readonly EquipmentRequirement[]) =>
  JSON.stringify(
    [...list]
      .map((x) => [x.typeId, x.requirement])
      .sort((a, b) => (a[0]! < b[0]! ? -1 : a[0]! > b[0]! ? 1 : 0)),
  );
export interface RecipeSummary {
  id: string;
  visibility: "private" | "curated";
  title: string;
  description: string | null;
  baseServings: number;
  prepMinutes: number | null;
  cookMinutes: number | null;
  dietaryTags: RecipeDietaryTag[];
  isPrototypeContent: boolean;
  versionNumber: number;
  updatedAt: string;
}

/** Everything a person typed, in a canonical shape, for change detection. */
function canonical(c: Content, ingredientIds: readonly (string | null)[]) {
  return JSON.stringify({
    t: c.title,
    d: c.description ?? null,
    s: c.baseServings,
    p: c.prepMinutes ?? null,
    k: c.cookMinutes ?? null,
    n: c.toolsNote ?? null,
    l: c.sourceLabel ?? null,
    a: c.sourceAttribution ?? null,
    g: [...new Set(c.dietaryTags)].sort(),
    i: c.ingredients.map((i, n) => [
      i.amount,
      i.name,
      i.preparation || null,
      ingredientIds[n] ?? null,
    ]),
    r: c.steps,
  });
}

/** Loads a recipe the caller may read: curated, or private in their own household. */
async function readableRecipe(tx: Db, householdId: string, id: string) {
  const rows = await tx
    .select()
    .from(recipes)
    .where(
      and(
        eq(recipes.id, id),
        or(eq(recipes.visibility, "curated"), eq(recipes.householdId, householdId)),
      ),
    );
  return assertFound(rows[0]);
}

async function loadContent(tx: Db, versionId: string) {
  const [version] = await tx.select().from(recipeVersions).where(eq(recipeVersions.id, versionId));
  const lines = await tx
    .select()
    .from(recipeIngredients)
    .where(eq(recipeIngredients.versionId, versionId))
    .orderBy(asc(recipeIngredients.position));
  const steps = await tx
    .select()
    .from(recipeSteps)
    .where(eq(recipeSteps.versionId, versionId))
    .orderBy(asc(recipeSteps.position));
  const requirements = (await loadRequirements(tx, [versionId])).get(versionId) ?? [];
  return { version: assertFound(version), lines, steps, requirements };
}

function contentFrom(loaded: Awaited<ReturnType<typeof loadContent>>): Content {
  const v = loaded.version;
  return {
    title: v.title,
    description: v.description,
    baseServings: v.baseServings,
    prepMinutes: v.prepMinutes,
    cookMinutes: v.cookMinutes,
    toolsNote: v.toolsNote,
    sourceLabel: v.sourceLabel,
    sourceAttribution: v.sourceAttribution,
    dietaryTags: v.dietaryTags,
    ingredients: loaded.lines.map((l) => ({
      amount: l.amountText,
      name: l.name,
      preparation: l.preparation,
      ingredientId: l.ingredientId,
    })),
    steps: loaded.steps.map((s) => s.instruction),
  };
}

/** Private recipes of the caller's household only; curated recipes are read-only. */
async function writableRecipe(tx: Db, householdId: string, id: string) {
  const recipe = await readableRecipe(tx, householdId, id);
  if (recipe.visibility === "curated") throw fail("FORBIDDEN", "CURATED_READ_ONLY");
  const locked = await tx.select().from(recipes).where(eq(recipes.id, recipe.id)).for("update");
  return assertFound(locked[0]);
}

async function nextVersionNumber(tx: Db, recipeId: string): Promise<number> {
  const [latest] = await tx
    .select({ n: recipeVersions.versionNumber })
    .from(recipeVersions)
    .where(eq(recipeVersions.recipeId, recipeId))
    .orderBy(desc(recipeVersions.versionNumber))
    .limit(1);
  return (latest?.n ?? 0) + 1;
}

export const recipesRouter = router({
  ...recipeImportProcedures,
  list: householdProcedure.input(listRecipesInput).query(async ({ ctx, input }) => {
    const visible =
      input.scope === "curated"
        ? eq(recipes.visibility, "curated")
        : input.scope === "mine"
          ? eq(recipes.householdId, ctx.householdId)
          : or(eq(recipes.visibility, "curated"), eq(recipes.householdId, ctx.householdId));
    const rows = await ctx.tx
      .select({ recipe: recipes, version: recipeVersions })
      .from(recipes)
      .innerJoin(recipeVersions, eq(recipeVersions.id, recipes.currentVersionId))
      .where(and(visible, isNull(recipes.archivedAt)))
      .orderBy(asc(recipeVersions.title));
    return rows.map(({ recipe, version }): RecipeSummary => ({
      id: recipe.id,
      visibility: recipe.visibility,
      title: version.title,
      description: version.description,
      baseServings: version.baseServings,
      prepMinutes: version.prepMinutes,
      cookMinutes: version.cookMinutes,
      dietaryTags: version.dietaryTags,
      isPrototypeContent: version.isPrototypeContent,
      versionNumber: version.versionNumber,
      updatedAt: recipe.updatedAt.toISOString(),
    }));
  }),

  get: householdProcedure.input(getRecipeInput).query(async ({ ctx, input }) => {
    const recipe = await readableRecipe(ctx.tx, ctx.householdId, input.id);
    const [current] = await ctx.tx
      .select({ versionNumber: recipeVersions.versionNumber })
      .from(recipeVersions)
      .where(eq(recipeVersions.id, recipe.currentVersionId ?? ""));
    const versionRows = await ctx.tx
      .select({ id: recipeVersions.id })
      .from(recipeVersions)
      .where(
        and(
          eq(recipeVersions.recipeId, recipe.id),
          eq(
            recipeVersions.versionNumber,
            input.versionNumber ?? assertFound(current).versionNumber,
          ),
        ),
      );
    const loaded = await loadContent(ctx.tx, assertFound(versionRows[0]).id);
    const [prefs] = await ctx.tx
      .select({ system: preferenceProfiles.measurementSystem })
      .from(preferenceProfiles)
      .where(eq(preferenceProfiles.householdId, ctx.householdId));
    const v = loaded.version;
    const mine = new Map(
      (await loadHouseholdEquipment(ctx.tx, ctx.householdId)).map((h) => [h.typeId, h] as const),
    );
    return {
      id: recipe.id,
      visibility: recipe.visibility,
      canEdit: recipe.visibility === "private" && recipe.archivedAt === null,
      archived: recipe.archivedAt !== null,
      measurementSystem: (prefs?.system ?? "us_customary") as MeasurementSystem,
      versionNumber: v.versionNumber,
      isCurrentVersion: v.versionNumber === assertFound(current).versionNumber,
      title: v.title,
      description: v.description,
      baseServings: v.baseServings,
      prepMinutes: v.prepMinutes,
      cookMinutes: v.cookMinutes,
      toolsNote: v.toolsNote,
      sourceLabel: v.sourceLabel,
      sourceAttribution: v.sourceAttribution,
      dietaryTags: v.dietaryTags,
      isPrototypeContent: v.isPrototypeContent,
      ingredients: loaded.lines.map((l) => ({
        position: l.position,
        amountText: l.amountText,
        amountKind: l.amountKind,
        amountLow: l.amountLow, // decimal strings
        amountHigh: l.amountHigh,
        amountUnit: l.amountUnit,
        unitWord: l.unitWord,
        amountApproximate: l.amountApproximate,
        name: l.name,
        preparation: l.preparation,
        ingredientId: l.ingredientId,
        linked: l.ingredientId !== null,
      })),
      steps: loaded.steps.map((s) => ({ position: s.position, instruction: s.instruction })),
      // Requirements of THIS version, in catalog order, with the household's answer for each.
      equipment: [...loaded.requirements]
        .sort((a, b) => EQUIPMENT_TYPE_IDS.indexOf(a.typeId) - EQUIPMENT_TYPE_IDS.indexOf(b.typeId))
        .map((r) => {
          const h = mine.get(r.typeId);
          return {
            typeId: r.typeId,
            name: equipmentName(r.typeId),
            requirement: r.requirement,
            source: r.source,
            state: h ? h.state : ("unsure" as const),
            preferred: h?.preferred ?? false,
          };
        }),
    };
  }),

  versions: householdProcedure.input(byIdInput).query(async ({ ctx, input }) => {
    const recipe = await readableRecipe(ctx.tx, ctx.householdId, input.id);
    const rows = await ctx.tx
      .select({
        id: recipeVersions.id,
        n: recipeVersions.versionNumber,
        title: recipeVersions.title,
        at: recipeVersions.createdAt,
      })
      .from(recipeVersions)
      .where(eq(recipeVersions.recipeId, recipe.id))
      .orderBy(desc(recipeVersions.versionNumber));
    return rows.map((r) => ({
      versionNumber: r.n,
      title: r.title,
      createdAt: r.at.toISOString(),
      current: r.id === recipe.currentVersionId,
    }));
  }),

  create: householdProcedure
    .input(recipeContentInput)
    .mutation(({ ctx, input }) =>
      createPrivate(ctx.tx, ctx, input, null, requirementsFrom(input.equipment ?? [])),
    ),

  /** Editing never changes an existing version: it adds the next one. */
  update: householdProcedure.input(updateRecipeInput).mutation(async ({ ctx, input }) => {
    const { id, equipment, ...content } = input;
    const recipe = await writableRecipe(ctx.tx, ctx.householdId, id);
    // Omitted keeps the current requirements; an explicit list (even empty) replaces them.
    const wanted = equipment === undefined ? undefined : requirementsFrom(equipment);
    if (recipe.archivedAt !== null) throw fail("CONFLICT", "ARCHIVED");
    const current = await loadContent(ctx.tx, assertFound(recipe.currentVersionId ?? undefined));
    // An imported recipe keeps its source note (Task 016): the label stays and the marker stays first.
    if (
      hasImportMarker(current.version.sourceAttribution) &&
      ((content.sourceLabel ?? "").trim() === "" || !hasImportMarker(content.sourceAttribution))
    ) {
      throw fail("BAD_REQUEST", "ATTRIBUTION_REQUIRED");
    }
    // Re-saving identical content creates nothing.
    const incoming = (await prepareLines(ctx.tx, content as Content)).map((l) => l.ingredientId);
    const stored = current.lines.map((l) => l.ingredientId);
    const requirements = wanted ?? current.requirements;
    if (
      canonical(contentFrom(current), stored) === canonical(content as Content, incoming) &&
      requirementKey(requirements) === requirementKey(current.requirements)
    ) {
      return { id, versionNumber: current.version.versionNumber, changed: false };
    }
    const next = await nextVersionNumber(ctx.tx, id);
    // The new version carries the requested requirements, or the current ones forward when not given.
    await writeVersion(ctx.tx, ctx, id, next, content as Content, requirements);
    return { id, versionNumber: next, changed: true };
  }),

  /** Copies any readable recipe (including curated) into a new private recipe. */
  copy: householdProcedure.input(byIdInput).mutation(async ({ ctx, input }) => {
    const source = await readableRecipe(ctx.tx, ctx.householdId, input.id);
    const loaded = await loadContent(ctx.tx, assertFound(source.currentVersionId ?? undefined));
    const content = contentFrom(loaded);
    const copy = await createPrivate(
      ctx.tx,
      ctx,
      { ...content, title: `${content.title} (copy)`.slice(0, 120) },
      source.id,
      loaded.requirements,
    );
    return copy;
  }),

  archive: householdProcedure.input(byIdInput).mutation(async ({ ctx, input }) => {
    const recipe = await writableRecipe(ctx.tx, ctx.householdId, input.id);
    if (recipe.archivedAt === null) {
      await ctx.tx
        .update(recipes)
        .set({ archivedAt: new Date(), updatedAt: new Date() })
        .where(eq(recipes.id, recipe.id));
    }
    return { id: recipe.id };
  }),
});
