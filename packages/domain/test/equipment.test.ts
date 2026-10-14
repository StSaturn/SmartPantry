import { describe, expect, it } from "vitest";
import {
  CURATED_EQUIPMENT_TAGS,
  CURATED_RECIPES,
  EQUIPMENT_ALL_HIDDEN,
  EQUIPMENT_DISCLAIMER,
  EQUIPMENT_GROUPS,
  EQUIPMENT_NOT_GIVEN,
  EQUIPMENT_NO_RECIPES,
  EQUIPMENT_STATE_WORDS,
  EQUIPMENT_TYPES,
  EQUIPMENT_TYPE_IDS,
  EQUIPMENT_UNREVIEWED_NOTE,
  blockedLabel,
  checkEquipment,
  chooseEquipmentState,
  describeEquipment,
  equipmentName,
  equipmentStateWord,
  hiddenCountLabel,
  needsLabel,
  normalizeRequirements,
  preferredLabel,
  worksWithoutLabel,
  type HouseholdEquipmentEntry,
} from "../src";

const have = (typeId: string, preferred = false): HouseholdEquipmentEntry => ({
  typeId,
  state: "have",
  preferred,
});
const lack = (typeId: string): HouseholdEquipmentEntry => ({
  typeId,
  state: "unavailable",
  preferred: false,
});
const req = (typeId: string, requirement: "required" | "optional" = "required") => ({
  typeId,
  requirement,
});

describe("equipment catalog", () => {
  it("has 24 unique stable ids and gapped, unique sort orders in known groups", () => {
    expect(EQUIPMENT_TYPES).toHaveLength(24);
    expect(new Set(EQUIPMENT_TYPE_IDS).size).toBe(24);
    expect(new Set(EQUIPMENT_TYPES.map((t) => t.sortOrder)).size).toBe(24);
    expect(EQUIPMENT_TYPES.map((t) => t.sortOrder)).toEqual(
      EQUIPMENT_TYPES.map((_, i) => (i + 1) * 10),
    );
    for (const t of EQUIPMENT_TYPES) {
      expect(EQUIPMENT_GROUPS).toContain(t.group);
      expect(t.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(t.name.length).toBeGreaterThan(0);
    }
  });
  it("makes no brand, model, or capability claim", () => {
    const text = EQUIPMENT_TYPES.map((t) => t.name).join(" ");
    expect(text).not.toMatch(/\d|brand|model|quart|inch|watt|nonstick/i);
  });
  it("names types and returns unknown ids unchanged", () => {
    expect(equipmentName("dutch-oven")).toBe("Dutch oven");
    expect(equipmentName("nope")).toBe("nope");
  });
});

describe("chooseEquipmentState", () => {
  it("accepts each state and treats an omitted preferred as false", () => {
    expect(chooseEquipmentState({ state: "have" })).toEqual({
      ok: true,
      value: { state: "have", preferred: false },
    });
    expect(chooseEquipmentState({ state: "have", preferred: true })).toEqual({
      ok: true,
      value: { state: "have", preferred: true },
    });
    for (const state of ["unavailable", "unsure"] as const)
      expect(chooseEquipmentState({ state })).toEqual({
        ok: true,
        value: { state, preferred: false },
      });
  });
  it("refuses preferred unless the state is have", () => {
    for (const state of ["unavailable", "unsure"] as const)
      expect(chooseEquipmentState({ state, preferred: true })).toEqual({
        ok: false,
        error: "EQUIPMENT_PREFERRED_REQUIRES_HAVE",
      });
  });
});

describe("normalizeRequirements", () => {
  it("lets required win over optional, in either order, and sorts by catalog order", () => {
    const a = normalizeRequirements([req("skillet", "optional"), req("oven"), req("skillet")]);
    const b = normalizeRequirements([req("skillet"), req("skillet", "optional"), req("oven")]);
    expect(a).toEqual(b);
    expect(a).toEqual({
      ok: true,
      value: [req("oven"), req("skillet")],
    });
  });
  it("refuses unknown types and more than 20 distinct types, but allows exactly 20", () => {
    expect(normalizeRequirements([req("wok")])).toEqual({
      ok: false,
      error: "EQUIPMENT_UNKNOWN_TYPE",
    });
    const ids = EQUIPMENT_TYPE_IDS;
    expect(normalizeRequirements(ids.slice(0, 20).map((i) => req(i))).ok).toBe(true);
    expect(normalizeRequirements(ids.slice(0, 21).map((i) => req(i)))).toEqual({
      ok: false,
      error: "EQUIPMENT_TOO_MANY",
    });
    // Duplicates do not count twice.
    expect(normalizeRequirements([...ids.slice(0, 20), ids[0]!].map((i) => req(i))).ok).toBe(true);
  });
  it("accepts an empty list", () => {
    expect(normalizeRequirements([])).toEqual({ ok: true, value: [] });
  });
});

describe("checkEquipment", () => {
  it("is no_data without requirements, whatever the household says", () => {
    expect(checkEquipment([], [])).toMatchObject({ status: "no_data" });
    expect(checkEquipment([], [lack("oven")])).toMatchObject({ status: "no_data" });
  });
  it("never blocks an empty household: unanswered required equipment is unknown", () => {
    const v = checkEquipment([req("oven"), req("baking-sheet")], []);
    expect(v).toEqual({
      status: "unknown",
      missing: [],
      unknown: ["oven", "baking-sheet"],
      optionalLacking: [],
      preferredUsed: [],
    });
  });
  it("blocks only on an explicit Don't have for a REQUIRED type", () => {
    const v = checkEquipment([req("oven"), req("baking-sheet")], [lack("oven")]);
    expect(v.status).toBe("blocked");
    expect(v.missing).toEqual(["oven"]);
    // An unanswered required type next to a blocked one is not reported as unknown.
    expect(v.unknown).toEqual([]);
  });
  it("does not block on an optional type the household lacks, or on a type it has", () => {
    const v = checkEquipment(
      [req("stovetop"), req("blender", "optional")],
      [have("stovetop"), lack("blender")],
    );
    expect(v).toEqual({
      status: "ok",
      missing: [],
      unknown: [],
      optionalLacking: ["blender"],
      preferredUsed: [],
    });
  });
  it("lists an unanswered optional type as optionalLacking (intentional, worded as 'works without')", () => {
    expect(
      checkEquipment([req("stovetop"), req("blender", "optional")], [have("stovetop")]),
    ).toMatchObject({
      status: "ok",
      optionalLacking: ["blender"],
    });
  });
  it("reports preferred types used, required or optional, only while Have", () => {
    const v = checkEquipment(
      [req("oven"), req("mixing-bowls", "optional"), req("grill", "optional")],
      [have("oven", true), have("mixing-bowls", true), lack("grill")],
    );
    expect(v.status).toBe("ok");
    expect(v.preferredUsed).toEqual(["oven", "mixing-bowls"]);
  });
  it("a recipe with only optional rows is ok, not no_data", () => {
    expect(checkEquipment([req("mixing-bowls", "optional")], [])).toMatchObject({ status: "ok" });
  });
  it("lets required win when a type is listed both ways", () => {
    const rows = [req("oven", "optional"), req("oven")];
    expect(checkEquipment(rows, [lack("oven")]).status).toBe("blocked");
    expect(checkEquipment([...rows].reverse(), [lack("oven")]).status).toBe("blocked");
  });
  it("gives identical results for every ordering of requirements and household records", () => {
    const rows = [
      req("large-pot"),
      req("stovetop"),
      req("blender", "optional"),
      req("colander", "optional"),
    ];
    const mine = [have("stovetop", true), lack("large-pot"), lack("colander")];
    const expected = checkEquipment(rows, mine);
    const perms = <T>(xs: T[]): T[][] =>
      xs.length <= 1
        ? [xs]
        : xs.flatMap((x, i) =>
            perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]),
          );
    for (const r of perms(rows))
      for (const h of perms(mine)) expect(checkEquipment(r, h)).toEqual(expected);
  });
  it("does not change when the household records the same types in another order or repeats one", () => {
    const rows = [req("oven")];
    expect(checkEquipment(rows, [have("oven"), have("oven")])).toEqual(
      checkEquipment(rows, [have("oven")]),
    );
  });
});

describe("wording", () => {
  it("uses the exact approved strings", () => {
    expect(EQUIPMENT_DISCLAIMER).toBe(
      "Equipment filtering only reflects what you told us you have. It says nothing about whether a recipe is safe or suits your diet.",
    );
    expect(EQUIPMENT_UNREVIEWED_NOTE).toBe(
      "Equipment tags on the starter recipes were written by the Smart Pantry project and are not yet reviewed.",
    );
    expect(EQUIPMENT_NOT_GIVEN).toBe("equipment not given");
    expect(EQUIPMENT_ALL_HIDDEN).toBe("every recipe is hidden by your equipment");
    expect(EQUIPMENT_NO_RECIPES).toBe("No recipes to show.");
    expect(needsLabel("Oven")).toBe("needs Oven, which you haven't said you have");
    expect(blockedLabel("Oven")).toBe("needs Oven, which you said you don't have");
    expect(worksWithoutLabel("Blender")).toBe("works without Blender");
    expect(preferredLabel("Skillet or frying pan")).toBe(
      "uses your preferred Skillet or frying pan",
    );
    expect(hiddenCountLabel(1)).toBe("1 recipe hidden by your equipment");
    expect(hiddenCountLabel(3)).toBe("3 recipes hidden by your equipment");
    expect(EQUIPMENT_STATE_WORDS).toEqual({
      have: "Have",
      preferred: "Preferred",
      unavailable: "Don't have",
      unsure: "Not sure",
    });
  });
  it("names the household's answer in words", () => {
    expect(equipmentStateWord({ state: "have", preferred: false })).toBe("Have");
    expect(equipmentStateWord({ state: "have", preferred: true })).toBe("Preferred");
    expect(equipmentStateWord({ state: "unavailable", preferred: false })).toBe("Don't have");
    expect(equipmentStateWord({ state: "unsure", preferred: false })).toBe("Not sure");
  });
  it("describes each verdict as ordered label lines", () => {
    expect(describeEquipment(checkEquipment([], []))).toEqual(["equipment not given"]);
    expect(
      describeEquipment(
        checkEquipment(
          [req("oven"), req("blender", "optional"), req("skillet")],
          [have("skillet", true)],
        ),
      ),
    ).toEqual([
      "needs Oven, which you haven't said you have",
      "works without Blender",
      "uses your preferred Skillet or frying pan",
    ]);
    expect(describeEquipment(checkEquipment([req("oven")], [lack("oven")]))).toEqual([
      "needs Oven, which you said you don't have",
    ]);
    expect(describeEquipment(checkEquipment([req("oven")], [have("oven")]))).toEqual([]);
  });
  it("never calls a recipe safe or allergen-free outside the disclaimer", () => {
    const all = [
      EQUIPMENT_UNREVIEWED_NOTE,
      EQUIPMENT_NOT_GIVEN,
      EQUIPMENT_ALL_HIDDEN,
      EQUIPMENT_NO_RECIPES,
      needsLabel("X"),
      blockedLabel("X"),
      worksWithoutLabel("X"),
      preferredLabel("X"),
      hiddenCountLabel(2),
      ...Object.values(EQUIPMENT_STATE_WORDS),
    ];
    for (const s of all) expect(s).not.toMatch(/safe|allerg/i);
    expect(EQUIPMENT_DISCLAIMER).not.toMatch(/allerg/i);
    expect(EQUIPMENT_UNREVIEWED_NOTE).not.toMatch(/founder/i);
  });
});

describe("curated tags", () => {
  const byTitle = new Map(CURATED_EQUIPMENT_TAGS.map((t) => [t.title, t] as const));
  it("covers the 12 curated recipes by position and title, with 32 rows in total", () => {
    expect(CURATED_EQUIPMENT_TAGS).toHaveLength(12);
    CURATED_RECIPES.forEach((r, i) => {
      expect(CURATED_EQUIPMENT_TAGS[i]!.position).toBe(i + 1);
      expect(CURATED_EQUIPMENT_TAGS[i]!.title).toBe(r.title);
    });
    expect(
      CURATED_EQUIPMENT_TAGS.reduce((n, t) => n + t.required.length + t.optional.length, 0),
    ).toBe(32);
  });
  it("references only real types, never twice for one recipe", () => {
    for (const t of CURATED_EQUIPMENT_TAGS) {
      const all = [...t.required, ...t.optional];
      expect(new Set(all).size).toBe(all.length);
      for (const id of all) expect(EQUIPMENT_TYPE_IDS).toContain(id);
      expect(normalizeRequirements(all.map((i) => req(i))).ok).toBe(true);
    }
  });
  it("marks the alternatives in authored 'X or Y' notes optional, never required", () => {
    expect(byTitle.get("Weeknight Tomato Soup")!.optional).toEqual([
      "blender",
      "immersion-blender",
    ]);
    expect(byTitle.get("Veggie Fried Rice")!.required).not.toContain("skillet");
    expect(byTitle.get("Veggie Fried Rice")!.optional).toContain("skillet");
    expect(byTitle.get("Fluffy Pancakes")!.required).not.toContain("skillet");
    expect(byTitle.get("Fluffy Pancakes")!.optional).toContain("skillet");
    expect(byTitle.get("Chickpea and Spinach Curry")!.required).toEqual(["stovetop"]);
    expect(byTitle.get("Chickpea and Spinach Curry")!.optional).toEqual(["saucepan", "skillet"]);
    // The authored notes still say so (the tags were derived from them by hand, not by code).
    const note = (title: string) => CURATED_RECIPES.find((r) => r.title === title)!.toolsNote;
    expect(note("Weeknight Tomato Soup")).toMatch(/blender or immersion blender/);
    expect(note("Veggie Fried Rice")).toMatch(/skillet or wok/);
    expect(note("Fluffy Pancakes")).toMatch(/skillet or griddle/);
    expect(note("Chickpea and Spinach Curry")).toMatch(/saucepan or deep skillet/);
  });
  it("keeps the no-heat salad without required equipment (status ok, not 'equipment not given')", () => {
    const t = byTitle.get("Cucumber Tomato Feta Salad")!;
    expect(t.required).toEqual([]);
    const v = checkEquipment(
      t.optional.map((i) => req(i, "optional")),
      [],
    );
    expect(v.status).toBe("ok");
  });
  it("never hides a recipe for an empty household or one that only lacks optional gear", () => {
    for (const t of CURATED_EQUIPMENT_TAGS) {
      const rows = [...t.required.map((i) => req(i)), ...t.optional.map((i) => req(i, "optional"))];
      expect(checkEquipment(rows, []).status).not.toBe("blocked");
      expect(checkEquipment(rows, t.optional.map(lack)).status).not.toBe("blocked");
    }
  });
});
