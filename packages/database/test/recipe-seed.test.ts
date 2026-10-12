import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CURATED_RECIPES, type CuratedRecipeSeed } from "@smartpantry/domain";
import { buildCuratedRecipeSeedSql, validateCuratedSeed } from "../src";
import { createTestDb, type TestDb } from "../src/testing";

const migrations = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations");

describe("curated recipe seed", () => {
  it("matches the generated SQL file exactly (run `pnpm --filter @smartpantry/database seed:recipes` after editing the seed)", () => {
    expect(readFileSync(join(migrations, "0005_seed_curated_recipes.sql"), "utf8")).toBe(
      buildCuratedRecipeSeedSql(),
    );
  });

  it("passes validation as shipped", () => {
    expect(validateCuratedSeed(CURATED_RECIPES)).toEqual([]);
  });

  it("fails validation without attribution or a source label", () => {
    expect(validateCuratedSeed(CURATED_RECIPES, { attribution: "  ", sourceLabel: "x" })).toContain(
      "missing attribution text",
    );
    expect(validateCuratedSeed(CURATED_RECIPES, { attribution: "x", sourceLabel: "" })).toContain(
      "missing source label",
    );
  });

  it("fails validation for unscalable content and bad references", () => {
    const bad: CuratedRecipeSeed = {
      ...CURATED_RECIPES[0]!,
      baseServings: 2.5,
      ingredients: [{ amount: "8 oz", name: "x" }],
      steps: ["Add {i4}."],
    };
    const problems = validateCuratedSeed([bad]);
    expect(problems.join("|")).toMatch(/bad servings/);
    expect(problems.join("|")).toMatch(/bad amount "8 oz"/);
    expect(problems.join("|")).toMatch(/missing ingredient 4/);
    expect(() => buildCuratedRecipeSeedSql([bad])).toThrow(/Invalid curated seed/);
  });
});

describe("curated recipes in the database", () => {
  let t: TestDb;
  beforeAll(async () => {
    t = await createTestDb();
  });
  afterAll(() => t.pg.close());

  it("loads all twelve with attribution and links every ingredient to the seed list", async () => {
    const r = await t.pg.query<{ n: number; attributed: number; prototype: number }>(
      `select count(*)::int n, count(*) filter (where source_attribution <> '' and source_label <> '')::int attributed,
              count(*) filter (where is_prototype_content)::int prototype
       from recipe_versions v join recipes r on r.id = v.recipe_id where r.visibility = 'curated'`,
    );
    expect(r.rows[0]).toEqual({ n: 12, attributed: 12, prototype: 12 });
    const linked = await t.pg.query<{ n: number }>(
      "select count(*)::int n from recipe_ingredients where ingredient_id is not null",
    );
    const free = await t.pg.query<{ n: number }>(
      "select count(*)::int n from recipe_ingredients where ingredient_id is null",
    );
    expect(linked.rows[0]!.n).toBeGreaterThan(80);
    expect(free.rows[0]!.n).toBeGreaterThan(0); // free-text lines are allowed and flagged unlinked
  });

  it("stores decimals as exact strings", async () => {
    const r = await t.pg.query<{ amount_low: string; normalized_low: string }>(
      `select amount_low::text, normalized_low::text from recipe_ingredients where amount_text = '1/2 cup' limit 1`,
    );
    expect(r.rows[0]).toEqual({ amount_low: "0.5", normalized_low: "118.29411825" });
  });
});
