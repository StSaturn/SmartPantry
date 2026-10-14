import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "@smartpantry/database/testing";
import { EQUIPMENT_TYPES } from "@smartpantry/domain";
import { runGoldenScenario } from "./support/golden-scenario";

// AC17: for a household with no equipment records, and for one whose records never block, the output of
// suggestions.list and suggestions.explain equals the Task 009 output captured at 57e4f5d
// (fixtures/suggestions-task009-golden.json), apart from the four new fields. No bypass flag exists.
const golden = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "fixtures", "suggestions-task009-golden.json"),
    "utf8",
  ),
) as { capturedAt: string; scenario: Record<string, unknown> };

const NEW_FIELDS = ["equipment", "equipmentUnreviewed", "equipmentHidden", "equipmentHiddenCount"];

/** Removes ONLY the four new fields; any other added or changed key makes the deep-equal fail. */
function project(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(project);
  if (value !== null && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .filter(([k]) => !NEW_FIELDS.includes(k))
        .map(([k, v]) => [k, project(v)]),
    );
  return value;
}

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(() => t.pg.close());

describe("Task 009 equivalence (AC17)", () => {
  it("has a golden fixture captured on the Task 009 product code", () => {
    expect(golden.capturedAt).toBe("57e4f5d");
    expect(Object.keys(golden.scenario)).toContain("listHidden");
    // The scenario really exercises a hidden recipe and the time filter.
    const hidden = (golden.scenario.listHidden as { hidden: unknown[] }).hidden;
    expect(hidden.length).toBeGreaterThan(0);
    expect(
      (golden.scenario.listTime as { suggestions: unknown[] }).suggestions.length,
    ).toBeLessThan((golden.scenario.list as { suggestions: unknown[] }).suggestions.length);
  });

  it("is identical for a household with no equipment records", async () => {
    const out = await runGoldenScenario(t, "eq-empty");
    expect(project(out)).toEqual(golden.scenario);
  });

  it("is identical for a household whose records never block any recipe", async () => {
    const out = await runGoldenScenario(t, "eq-never-block", async (as) => {
      // Have everything the curated tags use (some preferred); Don't have only what no recipe requires.
      const unused = new Set([
        "microwave",
        "grill",
        "slow-cooker",
        "pressure-cooker",
        "rice-cooker",
        "air-fryer",
        "toaster-oven",
        "food-processor",
        "mixer",
        "dutch-oven",
        "cutting-board-and-knife",
      ]);
      for (const e of EQUIPMENT_TYPES) {
        if (unused.has(e.id)) await as.equipment.set({ typeId: e.id, state: "unavailable" });
        else
          await as.equipment.set({ typeId: e.id, state: "have", preferred: e.id === "stovetop" });
      }
    });
    expect(project(out)).toEqual(golden.scenario);
  });

  it("is identical when the household lacks only OPTIONAL equipment", async () => {
    const out = await runGoldenScenario(t, "eq-optional", async (as) => {
      for (const id of [
        "blender",
        "immersion-blender",
        "colander",
        "toaster",
        "mixing-bowls",
        "saucepan",
        "instant-read-thermometer",
      ])
        await as.equipment.set({ typeId: id, state: "unavailable" });
    });
    expect(project(out)).toEqual(golden.scenario);
  });

  it("the projection removes the new fields only (a changed or extra key would fail)", async () => {
    const out = (await runGoldenScenario(t, "eq-probe")) as Record<
      string,
      { suggestions?: Record<string, unknown>[] }
    >;
    const first = out.list!.suggestions![0]!;
    expect(Object.keys(first)).toEqual(
      expect.arrayContaining(["equipment", "equipmentUnreviewed"]),
    );
    const mutated = JSON.parse(JSON.stringify(out));
    mutated.list.suggestions[0].extra = 1;
    expect(project(mutated)).not.toEqual(golden.scenario);
  });
});
