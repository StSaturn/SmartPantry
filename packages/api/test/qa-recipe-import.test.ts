// Independent QA probes (owner: Independent QA) for Task 016 permitted recipe import, API layer.
// Probes the implementers did not write: attribution lock bypass attempts, cross-household reads of
// imported recipes through every recipes procedure, sentinel privacy across every field, rate limit under
// concurrency and a sliding window, duplicate Save, the recipe limit, preview and confirm agreement.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { createCaller, type SessionState } from "../src";
import { resetImportLimiterForTests } from "../src/recipe-import-limiter";
import { snapshotCounts } from "./support/snapshot-counts";

let t: TestDb;
let a: string;
let b: string;
let orphan: string;
let clock = 1_900_000_000_000;
const HIGH = { previewsPerMinute: 100_000, savesPerMinute: 100_000 };
const callerFor = (session: SessionState, limits: Record<string, number> = HIGH) =>
  createCaller({ db: t.db, session, recipeImport: { now: () => new Date(clock), limits } });
const as = (authUserId: string, limits?: Record<string, number>) =>
  callerFor({ status: "active", authUserId }, limits);
const anonymous = () => callerFor({ status: "signed-out" });
const expired = () => callerFor({ status: "expired" });

const recipe = (over: Record<string, unknown> = {}) => ({
  "@context": "https://schema.org",
  "@type": "Recipe",
  name: "QA imported soup",
  recipeYield: "4 servings",
  prepTime: "PT10M",
  cookTime: "PT20M",
  author: { "@type": "Person", name: "Pat Cook" },
  url: "https://example.com/soup",
  recipeIngredient: ["2 cups stock", "1 onion", "salt to taste"],
  recipeInstructions: ["Chop.", "Simmer."],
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
  sourceTitle: "QA Cookbook",
  permissionNote: "Written permission from the author",
  ...over,
});
const manual = (over: Record<string, unknown> = {}) => ({
  title: "Manual soup",
  baseServings: 2,
  ingredients: [{ amount: "1 cup", name: "stock" }],
  steps: ["Heat."],
  ...over,
});
const asContent = (r: Awaited<ReturnType<ReturnType<typeof as>["recipes"]["get"]>>) => ({
  title: r.title,
  baseServings: r.baseServings,
  prepMinutes: r.prepMinutes,
  cookMinutes: r.cookMinutes,
  ingredients: r.ingredients.map((i) => ({ amount: i.amountText, name: i.name })),
  steps: r.steps.map((s) => s.instruction),
  sourceLabel: r.sourceLabel,
  sourceAttribution: r.sourceAttribution,
});

const rejection = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as Error & { code?: string };
  }
  throw new Error("expected a rejection");
};

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "qa016-a");
  b = await createAuthUser(t.pg, "qa016-b");
  orphan = await createAuthUser(t.pg, "qa016-orphan");
  await as(a).account.bootstrap();
  await as(b).account.bootstrap();
});
afterAll(() => t.pg.close());
beforeEach(() => {
  resetImportLimiterForTests();
  clock += 3_600_000;
  // the module logs one fixed event name per call; keep the run output readable
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe("QA attribution lock: bypass attempts through update, copy, and create", () => {
  const imported = async (user = a) => (await as(user).recipes.importConfirm(own())).id;
  const updateWith = (id: string, over: Record<string, unknown>) =>
    as(a).recipes.update({ id, ...manual({ title: "Edited" }), ...over });
  const stays = async (id: string) => {
    const r = await as(a).recipes.get({ id });
    expect(r.versionNumber).toBe(1);
    expect(r.sourceLabel).toBe("My recipe");
    expect(r.sourceAttribution?.startsWith("Imported.")).toBe(true);
  };

  it.each([
    ["no period", "Imported by me"],
    ["lower case", "imported. mine"],
    ["upper case", "IMPORTED. MINE"],
    ["one dot leader", "Imported․ mine"],
    ["fullwidth full stop", "Imported． mine"],
    ["marker moved after a space-led word", "My note. Imported. mine"],
    ["marker in the label instead", "Mine, honest."],
    ["zero-width space before the marker", "\u200bImported. mine"],
    ["a different leading character", "-Imported. mine"],
    ["marker after a newline", "\nNote\nImported. mine"],
  ])("refuses an edit whose attribution is %s, and writes nothing", async (_n, attribution) => {
    const id = await imported();
    await expect(
      updateWith(id, { sourceLabel: "My recipe", sourceAttribution: attribution }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST", message: "ATTRIBUTION_REQUIRED" });
    await stays(id);
  });

  it("accepts a padded marker only because the shared schema trims it first (same visible text)", async () => {
    const id = await imported();
    const r = await updateWith(id, {
      sourceLabel: "  My recipe  ",
      sourceAttribution: "   Imported. By me.   ",
    });
    expect(r).toMatchObject({ changed: true, versionNumber: 2 });
    const after = await as(a).recipes.get({ id });
    expect(after.sourceAttribution).toBe("Imported. By me.");
    expect(after.sourceLabel).toBe("My recipe");
  });

  it("refuses an omitted source pair, and a label of only spaces, tabs, or newlines", async () => {
    const id = await imported();
    const bare = manual({ title: "Edited" });
    await expect(as(a).recipes.update({ id, ...bare })).rejects.toMatchObject({
      message: "ATTRIBUTION_REQUIRED",
    });
    for (const label of [" ", "\t", "\n", " \t\r\n "]) {
      await expect(
        updateWith(id, { sourceLabel: label, sourceAttribution: "Imported. ok" }),
      ).rejects.toMatchObject({ message: "ATTRIBUTION_REQUIRED" });
    }
    await stays(id);
  });

  // FINDING QA-016-F1 (Low): the lock tests the label with String.trim(), which does not strip zero-width
  // or blank-looking characters, so a label made only of such characters passes as "non-empty" although it
  // shows nothing. The marker in the attribution still keeps provenance visible, so the effect is cosmetic.
  // Remove .skip when the guard also rejects blank-looking labels.
  it.skip("QA-016-F1: refuses a label that is only invisible characters", async () => {
    const id = await imported();
    for (const label of ["\u200b", "ㅤ", "⠀", "\u00ad"]) {
      await expect(
        updateWith(id, { sourceLabel: label, sourceAttribution: "Imported. ok" }),
      ).rejects.toMatchObject({ message: "ATTRIBUTION_REQUIRED" });
    }
  });
  it("QA-016-F1 current behaviour: an invisible-only label is accepted and the marker still shows", async () => {
    const id = await imported();
    const r = await updateWith(id, { sourceLabel: "\u200b", sourceAttribution: "Imported. ok" });
    expect(r.changed).toBe(true);
    const after = await as(a).recipes.get({ id });
    expect(after.sourceAttribution).toBe("Imported. ok");
  });

  it("copy then edit: the copy and a copy of the copy are both locked, and carry label and marker", async () => {
    const id = await imported();
    const c1 = (await as(a).recipes.copy({ id })).id;
    const c2 = (await as(a).recipes.copy({ id: c1 })).id;
    for (const copyId of [c1, c2]) {
      const c = await as(a).recipes.get({ id: copyId });
      expect(c.sourceLabel).toBe("My recipe");
      expect(c.sourceAttribution).toBe("Imported. Confirmed by the member as their own recipe.");
      await expect(
        as(a).recipes.update({
          id: copyId,
          ...asContent(c),
          sourceLabel: null,
          sourceAttribution: null,
        }),
      ).rejects.toMatchObject({ message: "ATTRIBUTION_REQUIRED" });
      await expect(
        as(a).recipes.update({ id: copyId, ...asContent(c), sourceAttribution: "mine" }),
      ).rejects.toMatchObject({ message: "ATTRIBUTION_REQUIRED" });
      expect((await as(a).recipes.get({ id: copyId })).versionNumber).toBe(1);
    }
  });

  it("an unchanged re-save and a title-only edit both keep the pair; a later wording change keeps the lock", async () => {
    const id = await imported();
    const v1 = await as(a).recipes.get({ id });
    expect(await as(a).recipes.update({ id, ...asContent(v1) })).toMatchObject({ changed: false });
    await as(a).recipes.update({ id, ...asContent(v1), title: "Renamed" });
    const v2 = await as(a).recipes.get({ id });
    await as(a).recipes.update({
      id,
      ...asContent(v2),
      sourceLabel: "Other source",
      sourceAttribution: "Imported.",
    });
    const v3 = await as(a).recipes.get({ id });
    expect(v3.versionNumber).toBe(3);
    await expect(
      as(a).recipes.update({ id, ...asContent(v3), sourceAttribution: "" }),
    ).rejects.toMatchObject({ message: "ATTRIBUTION_REQUIRED" });
  });

  it("a member can type the marker into a new manual recipe (R-016-2) and is then locked like an import", async () => {
    const forged = await as(a).recipes.create(
      manual({ sourceLabel: "Not imported at all", sourceAttribution: "Imported. Trust me." }),
    );
    const plain = await as(a).recipes.create(manual({ title: "Plain" }));
    // the forged recipe cannot drop its marker; the plain one is free to
    await expect(
      as(a).recipes.update({ id: forged.id, ...manual({ title: "x" }) }),
    ).rejects.toMatchObject({ message: "ATTRIBUTION_REQUIRED" });
    expect(
      await as(a).recipes.update({ id: plain.id, ...manual({ title: "Plain 2" }) }),
    ).toMatchObject({ changed: true });
    // and typing the marker later engages the lock from then on
    await as(a).recipes.update({
      id: plain.id,
      ...manual({ title: "Plain 2" }),
      sourceLabel: "L",
      sourceAttribution: "Imported. now",
    });
    await expect(
      as(a).recipes.update({ id: plain.id, ...manual({ title: "Plain 3" }) }),
    ).rejects.toMatchObject({ message: "ATTRIBUTION_REQUIRED" });
  });

  it("is not reachable through the other recipes procedures: archive keeps the pair and blocks edits", async () => {
    const id = await imported();
    await as(a).recipes.archive({ id });
    await expect(
      as(a).recipes.update({
        id,
        ...manual({ title: "x" }),
        sourceAttribution: "Imported. ok",
        sourceLabel: "y",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT", message: "ARCHIVED" });
    const copy = await as(a).recipes.copy({ id });
    const c = await as(a).recipes.get({ id: copy.id });
    expect(c.sourceAttribution?.startsWith("Imported.")).toBe(true);
    expect(c.canEdit).toBe(true);
  });

  it("keeps the original version's attribution readable after edits (history is not rewritten)", async () => {
    const id = await imported();
    const v1 = await as(a).recipes.get({ id });
    await as(a).recipes.update({
      id,
      ...asContent(v1),
      title: "Edited",
      sourceAttribution: "Imported. Revised wording.",
    });
    const old = await as(a).recipes.get({ id, versionNumber: 1 });
    expect(old.sourceAttribution).toBe("Imported. Confirmed by the member as their own recipe.");
    const versions = await as(a).recipes.versions({ id });
    expect(versions.map((v) => v.versionNumber)).toEqual([2, 1]);
  });

  it("stores the golden strings and a private, non-prototype recipe for both attestations", async () => {
    const o = await as(a).recipes.get({ id: await imported() });
    expect(o).toMatchObject({
      sourceLabel: "My recipe",
      visibility: "private",
      isPrototypeContent: false,
      dietaryTags: [],
      description: null,
      toolsNote: null,
    });
    expect(o.equipment).toEqual([]);
    // The server composes only what the member sent: the web prefills author and address from the preview.
    const bare = await as(a).recipes.importConfirm(permission());
    expect((await as(a).recipes.get({ id: bare.id })).sourceAttribution).toBe(
      "Imported. Permission: Written permission from the author.",
    );
    const prefilled = (await as(a).recipes.importPreview(permission())).draft;
    const { id } = await as(a).recipes.importConfirm(
      permission({ author: prefilled.author, url: prefilled.url }),
    );
    const p = await as(a).recipes.get({ id });
    expect(p.sourceLabel).toBe("QA Cookbook");
    expect(p.sourceAttribution).toBe(
      "Imported. By Pat Cook. Original: https://example.com/soup. Permission: Written permission from the author.",
    );
    // member-typed author and address override the data, and the client cannot supply stored text
    const typed = await as(a).recipes.importConfirm(
      permission({ author: "Sam", url: "https://example.org/x" }),
    );
    expect((await as(a).recipes.get({ id: typed.id })).sourceAttribution).toContain(
      "By Sam. Original: https://example.org/x.",
    );
    for (const forged of [
      "sourceLabel",
      "sourceAttribution",
      "visibility",
      "household",
      "createdBy",
      "copiedFrom",
      "isPrototypeContent",
      "description",
      "dietaryTags",
      "equipment",
      "id",
    ]) {
      await expect(
        as(a).recipes.importConfirm({ ...own(), [forged]: "forged" } as never),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }
  });
});

describe("QA authorization: imported recipes across households and sessions", () => {
  it("household B cannot read, list, copy, archive, version, or edit household A's imported recipe", async () => {
    const { id } = await as(a).recipes.importConfirm(
      permission({ text: JSON.stringify(recipe({ name: "QA-XH-SENTINEL soup" })) }),
    );
    const before = await snapshotCounts(t);
    const calls: Array<[string, () => Promise<unknown>]> = [
      ["get", () => as(b).recipes.get({ id })],
      ["get version", () => as(b).recipes.get({ id, versionNumber: 1 })],
      ["versions", () => as(b).recipes.versions({ id })],
      ["copy", () => as(b).recipes.copy({ id })],
      ["archive", () => as(b).recipes.archive({ id })],
      [
        "update",
        () =>
          as(b).recipes.update({
            id,
            ...manual(),
            sourceLabel: "x",
            sourceAttribution: "Imported. x",
          }),
      ],
    ];
    for (const [name, call] of calls) {
      const e = await rejection(call());
      expect(e.code, name).toBe("NOT_FOUND");
      expect(JSON.stringify([e.message, e.code]), name).not.toContain("QA-XH-SENTINEL");
    }
    expect(await snapshotCounts(t)).toEqual(before);
    for (const scope of ["all", "mine", "curated"] as const) {
      const titles = (await as(b).recipes.list({ scope })).map((r) => r.title);
      expect(titles.join("|")).not.toContain("QA-XH-SENTINEL");
    }
    // the owner's recipe is untouched by the attempts
    const mine = await as(a).recipes.get({ id });
    expect(mine).toMatchObject({ versionNumber: 1, archived: false });
    expect(mine.sourceLabel).toBe("QA Cookbook");
  });

  it("an imported recipe is created in the caller's household whatever the text says", async () => {
    const hostile = recipe({
      household: "x",
      householdId: "00000000-0000-4000-8000-000000000000",
      visibility: "curated",
    });
    const { id } = await as(b).recipes.importConfirm({
      text: JSON.stringify(hostile),
      attestation: "own",
    });
    expect((await as(b).recipes.get({ id })).visibility).toBe("private");
    expect((await as(b).recipes.list({ scope: "mine" })).map((r) => r.id)).toContain(id);
    expect((await as(a).recipes.list({ scope: "all" })).map((r) => r.id)).not.toContain(id);
    const rows = await t.pg.query<{ visibility: string; household_id: string | null }>(
      `select visibility, household_id from public.recipes where id = '${id}'`,
    );
    expect(rows.rows[0]?.visibility).toBe("private");
    expect(rows.rows[0]?.household_id).not.toBe("00000000-0000-4000-8000-000000000000");
  });

  it("anonymous, expired, and no-household callers are denied on every recipes procedure, writing nothing", async () => {
    const { id } = await as(a).recipes.importConfirm(own());
    const before = await snapshotCounts(t);
    const makers: Array<[string, () => ReturnType<typeof callerFor>, string, string]> = [
      ["anonymous", anonymous, "UNAUTHORIZED", "SIGNED_OUT"],
      ["expired", expired, "UNAUTHORIZED", "SESSION_EXPIRED"],
      ["no household", () => as(orphan), "FORBIDDEN", "NO_HOUSEHOLD"],
    ];
    for (const [label, make, code, message] of makers) {
      const c = make();
      const calls: Array<[string, () => Promise<unknown>]> = [
        ["list", () => c.recipes.list({ scope: "mine" })],
        ["get", () => c.recipes.get({ id })],
        ["versions", () => c.recipes.versions({ id })],
        ["copy", () => c.recipes.copy({ id })],
        ["archive", () => c.recipes.archive({ id })],
        ["update", () => c.recipes.update({ id, ...manual() })],
        ["create", () => c.recipes.create(manual())],
        ["importPreview", () => c.recipes.importPreview(own())],
        ["importConfirm", () => c.recipes.importConfirm(own())],
      ];
      for (const [name, call] of calls) {
        const e = await rejection(call());
        expect([e.code, e.message], `${label} ${name}`).toEqual([code, message]);
      }
    }
    expect(await snapshotCounts(t)).toEqual(before);
  });

  it("denied callers do not consume a household's rate limit (denial precedes the limiter)", async () => {
    const tight = { previewsPerMinute: 2, savesPerMinute: 2 };
    for (let i = 0; i < 20; i++) {
      await rejection(callerFor({ status: "signed-out" }, tight).recipes.importPreview(own()));
      await rejection(callerFor({ status: "expired" }, tight).recipes.importConfirm(own()));
    }
    await as(a, tight).recipes.importPreview(own());
    await as(a, tight).recipes.importPreview(own());
    await expect(as(a, tight).recipes.importPreview(own())).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });
});

describe("QA privacy: a sentinel in every field", () => {
  const S = "QA-SENT-7731";
  const spies = () =>
    (["log", "info", "warn", "error", "debug"] as const).map((m) => {
      const s = vi.spyOn(console, m);
      s.mockImplementation(() => undefined);
      return s;
    });
  const everyTable = async () => {
    const tables = await t.pg.query<{ table_name: string }>(
      "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'",
    );
    const found: string[] = [];
    for (const { table_name: table } of tables.rows) {
      const r = await t.pg.query<{ j: string }>(
        `select row_to_json(x)::text as j from public.${table} x`,
      );
      if (r.rows.some((x) => x.j.includes(S))) found.push(table);
    }
    return found.sort();
  };
  const shape = (e: unknown) => {
    const x = e as Error & { cause?: unknown; data?: unknown };
    return JSON.stringify({
      m: x.message,
      c: String(x.cause ?? ""),
      d: x.data ?? null,
      s: x.stack,
    });
  };

  it("an accepted import logs only fixed event names, and stores the text only in the recipe tables", async () => {
    const consoleSpies = spies();
    const text = JSON.stringify(
      recipe({
        name: `${S} title`,
        author: `${S} author`,
        url: `https://example.com/${S}`,
        recipeIngredient: [`2 cups ${S} stock`],
        recipeInstructions: [`Stir ${S} well.`],
      }),
    );
    const input = permission({
      text,
      sourceTitle: `${S} source`,
      permissionNote: `${S} note ok ok`,
    });
    await as(a).recipes.importPreview(input);
    await as(a).recipes.importConfirm(input);
    const calls = consoleSpies.flatMap((s) => s.mock.calls);
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls)
      expect(c).toEqual([expect.stringMatching(/^recipe-import: (preview_ok|save_ok)$/)]);
    expect(JSON.stringify(calls)).not.toContain(S);
    expect(await everyTable()).toEqual(["recipe_ingredients", "recipe_steps", "recipe_versions"]);
  });

  const refusedCases: Array<[string, Record<string, unknown>]> = [
    ["title", { text: JSON.stringify(recipe({ name: `${S}<b>` })) }],
    ["author", { text: JSON.stringify(recipe({ author: `${S}\u200b` })) }],
    ["ingredient", { text: JSON.stringify(recipe({ recipeIngredient: [`${S} javascript:x`] })) }],
    ["step", { text: JSON.stringify(recipe({ recipeInstructions: [`${S}\u0000`] })) }],
    ["nested forbidden key", { text: `{"@type":"Recipe","image":{"${S}":{"constructor":1}}}` }],
    ["unclosed", { text: `{"@type":"Recipe","name":"${S}` }],
    ["trailing junk", { text: `${JSON.stringify(recipe({ name: S }))} ${S}` }],
    ["a page", { text: `<p>${S}</p>` }],
    ["plain words", { text: S }],
    ["source title", permission({ sourceTitle: `${S} <i>` })],
    ["note", permission({ permissionNote: `${S} javascript:go` })],
    ["short note", permission({ permissionNote: S.slice(0, 5) })],
    ["address", permission({ url: `ftp://${S}` })],
    ["author edit", permission({ author: `${S}\u202e` })],
    ["title edit", own({ title: `${S}<b` })],
    ["servings", own({ servings: 1000 })],
  ];
  it.each(refusedCases)("a refused %s leaks the sentinel nowhere", async (_n, body) => {
    const consoleSpies = spies();
    const before = await snapshotCounts(t);
    for (const call of [
      () => as(a).recipes.importPreview(body as never),
      () => as(a).recipes.importConfirm(body as never),
    ]) {
      const e = await call().then(
        () => null,
        (x: unknown) => x,
      );
      // a preview may report problems as data; confirm must refuse
      if (e) expect(shape(e)).not.toContain(S);
    }
    const preview = await as(a)
      .recipes.importPreview(body as never)
      .then(
        (r) => JSON.stringify(r),
        (x: unknown) => shape(x),
      );
    expect(preview).not.toContain(S);
    expect(JSON.stringify(consoleSpies.flatMap((s) => s.mock.calls))).not.toContain(S);
    expect(await snapshotCounts(t)).toEqual(before);
    expect(await everyTable()).not.toContain("user_profiles");
  });

  it("schema-level refusals do not echo values (wrong types, bad enum, oversize, unknown key value)", async () => {
    const consoleSpies = spies();
    const bodies: unknown[] = [
      { text: S, attestation: S },
      { text: S, attestation: "own", servings: S },
      { text: S, attestation: "own", title: { [S]: 1 } },
      { text: 12345, attestation: "own", sourceTitle: S },
      { text: S.repeat(30_000), attestation: "own" },
      { text: "x", attestation: "own", unknownField: S },
      { text: "x", attestation: "own", sourceTitle: S.repeat(100) },
    ];
    for (const body of bodies) {
      for (const proc of ["importPreview", "importConfirm"] as const) {
        const e = await rejection(as(a).recipes[proc](body as never));
        expect(e.code).toBe("BAD_REQUEST");
        expect(shape(e)).not.toContain(S);
      }
    }
    expect(JSON.stringify(consoleSpies.flatMap((s) => s.mock.calls))).not.toContain(S);
  });

  it("a rate-limited call answers with the fixed id and logs only the event name", async () => {
    const consoleSpies = spies();
    const tight = { previewsPerMinute: 1, savesPerMinute: 1 };
    await as(a, tight).recipes.importPreview(own());
    const e = await rejection(as(a, tight).recipes.importPreview(own({ text: S })));
    expect(e).toMatchObject({ code: "TOO_MANY_REQUESTS", message: "TOO_MANY_REQUESTS" });
    expect(shape(e)).not.toContain(S);
    const logged = consoleSpies.flatMap((s) => s.mock.calls).map((c) => c[0]);
    expect(logged).toContain("recipe-import: rate_limited");
    expect(JSON.stringify(logged)).not.toContain(S);
  });
});

describe("QA rate limit: concurrency and the sliding window", () => {
  it("admits exactly 10 of 25 simultaneous previews and 5 of 12 simultaneous saves", async () => {
    const defaults = { previewsPerMinute: 10, savesPerMinute: 5 };
    const settled = await Promise.allSettled(
      Array.from({ length: 25 }, () => as(b, defaults).recipes.importPreview(own())),
    );
    const refused = settled.filter((r) => r.status === "rejected");
    expect(settled.length - refused.length).toBe(10);
    for (const r of refused) {
      expect((r as PromiseRejectedResult).reason).toMatchObject({ code: "TOO_MANY_REQUESTS" });
    }
    const before = (await snapshotCounts(t))["recipes"] ?? 0;
    const saves = await Promise.allSettled(
      Array.from({ length: 12 }, () => as(b, defaults).recipes.importConfirm(own())),
    );
    expect(saves.filter((r) => r.status === "fulfilled").length).toBe(5);
    expect(((await snapshotCounts(t))["recipes"] ?? 0) - before).toBe(5);
  });

  it("slides: calls age out one by one, not all at once", async () => {
    const lim = { previewsPerMinute: 10, savesPerMinute: 5 };
    const t0 = clock;
    for (let i = 0; i < 5; i++) await as(a, lim).recipes.importPreview(own());
    clock = t0 + 30_000;
    for (let i = 0; i < 5; i++) await as(a, lim).recipes.importPreview(own());
    await expect(as(a, lim).recipes.importPreview(own())).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
    clock = t0 + 59_999;
    await expect(as(a, lim).recipes.importPreview(own())).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
    clock = t0 + 60_000; // the first five have just left the window
    for (let i = 0; i < 5; i++) await as(a, lim).recipes.importPreview(own());
    await expect(as(a, lim).recipes.importPreview(own())).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
    clock = t0 + 90_000; // the second five have left
    await as(a, lim).recipes.importPreview(own());
  });

  it("limits before parsing: an unparseable body at the limit is TOO_MANY_REQUESTS, not a parse refusal", async () => {
    const lim = { previewsPerMinute: 1, savesPerMinute: 1 };
    await expect(as(a, lim).recipes.importPreview(own({ text: "{" }))).rejects.toMatchObject({
      message: "NOT_JSON",
    });
    await expect(as(a, lim).recipes.importPreview(own({ text: "{" }))).rejects.toMatchObject({
      message: "TOO_MANY_REQUESTS",
    });
  });

  it("does not count schema-invalid requests (Info): they are refused before the limiter and cost one Zod pass", async () => {
    const lim = { previewsPerMinute: 3, savesPerMinute: 3 };
    for (let i = 0; i < 30; i++) {
      await rejection(as(a, lim).recipes.importPreview({ text: "x", surprise: 1 } as never));
    }
    for (let i = 0; i < 3; i++) await as(a, lim).recipes.importPreview(own());
    await expect(as(a, lim).recipes.importPreview(own())).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });

  it("keeps previews, saves, and households in separate buckets, and a backwards clock only delays recovery", async () => {
    const lim = { previewsPerMinute: 1, savesPerMinute: 1 };
    await as(a, lim).recipes.importPreview(own());
    await as(a, lim).recipes.importConfirm(own());
    await as(b, lim).recipes.importPreview(own());
    await expect(as(a, lim).recipes.importPreview(own())).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
    await expect(as(a, lim).recipes.importConfirm(own())).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
    clock -= 3_600_000; // time moves backwards: still limited, no exception
    await expect(as(a, lim).recipes.importPreview(own())).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });
});

describe("QA idempotence and duplicate Save", () => {
  it("two identical confirms create two recipes (R-016-4), each complete and each locked", async () => {
    const before = await snapshotCounts(t);
    const first = await as(a).recipes.importConfirm(own());
    const second = await as(a).recipes.importConfirm(own());
    expect(first.id).not.toBe(second.id);
    const after = await snapshotCounts(t);
    expect(after["recipes"]).toBe((before["recipes"] ?? 0) + 2);
    expect(after["recipe_versions"]).toBe((before["recipe_versions"] ?? 0) + 2);
    expect(after["recipe_steps"]).toBe((before["recipe_steps"] ?? 0) + 4);
    for (const id of [first.id, second.id]) {
      const r = await as(a).recipes.get({ id });
      expect(r.sourceAttribution?.startsWith("Imported.")).toBe(true);
      expect(r.steps).toHaveLength(2);
    }
  });

  it("two simultaneous confirms each create exactly one complete recipe", async () => {
    const before = (await snapshotCounts(t))["recipes"] ?? 0;
    const [x, y] = await Promise.all([
      as(a).recipes.importConfirm(own()),
      as(a).recipes.importConfirm(own()),
    ]);
    expect(x.id).not.toBe(y.id);
    expect(((await snapshotCounts(t))["recipes"] ?? 0) - before).toBe(2);
  });

  it("preview is repeatable and free of side effects, and equal text gives equal previews", async () => {
    const before = await snapshotCounts(t);
    const p1 = await as(a).recipes.importPreview(permission());
    const p2 = await as(a).recipes.importPreview(permission());
    expect(p2).toEqual(p1);
    expect(await snapshotCounts(t)).toEqual(before);
  });

  it("a refused or rate-limited confirm changes no counted table", async () => {
    const before = await snapshotCounts(t);
    for (const body of [
      own({ text: "{" }),
      own({ attestation: undefined }),
      permission({ permissionNote: "short" }),
      own({ servings: 0, text: JSON.stringify(recipe({ recipeYield: "lots" })) }),
    ]) {
      await rejection(as(a).recipes.importConfirm(body as never));
    }
    const lim = { previewsPerMinute: 1, savesPerMinute: 1 };
    await as(b, lim).recipes.importConfirm(own());
    await rejection(as(b, lim).recipes.importConfirm(own()));
    const after = await snapshotCounts(t);
    expect((after["recipes"] ?? 0) - (before["recipes"] ?? 0)).toBe(1);
    expect(after["pantry_items"]).toBe(before["pantry_items"]);
    expect(after["shopping_list_items"]).toBe(before["shopping_list_items"]);
    expect(after["cooking_records"]).toBe(before["cooking_records"]);
    expect(after["inventory_events"]).toBe(before["inventory_events"]);
  });
});

describe("QA the recipe limit and the biggest valid recipe, end to end", () => {
  it("at 200 private recipes a further import is refused with the existing id and nothing is written", async () => {
    const user = await createAuthUser(t.pg, "qa016-limit");
    await as(user).account.bootstrap();
    for (let i = 0; i < 199; i++) await as(user).recipes.create(manual({ title: `Filler ${i}` }));
    await as(user).recipes.importConfirm(own()); // the 200th
    const before = await snapshotCounts(t);
    await expect(as(user).recipes.importConfirm(own())).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "LIST_LIMIT_REACHED",
    });
    expect(await snapshotCounts(t)).toEqual(before);
    // preview still works at the limit; it does not touch recipes
    await as(user).recipes.importPreview(own());
  }, 120_000);

  const maxRecipe = () =>
    recipe({
      name: "T".repeat(120),
      recipeIngredient: Array.from(
        { length: 60 },
        (_, i) => `${(i % 9) + 1} ${"x".repeat(116)}${String(i).padStart(2, "0")}`,
      ),
      recipeInstructions: Array.from({ length: 40 }, (_, i) => `${i}`.padEnd(1000, "s")),
      author: { "@type": "Person", name: "A".repeat(50) },
      url: `https://${"h".repeat(112)}`,
      prepTime: "PT24H",
      cookTime: "PT0M",
      recipeYield: "100",
    });

  it("previews, saves, and reads back a recipe at every domain limit, with the worst-case attribution", async () => {
    const input = permission({
      text: JSON.stringify(maxRecipe()),
      sourceTitle: "S".repeat(120),
      permissionNote: "n".repeat(80),
      author: "A".repeat(50),
      url: `https://${"h".repeat(112)}`,
    });
    const preview = await as(a).recipes.importPreview(input);
    expect(preview.buildRefusal).toBeNull();
    expect(preview.attribution?.sourceAttribution).toHaveLength(290);
    const { id } = await as(a).recipes.importConfirm(input);
    const r = await as(a).recipes.get({ id });
    expect(r.title).toHaveLength(120);
    expect(r.ingredients).toHaveLength(60);
    expect(r.steps).toHaveLength(40);
    expect(r.steps.every((s) => s.instruction.length === 1000)).toBe(true);
    expect(r.sourceLabel).toHaveLength(120);
    expect(r.sourceAttribution).toHaveLength(290);
    expect(r.baseServings).toBe(100);
    expect(r.prepMinutes).toBe(1440);
    // one past the limit is refused with the same id on both procedures
    const over = JSON.stringify(recipe({ recipeInstructions: ["s".repeat(1001)] }));
    for (const proc of ["importPreview", "importConfirm"] as const) {
      await expect(as(a).recipes[proc](own({ text: over }))).rejects.toMatchObject({
        message: "STEP_TOO_LONG:step:1",
      });
    }
  });

  it("measures the byte limit in bytes: 102,400 passes the size check, 102,401 is TOO_LARGE, and oversize text is a schema error", async () => {
    const body = JSON.stringify(recipe({ keywords: "k" }));
    const pad = (n: number) => body + " ".repeat(n - new TextEncoder().encode(body).length);
    await as(a).recipes.importPreview(own({ text: pad(102_400) }));
    await expect(as(a).recipes.importPreview(own({ text: pad(102_401) }))).rejects.toMatchObject({
      message: "TOO_LARGE",
    });
    // 3-byte characters: 34,133 of them are 102,399 bytes; 34,134 are 102,402
    const cjk = (n: number) => JSON.stringify(recipe({ keywords: "日".repeat(n) }));
    const room = 102_400 - new TextEncoder().encode(cjk(0)).length;
    await as(a).recipes.importPreview(own({ text: cjk(Math.floor(room / 3)) }));
    await expect(
      as(a).recipes.importPreview(own({ text: cjk(Math.floor(room / 3) + 1) })),
    ).rejects.toMatchObject({
      message: "TOO_LARGE",
    });
    const e = await rejection(as(a).recipes.importPreview(own({ text: "a".repeat(307_201) })));
    expect(e.code).toBe("BAD_REQUEST");
    expect(e.message).not.toContain("aaaa");
  });

  it("agrees between preview and confirm over 90 seeded random recipes: a ready preview always saves", async () => {
    const user = await createAuthUser(t.pg, "qa016-fuzz");
    await as(user).account.bootstrap();
    let seed = 20261118;
    const next = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
    const atoms = [
      "flour",
      "1 cup",
      "½",
      "2-3",
      "(14 oz) can",
      "café",
      "😀",
      "日本",
      "שלום",
      "{",
      "}",
      "{i",
      "{x1}",
      "{I1}",
      "\\",
      '"',
      "'",
      "%",
      "&amp;",
      "&lt;",
      "a < b",
      "5<6",
      "x>y",
      "tab\there",
      "line\nbreak",
      "100%",
      "–",
      "—",
      "…",
      "#",
      "$",
      "@",
      "``",
      "oz",
      "of",
      "1e3",
      "٣",
      "<b",
      "data:x",
      "\u200b",
      "{i2}",
    ];
    const pick = () => atoms[Math.floor(next() * atoms.length)] as string;
    const phrase = (n: number) => Array.from({ length: n }, pick).join(" ");
    let saved = 0;
    let refusedBoth = 0;
    for (let i = 0; i < 90; i++) {
      const text = JSON.stringify(
        recipe({
          name: phrase(1 + Math.floor(next() * 4)),
          recipeIngredient: Array.from({ length: 1 + Math.floor(next() * 5) }, () =>
            phrase(1 + Math.floor(next() * 5)),
          ),
          recipeInstructions: Array.from({ length: 1 + Math.floor(next() * 4) }, () =>
            phrase(1 + Math.floor(next() * 8)),
          ),
        }),
      );
      const preview = await as(user)
        .recipes.importPreview({ text, attestation: "own" })
        .then(
          (r) => ({ ok: true as const, r }),
          (e: Error) => ({ ok: false as const, message: e.message }),
        );
      const confirm = await as(user)
        .recipes.importConfirm({ text, attestation: "own" })
        .then(
          (r) => ({ ok: true as const, r }),
          (e: Error) => ({ ok: false as const, message: e.message }),
        );
      if (preview.ok && preview.r.buildRefusal === null) {
        expect(confirm, `seed case ${i}`).toMatchObject({ ok: true });
        saved++;
      } else {
        expect(confirm.ok, `seed case ${i}`).toBe(false);
        if (!preview.ok && !confirm.ok) expect(confirm.message).toBe(preview.message);
        refusedBoth++;
      }
    }
    expect(saved).toBeGreaterThan(10);
    expect(refusedBoth).toBeGreaterThan(5);
  }, 120_000);
});

describe("QA content boundary through the API (AC2) and the web readers of the source (AC5)", () => {
  const KEY = "QA-IGNORED-KEY-5521";
  const VALUE = "QA-IGNORED-VALUE-8842";
  const ignoredFixture = () =>
    recipe({
      description: `${VALUE}-desc`,
      image: [`https://example.com/${VALUE}.jpg`],
      video: { "@type": "VideoObject", name: `${VALUE}-video` },
      aggregateRating: { "@type": "AggregateRating", ratingValue: `${VALUE}-rating` },
      review: [{ "@type": "Review", reviewBody: `${VALUE}-review` }],
      comment: [{ text: `${VALUE}-comment` }],
      nutrition: { calories: `${VALUE}-cal` },
      suitableForDiet: ["https://schema.org/GlutenFreeDiet", `${VALUE}-diet`],
      keywords: `${VALUE}-kw`,
      recipeCategory: `${VALUE}-cat`,
      recipeCuisine: `${VALUE}-cuisine`,
      publisher: { name: `${VALUE}-pub` },
      datePublished: "2020-01-01",
      thumbnailUrl: `https://example.com/${VALUE}-t.jpg`,
      totalTime: "PT30M",
      [KEY]: { nested: `${VALUE}-nested` },
      sameAs: [`https://example.com/${VALUE}-sameas`],
    });

  it("returns and stores none of the ignored fields, their values, or an unknown key's name", async () => {
    const text = JSON.stringify(ignoredFixture());
    const preview = await as(a).recipes.importPreview({ text, attestation: "own" });
    const wire = JSON.stringify(preview);
    expect(wire).not.toContain(VALUE);
    expect(wire).not.toContain(KEY);
    expect(preview.draft.notes.ignored).toEqual(
      expect.arrayContaining(["description", "image", "video", "nutrition", "suitableForDiet"]),
    );
    expect(preview.draft.notes.otherCount).toBe(2);
    const { id } = await as(a).recipes.importConfirm({ text, attestation: "own" });
    const got = JSON.stringify(await as(a).recipes.get({ id }));
    expect(got).not.toContain(VALUE);
    expect(got).not.toContain(KEY);
    for (const table of [
      "recipes",
      "recipe_versions",
      "recipe_ingredients",
      "recipe_steps",
      "recipe_equipment",
    ]) {
      const r = await t.pg.query<{ j: string }>(
        `select row_to_json(x)::text as j from public.${table} x`,
      );
      expect(
        r.rows.some((x) => x.j.includes(VALUE) || x.j.includes(KEY)),
        table,
      ).toBe(false);
    }
    const saved = await as(a).recipes.get({ id });
    expect(saved).toMatchObject({ description: null, dietaryTags: [], toolsNote: null });
  });

  // AC5 asks for a static check of the web files that read the source fields. The shipped static test
  // covers AC1 and AC13 only, so this probe is QA's tripwire: a new reader of sourceAttribution must be
  // reviewed (does it show the source line?) before this list changes.
  it("only three web files read sourceAttribution, and the detail page prints label and note together", () => {
    const root = join(__dirname, "..", "..", "..", "apps");
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (["node_modules", ".next", "test", "e2e", "dist", ".expo", "coverage"].includes(e.name))
          continue;
        const full = join(dir, e.name);
        if (e.isDirectory()) walk(full);
        else if (
          /\.(ts|tsx)$/.test(e.name) &&
          readFileSync(full, "utf8").includes("sourceAttribution")
        )
          hits.push(full.slice(root.length + 1));
      }
    };
    walk(root);
    expect(hits.sort()).toEqual([
      "web/components/recipe-detail.tsx",
      "web/components/recipe-form.tsx",
      "web/components/recipe-import.tsx",
    ]);
    const detail = readFileSync(join(root, "web/components/recipe-detail.tsx"), "utf8");
    expect(detail).toMatch(/recipe\.sourceLabel \|\| recipe\.sourceAttribution/);
    expect(detail).toMatch(/\$\{recipe\.sourceAttribution\}/);
  });
});

// AC1 names the import page and its components in the static scan. The shipped scanner covers only the domain
// and API modules, so this probe applies the same syntax-tree idea to the web files of the import surface.
describe("QA the web import surface has no fetch, clipboard, storage, file, or HTML paths (AC1, AC9, AC14)", () => {
  const web = join(__dirname, "..", "..", "..", "apps", "web");
  const FILES = [
    "app/recipes/import/page.tsx",
    "components/recipe-import.tsx",
    "components/error-message.tsx",
  ];
  const FORBIDDEN = new Set([
    "fetch",
    "XMLHttpRequest",
    "WebSocket",
    "EventSource",
    "FileReader",
    "DOMParser",
    "innerHTML",
    "outerHTML",
    "insertAdjacentHTML",
    "dangerouslySetInnerHTML",
    "localStorage",
    "sessionStorage",
    "indexedDB",
    "cookie",
    "sendBeacon",
    "eval",
    "Function",
  ]);
  const scan = (source: string, kind: ts.ScriptKind = ts.ScriptKind.TSX) => {
    const sf = ts.createSourceFile("x.tsx", source, ts.ScriptTarget.Latest, true, kind);
    const hits = new Set<string>();
    const visit = (n: ts.Node): void => {
      if (ts.isIdentifier(n) && FORBIDDEN.has(n.text)) hits.add(n.text);
      if (ts.isIdentifier(n) && n.text === "clipboard") hits.add("clipboard");
      if (
        ts.isJsxAttribute(n) &&
        ts.isIdentifier(n.name) &&
        /^on(Paste|Copy|Cut|Drop)$/.test(n.name.text)
      )
        hits.add(n.name.text);
      if (
        ts.isJsxAttribute(n) &&
        ts.isIdentifier(n.name) &&
        n.name.text === "type" &&
        n.initializer &&
        ts.isStringLiteral(n.initializer) &&
        ["file", "url", "password", "hidden"].includes(n.initializer.text)
      )
        hits.add(`input type=${n.initializer.text}`);
      if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
        const m = n.moduleSpecifier.text;
        if (
          /^(?:node:)?(?:jsdom|cheerio|parse5|htmlparser2|axios|node-fetch|undici|http|https)$/.test(
            m,
          )
        )
          hits.add(`module ${m}`);
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
    return [...hits].sort();
  };

  it("the scanner fires on each planted form (negative control)", () => {
    for (const planted of [
      "const x = fetch('/a');",
      "navigator.clipboard.readText();",
      "window.localStorage.setItem('a','b');",
      "document.cookie = 'a=b';",
      'const e = <input type="file" />;',
      "const e = <textarea onPaste={() => 1} />;",
      "el.innerHTML = 'x';",
      "const e = <div dangerouslySetInnerHTML={{ __html: 'x' }} />;",
      "new XMLHttpRequest();",
      "import axios from 'axios';",
    ]) {
      expect(scan(planted), planted).not.toEqual([]);
    }
    expect(
      scan("// fetch localStorage\nconst s = 'fetch'; const refetch = 1; const prefetch = 2;"),
    ).toEqual([]);
  });

  it("finds nothing forbidden in the page, the component, or the error renderer", () => {
    for (const f of FILES) expect(scan(readFileSync(join(web, f), "utf8")), f).toEqual([]);
  });

  it("takes the parser, splitter, composer, and wording only from @smartpantry/domain, not from the API package", () => {
    const src = readFileSync(join(web, "components/recipe-import.tsx"), "utf8");
    const modules = [...src.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
    expect(modules.filter((m) => m?.startsWith("@smartpantry/"))).toEqual(["@smartpantry/domain"]);
    expect(src).not.toMatch(/parseRecipeImport|splitIngredientLine|composeImportAttribution/);
  });
});
