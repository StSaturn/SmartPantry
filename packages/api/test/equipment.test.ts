import net from "node:net";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@smartpantry/database";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import {
  CURATED_EQUIPMENT_TAGS,
  CURATED_RECIPES,
  EQUIPMENT_TYPES,
  EQUIPMENT_TYPE_IDS,
} from "@smartpantry/domain";
import { createCaller } from "../src";

let t: TestDb;
const as = (authUserId: string) =>
  createCaller({ db: t.db, session: { status: "active", authUserId } });
const rows = async <T>(q: string) => (await t.pg.query<T>(q)).rows;
const user = async (label: string) => {
  const id = await createAuthUser(t.pg, label);
  await as(id).account.bootstrap();
  return id;
};
const find = <T extends { title: string }>(list: T[], title: string) =>
  list.find((x) => x.title === title)!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const content = (title: string) => ({
  title,
  baseServings: 2,
  ingredients: [{ amount: "1 cup", name: "rice" }],
  steps: ["Cook {i1}."],
});

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(() => t.pg.close());

describe("equipment.types and equipment.list", () => {
  it("lists the 24 shared types in order, grouped, with names only", async () => {
    const a = await user("eq-types");
    const types = await as(a).equipment.types();
    expect(types).toEqual(EQUIPMENT_TYPES.map((e) => ({ id: e.id, name: e.name, group: e.group })));
  });

  it("starts with every type Not sure, and stores nothing for it", async () => {
    const a = await user("eq-fresh");
    const list = await as(a).equipment.list();
    expect(list).toHaveLength(24);
    expect(list.every((e) => e.state === "unsure" && e.preferred === false)).toBe(true);
    const stored = await rows<{ n: number }>(
      `select count(*)::int n from household_equipment he join household_members m on m.household_id = he.household_id
         join user_profiles p on p.id = m.user_id where p.auth_user_id = '${a}'`,
    );
    expect(stored[0]!.n).toBe(0);
  });
});

describe("equipment.set", () => {
  it("records Have, Have and preferred, Don't have, and Not sure for one household", async () => {
    const a = await user("eq-set");
    const get = async (id: string) => (await as(a).equipment.list()).find((e) => e.id === id)!;
    expect(await as(a).equipment.set({ typeId: "oven", state: "have" })).toMatchObject({
      id: "oven",
      name: "Oven",
      state: "have",
      preferred: false,
    });
    expect(
      await as(a).equipment.set({ typeId: "oven", state: "have", preferred: true }),
    ).toMatchObject({
      state: "have",
      preferred: true,
    });
    expect(await get("oven")).toMatchObject({ state: "have", preferred: true });
    // Re-sending Have without preferred clears the mark (omitted means false).
    expect(await as(a).equipment.set({ typeId: "oven", state: "have" })).toMatchObject({
      preferred: false,
    });
    await as(a).equipment.set({ typeId: "oven", state: "have", preferred: true });
    expect(await as(a).equipment.set({ typeId: "oven", state: "unavailable" })).toMatchObject({
      state: "unavailable",
      preferred: false,
    });
    expect(await as(a).equipment.set({ typeId: "oven", state: "unsure" })).toMatchObject({
      state: "unsure",
      preferred: false,
    });
    expect(await get("oven")).toMatchObject({ state: "unsure" });
    // Not sure stores nothing: the row is gone, and removing it again is a no-op.
    const hh = (
      await rows<{ n: number }>(
        "select count(*)::int n from household_equipment he join household_members m on m.household_id = he.household_id join user_profiles p on p.id = m.user_id where p.auth_user_id = '" +
          a +
          "'",
      )
    )[0]!.n;
    expect(hh).toBe(0);
    await expect(as(a).equipment.set({ typeId: "oven", state: "unsure" })).resolves.toMatchObject({
      state: "unsure",
    });
  });

  it("refuses preferred without Have, unknown and malformed types, and nothing changes", async () => {
    const a = await user("eq-bad");
    await as(a).equipment.set({ typeId: "grill", state: "have", preferred: true });
    for (const state of ["unavailable", "unsure"] as const)
      await expect(
        as(a).equipment.set({ typeId: "grill", state, preferred: true }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "EQUIPMENT_PREFERRED_REQUIRES_HAVE",
      });
    await expect(as(a).equipment.set({ typeId: "wok", state: "have" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "EQUIPMENT_UNKNOWN_TYPE",
    });
    await expect(as(a).equipment.set({ typeId: "", state: "have" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(
      as(a).equipment.set({ typeId: "x".repeat(81), state: "have" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      as(a).equipment.set({ typeId: "oven", state: "maybe" } as never),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      as(a).equipment.set({ typeId: "oven", state: "have", preferred: "yes" } as never),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect((await as(a).equipment.list()).find((e) => e.id === "grill")).toMatchObject({
      state: "have",
      preferred: true,
    });
    // No error message carries the type or a name.
    await expect(as(a).equipment.set({ typeId: "wok", state: "have" })).rejects.not.toThrow(/wok/i);
  });

  it("changes no row when the value is the same (row count and updated_at unchanged)", async () => {
    const a = await user("eq-noop");
    await as(a).equipment.set({ typeId: "stovetop", state: "have", preferred: true });
    const read = async () =>
      (
        await rows<{ updated_at: string; n: number }>(
          `select updated_at::text, (select count(*)::int from household_equipment) n from household_equipment he
             join household_members m on m.household_id = he.household_id join user_profiles p on p.id = m.user_id
            where p.auth_user_id = '${a}' and he.equipment_type_id = 'stovetop'`,
        )
      )[0]!;
    const first = await read();
    await sleep(25); // a separate request, so now() differs
    await as(a).equipment.set({ typeId: "stovetop", state: "have", preferred: true });
    expect(await read()).toEqual(first);
    await sleep(25);
    await as(a).equipment.set({ typeId: "stovetop", state: "have" }); // a real change
    const changed = await read();
    expect(changed.updated_at).not.toBe(first.updated_at);
    expect(changed.n).toBe(first.n);
  });

  it("is last-write-wins and independent of the order types were recorded", async () => {
    const a = await user("eq-lww");
    const b = await user("eq-order");
    await as(a).equipment.set({ typeId: "oven", state: "have" });
    await as(a).equipment.set({ typeId: "oven", state: "unavailable" });
    expect((await as(a).equipment.list()).find((e) => e.id === "oven")!.state).toBe("unavailable");
    const ids = ["oven", "grill", "blender", "skillet"];
    for (const id of ids) await as(a).equipment.set({ typeId: id, state: "have" });
    for (const id of [...ids].reverse()) await as(b).equipment.set({ typeId: id, state: "have" });
    expect(await as(a).equipment.list()).toEqual((await as(b).equipment.list()).map((e) => e));
  });

  it("keeps one household's answers invisible and unchangeable by another", async () => {
    const a = await user("eq-iso-a");
    const b = await user("eq-iso-b");
    await as(a).equipment.set({ typeId: "oven", state: "have", preferred: true });
    await as(b).equipment.set({ typeId: "oven", state: "unavailable" });
    expect((await as(a).equipment.list()).find((e) => e.id === "oven")).toMatchObject({
      state: "have",
      preferred: true,
    });
    expect((await as(b).equipment.list()).find((e) => e.id === "oven")).toMatchObject({
      state: "unavailable",
      preferred: false,
    });
    await as(b).equipment.set({ typeId: "oven", state: "unsure" });
    expect((await as(a).equipment.list()).find((e) => e.id === "oven")).toMatchObject({
      state: "have",
    });
  });

  it("denies a signed-in user with no household every equipment procedure", async () => {
    const orphan = await createAuthUser(t.pg, "eq-orphan");
    for (const call of [
      () => as(orphan).equipment.types(),
      () => as(orphan).equipment.list(),
      () => as(orphan).equipment.set({ typeId: "oven", state: "have" }),
    ])
      await expect(call()).rejects.toMatchObject({ code: "FORBIDDEN", message: "NO_HOUSEHOLD" });
  });
});

describe("suggestions and the equipment filter", () => {
  const titlesOf = (r: { suggestions: { title: string }[] }) => r.suggestions.map((s) => s.title);
  const ovenRecipes = CURATED_EQUIPMENT_TAGS.filter((x) => x.required.includes("oven")).map(
    (x) => x.title,
  );

  it("hides nothing for a household that has recorded nothing, and labels each recipe", async () => {
    const a = await user("eq-s-empty");
    const r = await as(a).suggestions.list({ includeHidden: true });
    expect(r.suggestions).toHaveLength(12);
    expect(r.equipmentHiddenCount).toBe(0);
    expect(r.equipmentHidden).toEqual([]);
    const salad = find(r.suggestions, "Cucumber Tomato Feta Salad");
    expect(salad.equipment.status).toBe("ok"); // one optional row, nothing required
    expect(find(r.suggestions, "Sheet-Pan Lemon Chicken and Potatoes").equipment).toMatchObject({
      status: "unknown",
      unknown: ["oven", "baking-sheet"],
    });
    expect(r.suggestions.every((s) => s.equipmentUnreviewed)).toBe(true);
  });

  it("hides a recipe only when a REQUIRED type is marked Don't have, and lists it with the missing type", async () => {
    const a = await user("eq-s-block");
    await as(a).equipment.set({ typeId: "oven", state: "unavailable" });
    const r = await as(a).suggestions.list({ includeHidden: true });
    expect(titlesOf(r)).not.toContain("Baked Apple Oatmeal");
    for (const title of ovenRecipes) expect(titlesOf(r)).not.toContain(title);
    expect(r.suggestions).toHaveLength(12 - ovenRecipes.length);
    expect(r.equipmentHiddenCount).toBe(ovenRecipes.length);
    expect(r.equipmentHidden.map((h) => h.title).sort()).toEqual([...ovenRecipes].sort());
    expect(r.equipmentHidden.every((h) => h.missing.includes("oven") && h.unreviewed)).toBe(true);
    // The existing exclusion fields keep their meaning.
    expect(r.hiddenCount).toBe(0);
    expect(r.hidden).toEqual([]);
    // Without includeHidden the list stays closed but the count is still there.
    const closed = await as(a).suggestions.list();
    expect(closed.equipmentHiddenCount).toBe(ovenRecipes.length);
    expect(closed.equipmentHidden).toEqual([]);
  });

  it("does not hide for optional equipment, preferred equipment, or unanswered equipment", async () => {
    const a = await user("eq-s-soft");
    await as(a).equipment.set({ typeId: "blender", state: "unavailable" });
    await as(a).equipment.set({ typeId: "immersion-blender", state: "unavailable" });
    await as(a).equipment.set({ typeId: "stovetop", state: "have", preferred: true });
    const r = await as(a).suggestions.list();
    expect(r.suggestions).toHaveLength(12);
    const soup = find(r.suggestions, "Weeknight Tomato Soup");
    expect(soup.equipment).toMatchObject({
      status: "unknown", // Large pot not answered
      optionalLacking: ["blender", "immersion-blender"],
      preferredUsed: ["stovetop"],
    });
  });

  it("keeps the order and scores of what remains identical to a household with no records", async () => {
    const a = await user("eq-s-order-a");
    const b = await user("eq-s-order-b");
    for (const who of [a, b]) {
      const loc = (await as(who).storage.list())[0]!.id;
      for (const [name, amount] of [
        ["Flour", "2 lb"],
        ["Milk", "1 gallon"],
        ["Eggs", "1 dozen"],
        ["Spaghetti", "1 lb"],
      ] as const)
        await as(who).pantry.create({ name, amount, locationId: loc });
    }
    await as(b).equipment.set({ typeId: "oven", state: "unavailable" });
    await as(b).equipment.set({ typeId: "skillet", state: "have", preferred: true });
    const base = await as(a).suggestions.list();
    const mine = await as(b).suggestions.list();
    const pick = (s: (typeof base.suggestions)[number]) => ({
      recipeId: s.recipeId,
      score: s.score,
      counts: s.counts,
      summary: s.summary,
    });
    expect(mine.suggestions.map(pick)).toEqual(
      base.suggestions.filter((s) => !ovenRecipes.includes(s.title)).map(pick),
    );
  });

  it("evaluates the equipment filter and the dietary exclusion filter independently", async () => {
    const a = await user("eq-s-both");
    await as(a).preferences.addRestriction({ kind: "allergy", label: "Peanuts" });
    await as(a).equipment.set({ typeId: "oven", state: "unavailable" });
    const r = await as(a).suggestions.list({ includeHidden: true });
    const cookies = "Peanut Butter Banana Oat Cookies";
    expect(r.hidden.map((h) => h.title)).toEqual([cookies]); // exclusions only
    expect(r.hiddenCount).toBe(1);
    expect(r.equipmentHidden.map((h) => h.title)).toContain(cookies); // also counted under equipment
    expect(r.equipmentHiddenCount).toBe(ovenRecipes.length);
    expect(titlesOf(r)).not.toContain(cookies);
  });

  it("does not count recipes the time filter already dropped", async () => {
    const a = await user("eq-s-time");
    await as(a).equipment.set({ typeId: "oven", state: "unavailable" });
    const minutes = (title: string) => {
      const r = CURATED_RECIPES.find((x) => x.title === title)!;
      return r.prepMinutes + r.cookMinutes;
    };
    const limit = Math.min(...ovenRecipes.map(minutes));
    const r = await as(a).suggestions.list({ maxMinutes: limit, includeHidden: true });
    const within = ovenRecipes.filter((x) => minutes(x) <= limit);
    expect(r.equipmentHiddenCount).toBe(within.length);
    expect(r.equipmentHidden.map((h) => h.title).sort()).toEqual([...within].sort());
    expect(within.length).toBeLessThan(ovenRecipes.length);
  });

  it("can hide every remaining recipe and still reports it (nothing is dropped silently)", async () => {
    const a = await user("eq-s-all");
    for (const id of ["oven", "stovetop"])
      await as(a).equipment.set({ typeId: id, state: "unavailable" });
    await as(a).preferences.addRestriction({ kind: "other_exclusion", label: "feta" });
    const r = await as(a).suggestions.list({ includeHidden: true });
    expect(r.suggestions).toEqual([]);
    expect(r.hiddenCount).toBe(1); // the salad, by the exclusion filter
    expect(r.equipmentHiddenCount).toBe(11);
  });

  it("labels a recipe with no requirements as 'no data' and carries no unreviewed note for user data", async () => {
    const a = await user("eq-s-nodata");
    await as(a).recipes.create(content("Plain rice"));
    const r = await as(a).suggestions.list();
    const mine = find(r.suggestions, "Plain rice");
    expect(mine.equipment.status).toBe("no_data");
    expect(mine.equipmentUnreviewed).toBe(false);
  });

  it("explains a recipe's equipment, also when the recipe would be hidden", async () => {
    const a = await user("eq-s-explain");
    await as(a).equipment.set({ typeId: "oven", state: "unavailable" });
    const id = find(await as(a).recipes.list({ scope: "curated" }), "Baked Apple Oatmeal").id;
    const e = await as(a).suggestions.explain({ id });
    expect(e.equipment).toMatchObject({ status: "blocked", missing: ["oven"], unknown: [] });
    expect(e.equipmentUnreviewed).toBe(true);
  });

  it("asks the database for equipment exactly twice, however many recipes there are (no N+1)", async () => {
    const small = await user("eq-n1-small");
    const big = await user("eq-n1-big");
    for (let i = 0; i < 30; i++) await as(big).recipes.create(content(`Bulk ${i}`));
    const seen: string[] = [];
    const counting = drizzle(t.pg, {
      schema,
      logger: { logQuery: (q: string) => void seen.push(q) },
    }) as unknown as typeof t.db;
    const as2 = (id: string) =>
      createCaller({ db: counting, session: { status: "active", authUserId: id } });
    const count = async (who: string) => {
      seen.length = 0;
      const r = await as2(who).suggestions.list();
      return {
        n: r.suggestions.length,
        req: seen.filter((q) => q.includes('"recipe_equipment"')).length,
        hh: seen.filter((q) => q.includes('"household_equipment"')).length,
      };
    };
    const s = await count(small);
    const l = await count(big);
    expect(s).toMatchObject({ n: 12, req: 1, hh: 1 });
    expect(l).toMatchObject({ n: 42, req: 1, hh: 1 });
  });
});

describe("requirements follow recipe versions", () => {
  it("shows a curated recipe's requirements with the household's answers and the unreviewed source", async () => {
    const a = await user("eq-r-get");
    await as(a).equipment.set({ typeId: "oven", state: "have", preferred: true });
    await as(a).equipment.set({ typeId: "baking-sheet", state: "unavailable" });
    const id = find(
      await as(a).recipes.list({ scope: "curated" }),
      "Sheet-Pan Lemon Chicken and Potatoes",
    ).id;
    const r = await as(a).recipes.get({ id });
    expect(r.equipment).toEqual([
      {
        typeId: "oven",
        name: "Oven",
        requirement: "required",
        source: "curated_unreviewed",
        state: "have",
        preferred: true,
      },
      {
        typeId: "baking-sheet",
        name: "Baking sheet",
        requirement: "required",
        source: "curated_unreviewed",
        state: "unavailable",
        preferred: false,
      },
      {
        typeId: "instant-read-thermometer",
        name: "Instant-read thermometer",
        requirement: "optional",
        source: "curated_unreviewed",
        state: "unsure",
        preferred: false,
      },
    ]);
    expect(r.toolsNote).toBe("Large rimmed sheet pan, instant-read thermometer"); // unchanged
  });

  it("shows no requirements for a recipe without any", async () => {
    const a = await user("eq-r-none");
    const { id } = await as(a).recipes.create(content("Nothing special"));
    expect((await as(a).recipes.get({ id })).equipment).toEqual([]);
  });

  it("copies a curated recipe's requirements as the household's own data (no unreviewed provenance)", async () => {
    const a = await user("eq-r-copy");
    const src = find(await as(a).recipes.list({ scope: "curated" }), "Fluffy Pancakes").id;
    const copy = await as(a).recipes.copy({ id: src });
    const r = await as(a).recipes.get({ id: copy.id });
    expect(r.equipment.map((e) => [e.typeId, e.requirement, e.source])).toEqual([
      ["stovetop", "required", "user"],
      ["skillet", "optional", "user"],
      ["mixing-bowls", "optional", "user"],
    ]);
    const s = (await as(a).suggestions.list()).suggestions.find((x) => x.recipeId === copy.id)!;
    expect(s.equipmentUnreviewed).toBe(false);
    // The curated original is untouched.
    expect(
      (await as(a).recipes.get({ id: src })).equipment.every(
        (e) => e.source === "curated_unreviewed",
      ),
    ).toBe(true);
  });

  it("carries requirements into a new version on edit, keeps the old version's, and creates nothing for identical content", async () => {
    const a = await user("eq-r-edit");
    const src = find(await as(a).recipes.list({ scope: "curated" }), "Baked Apple Oatmeal").id;
    const copy = await as(a).recipes.copy({ id: src });
    const before = await as(a).recipes.get({ id: copy.id });
    const same = {
      id: copy.id,
      title: before.title,
      description: before.description,
      baseServings: before.baseServings,
      prepMinutes: before.prepMinutes,
      cookMinutes: before.cookMinutes,
      toolsNote: before.toolsNote,
      sourceLabel: before.sourceLabel,
      sourceAttribution: before.sourceAttribution,
      dietaryTags: before.dietaryTags,
      ingredients: before.ingredients.map((l) => ({
        amount: l.amountText,
        name: l.name,
        preparation: l.preparation,
        ingredientId: l.ingredientId,
      })),
      steps: before.steps.map((s) => s.instruction),
    };
    expect(await as(a).recipes.update(same as never)).toMatchObject({
      changed: false,
      versionNumber: 1,
    });
    expect(
      await as(a).recipes.update({ ...same, title: "Oatmeal, edited" } as never),
    ).toMatchObject({
      changed: true,
      versionNumber: 2,
    });
    const v2 = await as(a).recipes.get({ id: copy.id });
    const v1 = await as(a).recipes.get({ id: copy.id, versionNumber: 1 });
    const shape = (r: typeof v1) => r.equipment.map((e) => [e.typeId, e.requirement, e.source]);
    expect(shape(v2)).toEqual([
      ["oven", "required", "user"],
      ["baking-dish", "required", "user"],
    ]);
    expect(shape(v1)).toEqual(shape(v2));
    expect(
      (
        await rows<{ n: number }>(
          `select count(*)::int n from recipe_equipment where version_id in (select id from recipe_versions where recipe_id = '${copy.id}')`,
        )
      )[0]!.n,
    ).toBe(4);
  });

  it("keeps showing requirements on an archived recipe, which suggestions no longer offer", async () => {
    const a = await user("eq-r-arch");
    const copy = await as(a).recipes.copy({
      id: find(await as(a).recipes.list({ scope: "curated" }), "Black Bean Quesadillas").id,
    });
    await as(a).recipes.archive({ id: copy.id });
    expect((await as(a).recipes.get({ id: copy.id })).equipment).toHaveLength(2);
    expect(
      (await as(a).suggestions.list()).suggestions.find((s) => s.recipeId === copy.id),
    ).toBeUndefined();
  });

  it("never returns another household's requirements", async () => {
    const a = await user("eq-r-iso-a");
    const b = await user("eq-r-iso-b");
    const mine = await as(a).recipes.copy({
      id: find(await as(a).recipes.list({ scope: "curated" }), "Baked Apple Oatmeal").id,
    });
    await expect(as(b).recipes.get({ id: mine.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(as(b).suggestions.explain({ id: mine.id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    const list = await as(b).suggestions.list();
    expect(list.suggestions.some((s) => s.recipeId === mine.id)).toBe(false);
    expect(list.equipmentHidden.some((s) => s.recipeId === mine.id)).toBe(false);
  });
});

describe("privacy", () => {
  it("writes no logs and makes no network calls across a full equipment workflow, errors included", async () => {
    const a = await user("eq-priv");
    const log = ["log", "info", "warn", "error", "debug"].map((m) =>
      vi.spyOn(console, m as "log").mockImplementation(() => undefined),
    );
    const out = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const err = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const fetchSpy = vi.fn(() => {
      throw new Error("network use");
    });
    vi.stubGlobal("fetch", fetchSpy);
    const connect = vi.spyOn(net.Socket.prototype, "connect").mockImplementation(() => {
      throw new Error("socket use");
    });
    const messages: string[] = [];
    const attempt = async (p: Promise<unknown>) => {
      try {
        await p;
      } catch (e) {
        messages.push(String((e as Error).message));
      }
    };
    try {
      await as(a).equipment.types();
      await as(a).equipment.set({ typeId: "oven", state: "unavailable" });
      await as(a).equipment.set({ typeId: "skillet", state: "have", preferred: true });
      await as(a).equipment.list();
      await as(a).suggestions.list({ includeHidden: true });
      await as(a).suggestions.explain({
        id: find(await as(a).recipes.list({ scope: "curated" }), "Baked Apple Oatmeal").id,
      });
      await as(a).recipes.copy({
        id: find(await as(a).recipes.list({ scope: "curated" }), "Fluffy Pancakes").id,
      });
      await attempt(as(a).equipment.set({ typeId: "wok", state: "have" }));
      await attempt(as(a).equipment.set({ typeId: "oven", state: "unavailable", preferred: true }));
      for (const spy of log) expect(spy).not.toHaveBeenCalled();
      expect(out).not.toHaveBeenCalled();
      expect(err).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(connect).not.toHaveBeenCalled();
      expect(messages).toEqual(["EQUIPMENT_UNKNOWN_TYPE", "EQUIPMENT_PREFERRED_REQUIRES_HAVE"]);
      for (const m of messages)
        for (const e of EQUIPMENT_TYPES) {
          expect(m.toLowerCase()).not.toContain(e.name.toLowerCase());
          expect(m).not.toContain(e.id);
        }
    } finally {
      for (const spy of log) spy.mockRestore();
      out.mockRestore();
      err.mockRestore();
      connect.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("exposes only the catalog ids in the type list", () => {
    expect(EQUIPMENT_TYPE_IDS).toHaveLength(24);
  });
});
