import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { appRouter, createCaller, type SessionState } from "../src";

let t: TestDb;
let a: string;
let b: string;
let ids: {
  restrictionB: string;
  dislikeB: string;
  locationB: string;
  itemB: string;
  eventB: string;
  recipeB: string;
  shopB: string;
  versionB: string;
  cookB: string;
};

const importRecipe = {
  "@type": "Recipe",
  name: "Boundary porridge",
  recipeYield: "2",
  recipeIngredient: ["1 cup oats"],
  recipeInstructions: ["Stir."],
};
const as = (authUserId: string) =>
  createCaller({ db: t.db, session: { status: "active", authUserId } });
const withSession = (session: SessionState) => createCaller({ db: t.db, session });

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "user-a");
  b = await createAuthUser(t.pg, "user-b");
  await as(a).account.bootstrap();
  await as(b).account.bootstrap();
  const rb = await as(b).preferences.addRestriction({ kind: "allergy", label: "Peanuts" });
  const db = await as(b).preferences.addDislike({ label: "Olives" });
  const lb = (await as(b).storage.list())[0]!;
  const made = await as(b).pantry.create({ name: "Flour", amount: "2 lb", locationId: lb.id });
  ids = {
    restrictionB: rb.id,
    dislikeB: db.id,
    locationB: lb.id,
    itemB: made.item.id,
    eventB: made.eventId,
    shopB: (await as(b).shopping.addManual({ name: "B napkins", amount: "1" })).id,
    versionB: "",
    cookB: "",
    recipeB: (
      await as(b).recipes.create({
        title: "B secret stew",
        baseServings: 4,
        ingredients: [{ amount: "1 cup", name: "stuff" }],
        steps: ["Cook {i1}."],
      })
    ).id,
  };
});
afterAll(() => t.pg.close());

beforeAll(async () => {
  // B cooks something, so A can be shown unable to read, undo, or reuse it.
  const rice = await as(b).pantry.create({
    name: "B rice",
    amount: "1 kg",
    locationId: ids.locationB,
    ingredientId: "white-rice",
  });
  const made = await as(b).recipes.create({
    title: "B rice bowl",
    baseServings: 4,
    ingredients: [{ amount: "100 g", name: "rice", ingredientId: "white-rice" }],
    steps: ["Cook {i1}."],
  });
  const preview = await as(b).cooking.preview({ recipeId: made.id });
  const cook = await as(b).cooking.confirm({
    idempotencyKey: "00000000-0000-4000-8000-0000000000b1",
    recipeVersionId: preview.recipeVersionId,
    servings: 4,
    allocations: [{ position: 1, pantryItemId: rice.item.id, value: "100", unit: "g" }],
  });
  ids.versionB = preview.recipeVersionId;
  ids.cookB = cook.record.id;
});

const uuid = "00000000-0000-4000-8000-000000000000";

// One entry per procedure. The coverage test below fails if a procedure is
// added to the router without being added here, so every procedure is covered
// by the unauthenticated and cross-user checks.
type Call = (c: ReturnType<typeof as>, i: typeof ids) => Promise<unknown>;
const calls: Record<string, Call> = {
  "account.bootstrap": (c) => c.account.bootstrap(),
  "preferences.get": (c) => c.preferences.get(),
  "preferences.setMeasurementSystem": (c) =>
    c.preferences.setMeasurementSystem({ measurementSystem: "metric" }),
  "preferences.addRestriction": (c) =>
    c.preferences.addRestriction({ kind: "allergy", label: "Sesame" }),
  "preferences.removeRestriction": (c, i) =>
    c.preferences.removeRestriction({ id: i.restrictionB }),
  "preferences.addDislike": (c) => c.preferences.addDislike({ label: "Cilantro" }),
  "preferences.removeDislike": (c, i) => c.preferences.removeDislike({ id: i.dislikeB }),
  "storage.list": (c) => c.storage.list(),
  "storage.get": (c, i) => c.storage.get({ id: i.locationB }),
  "ingredients.list": (c) => c.ingredients.list(),
  "pantry.list": (c) => c.pantry.list(),
  "pantry.create": (c, i) => c.pantry.create({ name: "Rice", locationId: i.locationB }),
  "pantry.update": (c, i) => c.pantry.update({ id: i.itemB, notes: "x" }),
  "pantry.adjust": (c, i) => c.pantry.adjust({ id: i.itemB, direction: "up" }),
  "pantry.archive": (c, i) => c.pantry.archive({ id: i.itemB }),
  "pantry.restore": (c, i) => c.pantry.restore({ id: i.itemB }),
  "pantry.undo": (c, i) => c.pantry.undo({ eventId: i.eventB }),
  "pantry.events": (c, i) => c.pantry.events({ id: i.itemB }),
  "pantry.reconcile": (c, i) =>
    c.pantry.reconcile({
      id: i.itemB,
      expectedUpdatedAt: new Date().toISOString(),
      action: { kind: "empty" },
    }),
  "pantry.reviewList": (c) => c.pantry.reviewList(),
  "recipes.list": (c) => c.recipes.list(),
  "recipes.get": (c, i) => c.recipes.get({ id: i.recipeB }),
  "recipes.versions": (c, i) => c.recipes.versions({ id: i.recipeB }),
  "recipes.create": (c) =>
    c.recipes.create({
      title: "x",
      baseServings: 2,
      ingredients: [{ amount: "1 cup", name: "y" }],
      steps: ["Do it."],
    }),
  "recipes.update": (c, i) =>
    c.recipes.update({
      id: i.recipeB,
      title: "hacked",
      baseServings: 2,
      ingredients: [{ amount: "1 cup", name: "y" }],
      steps: ["Do it."],
    }),
  "recipes.copy": (c, i) => c.recipes.copy({ id: i.recipeB }),
  "recipes.archive": (c, i) => c.recipes.archive({ id: i.recipeB }),
  "suggestions.list": (c) => c.suggestions.list(),
  "suggestions.explain": (c, i) => c.suggestions.explain({ id: i.recipeB }),
  "shopping.get": (c) => c.shopping.get(),
  "shopping.preview": (c, i) => c.shopping.preview({ recipeId: i.recipeB }),
  "shopping.addFromRecipe": (c, i) =>
    c.shopping.addFromRecipe({
      idempotencyKey: crypto.randomUUID(),
      recipeId: i.recipeB,
      servings: 4,
      positions: [1],
    }),
  "shopping.addManual": (c) => c.shopping.addManual({ name: "x" }),
  "shopping.updateItem": (c, i) => c.shopping.updateItem({ id: i.shopB, name: "hacked" }),
  "shopping.setChecked": (c, i) => c.shopping.setChecked({ id: i.shopB, checked: true }),
  "shopping.removeItem": (c, i) => c.shopping.removeItem({ id: i.shopB }),
  "shopping.clearChecked": (c) => c.shopping.clearChecked(),
  "cooking.preview": (c, i) => c.cooking.preview({ recipeId: i.recipeB }),
  "cooking.confirm": (c, i) =>
    c.cooking.confirm({
      idempotencyKey: "00000000-0000-4000-8000-0000000000a1",
      recipeVersionId: i.versionB,
      servings: 4,
      allocations: [{ position: 1, pantryItemId: i.itemB, value: "1", unit: "g" }],
    }),
  "cooking.get": (c, i) => c.cooking.get({ id: i.cookB }),
  "cooking.undo": (c, i) => c.cooking.undo({ id: i.cookB }),
  // Task 016: valid input, so the denial is decided by access and not by validation.
  "recipes.importPreview": (c) =>
    c.recipes.importPreview({ text: JSON.stringify(importRecipe), attestation: "own" }),
  "recipes.importConfirm": (c) =>
    c.recipes.importConfirm({ text: JSON.stringify(importRecipe), attestation: "own" }),
  "equipment.types": (c) => c.equipment.types(),
  "equipment.list": (c) => c.equipment.list(),
  "equipment.set": (c) => c.equipment.set({ typeId: "oven", state: "unavailable" }),
  // Task 011: a valid barcode, so the no-household row is decided by access and not by validation.
  "catalog.lookup": (c) => c.catalog.lookup({ barcode: "036000291452" }),
};

describe("authorization boundary", () => {
  it("covers every procedure in the router", () => {
    const procedures = Object.keys(appRouter._def.procedures).sort();
    expect(Object.keys(calls).sort()).toEqual(procedures);
  });

  it.each(Object.keys(calls))("%s rejects signed-out requests", async (name) => {
    await expect(calls[name]!(withSession({ status: "signed-out" }), ids)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "SIGNED_OUT",
    });
  });

  it.each(Object.keys(calls))(
    "%s rejects expired sessions with a distinct reason",
    async (name) => {
      await expect(calls[name]!(withSession({ status: "expired" }), ids)).rejects.toMatchObject({
        code: "UNAUTHORIZED",
        message: "SESSION_EXPIRED",
      });
    },
  );

  it("denies a signed-in user with no household instead of leaking data", async () => {
    const orphan = await createAuthUser(t.pg, "orphan");
    await expect(as(orphan).preferences.get()).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "NO_HOUSEHOLD",
    });
    await expect(as(orphan).storage.list()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("returns not found when A requests B's record ids, and changes nothing", async () => {
    for (const name of [
      "preferences.removeRestriction",
      "preferences.removeDislike",
      "storage.get",
      "pantry.create",
      "pantry.update",
      "pantry.adjust",
      "pantry.archive",
      "pantry.restore",
      "pantry.undo",
      "pantry.events",
      "pantry.reconcile",
      "recipes.get",
      "recipes.versions",
      "recipes.update",
      "recipes.copy",
      "recipes.archive",
      "suggestions.explain",
      "shopping.preview",
      "shopping.addFromRecipe",
      "shopping.updateItem",
      "shopping.setChecked",
      "shopping.removeItem",
      "cooking.preview",
      "cooking.confirm",
      "cooking.get",
      "cooking.undo",
    ]) {
      await expect(calls[name]!(as(a), ids)).rejects.toMatchObject({ code: "NOT_FOUND" });
    }
    const prefsB = await as(b).preferences.get();
    expect(prefsB.restrictions.map((r) => r.id)).toContain(ids.restrictionB);
    expect(prefsB.dislikes.map((r) => r.id)).toContain(ids.dislikeB);
    const itemB = (await as(b).pantry.list()).find((i) => i.id === ids.itemB);
    expect(itemB).toMatchObject({ name: "Flour", archived: false });
    expect(await as(b).pantry.events({ id: ids.itemB })).toHaveLength(1);
    const cookB = await as(b).cooking.get({ id: ids.cookB });
    expect(cookB).toMatchObject({ undone: false, canUndo: true });
    expect(cookB.deductions).toHaveLength(1);
    const listB = (await as(b).shopping.get()).items;
    expect(listB.map((i) => i.id)).toContain(ids.shopB);
    expect(listB.find((i) => i.id === ids.shopB)).toMatchObject({
      name: "B napkins",
      checked: false,
      edited: false,
    });
  });

  it("answers unknown ids exactly like B's ids", async () => {
    const unknown = await as(a)
      .storage.get({ id: uuid })
      .catch((e: unknown) => e);
    const foreign = await as(a)
      .storage.get({ id: ids.locationB })
      .catch((e: unknown) => e);
    expect(String((unknown as Error).message)).toBe(String((foreign as Error).message));
  });

  it("never returns B's data from list procedures", async () => {
    const prefsA = await as(a).preferences.get();
    expect(prefsA.restrictions).toEqual([]);
    expect(prefsA.dislikes).toEqual([]);
    const locsA = await as(a).storage.list();
    expect(locsA.map((l) => l.id)).not.toContain(ids.locationB);
    expect(locsA).toHaveLength(3);
  });

  it("does not echo input or stack traces in errors", async () => {
    const err = await as(a)
      .preferences.addDislike({ label: "x".repeat(200) })
      .catch((e: unknown) => e as Error);
    expect(JSON.stringify(err)).not.toContain("xxxxxxxx");
  });
});

describe("provisioning through the API", () => {
  it("is idempotent across repeated and concurrent callbacks", async () => {
    const u = await createAuthUser(t.pg, "user-d");
    const results = await Promise.all([1, 2, 3, 4].map(() => as(u).account.bootstrap()));
    expect(new Set(results.map((r) => r.householdId)).size).toBe(1);
    expect((await as(u).account.bootstrap()).householdId).toBe(results[0]!.householdId);
    expect(await as(u).storage.list()).toHaveLength(3);
  });

  it("seeds pantry, refrigerator, and freezer", async () => {
    const kinds = (await as(a).storage.list()).map((l) => l.kind);
    expect(kinds).toEqual(["pantry", "refrigerator", "freezer"]);
  });
});

describe("preferences", () => {
  it("stores allergies and exclusions as hard constraints, separate from dislikes", async () => {
    await as(a).preferences.addRestriction({ kind: "allergy", label: "  Tree   nuts " });
    await as(a).preferences.addRestriction({ kind: "religious", label: "Pork" });
    await as(a).preferences.addDislike({ label: "Mushrooms" });
    const prefs = await as(a).preferences.get();
    expect(prefs.restrictions.map((r) => [r.kind, r.label])).toEqual([
      ["allergy", "Tree nuts"],
      ["religious", "Pork"],
    ]);
    expect(prefs.dislikes.map((d) => d.label)).toEqual(["Mushrooms"]);
    const rows = await t.pg.query<{ severity: string }>(
      "select distinct severity from dietary_restrictions",
    );
    expect(rows.rows.map((r) => r.severity)).toEqual(["hard"]);
  });

  it("treats duplicates as the same entry", async () => {
    const one = await as(a).preferences.addDislike({ label: "Olives" });
    const two = await as(a).preferences.addDislike({ label: "  olives " });
    expect(two.id).toBe(one.id);
  });

  it("rejects invalid input", async () => {
    await expect(as(a).preferences.addDislike({ label: "   " })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(
      as(a).preferences.addRestriction({ kind: "allergy", label: "bad\u0000label" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      as(a).preferences.addRestriction({ kind: "bogus" as "allergy", label: "x" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      as(a).preferences.setMeasurementSystem({ measurementSystem: "imperial" as "metric" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("persists the measurement system", async () => {
    await as(a).preferences.setMeasurementSystem({ measurementSystem: "metric" });
    expect((await as(a).preferences.get()).measurementSystem).toBe("metric");
    expect((await as(b).preferences.get()).measurementSystem).toBe("us_customary");
  });

  it("enforces a list size limit", async () => {
    const u = await createAuthUser(t.pg, "user-e");
    await as(u).account.bootstrap();
    for (let i = 0; i < 50; i++) await as(u).preferences.addDislike({ label: `item ${i}` });
    await expect(as(u).preferences.addDislike({ label: "one more" })).rejects.toMatchObject({
      message: "LIST_LIMIT_REACHED",
    });
  });
});
