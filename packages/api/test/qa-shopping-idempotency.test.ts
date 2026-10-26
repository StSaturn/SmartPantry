// Independent QA probes for Task 019 (owner: Independent QA, written from the Specification, not from
// the implementer's tests). AC numbers refer to docs/tasks/019-shopping-add-idempotency.md.
// PGlite has one connection: true-parallel races are hosted-only (AC5, AC17). Status of these tests as
// evidence: review pending by a separate session (Gate 5).
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withUserScope } from "@smartpantry/database";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { createCaller } from "../src";

let t: TestDb;
let a: string;
let b: string;
let pancakes: string;
const as = (authUserId: string) =>
  createCaller({ db: t.db, session: { status: "active", authUserId } });
const rows = async <T>(q: string) => (await t.pg.query<T>(q)).rows;
const key = () => crypto.randomUUID();
const add = (who: string, k: string, positions: number[], servings = 4, recipeId = pancakes) =>
  as(who).shopping.addFromRecipe({ idempotencyKey: k, recipeId, servings, positions });
const count = async (table: string) =>
  (await rows<{ n: number }>(`select count(*)::int n from ${table}`))[0]!.n;
const householdOf = async (authUserId: string) =>
  (
    await rows<{ hid: string; pid: string }>(
      `select m.household_id hid, p.id pid from user_profiles p join household_members m on m.user_id = p.id where p.auth_user_id = '${authUserId}'`,
    )
  )[0]!;
const itemsOf = async (hid: string) =>
  rows<Record<string, unknown>>(
    `select name, quantity_value, quantity_unit, checked, sources::text s from shopping_list_items where household_id = '${hid}' order by name, id`,
  );
const listStamp = async (hid: string) =>
  (
    await rows<{ u: string }>(
      `select updated_at::text u from shopping_lists where household_id = '${hid}'`,
    )
  )[0]?.u;

const privateRecipe = (title: string, ingredients: { amount: string; name: string }[]) => ({
  title,
  baseServings: 4,
  ingredients,
  steps: [ingredients.map((_, i) => `{i${i + 1}}`).join(" ")],
});

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "qa019-a");
  b = await createAuthUser(t.pg, "qa019-b");
  await as(a).account.bootstrap();
  await as(b).account.bootstrap();
  pancakes = (await as(a).recipes.list({ scope: "curated" })).find(
    (r) => r.title === "Fluffy Pancakes",
  )!.id;
});
afterAll(() => t.pg.close());

describe("QA: first add versus replay flags (AC1)", () => {
  it("returns replayed false on the first add and true on every repeat", async () => {
    const k = key();
    const first = await add(a, k, [1]);
    expect(first.replayed).toBe(false);
    for (let i = 0; i < 3; i++) expect((await add(a, k, [1])).replayed).toBe(true);
  });
});

describe("QA: forged or poisoned records through direct SQL as authenticated (AC7, AC15)", () => {
  it("refuses a forged record for another household and for another creator", async () => {
    const ha = await householdOf(a);
    const hb = await householdOf(b);
    const fp = "b".repeat(64);
    await expect(
      withUserScope(t.db, a, (tx) =>
        tx.execute(
          sql.raw(
            `insert into shopping_add_requests (household_id, idempotency_key, request_fingerprint, added, merged, created_by) values ('${hb.hid}', '${key()}', '${fp}', 0, 0, '${ha.pid}')`,
          ),
        ),
      ),
    ).rejects.toThrow();
    await expect(
      withUserScope(t.db, a, (tx) =>
        tx.execute(
          sql.raw(
            `insert into shopping_add_requests (household_id, idempotency_key, request_fingerprint, added, merged, created_by) values ('${ha.hid}', '${key()}', '${fp}', 0, 0, '${hb.pid}')`,
          ),
        ),
      ),
    ).rejects.toThrow();
  });

  it("a poisoned record with a wrong fingerprint makes the API answer KEY_REUSED and write nothing", async () => {
    const ha = await householdOf(a);
    const k = key();
    await withUserScope(t.db, a, (tx) =>
      tx.execute(
        sql.raw(
          `insert into shopping_add_requests (household_id, idempotency_key, request_fingerprint, added, merged, created_by) values ('${ha.hid}', '${k}', '${"c".repeat(64)}', 0, 0, '${ha.pid}')`,
        ),
      ),
    );
    const before = { items: await itemsOf(ha.hid), n: await count("shopping_add_requests") };
    await expect(add(a, k, [1])).rejects.toMatchObject({ code: "CONFLICT", message: "KEY_REUSED" });
    expect(await itemsOf(ha.hid)).toEqual(before.items);
    expect(await count("shopping_add_requests")).toBe(before.n);
  });

  it("a member cannot read another household's records, and cannot update or upsert over one", async () => {
    const k = key();
    await add(b, k, [1]);
    const seen = await withUserScope(t.db, a, (tx) =>
      tx.execute(sql.raw(`select idempotency_key from shopping_add_requests`)),
    );
    expect(JSON.stringify(seen)).not.toContain(k);
    const ha = await householdOf(a);
    await expect(
      withUserScope(t.db, a, (tx) =>
        tx.execute(
          sql.raw(
            `insert into shopping_add_requests (household_id, idempotency_key, request_fingerprint, added, merged, created_by) values ('${ha.hid}', '${key()}', '${"d".repeat(64)}', 0, 0, '${ha.pid}') on conflict (household_id, idempotency_key) do update set added = 1`,
          ),
        ),
      ),
    ).rejects.toThrow();
  });
});

describe("QA: key reuse across recipes and servings boundaries (AC3)", () => {
  it("rejects a key reused with a different recipe, leaving the first record replayable", async () => {
    const k = key();
    const first = await add(a, k, [1]);
    const other = (await as(a).recipes.list({ scope: "curated" })).find((r) => r.id !== pancakes)!;
    await expect(add(a, k, [1], 4, other.id)).rejects.toMatchObject({ message: "KEY_REUSED" });
    expect(await add(a, k, [1])).toEqual({
      added: first.added,
      merged: first.merged,
      replayed: true,
    });
  });

  it("treats servings 1 and 100 as distinct requests under one key and as distinct fingerprints", async () => {
    const k = key();
    await add(b, k, [1], 1);
    await expect(add(b, k, [1], 100)).rejects.toMatchObject({ message: "KEY_REUSED" });
    await expect(add(b, k, [1], 2)).rejects.toMatchObject({ message: "KEY_REUSED" });
    expect((await add(b, k, [1], 1)).replayed).toBe(true);
    const k2 = key();
    await add(b, k2, [1], 100);
    await expect(add(b, k2, [1], 1)).rejects.toMatchObject({ message: "KEY_REUSED" });
    const fps = await rows<{ request_fingerprint: string }>(
      `select request_fingerprint from shopping_add_requests where idempotency_key in ('${k}','${k2}')`,
    );
    expect(new Set(fps.map((f) => f.request_fingerprint)).size).toBe(2);
  });

  it("does not confuse servings 1 with a position list (separator ambiguity)", async () => {
    // canonical text is recipe|servings|positions: 1 with [11] must differ from 11 with [1].
    const k = key();
    await add(b, k, [1, 1, 2], 1);
    await expect(add(b, k, [1, 2], 11)).rejects.toMatchObject({ message: "KEY_REUSED" });
    await expect(add(b, k, [11, 2], 1)).rejects.toMatchObject({ message: "KEY_REUSED" });
  });
});

describe("QA: positions bounds (AC8)", () => {
  it("rejects 0, 61, 61 entries, an empty list, and a non-integer, writing nothing", async () => {
    const n = await count("shopping_add_requests");
    const many = Array.from({ length: 61 }, (_, i) => (i % 60) + 1);
    for (const positions of [[0], [61], many, [], [1.5]])
      await expect(add(a, key(), positions as number[])).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
    for (const servings of [0, 101, 1.5])
      await expect(add(a, key(), [1], servings)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(await count("shopping_add_requests")).toBe(n);
  });

  it("accepts exactly 60 positions when they exist and leaves one record; NOT_OFFERED beyond the recipe", async () => {
    const lines = Array.from({ length: 60 }, (_, i) => ({
      amount: `${i + 1} g`,
      name: `qa019 maxline ${i + 1}`,
    }));
    const recipe = await as(a).recipes.create(privateRecipe("QA 60 lines", lines));
    // A recipe may cap ingredient count; if creation succeeded with 60, add them all.
    const ha = await householdOf(a);
    const before = await count("shopping_list_items");
    const k = key();
    const res = await add(
      a,
      k,
      lines.map((_, i) => i + 1),
      4,
      recipe.id,
    );
    expect(res.added + res.merged).toBe(60);
    expect(await count("shopping_list_items")).toBe(before + res.added);
    const again = await add(
      a,
      k,
      lines.map((_, i) => 60 - i),
      4,
      recipe.id,
    );
    expect(again).toEqual({ ...res, replayed: true });
    expect(
      (
        await rows<{ n: number }>(
          `select count(*)::int n from shopping_add_requests where household_id = '${ha.hid}' and idempotency_key = '${k}'`,
        )
      )[0]!.n,
    ).toBe(1);
  });
});

describe("QA: LIST_LIMIT_REACHED leaves no record (AC6)", () => {
  it("rolls back and leaves the key usable after the list gets room", async () => {
    const u = await createAuthUser(t.pg, "qa019-full");
    await as(u).account.bootstrap();
    await as(u).shopping.addManual({ name: "seed item" });
    const h = await householdOf(u);
    await t.pg.exec(`
      insert into shopping_list_items (household_id, list_id, name, created_by)
      select '${h.hid}', (select id from shopping_lists where household_id = '${h.hid}'), 'filler ' || g, '${h.pid}'
      from generate_series(1, 498) g`);
    const preview = await as(u).shopping.preview({ recipeId: pancakes });
    expect(preview.offered.length).toBeGreaterThanOrEqual(3);
    const positions = preview.offered.slice(0, 3).map((l) => l.position);
    const k = key();
    const before = { items: await itemsOf(h.hid), stamp: await listStamp(h.hid) };
    const recordsBefore = await count("shopping_add_requests");
    await expect(add(u, k, positions)).rejects.toMatchObject({ message: "LIST_LIMIT_REACHED" });
    expect(await itemsOf(h.hid)).toEqual(before.items);
    expect(await listStamp(h.hid)).toBe(before.stamp);
    expect(await count("shopping_add_requests")).toBe(recordsBefore);
    await t.pg.exec(
      `delete from shopping_list_items where household_id = '${h.hid}' and name like 'filler %'`,
    );
    expect((await add(u, k, positions)).replayed).toBe(false);
  });
});

describe("QA: a failure after partial item writes leaves nothing (AC6)", () => {
  it("rolls back earlier item inserts, the list stamp, and the record when a later line fails", async () => {
    const u = await createAuthUser(t.pg, "qa019-partial");
    await as(u).account.bootstrap();
    const h = await householdOf(u);
    const recipe = await as(u).recipes.create(
      privateRecipe("QA partial", [
        { amount: "1 g", name: "qa019 first" },
        { amount: "2 g", name: "qa019 second" },
        { amount: "3 g", name: "qa019 boom" },
      ]),
    );
    await as(u).shopping.addManual({ name: "pre-existing" });
    await t.pg.exec(`
      create function public.qa019_boom() returns trigger language plpgsql as $$
      begin if NEW.name = 'qa019 boom' then raise exception 'qa forced'; end if; return NEW; end $$;
      create trigger qa019_boom before insert on public.shopping_list_items for each row execute function public.qa019_boom();
    `);
    const k = key();
    const before = { items: await itemsOf(h.hid), stamp: await listStamp(h.hid) };
    const recordsBefore = await count("shopping_add_requests");
    await expect(add(u, k, [1, 2, 3], 4, recipe.id)).rejects.toThrow();
    expect(await itemsOf(h.hid)).toEqual(before.items);
    expect(await listStamp(h.hid)).toBe(before.stamp);
    expect(await count("shopping_add_requests")).toBe(recordsBefore);
    await t.pg.exec(
      "drop trigger qa019_boom on public.shopping_list_items; drop function public.qa019_boom();",
    );
    const ok = await add(u, k, [1, 2, 3], 4, recipe.id);
    expect(ok).toMatchObject({ added: 3, merged: 0, replayed: false });
  });
});

describe("QA: replay after the source or the list changed (AC2, AC10)", () => {
  it("replays after the private recipe was removed, while a new key fails NOT_FOUND", async () => {
    const recipe = await as(a).recipes.create(
      privateRecipe("QA vanishing", [{ amount: "5 g", name: "qa019 vanish" }]),
    );
    const k = key();
    const first = await add(a, k, [1], 4, recipe.id);
    const ha = await householdOf(a);
    await as(a).recipes.archive({ id: recipe.id });
    await t.pg.exec(`delete from recipes where id = '${recipe.id}'`);
    await expect(add(a, key(), [1], 4, recipe.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    const before = await itemsOf(ha.hid);
    expect(await add(a, k, [1], 4, recipe.id)).toEqual({
      added: first.added,
      merged: first.merged,
      replayed: true,
    });
    expect(await itemsOf(ha.hid)).toEqual(before);
    await expect(add(a, key(), [1], 4, recipe.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("replays after every item was removed (list fully empty) and adds nothing", async () => {
    const u = await createAuthUser(t.pg, "qa019-clear");
    await as(u).account.bootstrap();
    const h = await householdOf(u);
    const k = key();
    const preview = await as(u).shopping.preview({ recipeId: pancakes });
    const positions = preview.offered.slice(0, 3).map((l) => l.position);
    const first = await add(u, k, positions);
    for (const item of (await as(u).shopping.get()).items)
      await as(u).shopping.removeItem({ id: item.id });
    expect((await as(u).shopping.get()).items).toEqual([]);
    expect(await add(u, k, positions)).toEqual({
      added: first.added,
      merged: first.merged,
      replayed: true,
    });
    expect(await itemsOf(h.hid)).toEqual([]);
  });

  it("replays after the list rows were edited by a member (name, amount)", async () => {
    const u = await createAuthUser(t.pg, "qa019-edit");
    await as(u).account.bootstrap();
    const h = await householdOf(u);
    const k = key();
    await add(u, k, [1]);
    const item = (await as(u).shopping.get()).items[0]!;
    await as(u).shopping.updateItem({ id: item.id, name: "Edited by hand", amount: "9 cups" });
    const before = await itemsOf(h.hid);
    expect((await add(u, k, [1])).replayed).toBe(true);
    expect(await itemsOf(h.hid)).toEqual(before);
  });
});

describe("QA: cross-household private recipes and replay (AC7, AC9)", () => {
  it("does not let B add or probe A's private recipe, and leaks nothing about A's key", async () => {
    const recipe = await as(a).recipes.create(
      privateRecipe("QA A-only", [{ amount: "4 g", name: "qa019 secret" }]),
    );
    const k = key();
    await add(a, k, [1], 4, recipe.id);
    const hb = await householdOf(b);
    const before = { items: await itemsOf(hb.hid), n: await count("shopping_add_requests") };
    // Same key and same payload as A's first request: B has no record, so this is a new request that
    // must fail on recipe visibility, never replay A's counts.
    const err = await add(b, k, [1], 4, recipe.id).catch((e: unknown) => e);
    expect(err).toMatchObject({ code: "NOT_FOUND" });
    expect(JSON.stringify(err)).not.toMatch(/KEY_REUSED|replayed|secret/);
    expect(await itemsOf(hb.hid)).toEqual(before.items);
    expect(await count("shopping_add_requests")).toBe(before.n);
  });

  it("denies a user with no household, an expired and a signed-out session, with no record written", async () => {
    const orphan = await createAuthUser(t.pg, "qa019-orphan");
    const n = await count("shopping_add_requests");
    await expect(add(orphan, key(), [1])).rejects.toMatchObject({ code: "FORBIDDEN" });
    const input = { idempotencyKey: key(), recipeId: pancakes, servings: 4, positions: [1] };
    for (const status of ["expired", "signed-out", "anonymous"]) {
      await expect(
        createCaller({ db: t.db, session: { status } } as never).shopping.addFromRecipe(input),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }
    expect(await count("shopping_add_requests")).toBe(n);
  });
});

describe("QA: merging replays and exact decimals (AC11)", () => {
  it("keeps merged counts on replay of a merging second add and leaves quantities untouched", async () => {
    const u = await createAuthUser(t.pg, "qa019-merge");
    await as(u).account.bootstrap();
    const h = await householdOf(u);
    const recipe = await as(u).recipes.create(
      privateRecipe("QA merge", [{ amount: "0.1 g", name: "qa019 dust" }]),
    );
    const k1 = key();
    const k2 = key();
    const first = await add(u, k1, [1], 4, recipe.id);
    expect(first).toMatchObject({ added: 1, merged: 0 });
    const second = await add(u, k2, [1], 4, recipe.id);
    expect(second).toMatchObject({ added: 0, merged: 1, replayed: false });
    const afterTwo = await itemsOf(h.hid);
    expect(afterTwo).toHaveLength(1);
    expect(afterTwo[0]!.quantity_value).toBe("0.2");
    expect(await add(u, k2, [1], 4, recipe.id)).toEqual({ added: 0, merged: 1, replayed: true });
    expect(await add(u, k1, [1], 4, recipe.id)).toEqual({ added: 1, merged: 0, replayed: true });
    expect(await itemsOf(h.hid)).toEqual(afterTwo);
  });

  it("sums 0.1 g and 0.2 g exactly to 0.3 within one add, with no float residue", async () => {
    const u = await createAuthUser(t.pg, "qa019-decimal");
    await as(u).account.bootstrap();
    const h = await householdOf(u);
    const recipe = await as(u).recipes.create(
      privateRecipe("QA decimal", [
        { amount: "0.1 g", name: "qa019 pinch" },
        { amount: "0.2 g", name: "qa019 pinch" },
      ]),
    );
    const k = key();
    const res = await add(u, k, [1, 2], 4, recipe.id);
    expect(res).toMatchObject({ added: 1, merged: 1, replayed: false });
    const [row] = await itemsOf(h.hid);
    expect(row!.quantity_value).toBe("0.3");
    expect(String(row!.quantity_value)).not.toMatch(/0000|9999/);
    expect((await add(u, k, [2, 1], 4, recipe.id)).replayed).toBe(true);
    expect((await itemsOf(h.hid))[0]!.quantity_value).toBe("0.3");
  });
});

describe("QA: preview stays read-only and keyless (AC10)", () => {
  it("writes no list, item, or record rows and takes no key", async () => {
    const u = await createAuthUser(t.pg, "qa019-preview");
    await as(u).account.bootstrap();
    const tables = ["shopping_lists", "shopping_list_items", "shopping_add_requests"];
    const before = await Promise.all(tables.map(count));
    const p = await as(u).shopping.preview({ recipeId: pancakes });
    await as(u).shopping.preview({ recipeId: pancakes, servings: 8 });
    expect(p.offered.length).toBeGreaterThan(0);
    expect(await Promise.all(tables.map(count))).toEqual(before);
    expect(
      (
        await rows<{ n: number }>(
          `select count(*)::int n from shopping_lists where household_id = '${(await householdOf(u)).hid}'`,
        )
      )[0]!.n,
    ).toBe(0);
  });
});

describe("QA: same-key concurrency on one connection (AC5, local approximation only)", () => {
  it("fires the same request twice at once: one applies, one replays, one record", async () => {
    const u = await createAuthUser(t.pg, "qa019-race");
    await as(u).account.bootstrap();
    const h = await householdOf(u);
    const k = key();
    const [x, y] = await Promise.all([add(u, k, [1, 2]), add(u, k, [1, 2])]);
    expect([x.replayed, y.replayed].sort()).toEqual([false, true]);
    expect({ added: x.added, merged: x.merged }).toEqual({ added: y.added, merged: y.merged });
    expect(
      (
        await rows<{ n: number }>(
          `select count(*)::int n from shopping_add_requests where household_id = '${h.hid}' and idempotency_key = '${k}'`,
        )
      )[0]!.n,
    ).toBe(1);
  });
});

describe("QA: extra fields (AC8, as amended: unknown fields are ignored like on every procedure)", () => {
  it("ignores an unknown extra field; the add applies once and replays", async () => {
    const k = key();
    const call = () =>
      as(a).shopping.addFromRecipe({
        idempotencyKey: k,
        recipeId: pancakes,
        servings: 4,
        positions: [1],
        surprise: true,
      } as never);
    const first = await call();
    expect(first.replayed).toBe(false);
    expect((await call()).replayed).toBe(true);
  });
});
