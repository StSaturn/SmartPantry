import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { createCaller } from "../src";

let t: TestDb;
let a: string;
const as = (authUserId: string) =>
  createCaller({ db: t.db, session: { status: "active", authUserId } });

const content = (over: Record<string, unknown> = {}) => ({
  title: "Imported porridge",
  baseServings: 4,
  ingredients: [{ amount: "1 cup", name: "rolled oats" }],
  steps: ["Stir."],
  sourceLabel: "My recipe",
  sourceAttribution: "Imported. Confirmed by the member as their own recipe.",
  ...over,
});

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "import-lock-a");
  await as(a).account.bootstrap();
});
afterAll(() => t.pg.close());

const refused = (p: Promise<unknown>) =>
  expect(p).rejects.toMatchObject({ code: "BAD_REQUEST", message: "ATTRIBUTION_REQUIRED" });

describe("attribution lock on imported recipes", () => {
  it.each([
    ["a blank label", { sourceLabel: "" }],
    ["a whitespace label", { sourceLabel: "   " }],
    ["a null label", { sourceLabel: null }],
    ["an omitted label", { sourceLabel: undefined }],
    ["a removed attribution", { sourceAttribution: "" }],
    ["a null attribution", { sourceAttribution: null }],
    ["an omitted attribution", { sourceAttribution: undefined }],
    ["an attribution without the marker", { sourceAttribution: "Mine, honest." }],
    ["a marker that is not first", { sourceAttribution: "Note. Imported. Confirmed." }],
  ])("refuses %s and writes nothing", async (_name, change) => {
    const { id } = await as(a).recipes.create(content());
    await refused(as(a).recipes.update({ id, ...content({ title: "Changed", ...change }) }));
    const after = await as(a).recipes.get({ id });
    expect(after).toMatchObject({ title: "Imported porridge", versionNumber: 1 });
    expect(after.sourceLabel).toBe("My recipe");
  });

  it("allows changing the wording after the marker, and other edits, as a new version", async () => {
    const { id } = await as(a).recipes.create(content());
    const r = await as(a).recipes.update({
      id,
      ...content({
        title: "Better porridge",
        sourceLabel: "Grandma's Cookbook",
        sourceAttribution: "Imported. By Pat. Permission: Written permission from Pat.",
      }),
    });
    expect(r).toMatchObject({ changed: true, versionNumber: 2 });
    const after = await as(a).recipes.get({ id });
    expect(after).toMatchObject({
      title: "Better porridge",
      sourceLabel: "Grandma's Cookbook",
      sourceAttribution: "Imported. By Pat. Permission: Written permission from Pat.",
    });
  });

  it("keeps the lock on later versions", async () => {
    const { id } = await as(a).recipes.create(content());
    await as(a).recipes.update({ id, ...content({ title: "v2" }) });
    await refused(as(a).recipes.update({ id, ...content({ title: "v3", sourceLabel: "" }) }));
    expect((await as(a).recipes.get({ id })).versionNumber).toBe(2);
  });

  it("does not affect a recipe without the marker", async () => {
    const { id } = await as(a).recipes.create(
      content({ sourceLabel: "Mine", sourceAttribution: "Written by me." }),
    );
    const r = await as(a).recipes.update({
      id,
      ...content({ title: "Cleared", sourceLabel: "", sourceAttribution: "" }),
    });
    expect(r.changed).toBe(true);
    const plain = await as(a).recipes.create(
      content({ sourceLabel: undefined, sourceAttribution: undefined }),
    );
    expect(
      await as(a).recipes.update({
        id: plain.id,
        ...content({ title: "x", sourceLabel: undefined, sourceAttribution: undefined }),
      }),
    ).toMatchObject({ changed: true });
  });

  it("lets an unchanged re-save and an equipment-only change through", async () => {
    const { id } = await as(a).recipes.create(content());
    expect(await as(a).recipes.update({ id, ...content() })).toMatchObject({
      changed: false,
      versionNumber: 1,
    });
    const withEquipment = await as(a).recipes.update({
      id,
      ...content({ equipment: [{ typeId: "oven", requirement: "required" }] }),
    });
    expect(withEquipment).toMatchObject({ changed: true, versionNumber: 2 });
    const after = await as(a).recipes.get({ id });
    expect(after.sourceAttribution).toBe("Imported. Confirmed by the member as their own recipe.");
  });

  it("travels with a copy, and the copy is locked too", async () => {
    const { id } = await as(a).recipes.create(content());
    const copy = await as(a).recipes.copy({ id });
    const detail = await as(a).recipes.get({ id: copy.id });
    expect(detail.sourceAttribution).toBe("Imported. Confirmed by the member as their own recipe.");
    await refused(
      as(a).recipes.update({ id: copy.id, ...content({ title: "x", sourceAttribution: "" }) }),
    );
  });

  it("reports an archived recipe as archived, not as an attribution problem", async () => {
    const { id } = await as(a).recipes.create(content());
    await as(a).recipes.archive({ id });
    await expect(
      as(a).recipes.update({ id, ...content({ sourceLabel: "" }) }),
    ).rejects.toMatchObject({ code: "CONFLICT", message: "ARCHIVED" });
  });
});
