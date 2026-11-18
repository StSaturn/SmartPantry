import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { createCaller, type SessionState } from "../src";
import { resetImportLimiterForTests } from "../src/recipe-import-limiter";
import { snapshotCounts } from "./support/snapshot-counts";

let t: TestDb;
let a: string;
let b: string;
let clock = 1_800_000_000_000;
const limits = { previewsPerMinute: 10, savesPerMinute: 5 };
const ctxFor = (session: SessionState) =>
  createCaller({
    db: t.db,
    session,
    recipeImport: { now: () => new Date(clock), limits },
  });
const as = (authUserId: string) => ctxFor({ status: "active", authUserId });

const recipe = (over: Record<string, unknown> = {}) => ({
  "@context": "https://schema.org",
  "@type": "Recipe",
  name: "Imported pancakes",
  recipeYield: "4 servings",
  prepTime: "PT10M",
  cookTime: "PT20M",
  author: { "@type": "Person", name: "Pat Cook" },
  url: "https://example.com/pancakes",
  recipeIngredient: ["1 1/2 cups all-purpose flour", "2 eggs", "salt to taste"],
  recipeInstructions: ["Whisk the flour and eggs.", "Cook in a pan."],
  ...over,
});
const own = (over: Record<string, unknown> = {}) => ({
  text: JSON.stringify(recipe()),
  attestation: "own" as const,
  ...over,
});
const permission = (over: Record<string, unknown> = {}) => ({
  text: JSON.stringify(recipe()),
  attestation: "permission" as const,
  sourceTitle: "Pat's Pancake Book",
  author: "Pat Cook",
  url: "https://example.com/pancakes",
  permissionNote: "Written permission from Pat",
  ...over,
});

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "import-a");
  b = await createAuthUser(t.pg, "import-b");
  await as(a).account.bootstrap();
  await as(b).account.bootstrap();
});
afterAll(() => t.pg.close());
beforeEach(() => {
  resetImportLimiterForTests();
  clock += 3_600_000;
});

describe("preview", () => {
  it("returns the draft and the exact strings that will be saved, and writes nothing", async () => {
    const before = await snapshotCounts(t);
    const p = await as(a).recipes.importPreview(permission());
    expect(p.draft).toMatchObject({
      title: "Imported pancakes",
      servings: 4,
      prepMinutes: 10,
      cookMinutes: 20,
      author: "Pat Cook",
      url: "https://example.com/pancakes",
    });
    expect(p.draft.lines[0]).toEqual({
      amount: "1 1/2 cups",
      name: "all-purpose flour",
      amountRead: true,
    });
    expect(p.attribution).toEqual({
      sourceLabel: "Pat's Pancake Book",
      sourceAttribution:
        "Imported. By Pat Cook. Original: https://example.com/pancakes. Permission: Written permission from Pat.",
    });
    expect(p.attributionRefusal).toBeNull();
    expect(p.buildRefusal).toBeNull();
    expect(await snapshotCounts(t)).toEqual(before);
  });
  it("works before the attestation is chosen and reports what is missing", async () => {
    const p = await as(a).recipes.importPreview({ text: JSON.stringify(recipe()) });
    expect(p.attribution).toBeNull();
    expect(p.attributionRefusal).toEqual({ id: "ATTESTATION_REQUIRED" });
    expect(p.draft.author).toBe("Pat Cook");
  });
  it("reports missing servings without blocking the preview", async () => {
    const p = await as(a).recipes.importPreview(
      own({ text: JSON.stringify(recipe({ recipeYield: "lots" })) }),
    );
    expect(p.draft.servings).toBeNull();
    expect(p.buildRefusal).toEqual({ id: "SERVINGS_REQUIRED", field: "servings" });
    const fixed = await as(a).recipes.importPreview(
      own({ text: JSON.stringify(recipe({ recipeYield: "lots" })), servings: 6 }),
    );
    expect(fixed.buildRefusal).toBeNull();
  });
  it("refuses unreadable input with a stable message and no input", async () => {
    const call = (text: string) => as(a).recipes.importPreview(own({ text }));
    await expect(call("<html>SENTINEL</html>")).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "NOT_DATA_PAGE",
    });
    await expect(call(JSON.stringify(recipe({ name: "<b>x" })))).rejects.toMatchObject({
      message: "HYGIENE_MARKUP:title",
    });
    await expect(
      call(JSON.stringify(recipe({ recipeIngredient: ["ok", "javascript:x"] }))),
    ).rejects.toMatchObject({ message: "HYGIENE_SCHEME:ingredient:2" });
  });
});

describe("confirm", () => {
  it("creates exactly one private recipe with its source attached and changes nothing else", async () => {
    const before = await snapshotCounts(t);
    const { id } = await as(a).recipes.importConfirm(permission());
    const after = await snapshotCounts(t);
    const delta = Object.fromEntries(
      Object.keys(after)
        .map((k) => [k, (after[k] ?? 0) - (before[k] ?? 0)] as const)
        .filter(([, d]) => d !== 0),
    );
    expect(delta).toEqual({
      recipes: 1,
      recipe_versions: 1,
      recipe_ingredients: 3,
      recipe_steps: 2,
    });
    const r = await as(a).recipes.get({ id });
    expect(r).toMatchObject({
      visibility: "private",
      canEdit: true,
      versionNumber: 1,
      title: "Imported pancakes",
      baseServings: 4,
      prepMinutes: 10,
      cookMinutes: 20,
      sourceLabel: "Pat's Pancake Book",
      sourceAttribution:
        "Imported. By Pat Cook. Original: https://example.com/pancakes. Permission: Written permission from Pat.",
      dietaryTags: [],
      isPrototypeContent: false,
    });
    expect(r.ingredients[0]).toMatchObject({ name: "all-purpose flour", amountText: "1 1/2 cups" });
    expect(r.steps.map((s) => s.instruction)).toEqual([
      "Whisk the flour and eggs.",
      "Cook in a pan.",
    ]);
  });
  it("labels an own recipe and applies the member's title and servings edits", async () => {
    const { id } = await as(a).recipes.importConfirm(
      own({
        title: "My pancakes",
        servings: 6,
        text: JSON.stringify(recipe({ recipeYield: "lots" })),
      }),
    );
    const r = await as(a).recipes.get({ id });
    expect(r).toMatchObject({
      title: "My pancakes",
      baseServings: 6,
      sourceLabel: "My recipe",
      sourceAttribution: "Imported. Confirmed by the member as their own recipe.",
    });
  });
  it("ignores any client-supplied source text and refuses unknown keys", async () => {
    await expect(
      as(a).recipes.importConfirm({
        ...own(),
        sourceLabel: "Forged",
        sourceAttribution: "Forged",
      } as never),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    for (const key of [
      "household",
      "householdId",
      "visibility",
      "curated",
      "createdBy",
      "copiedFrom",
      "isPrototypeContent",
      "description",
      "dietaryTags",
      "equipment",
    ]) {
      await expect(
        as(a).recipes.importConfirm({ ...own(), [key]: "x" } as never),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
      await expect(
        as(a).recipes.importPreview({ ...own(), [key]: "x" } as never),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
    }
  });
  it("refuses a missing attestation, servings, or short note, and writes nothing", async () => {
    const before = await snapshotCounts(t);
    await expect(
      as(a).recipes.importConfirm({ text: JSON.stringify(recipe()) }),
    ).rejects.toMatchObject({
      message: "ATTESTATION_REQUIRED",
    });
    await expect(
      as(a).recipes.importConfirm(permission({ permissionNote: "short" })),
    ).rejects.toMatchObject({ message: "NOTE_TOO_SHORT:permissionNote" });
    await expect(
      as(a).recipes.importConfirm(own({ text: JSON.stringify(recipe({ recipeYield: "x" })) })),
    ).rejects.toMatchObject({ message: "SERVINGS_REQUIRED:servings" });
    expect(await snapshotCounts(t)).toEqual(before);
  });
  it("refuses hostile content posted straight to confirm", async () => {
    const before = await snapshotCounts(t);
    for (const [bad, id] of [
      [recipe({ name: "<script>alert(1)</script>" }), "HYGIENE_MARKUP:title"],
      [recipe({ recipeInstructions: ["Use {i99} here"] }), "STEP_REF_SYNTAX:step:1"],
    ] as const) {
      await expect(
        as(a).recipes.importConfirm(own({ text: JSON.stringify(bad) })),
      ).rejects.toMatchObject({
        message: id,
      });
    }
    expect(await snapshotCounts(t)).toEqual(before);
  });
});
