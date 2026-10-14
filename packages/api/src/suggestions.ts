import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import {
  dietaryRestrictions,
  foodDislikes,
  ingredients,
  pantryItems,
  preferenceProfiles,
  recipeIngredients,
  recipeVersions,
  recipes,
  type Db,
} from "@smartpantry/database";
import {
  applyDislikePenalty,
  checkEquipment,
  compareSuggestions,
  findLabelHits,
  matchRecipe,
  recipeAmountFromStored,
  totalTime,
  withinTimeLimit,
  type LabelHit,
  type MatchLineInput,
  type MeasurementSystem,
  type PantryEntry,
  type RecipeMatch,
  type StoredQuantity,
} from "@smartpantry/domain";
import { assertFound } from "./authz";
import { loadHouseholdEquipment, loadRequirements } from "./equipment";
import { householdProcedure, router } from "./trpc";
import { suggestionsExplainInput, suggestionsListInput } from "./validation";

// Read-only: nothing in this module writes. Pantry contents and dietary labels are
// returned only to the household that owns them and are never logged.

type LineRow = typeof recipeIngredients.$inferSelect;

export interface HouseholdContext {
  pantry: PantryEntry[];
  exclusions: string[];
  dislikes: string[];
  system: MeasurementSystem;
}

export async function loadHouseholdContext(tx: Db, householdId: string): Promise<HouseholdContext> {
  const items = await tx
    .select()
    .from(pantryItems)
    .where(and(eq(pantryItems.householdId, householdId), isNull(pantryItems.archivedAt)));
  const restrictions = await tx
    .select({ label: dietaryRestrictions.label })
    .from(dietaryRestrictions)
    .where(eq(dietaryRestrictions.householdId, householdId));
  const dislikes = await tx
    .select({ label: foodDislikes.label })
    .from(foodDislikes)
    .where(eq(foodDislikes.householdId, householdId));
  const [prefs] = await tx
    .select({ system: preferenceProfiles.measurementSystem })
    .from(preferenceProfiles)
    .where(eq(preferenceProfiles.householdId, householdId));
  return {
    pantry: items.map((r) => ({
      id: r.id,
      name: r.name,
      ingredientId: r.ingredientId,
      archived: r.archivedAt !== null,
      quantity: {
        value: r.quantityValue, // decimal string
        unit: r.quantityUnit,
        displayUnit: r.displayUnit,
        fullness: r.fullness,
        originalText: r.originalText,
        confidence: r.confidence,
        issues: r.quantityIssues as StoredQuantity["issues"],
      },
    })),
    exclusions: restrictions.map((r) => r.label),
    dislikes: dislikes.map((r) => r.label),
    system: (prefs?.system ?? "us_customary") as MeasurementSystem,
  };
}

async function loadCatalog(tx: Db) {
  const rows = await tx.select().from(ingredients);
  return new Map(rows.map((r) => [r.id, r]));
}

type Catalog = Awaited<ReturnType<typeof loadCatalog>>;

export function toMatchLines(lines: readonly LineRow[]): MatchLineInput[] {
  return lines.map((l) => ({
    position: l.position,
    name: l.name,
    ingredientId: l.ingredientId,
    amount: recipeAmountFromStored({ ...l, amountKind: l.amountKind }),
  }));
}

function nameTexts(lines: readonly LineRow[], catalog: Catalog) {
  return lines.map((l) => {
    const canonical = l.ingredientId ? catalog.get(l.ingredientId) : undefined;
    return {
      name: l.name,
      canonicalNames: canonical ? [canonical.name, ...canonical.aliases] : [],
    };
  });
}

interface Analysis {
  match: RecipeMatch;
  exclusionHits: LabelHit[];
  dislikedIngredients: string[];
  score: number;
}

function analyze(
  lines: readonly LineRow[],
  baseServings: number,
  servings: number,
  household: HouseholdContext,
  catalog: Catalog,
): Analysis {
  const match = matchRecipe(
    toMatchLines(lines),
    household.pantry,
    baseServings,
    servings,
    household.system,
  );
  const texts = nameTexts(lines, catalog);
  const exclusionHits = findLabelHits(household.exclusions, texts);
  const dislikeHits = findLabelHits(household.dislikes, texts);
  const dislikedIngredients = [...new Set(dislikeHits.map((h) => h.ingredient))];
  return {
    match,
    exclusionHits,
    dislikedIngredients,
    score: applyDislikePenalty(match.score, dislikedIngredients.length),
  };
}

const percent = (score: number) => Math.round(score * 100);

export const suggestionsRouter = router({
  list: householdProcedure.input(suggestionsListInput).query(async ({ ctx, input }) => {
    const household = await loadHouseholdContext(ctx.tx, ctx.householdId);
    const catalog = await loadCatalog(ctx.tx);
    const rows = await ctx.tx
      .select({ recipe: recipes, version: recipeVersions })
      .from(recipes)
      .innerJoin(recipeVersions, eq(recipeVersions.id, recipes.currentVersionId))
      .where(
        and(
          or(eq(recipes.visibility, "curated"), eq(recipes.householdId, ctx.householdId)),
          isNull(recipes.archivedAt),
        ),
      )
      .orderBy(asc(recipeVersions.title));
    const versionIds = rows.map((r) => r.version.id);
    const lineRows = versionIds.length
      ? await ctx.tx
          .select()
          .from(recipeIngredients)
          .where(inArray(recipeIngredients.versionId, versionIds))
          .orderBy(asc(recipeIngredients.position))
      : [];
    const byVersion = new Map<string, LineRow[]>();
    for (const l of lineRows)
      byVersion.set(l.versionId, [...(byVersion.get(l.versionId) ?? []), l]);
    // Equipment: the household's answers and every candidate version's requirements, two queries in total.
    const mine = await loadHouseholdEquipment(ctx.tx, ctx.householdId);
    const requirements = await loadRequirements(ctx.tx, versionIds);

    const suggestions = [];
    const hidden = [];
    const equipmentHidden = [];
    for (const { recipe, version } of rows) {
      const time = totalTime(version.prepMinutes, version.cookMinutes);
      if (!withinTimeLimit(time, input.maxMinutes ?? null)) continue;
      const servings = input.servings ?? version.baseServings;
      const a = analyze(
        byVersion.get(version.id) ?? [],
        version.baseServings,
        servings,
        household,
        catalog,
      );
      // The dietary exclusion filter and the equipment filter are evaluated independently: a recipe
      // hidden by both is counted under each. Neither changes a score or the order of what remains.
      const needs = requirements.get(version.id) ?? [];
      const equipment = checkEquipment(needs, mine);
      const unreviewed = needs.some((n) => n.source === "curated_unreviewed");
      if (a.exclusionHits.length > 0)
        hidden.push({ recipeId: recipe.id, title: version.title, hits: a.exclusionHits });
      if (equipment.status === "blocked")
        equipmentHidden.push({
          recipeId: recipe.id,
          title: version.title,
          missing: equipment.missing,
          unreviewed,
        });
      if (a.exclusionHits.length > 0 || equipment.status === "blocked") continue;
      suggestions.push({
        recipeId: recipe.id,
        visibility: recipe.visibility,
        title: version.title,
        description: version.description,
        dietaryTags: version.dietaryTags,
        baseServings: version.baseServings,
        servings,
        totalMinutes: time.totalMinutes,
        timeGiven: time.timeGiven,
        score: a.score,
        scorePercent: percent(a.score),
        counts: a.match.counts,
        summary: a.match.summary,
        dislikedIngredients: a.dislikedIngredients,
        equipment,
        equipmentUnreviewed: unreviewed,
      });
    }
    suggestions.sort(compareSuggestions);
    return {
      suggestions,
      hiddenCount: hidden.length,
      // Which recipes were hidden, and by which ingredient, only when asked for.
      hidden: input.includeHidden ? hidden : [],
      equipmentHiddenCount: equipmentHidden.length,
      equipmentHidden: input.includeHidden ? equipmentHidden : [],
      pantryItemCount: household.pantry.length,
      exclusionCount: household.exclusions.length,
    };
  }),

  explain: householdProcedure.input(suggestionsExplainInput).query(async ({ ctx, input }) => {
    const found = await ctx.tx
      .select({ recipe: recipes, version: recipeVersions })
      .from(recipes)
      .innerJoin(recipeVersions, eq(recipeVersions.id, recipes.currentVersionId))
      .where(
        and(
          eq(recipes.id, input.id),
          or(eq(recipes.visibility, "curated"), eq(recipes.householdId, ctx.householdId)),
        ),
      );
    const { recipe, version } = assertFound(found[0]);
    const lines = await ctx.tx
      .select()
      .from(recipeIngredients)
      .where(eq(recipeIngredients.versionId, version.id))
      .orderBy(asc(recipeIngredients.position));
    const household = await loadHouseholdContext(ctx.tx, ctx.householdId);
    const catalog = await loadCatalog(ctx.tx);
    const servings = input.servings ?? version.baseServings;
    const a = analyze(lines, version.baseServings, servings, household, catalog);
    const needs = (await loadRequirements(ctx.tx, [version.id])).get(version.id) ?? [];
    const equipment = checkEquipment(needs, await loadHouseholdEquipment(ctx.tx, ctx.householdId));
    return {
      recipeId: recipe.id,
      title: version.title,
      baseServings: version.baseServings,
      servings,
      score: a.score,
      scorePercent: percent(a.score),
      counts: a.match.counts,
      summary: a.match.summary,
      lines: a.match.lines,
      exclusionHits: a.exclusionHits,
      dislikedIngredients: a.dislikedIngredients,
      exclusionCount: household.exclusions.length,
      equipment,
      equipmentUnreviewed: needs.some((n) => n.source === "curated_unreviewed"),
    };
  }),
});
