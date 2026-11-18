import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { createCaller, type SessionState } from "../src";
import { resetImportLimiterForTests } from "../src/recipe-import-limiter";
import { expectNoUnlistedTables } from "./support/snapshot-counts";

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

describe("authorization", () => {
  const procedures = ["importPreview", "importConfirm"] as const;
  const cases: Array<[string, () => ReturnType<typeof ctxFor>, string, string]> = [
    ["anonymous", () => ctxFor({ status: "signed-out" }), "UNAUTHORIZED", "SIGNED_OUT"],
    ["expired session", () => ctxFor({ status: "expired" }), "UNAUTHORIZED", "SESSION_EXPIRED"],
  ];
  it.each(procedures)(
    "%s denies before any parsing (an unparseable body is not reported)",
    async (p) => {
      for (const [, caller, code, message] of cases) {
        await expect(caller().recipes[p](own({ text: "" }))).rejects.toMatchObject({
          code,
          message,
        });
      }
      const orphan = await createAuthUser(t.pg, `import-orphan-${p}`);
      await expect(as(orphan).recipes[p](own({ text: "" }))).rejects.toMatchObject({
        code: "FORBIDDEN",
        message: "NO_HOUSEHOLD",
      });
    },
  );
  it("keeps a saved recipe inside the caller's household", async () => {
    const { id } = await as(a).recipes.importConfirm(own());
    await expect(as(b).recipes.get({ id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await as(b).recipes.list({ scope: "mine" })).map((r) => r.id)).not.toContain(id);
  });
});

describe("the lock follows an imported recipe", () => {
  it("carries the lock: the saved recipe cannot lose its source note", async () => {
    const { id } = await as(a).recipes.importConfirm(own());
    await expect(
      as(a).recipes.update({
        id,
        title: "x",
        baseServings: 4,
        ingredients: [{ amount: "1", name: "egg" }],
        steps: ["Cook."],
        sourceLabel: "",
        sourceAttribution: "",
      }),
    ).rejects.toMatchObject({ message: "ATTRIBUTION_REQUIRED" });
  });
});

describe("rate limit (injected clock)", () => {
  it("allows 10 previews a minute per household, then refuses, then recovers", async () => {
    for (let i = 0; i < 10; i++) await as(a).recipes.importPreview(own());
    await expect(as(a).recipes.importPreview(own())).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
      message: "TOO_MANY_REQUESTS",
    });
    // Another household is not throttled by this one.
    await as(b).recipes.importPreview(own());
    clock += 59_999;
    await expect(as(a).recipes.importPreview(own())).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
    clock += 2;
    await as(a).recipes.importPreview(own());
  });
  it("allows 5 saves a minute and counts refused saves too, even though they roll back", async () => {
    for (let i = 0; i < 3; i++) await as(a).recipes.importConfirm(own());
    for (let i = 0; i < 2; i++) {
      await expect(as(a).recipes.importConfirm({ text: "{" })).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
    }
    await expect(as(a).recipes.importConfirm(own())).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
    clock += 60_000;
    await as(a).recipes.importConfirm(own());
  });
  it("counts previews and saves separately", async () => {
    for (let i = 0; i < 10; i++) await as(a).recipes.importPreview(own());
    await as(a).recipes.importConfirm(own());
  });
});

describe("schema guard", () => {
  it("has no table that the snapshot helper does not know about", async () => {
    await expectNoUnlistedTables(t);
  });
});
