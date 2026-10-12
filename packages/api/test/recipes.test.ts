import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import {
  recipeAmountFromStored,
  renderRecipeAmount,
  renderStep,
  type MeasurementSystem,
} from "@smartpantry/domain";
import { createCaller } from "../src";

let t: TestDb;
let a: string;
let b: string;
const as = (authUserId: string) =>
  createCaller({ db: t.db, session: { status: "active", authUserId } });
const rows = async <T>(q: string) => (await t.pg.query<T>(q)).rows;

const content = (over: Record<string, unknown> = {}) => ({
  title: "Test porridge",
  baseServings: 4,
  ingredients: [
    { amount: "1 1/2 cups", name: "rolled oats" },
    { amount: "2-3 tbsp", name: "honey" },
    { amount: "3", name: "eggs" },
    { amount: "to taste", name: "salt" },
  ],
  steps: ["Stir {i1} with {i2}.", "Fold in {i3}; season with {i4}."],
  ...over,
});

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "recipe-a");
  b = await createAuthUser(t.pg, "recipe-b");
  await as(a).account.bootstrap();
  await as(b).account.bootstrap();
});
afterAll(() => t.pg.close());

describe("curated library", () => {
  it("lists the twelve prototype recipes, labeled and attributed", async () => {
    const list = await as(a).recipes.list({ scope: "curated" });
    expect(list).toHaveLength(12);
    expect(list.every((r) => r.visibility === "curated" && r.isPrototypeContent)).toBe(true);
    expect(await as(a).recipes.list({ scope: "mine" })).toEqual([]);
    const detail = await as(a).recipes.get({ id: list[0]!.id });
    expect(detail.canEdit).toBe(false);
    expect(detail.sourceLabel).toMatch(/prototype/i);
    expect(detail.sourceAttribution).toMatch(/original/i);
    expect(detail.measurementSystem).toBe("us_customary");
  });

  it("returns exact decimal strings and scales them through the domain package (4 -> 6 and 4 -> 2)", async () => {
    const list = await as(a).recipes.list({ scope: "curated" });
    const pancakes = await as(a).recipes.get({
      id: list.find((r) => r.title === "Fluffy Pancakes")!.id,
    });
    expect(pancakes.baseServings).toBe(4);
    expect(typeof pancakes.ingredients[0]!.amountLow).toBe("string");
    const render = (i: number, target: number, system: MeasurementSystem = "us_customary") => {
      const r = renderRecipeAmount(
        recipeAmountFromStored(pancakes.ingredients[i] as never),
        4,
        target,
        system,
      );
      if (!r.ok) throw new Error(r.error);
      return r.value;
    };
    expect(render(0, 6)).toBe("2 1/4 cups");
    expect(render(0, 2)).toBe("3/4 cup");
    expect(render(0, 6, "metric")).toBe("532 ml");
    const lines = pancakes.ingredients.map((l) => ({
      name: l.name,
      amount: recipeAmountFromStored(l as never),
    }));
    expect(renderStep(pancakes.steps[0]!.instruction, lines, 4, 6, "us_customary")).toBe(
      "Whisk 2 1/4 cups all-purpose flour, 3 tbsp sugar, 1 tbsp baking powder, and 3/4 tsp salt together in a large bowl.",
    );
  });

  it("is read-only: edit and archive are denied, copying is allowed", async () => {
    const [curated] = await as(a).recipes.list({ scope: "curated" });
    await expect(as(a).recipes.update({ id: curated!.id, ...content() })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "CURATED_READ_ONLY",
    });
    await expect(as(a).recipes.archive({ id: curated!.id })).rejects.toMatchObject({
      message: "CURATED_READ_ONLY",
    });
    const copy = await as(a).recipes.copy({ id: curated!.id });
    const detail = await as(a).recipes.get({ id: copy.id });
    expect(detail).toMatchObject({ visibility: "private", canEdit: true, versionNumber: 1 });
    expect(detail.title).toBe(`${curated!.title} (copy)`);
    expect(detail.sourceAttribution).toMatch(/original/i); // attribution travels with the copy
    expect(detail.ingredients.length).toBeGreaterThan(3);
    // The curated original is untouched.
    expect((await as(a).recipes.get({ id: curated!.id })).title).toBe(curated!.title);
  });
});

describe("private recipes", () => {
  it("creates, stores exact amounts, links, and allows no source or attribution", async () => {
    const { id } = await as(a).recipes.create(content());
    const r = await as(a).recipes.get({ id });
    expect(r).toMatchObject({
      visibility: "private",
      canEdit: true,
      versionNumber: 1,
      sourceLabel: null,
      sourceAttribution: null,
    });
    expect(
      r.ingredients.map((l) => [l.amountKind, l.amountLow, l.amountHigh, l.amountUnit]),
    ).toEqual([
      ["exact", "1.5", null, "cup"],
      ["range", "2", "3", "tbsp"],
      ["count", "3", null, null],
      ["text", null, null, null],
    ]);
    expect(r.ingredients[0]).toMatchObject({
      amountText: "1 1/2 cups",
      ingredientId: "rolled-oats",
      linked: true,
    });
    const stored = await rows<{ normalized_low: string; normalized_unit: string }>(
      `select normalized_low::text, normalized_unit from recipe_ingredients where amount_text = '1 1/2 cups' and version_id = (select current_version_id from recipes where id = '${id}')`,
    );
    expect(stored[0]).toEqual({ normalized_low: "354.88235475", normalized_unit: "ml" });
    expect(r.steps.map((s) => s.position)).toEqual([1, 2]);
  });

  it("preserves original ingredient text and keeps unlinked free text", async () => {
    const { id } = await as(a).recipes.create(
      content({
        ingredients: [{ amount: "2 cups, divided", name: "grandma's mix" }],
        steps: ["Mix."],
      }),
    );
    const r = await as(a).recipes.get({ id });
    expect(r.ingredients[0]).toMatchObject({
      amountText: "2 cups, divided",
      amountKind: "text",
      linked: false,
      ingredientId: null,
    });
  });

  it("rejects ambiguous or invalid amounts and bad structure, naming the line", async () => {
    const bad = (over: Record<string, unknown>) => as(a).recipes.create(content(over) as never);
    await expect(
      bad({ ingredients: [{ amount: "8 oz", name: "cheese" }], steps: ["Mix {i1}."] }),
    ).rejects.toMatchObject({
      message: "AMOUNT_AMBIGUOUS_UNIT:1",
    });
    await expect(
      bad({
        ingredients: [
          { amount: "ok", name: "a" },
          { amount: "3-2 cups", name: "b" },
        ],
        steps: ["Mix {i1}."],
      }),
    ).rejects.toMatchObject({ message: "AMOUNT_INVALID_RANGE:2" });
    await expect(bad({ baseServings: 0 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(bad({ baseServings: 2.5 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(bad({ baseServings: 101 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(bad({ steps: ["Use {i9}."] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(bad({ steps: [] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(bad({ ingredients: [] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(bad({ dietaryTags: ["keto"] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      bad({
        ingredients: [{ amount: "1", name: "x", ingredientId: "nope" }],
        steps: ["Mix {i1}."],
      }),
    ).rejects.toMatchObject({ message: "UNKNOWN_INGREDIENT" });
  });

  it("stores dietary tags as author-supplied metadata", async () => {
    const { id } = await as(a).recipes.create(
      content({ dietaryTags: ["vegan", "vegan", "gluten_free"] }),
    );
    expect((await as(a).recipes.get({ id })).dietaryTags.sort()).toEqual(["gluten_free", "vegan"]);
  });

  it("editing creates a new version and leaves the previous one unchanged", async () => {
    const { id } = await as(a).recipes.create(content({ title: "Evolving soup" }));
    const edited = await as(a).recipes.update({
      id,
      ...content({ title: "Evolving soup v2", baseServings: 6, steps: ["New step {i1}."] }),
    });
    expect(edited).toEqual({ id, versionNumber: 2, changed: true });
    const current = await as(a).recipes.get({ id });
    const first = await as(a).recipes.get({ id, versionNumber: 1 });
    expect(current).toMatchObject({
      title: "Evolving soup v2",
      versionNumber: 2,
      baseServings: 6,
      isCurrentVersion: true,
    });
    expect(first).toMatchObject({
      title: "Evolving soup",
      versionNumber: 1,
      baseServings: 4,
      isCurrentVersion: false,
    });
    expect(first.steps).toHaveLength(2);
    expect((await as(a).recipes.versions({ id })).map((v) => [v.versionNumber, v.current])).toEqual(
      [
        [2, true],
        [1, false],
      ],
    );
    // Saving identical content again makes no new version.
    const again = await as(a).recipes.update({
      id,
      ...content({ title: "Evolving soup v2", baseServings: 6, steps: ["New step {i1}."] }),
    });
    expect(again).toMatchObject({ versionNumber: 2, changed: false });
    expect(await as(a).recipes.versions({ id })).toHaveLength(2);
  });

  it("archives a private recipe, hides it, and refuses further edits", async () => {
    const { id } = await as(a).recipes.create(content({ title: "Short-lived dish" }));
    await as(a).recipes.archive({ id });
    expect((await as(a).recipes.list({ scope: "mine" })).map((r) => r.id)).not.toContain(id);
    await expect(as(a).recipes.update({ id, ...content() })).rejects.toMatchObject({
      message: "ARCHIVED",
    });
  });

  it("caps private recipes per household", async () => {
    const u = await createAuthUser(t.pg, "recipe-cap");
    await as(u).account.bootstrap();
    const [{ pid, hid } = { pid: "", hid: "" }] = await rows<{ pid: string; hid: string }>(
      `select p.id pid, m.household_id hid from user_profiles p join household_members m on m.user_id = p.id where p.auth_user_id = '${u}'`,
    );
    await t.pg.exec(
      `insert into recipes (visibility, household_id, created_by) select 'private', '${hid}', '${pid}' from generate_series(1, 200)`,
    );
    await expect(as(u).recipes.create(content())).rejects.toMatchObject({
      message: "LIST_LIMIT_REACHED",
    });
  });
});

describe("household isolation for recipes", () => {
  it("hides private recipes from other households in every procedure", async () => {
    const mine = await as(a).recipes.create(content({ title: "A only" }));
    expect((await as(b).recipes.list({ scope: "all" })).map((r) => r.title)).not.toContain(
      "A only",
    );
    expect((await as(b).recipes.list({ scope: "mine" })).map((r) => r.title)).not.toContain(
      "A only",
    );
    for (const call of [
      () => as(b).recipes.get({ id: mine.id }),
      () => as(b).recipes.get({ id: mine.id, versionNumber: 1 }),
      () => as(b).recipes.versions({ id: mine.id }),
      () => as(b).recipes.update({ id: mine.id, ...content() }),
      () => as(b).recipes.copy({ id: mine.id }),
      () => as(b).recipes.archive({ id: mine.id }),
    ]) {
      await expect(call()).rejects.toMatchObject({ code: "NOT_FOUND" });
    }
  });

  it("is enforced by the database: RLS, immutability, and curated read-only", async () => {
    const asUser = (id: string, query: string) =>
      t.db.transaction(async (tx) => {
        await tx.execute(
          sql`select set_config('role', 'authenticated', true), set_config('request.jwt.claims', ${JSON.stringify({ sub: id })}, true)`,
        );
        return tx.execute(sql.raw(query));
      });
    const count = async (id: string, q: string) =>
      ((await asUser(id, q)) as unknown as { rows: { n: number }[] }).rows[0]!.n;
    // B cannot see A's private rows at any level.
    expect(
      await count(
        b,
        "select count(*)::int n from recipes r where r.visibility = 'private' and r.id = (select recipe_id from recipe_versions where title = 'A only' limit 1)",
      ),
    ).toBe(0);
    const aVersions = await count(
      a,
      "select count(*)::int n from recipe_versions where title = 'A only'",
    );
    expect(aVersions).toBe(1);
    expect(
      await count(b, "select count(*)::int n from recipe_versions where title = 'A only'"),
    ).toBe(0);
    expect(
      await count(
        b,
        "select count(*)::int n from recipe_ingredients i join recipe_versions v on v.id = i.version_id where v.title = 'A only'",
      ),
    ).toBe(0);
    expect(
      await count(
        b,
        "select count(*)::int n from recipe_steps s join recipe_versions v on v.id = s.version_id where v.title = 'A only'",
      ),
    ).toBe(0);
    // Versions, lines, and steps are immutable for the API role.
    await expect(asUser(a, "update recipe_versions set title = 'x'")).rejects.toThrow();
    await expect(asUser(a, "delete from recipe_versions")).rejects.toThrow();
    await expect(asUser(a, "update recipe_ingredients set name = 'x'")).rejects.toThrow();
    await expect(asUser(a, "delete from recipe_steps")).rejects.toThrow();
    // Curated rows cannot be created, changed, or removed through the API role.
    await expect(
      asUser(a, "insert into recipes (visibility) values ('curated')"),
    ).rejects.toThrow();
    await t.pg.query("update recipes set archived_at = null where visibility = 'curated'");
    await asUser(a, "update recipes set archived_at = now() where visibility = 'curated'");
    expect(
      (
        await t.pg.query<{ n: number }>(
          "select count(*)::int n from recipes where visibility = 'curated' and archived_at is not null",
        )
      ).rows[0]!.n,
    ).toBe(0);
    await expect(asUser(a, "delete from recipes")).rejects.toThrow();
    await expect(
      asUser(
        a,
        "insert into recipe_versions (recipe_id, version_number, title, base_servings) select id, 99, 'x', 1 from recipes where visibility = 'curated' limit 1",
      ),
    ).rejects.toThrow();
    // A user cannot attach a version to another household's recipe.
    const [{ id: rid } = { id: "" }] = await rows<{ id: string }>(
      "select r.id from recipes r join recipe_versions v on v.id = r.current_version_id where v.title = 'A only'",
    );
    await expect(
      asUser(
        b,
        `insert into recipe_versions (recipe_id, version_number, title, base_servings) values ('${rid}', 99, 'x', 1)`,
      ),
    ).rejects.toThrow();
  });
});
