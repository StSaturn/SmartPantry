import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { EQUIPMENT_TYPE_IDS } from "@smartpantry/domain";
import { createCaller } from "../src";

// Slice B (T010-D3): equipment on the household's own recipes. All of this file is new; no slice A test changed.

let t: TestDb;
const as = (authUserId: string) =>
  createCaller({ db: t.db, session: { status: "active", authUserId } });
const rows = async <T>(q: string) => (await t.pg.query<T>(q)).rows;
const user = async (label: string) => {
  const id = await createAuthUser(t.pg, label);
  await as(id).account.bootstrap();
  return id;
};
const content = (title: string, extra: Record<string, unknown> = {}) => ({
  title,
  baseServings: 2,
  ingredients: [{ amount: "1 cup", name: "rice" }],
  steps: ["Cook {i1}."],
  ...extra,
});
const eq = (typeId: string, requirement: "required" | "optional" = "required") => ({
  typeId,
  requirement,
});
const shape = async (a: string, id: string, versionNumber?: number) =>
  (await as(a).recipes.get(versionNumber ? { id, versionNumber } : { id })).equipment.map((e) => [
    e.typeId,
    e.requirement,
    e.source,
  ]);
const recipeCount = async () =>
  (await rows<{ n: number }>("select count(*)::int n from recipes"))[0]!.n;
const reqCount = async () =>
  (await rows<{ n: number }>("select count(*)::int n from recipe_equipment"))[0]!.n;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(() => t.pg.close());

describe("create with equipment", () => {
  it("records the chosen requirements as the household's own data, in catalog order", async () => {
    const a = await user("auth-create");
    const { id } = await as(a).recipes.create(
      content("Roast", {
        equipment: [eq("baking-sheet"), eq("oven"), eq("mixing-bowls", "optional")],
      }),
    );
    expect(await shape(a, id)).toEqual([
      ["oven", "required", "user"],
      ["baking-sheet", "required", "user"],
      ["mixing-bowls", "optional", "user"],
    ]);
  });

  it("records nothing when equipment is omitted or empty", async () => {
    const a = await user("auth-none");
    const one = await as(a).recipes.create(content("Plain"));
    const two = await as(a).recipes.create(content("Plain two", { equipment: [] }));
    expect(await shape(a, one.id)).toEqual([]);
    expect(await shape(a, two.id)).toEqual([]);
  });

  it("lets required win when a type is listed both ways, in either order", async () => {
    const a = await user("auth-dup");
    const x = await as(a).recipes.create(
      content("Dup x", { equipment: [eq("oven", "optional"), eq("oven")] }),
    );
    const y = await as(a).recipes.create(
      content("Dup y", { equipment: [eq("oven"), eq("oven", "optional")] }),
    );
    expect(await shape(a, x.id)).toEqual([["oven", "required", "user"]]);
    expect(await shape(a, y.id)).toEqual([["oven", "required", "user"]]);
  });

  it("refuses an unknown type, a wrong shape, and more than 20 types, saving nothing", async () => {
    const a = await user("auth-bad");
    const before = { recipes: await recipeCount(), reqs: await reqCount() };
    await expect(
      as(a).recipes.create(content("Bad", { equipment: [eq("wok")] })),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "EQUIPMENT_UNKNOWN_TYPE",
    });
    await expect(
      as(a).recipes.create(
        content("Bad", { equipment: [{ typeId: "oven", requirement: "sometimes" }] }) as never,
      ),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      as(a).recipes.create(content("Bad", { equipment: [{ typeId: "oven" }] }) as never),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      as(a).recipes.create(
        content("Bad", { equipment: EQUIPMENT_TYPE_IDS.slice(0, 21).map((i) => eq(i)) }),
      ),
    ).rejects.toMatchObject({ code: "BAD_REQUEST", message: "EQUIPMENT_TOO_MANY" });
    expect({ recipes: await recipeCount(), reqs: await reqCount() }).toEqual(before);
    // Exactly 20 is fine, and repeats do not count twice.
    const ok = await as(a).recipes.create(
      content("Twenty", {
        equipment: [...EQUIPMENT_TYPE_IDS.slice(0, 20), "oven"].map((i) => eq(i)),
      }),
    );
    expect(await shape(a, ok.id)).toHaveLength(20);
  });

  it("makes an authored recipe subject to the equipment filter", async () => {
    const a = await user("auth-filter");
    await as(a).recipes.create(content("Needs a grill", { equipment: [eq("grill")] }));
    await as(a).recipes.create(content("Needs nothing"));
    await as(a).equipment.set({ typeId: "grill", state: "unavailable" });
    const r = await as(a).suggestions.list({ includeHidden: true });
    expect(r.suggestions.map((s) => s.title)).toContain("Needs nothing");
    expect(r.suggestions.map((s) => s.title)).not.toContain("Needs a grill");
    expect(r.equipmentHidden).toEqual([
      expect.objectContaining({ title: "Needs a grill", missing: ["grill"], unreviewed: false }),
    ]);
  });
});

describe("update with equipment", () => {
  const same = (r: Awaited<ReturnType<ReturnType<typeof as>["recipes"]["get"]>>, id: string) => ({
    id,
    title: r.title,
    description: r.description,
    baseServings: r.baseServings,
    prepMinutes: r.prepMinutes,
    cookMinutes: r.cookMinutes,
    toolsNote: r.toolsNote,
    sourceLabel: r.sourceLabel,
    sourceAttribution: r.sourceAttribution,
    dietaryTags: r.dietaryTags,
    ingredients: r.ingredients.map((l) => ({
      amount: l.amountText,
      name: l.name,
      preparation: l.preparation,
      ingredientId: l.ingredientId,
    })),
    steps: r.steps.map((s) => s.instruction),
  });

  it("creates a new version for a requirements-only edit and keeps the older version's requirements", async () => {
    const a = await user("auth-upd");
    const { id } = await as(a).recipes.create(content("Stew", { equipment: [eq("large-pot")] }));
    const r = await as(a).recipes.get({ id });
    expect(
      await as(a).recipes.update({ ...same(r, id), equipment: [eq("large-pot")] } as never),
    ).toMatchObject({
      changed: false,
      versionNumber: 1,
    });
    expect(
      await as(a).recipes.update({
        ...same(r, id),
        equipment: [eq("large-pot"), eq("colander", "optional")],
      } as never),
    ).toMatchObject({ changed: true, versionNumber: 2 });
    expect(await shape(a, id, 1)).toEqual([["large-pot", "required", "user"]]);
    expect(await shape(a, id)).toEqual([
      ["large-pot", "required", "user"],
      ["colander", "optional", "user"],
    ]);
  });

  it("keeps requirements when equipment is omitted and clears them with an explicit empty list", async () => {
    const a = await user("auth-keep");
    const { id } = await as(a).recipes.create(content("Soup", { equipment: [eq("stovetop")] }));
    const r = await as(a).recipes.get({ id });
    await as(a).recipes.update({ ...same(r, id), title: "Soup two" } as never);
    expect(await shape(a, id)).toEqual([["stovetop", "required", "user"]]);
    const r2 = await as(a).recipes.get({ id });
    expect(await as(a).recipes.update({ ...same(r2, id), equipment: [] } as never)).toMatchObject({
      changed: true,
      versionNumber: 3,
    });
    expect(await shape(a, id)).toEqual([]);
    expect(await shape(a, id, 2)).toEqual([["stovetop", "required", "user"]]);
  });

  it("refuses an invalid list without creating a version", async () => {
    const a = await user("auth-upd-bad");
    const { id } = await as(a).recipes.create(content("Plain"));
    const r = await as(a).recipes.get({ id });
    await expect(
      as(a).recipes.update({ ...same(r, id), equipment: [eq("wok")] } as never),
    ).rejects.toMatchObject({ code: "BAD_REQUEST", message: "EQUIPMENT_UNKNOWN_TYPE" });
    expect(await as(a).recipes.versions({ id })).toHaveLength(1);
  });

  it("checks ownership before validating the list (a foreign id is NOT_FOUND, not BAD_REQUEST)", async () => {
    const a = await user("auth-order-a");
    const b = await user("auth-order-b");
    const mine = await as(a).recipes.create(content("Mine"));
    const r = await as(a).recipes.get({ id: mine.id });
    await expect(
      as(b).recipes.update({ ...same(r, mine.id), equipment: [eq("wok")] } as never),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    // 61 raw entries are normalised first: repeats collapse, and too many distinct types give the stable code.
    await expect(
      as(a).recipes.update({
        ...same(r, mine.id),
        equipment: Array.from({ length: 61 }, () => eq("oven")),
      } as never),
    ).resolves.toMatchObject({ changed: true });
    await expect(
      as(a).recipes.update({
        ...same(r, mine.id),
        equipment: Array.from({ length: 61 }, (_, i) => eq(EQUIPMENT_TYPE_IDS[i % 24]!)),
      } as never),
    ).rejects.toMatchObject({ code: "BAD_REQUEST", message: "EQUIPMENT_TOO_MANY" });
  });

  it("cannot change a curated recipe or another household's recipe, and writes nothing", async () => {
    const a = await user("auth-own");
    const b = await user("auth-other");
    const mine = await as(a).recipes.create(content("Mine", { equipment: [eq("oven")] }));
    const r = await as(a).recipes.get({ id: mine.id });
    const before = await reqCount();
    await expect(
      as(b).recipes.update({ ...same(r, mine.id), equipment: [eq("grill")] } as never),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    const curated = (await as(a).recipes.list({ scope: "curated" }))[0]!.id;
    const c = await as(a).recipes.get({ id: curated });
    await expect(
      as(a).recipes.update({ ...same(c, curated), equipment: [eq("grill")] } as never),
    ).rejects.toMatchObject({ code: "FORBIDDEN", message: "CURATED_READ_ONLY" });
    expect(await reqCount()).toBe(before);
    expect(await shape(a, mine.id)).toEqual([["oven", "required", "user"]]);
  });
});
