import {
  CURATED_ATTRIBUTION,
  CURATED_RECIPES,
  CURATED_SOURCE_LABEL,
  extractStepRefs,
  normalizeRecipeAmount,
  parseRecipeAmount,
  type CuratedRecipeSeed,
} from "@smartpantry/domain";

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const n = (v: string | number | null) => (v === null ? "null" : String(v));
const versionId = (i: number) => `c0ffee01-0000-4000-8000-${String(i).padStart(12, "0")}`;

/** Seed validation: curated recipes must carry attribution and clean, scalable content. */
export function validateCuratedSeed(
  recipes: readonly CuratedRecipeSeed[],
  meta: { attribution: string; sourceLabel: string } = {
    attribution: CURATED_ATTRIBUTION,
    sourceLabel: CURATED_SOURCE_LABEL,
  },
): string[] {
  const problems: string[] = [];
  if (meta.attribution.trim() === "") problems.push("missing attribution text");
  if (meta.sourceLabel.trim() === "") problems.push("missing source label");
  const ids = new Set<string>();
  for (const r of recipes) {
    const at = `"${r.title}"`;
    if (ids.has(r.id)) problems.push(`${at}: duplicate id`);
    ids.add(r.id);
    if (!Number.isInteger(r.baseServings) || r.baseServings < 1 || r.baseServings > 100)
      problems.push(`${at}: bad servings`);
    if (r.ingredients.length === 0) problems.push(`${at}: no ingredients`);
    if (r.steps.length === 0) problems.push(`${at}: no steps`);
    for (const i of r.ingredients) {
      if (!parseRecipeAmount(i.amount).ok) problems.push(`${at}: bad amount "${i.amount}"`);
    }
    for (const step of r.steps) {
      for (const ref of extractStepRefs(step)) {
        if (ref < 1 || ref > r.ingredients.length)
          problems.push(`${at}: step refers to missing ingredient ${ref}`);
      }
    }
  }
  return problems;
}

/** Builds the SQL for migration 0005 from the typed seed, so data and SQL cannot drift. */
export function buildCuratedRecipeSeedSql(
  recipes: readonly CuratedRecipeSeed[] = CURATED_RECIPES,
): string {
  const problems = validateCuratedSeed(recipes);
  if (problems.length > 0) throw new Error(`Invalid curated seed:\n${problems.join("\n")}`);
  const out: string[] = [
    "-- Task 005: the 12 internal prototype recipes (roadmap D6).",
    "-- GENERATED from packages/domain/src/curated-recipes.ts by `pnpm --filter @smartpantry/database seed:recipes`.",
    "-- Do not edit by hand; a test fails if this file drifts from the source data.",
    "-- Original, project-authored content; no third-party text. Founder review is required before public release.",
    "begin;",
  ];
  recipes.forEach((r, index) => {
    const vid = versionId(index + 1);
    out.push(
      `insert into public.recipes (id, visibility, current_version_id) values (${q(r.id)}, 'curated', null);`,
      `insert into public.recipe_versions (id, recipe_id, version_number, title, description, base_servings, prep_minutes, cook_minutes, tools_note, source_label, source_attribution, dietary_tags, is_prototype_content) values (${q(vid)}, ${q(r.id)}, 1, ${q(r.title)}, ${q(r.description)}, ${r.baseServings}, ${r.prepMinutes}, ${r.cookMinutes}, ${q(r.toolsNote)}, ${q(CURATED_SOURCE_LABEL)}, ${q(CURATED_ATTRIBUTION)}, ${r.dietaryTags.length ? `array[${r.dietaryTags.map(q).join(", ")}]` : "'{}'"}::text[], true);`,
      `update public.recipes set current_version_id = ${q(vid)} where id = ${q(r.id)};`,
    );
    const rows = r.ingredients.map((ing, i) => {
      const parsed = parseRecipeAmount(ing.amount);
      if (!parsed.ok) throw new Error("unreachable: validated above");
      const a = parsed.value;
      const norm = normalizeRecipeAmount(a);
      return `  (${q(vid)}, ${i + 1}, ${q(ing.amount)}, ${q(a.kind)}, ${n(a.low)}, ${n(a.high)}, ${a.unit ? q(a.unit) : "null"}, ${a.unitWord ? q(a.unitWord) : "null"}, ${a.approximate}, ${n(norm.low)}, ${n(norm.high)}, ${norm.unit ? q(norm.unit) : "null"}, ${q(ing.name)}, ${ing.preparation ? q(ing.preparation) : "null"}, ${ing.ingredientId ? q(ing.ingredientId) : "null"})`;
    });
    out.push(
      `insert into public.recipe_ingredients (version_id, position, amount_text, amount_kind, amount_low, amount_high, amount_unit, unit_word, amount_approximate, normalized_low, normalized_high, normalized_unit, name, preparation, ingredient_id) values\n${rows.join(",\n")};`,
    );
    const steps = r.steps.map((s, i) => `  (${q(vid)}, ${i + 1}, ${q(s)})`);
    out.push(
      `insert into public.recipe_steps (version_id, position, instruction) values\n${steps.join(",\n")};`,
    );
  });
  out.push("commit;", "");
  return out.join("\n");
}
