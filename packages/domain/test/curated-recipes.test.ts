import { describe, expect, it } from "vitest";
import {
  CURATED_ATTRIBUTION,
  CURATED_RECIPES,
  CURATED_SOURCE_LABEL,
  RECIPE_DIETARY_TAGS,
  extractStepRefs,
  parseRecipeAmount,
  renderRecipeAmount,
  renderStep,
  type RecipeAmount,
} from "../src";

describe("curated prototype recipes", () => {
  it("has exactly twelve, with unique ids and titles", () => {
    expect(CURATED_RECIPES).toHaveLength(12);
    expect(new Set(CURATED_RECIPES.map((r) => r.id)).size).toBe(12);
    expect(new Set(CURATED_RECIPES.map((r) => r.title)).size).toBe(12);
  });

  it("carries source and attribution text for every recipe", () => {
    expect(CURATED_SOURCE_LABEL.trim()).not.toBe("");
    expect(CURATED_ATTRIBUTION).toMatch(/original/i);
    expect(CURATED_ATTRIBUTION).toMatch(/founder review/i);
  });

  it.each(CURATED_RECIPES.map((r) => [r.title, r] as const))("%s is well formed", (_title, r) => {
    expect(Number.isInteger(r.baseServings) && r.baseServings >= 1).toBe(true);
    expect(r.description.length).toBeGreaterThan(10);
    expect(r.dietaryTags.every((t) => RECIPE_DIETARY_TAGS.includes(t))).toBe(true);
    expect(r.ingredients.length).toBeGreaterThanOrEqual(4);
    expect(r.steps.length).toBeGreaterThanOrEqual(3);

    const amounts: RecipeAmount[] = r.ingredients.map((i) => {
      const parsed = parseRecipeAmount(i.amount);
      expect(parsed.ok, `${i.name}: "${i.amount}"`).toBe(true);
      return (parsed as { ok: true; value: RecipeAmount }).value;
    });
    const lines = r.ingredients.map((i, n) => ({ name: i.name, amount: amounts[n]! }));
    for (const step of r.steps) {
      expect(step.trim().length).toBeGreaterThan(15);
      for (const ref of extractStepRefs(step)) {
        expect(ref >= 1 && ref <= r.ingredients.length, `ref ${ref} in "${step}"`).toBe(true);
      }
    }
    // Every scalable amount scales at 1, base, and a different serving count without error.
    for (const target of [1, r.baseServings, r.baseServings + 2, 12]) {
      for (const system of ["us_customary", "metric"] as const) {
        for (const a of amounts)
          expect(renderRecipeAmount(a, r.baseServings, target, system).ok).toBe(true);
        for (const step of r.steps) {
          expect(renderStep(step, lines, r.baseServings, target, system)).not.toMatch(/\{i\d+\}/);
        }
      }
    }
  });

  it("states food-safety temperatures only where a recipe cooks poultry", () => {
    for (const r of CURATED_RECIPES) {
      const text = r.steps.join(" ");
      const poultry = r.ingredients.some((i) => /chicken|turkey/i.test(i.name));
      expect(/165°F/.test(text), r.title).toBe(poultry);
    }
  });

  it("makes no allergen-safety or nutrition claims in its text", () => {
    for (const r of CURATED_RECIPES) {
      const text = [r.description, ...r.steps].join(" ");
      expect(text).not.toMatch(/allergen|safe for|calorie|nutrition|healthy|guarantee/i);
    }
  });

  it("reads naturally in a step at base and scaled servings", () => {
    const pasta = CURATED_RECIPES[0]!;
    const lines = pasta.ingredients.map((i) => {
      const a = parseRecipeAmount(i.amount);
      if (!a.ok) throw new Error("bad");
      return { name: i.name, amount: a.value };
    });
    expect(renderStep(pasta.steps[0]!, lines, 4, 4, "us_customary")).toBe(
      "Bring a large pot of water to a boil. Stir in 1 tbsp salt for the pasta water, add 12 oz spaghetti, and cook until just tender, following the package time.",
    );
    expect(renderStep(pasta.steps[4]!, lines, 4, 6, "us_customary")).toBe(
      "Take the pan off the heat. Toss in 3/4 cup grated parmesan and 3/8 cup fresh parsley, then season with black pepper to taste. Serve right away.",
    );
  });

  it("scales a real recipe up and down correctly", () => {
    const pancakes = CURATED_RECIPES.find((r) => r.title === "Fluffy Pancakes")!;
    const render = (i: number, target: number) => {
      const a = parseRecipeAmount(pancakes.ingredients[i]!.amount);
      if (!a.ok) throw new Error("bad amount");
      const r = renderRecipeAmount(a.value, 4, target, "us_customary");
      if (!r.ok) throw new Error("bad scale");
      return r.value;
    };
    expect(render(0, 6)).toBe("2 1/4 cups"); // 1 1/2 cups x 6/4
    expect(render(4, 6)).toBe("1 7/8 cups"); // 1 1/4 cups x 6/4
    expect(render(5, 6)).toBe("1 1/2"); // 1 egg x 6/4
    expect(render(0, 2)).toBe("3/4 cup");
    expect(render(1, 2)).toBe("1 tbsp");
  });
});
