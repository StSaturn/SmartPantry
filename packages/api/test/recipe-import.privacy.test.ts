import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";

const state = vi.hoisted(() => ({ failWith: null as string | null, badBuild: false }));
vi.mock("../src/recipe-write", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/recipe-write")>();
  return {
    ...actual,
    createPrivate: (...args: Parameters<typeof actual.createPrivate>) =>
      state.failWith === null
        ? actual.createPrivate(...args)
        : Promise.reject(new Error(`database said: ${state.failWith}`)),
  };
});

vi.mock("@smartpantry/domain", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@smartpantry/domain")>();
  return {
    ...actual,
    buildImportRecipe: (...args: Parameters<typeof actual.buildImportRecipe>) => {
      const r = actual.buildImportRecipe(...args);
      return state.badBuild && r.ok ? { ok: true as const, value: { ...r.value, title: "" } } : r;
    },
  };
});

import { createCaller } from "../src";
import { resetImportLimiterForTests } from "../src/recipe-import-limiter";

const SENTINEL = "SENTINEL-93417";
let t: TestDb;
let a: string;
const as = (authUserId: string) =>
  createCaller({
    db: t.db,
    session: { status: "active", authUserId },
    recipeImport: { limits: { previewsPerMinute: 1000, savesPerMinute: 1000 } },
  });
const recipe = (over: Record<string, unknown> = {}) => ({
  "@type": "Recipe",
  name: "Privacy pancakes",
  recipeYield: "4",
  recipeIngredient: ["1 cup flour"],
  recipeInstructions: ["Stir."],
  ...over,
});

const spies = () =>
  (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m));
let consoleSpies: ReturnType<typeof spies>;
const consoleText = () => JSON.stringify(consoleSpies.flatMap((s) => s.mock.calls));
const serialized = (e: unknown) => {
  const err = e as Error & { cause?: unknown; data?: unknown; code?: string };
  return JSON.stringify({
    name: err.name,
    message: err.message,
    code: err.code,
    cause: err.cause === undefined ? null : String(err.cause),
    data: err.data ?? null,
    stack: err.stack,
  });
};
const recipeRowsText = async () => {
  const out: string[] = [];
  const tables = await t.pg.query<{ table_name: string }>(
    "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'",
  );
  for (const { table_name: table } of tables.rows) {
    const r = await t.pg.query<{ j: string }>(
      `select row_to_json(x)::text as j from public.${table} x`,
    );
    out.push(...r.rows.map((x) => x.j));
  }
  return out.join("\n");
};

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "import-privacy");
  await as(a).account.bootstrap();
});
afterAll(() => t.pg.close());
beforeEach(() => {
  resetImportLimiterForTests();
  consoleSpies = spies();
  consoleSpies.forEach((s) => s.mockImplementation(() => undefined));
});
afterEach(() => {
  state.failWith = null;
  state.badBuild = false;
  vi.restoreAllMocks();
});

describe("no input in logs, errors, or rows", () => {
  const refusedInputs: Array<[string, unknown, string]> = [
    ["malformed JSON", `{"name": "${SENTINEL}" oops`, "NOT_JSON"],
    ["a web page", `<html><body>${SENTINEL}</body></html>`, "NOT_DATA_PAGE"],
    [
      "markup in the title",
      JSON.stringify(recipe({ name: `${SENTINEL}<b>` })),
      "HYGIENE_MARKUP:title",
    ],
    [
      "a forbidden key",
      JSON.stringify(recipe({ [SENTINEL]: { __proto__x: 1 } })).replace("__proto__x", "__proto__"),
      "FORBIDDEN_KEY",
    ],
    [
      "a reserved step syntax",
      JSON.stringify(recipe({ recipeInstructions: [`${SENTINEL} {i3}`] })),
      "STEP_REF_SYNTAX:step:1",
    ],
    [
      "a hostile ingredient",
      JSON.stringify(recipe({ recipeIngredient: [`${SENTINEL} javascript:x`] })),
      "HYGIENE_SCHEME:ingredient:1",
    ],
    ["too deep", `{"a":`.repeat(30) + SENTINEL + "}".repeat(30), "TOO_DEEP"],
  ];
  it.each(refusedInputs)(
    "%s: preview and confirm leak nothing",
    async (_name, text, expectedId) => {
      for (const call of [
        () => as(a).recipes.importPreview({ text: text as string, attestation: "own" }),
        () => as(a).recipes.importConfirm({ text: text as string, attestation: "own" }),
      ]) {
        const e = await call().then(
          () => null,
          (x: unknown) => x,
        );
        expect((e as Error).message).toBe(expectedId);
        expect(serialized(e)).not.toContain(SENTINEL);
      }
      expect(consoleText()).not.toContain(SENTINEL);
      expect(await recipeRowsText()).not.toContain(SENTINEL);
    },
  );

  it.each([
    ["source title", { sourceTitle: `${SENTINEL}<b>` }, "HYGIENE_MARKUP:sourceTitle"],
    ["author", { author: `${SENTINEL}<b` }, "HYGIENE_MARKUP:author"],
    ["note", { permissionNote: `${SENTINEL} data:x` }, "HYGIENE_SCHEME:permissionNote"],
    ["address", { url: `https://x.com/${SENTINEL} b` }, "URL_INVALID:url"],
  ])("a refused %s reaches no log, error, or row", async (_name, part, expectedId) => {
    const input = {
      text: JSON.stringify(recipe()),
      attestation: "permission" as const,
      sourceTitle: "Book",
      permissionNote: "Written permission",
      ...part,
    };
    const bad = await as(a)
      .recipes.importConfirm(input)
      .then(
        () => null,
        (x: unknown) => x,
      );
    expect((bad as Error).message).toBe(expectedId);
    expect(serialized(bad)).not.toContain(SENTINEL);
    // Preview reports the same refusal as data, still without the value.
    const p = await as(a).recipes.importPreview(input);
    expect(p.attribution).toBeNull();
    expect(JSON.stringify(p.attributionRefusal)).not.toContain(SENTINEL);
    expect(consoleText()).not.toContain(SENTINEL);
    expect(await recipeRowsText()).not.toContain(SENTINEL);
  });

  it("an accepted import logs only fixed event names", async () => {
    await as(a).recipes.importPreview({
      text: JSON.stringify(recipe({ name: SENTINEL })),
      attestation: "own",
    });
    await as(a).recipes.importConfirm({
      text: JSON.stringify(recipe({ name: SENTINEL })),
      attestation: "own",
    });
    const lines = consoleSpies.flatMap((s) => s.mock.calls).map((c) => c.join(" "));
    expect(lines.sort()).toEqual(["recipe-import: preview_ok", "recipe-import: save_ok"]);
    expect(consoleText()).not.toContain(SENTINEL);
  });

  it("an unexpected failure becomes one fixed message with no cause and no database text", async () => {
    state.failWith = SENTINEL;
    const e = await as(a)
      .recipes.importConfirm({ text: JSON.stringify(recipe()), attestation: "own" })
      .then(
        () => null,
        (x: unknown) => x,
      );
    expect(e).toMatchObject({ code: "INTERNAL_SERVER_ERROR", message: "IMPORT_FAILED" });
    expect((e as { cause?: unknown }).cause).toBeUndefined();
    expect(serialized(e)).not.toContain(SENTINEL);
    expect(consoleText()).not.toContain(SENTINEL);
    expect(consoleSpies.flatMap((s) => s.mock.calls).map((c) => c.join(" "))).toEqual([
      "recipe-import: failed",
    ]);
  });

  it("a recipe the shared schema rejects is refused as IMPORT_INVALID, with nothing saved or echoed", async () => {
    state.badBuild = true;
    const before = await t.pg.query<{ n: string }>(
      "select count(*)::text as n from public.recipes",
    );
    const e = await as(a)
      .recipes.importConfirm({
        text: JSON.stringify(recipe({ name: SENTINEL })),
        attestation: "own",
      })
      .then(
        () => null,
        (x: unknown) => x,
      );
    expect(e).toMatchObject({ code: "BAD_REQUEST", message: "IMPORT_INVALID" });
    expect(serialized(e)).not.toContain(SENTINEL);
    const after = await t.pg.query<{ n: string }>("select count(*)::text as n from public.recipes");
    expect(after.rows[0]?.n).toBe(before.rows[0]?.n);
  });
});
