// Task 019: shopping.addFromRecipe is idempotent per (household, key). AC numbers refer to
// docs/tasks/019-shopping-add-idempotency.md. PGlite has one connection, so a true parallel race is
// hosted-only evidence (AC17); step 5 (the re-read under the list lock) is reached here through a
// trigger that records the key just before the lock, as a winning request's commit would.
import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { canonicalShoppingAddInput } from "@smartpantry/domain";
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
const listState = async () =>
  rows<Record<string, unknown>>(
    `select household_id, name, quantity_value, quantity_unit, sources::text s, checked from shopping_list_items order by household_id, name, id`,
  );
const stamps = async () =>
  rows<{ u: string }>("select updated_at::text u from shopping_lists order by household_id");
const recordCount = async () =>
  (await rows<{ n: number }>("select count(*)::int n from shopping_add_requests"))[0]!.n;

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "idem-a");
  b = await createAuthUser(t.pg, "idem-b");
  await as(a).account.bootstrap();
  await as(b).account.bootstrap();
  pancakes = (await as(a).recipes.list({ scope: "curated" })).find(
    (r) => r.title === "Fluffy Pancakes",
  )!.id;
});
afterAll(() => t.pg.close());

describe("canonicalShoppingAddInput through the API", () => {
  it("treats position order and duplicates as the same request (AC3)", async () => {
    const k = key();
    const first = await add(a, k, [2, 1]);
    const again = await add(a, k, [1, 2, 2, 1]);
    expect(again).toEqual({ added: first.added, merged: first.merged, replayed: true });
  });
});

describe("replay (AC1, AC2, AC10, AC11)", () => {
  it("returns the original counts and changes nothing on a repeat", async () => {
    const k = key();
    const first = await add(a, k, [3, 4]);
    expect(first.replayed).toBe(false);
    const before = { list: await listState(), stamps: await stamps(), n: await recordCount() };
    const again = await add(a, k, [3, 4]);
    expect(again).toEqual({ added: first.added, merged: first.merged, replayed: true });
    expect(await listState()).toEqual(before.list);
    expect(await stamps()).toEqual(before.stamps);
    expect(await recordCount()).toBe(before.n);
  });

  it("holds after the list changed: removed, checked, and cleared items are not re-added", async () => {
    const k = key();
    const first = await add(a, k, [5, 6]);
    const items = (await as(a).shopping.get()).items;
    await as(a).shopping.setChecked({ id: items[0]!.id, checked: true });
    await as(a).shopping.removeItem({ id: items[1]!.id });
    await as(a).shopping.clearChecked();
    const before = await listState();
    expect(await add(a, k, [5, 6])).toEqual({
      added: first.added,
      merged: first.merged,
      replayed: true,
    });
    expect(await listState()).toEqual(before);
  });

  it("succeeds even when the pantry no longer offers the lines", async () => {
    const u = await createAuthUser(t.pg, "idem-c");
    await as(u).account.bootstrap();
    const k = key();
    const preview = await as(u).shopping.preview({ recipeId: pancakes });
    const flour = preview.offered.find((l) => l.name === "all-purpose flour")!;
    const first = await add(u, k, [flour.position]);
    const loc = (await as(u).storage.list())[0]!.id;
    await as(u).pantry.create({ name: "Flour", amount: "10 cups", locationId: loc });
    const after = await as(u).shopping.preview({ recipeId: pancakes });
    expect(after.offered.map((l) => l.position)).not.toContain(flour.position);
    await expect(add(u, key(), [flour.position])).rejects.toMatchObject({
      message: "NOT_OFFERED",
    });
    expect(await add(u, k, [flour.position])).toEqual({
      added: first.added,
      merged: first.merged,
      replayed: true,
    });
  });

  it("keeps exact decimals: one add stores the same amounts as before this task", async () => {
    const k = key();
    await add(b, k, [1]);
    const one = await as(b).shopping.get();
    await add(b, k, [1]);
    expect((await as(b).shopping.get()).items.map((i) => i.quantity)).toEqual(
      one.items.map((i) => i.quantity),
    );
  });
});

describe("key reuse and new keys (AC3, AC4)", () => {
  it("rejects the same key with another recipe, servings, or positions, writing nothing", async () => {
    const k = key();
    await add(a, k, [1]);
    const other = (await as(a).recipes.list({ scope: "curated" })).find((r) => r.id !== pancakes)!;
    const before = { list: await listState(), n: await recordCount() };
    for (const bad of [add(a, k, [1], 6), add(a, k, [1, 2]), add(a, k, [1], 4, other.id)]) {
      await expect(bad).rejects.toMatchObject({ code: "CONFLICT", message: "KEY_REUSED" });
    }
    expect(await listState()).toEqual(before.list);
    expect(await recordCount()).toBe(before.n);
  });

  it("treats an identical request with a new key as a new confirmation", async () => {
    const first = await add(a, key(), [7]);
    const second = await add(a, key(), [7]);
    expect(first.replayed).toBe(false);
    expect(second.replayed).toBe(false);
    expect(second.merged).toBeGreaterThanOrEqual(first.merged);
  });
});

describe("failure frees the key (AC6)", () => {
  it("leaves no record or change after NOT_OFFERED, and the key works afterwards", async () => {
    const k = key();
    const before = { list: await listState(), n: await recordCount() };
    await expect(add(a, k, [59])).rejects.toMatchObject({ message: "NOT_OFFERED" });
    expect(await listState()).toEqual(before.list);
    expect(await recordCount()).toBe(before.n);
    const preview = await as(a).shopping.preview({ recipeId: pancakes });
    expect((await add(a, k, [preview.offered[0]!.position])).replayed).toBe(false);
  });

  it("rolls back item writes when the final record insert fails, then succeeds on retry", async () => {
    await t.pg.exec(`
      create function public.t019_boom() returns trigger language plpgsql as $$ begin raise exception 'forced'; end $$;
      create trigger t019_boom before insert on public.shopping_add_requests for each row execute function public.t019_boom();
    `);
    const k = key();
    const preview = await as(b).shopping.preview({ recipeId: pancakes });
    const position = preview.offered[preview.offered.length - 1]!.position;
    const before = { list: await listState(), n: await recordCount(), s: await stamps() };
    await expect(add(b, k, [position])).rejects.toThrow();
    expect(await listState()).toEqual(before.list);
    expect(await stamps()).toEqual(before.s);
    expect(await recordCount()).toBe(before.n);
    await t.pg.exec(
      "drop trigger t019_boom on public.shopping_add_requests; drop function public.t019_boom();",
    );
    expect((await add(b, k, [position])).replayed).toBe(false);
  });
});

describe("the race seam (AC5)", () => {
  it("replays from the re-read under the list lock when the key appears after step 2", async () => {
    const k = key();
    const servings = 4;
    const preview = await as(a).shopping.preview({ recipeId: pancakes });
    const position = preview.offered[0]!.position;
    const fp = createHash("sha256")
      .update(canonicalShoppingAddInput(pancakes, servings, [position]))
      .digest("hex");
    const profile = (await rows<{ id: string }>("select id from user_profiles limit 1"))[0]!.id;
    await t.pg.exec(`
      create function public.t019_winner() returns trigger language plpgsql as $$
      begin
        insert into public.shopping_add_requests (household_id, idempotency_key, request_fingerprint, added, merged, created_by)
        select NEW.household_id, '${k}', '${fp}', 7, 2, '${profile}';
        return NEW;
      end $$;
      create trigger t019_winner before insert on public.shopping_lists for each row execute function public.t019_winner();
    `);
    // The trigger fires on any insert attempt, even when the list row already exists (DO NOTHING).
    const before = await listState();
    expect(await add(a, k, [position], servings)).toEqual({ added: 7, merged: 2, replayed: true });
    expect(await listState()).toEqual(before);
    await t.pg.exec(
      "drop trigger t019_winner on public.shopping_lists; drop function public.t019_winner();",
    );
  });

  // One PGlite connection serializes these; the true-parallel proof is hosted (AC17).
  it("different keys in one household apply independently", async () => {
    const preview = await as(a).shopping.preview({ recipeId: pancakes });
    const [p1, p2] = [preview.offered[0]!.position, preview.offered[1]!.position];
    const [x, y] = await Promise.all([add(a, key(), [p1]), add(a, key(), [p2])]);
    expect(x.replayed).toBe(false);
    expect(y.replayed).toBe(false);
  });

  it("answers a lock timeout with a retryable BUSY and records nothing", async () => {
    const timeout = Object.assign(new Error("failed query"), {
      cause: { code: "55P03", message: "canceling statement due to lock timeout" },
    });
    const wrap = (obj: object): object =>
      new Proxy(obj, {
        get(target, prop) {
          const v = Reflect.get(target, prop) as unknown;
          if (prop === "then")
            return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(target) : v;
          if (prop === "for") return () => Promise.reject(timeout);
          if (typeof v !== "function") return v;
          return (...args: unknown[]) => {
            const r = (v as (...a: unknown[]) => unknown).apply(target, args);
            return r !== null && typeof r === "object" ? wrap(r as object) : r;
          };
        },
      });
    const real = t.db as unknown as {
      transaction: (cb: (tx: object) => Promise<unknown>) => Promise<unknown>;
    };
    const db = new Proxy(real, {
      get(target, prop) {
        if (prop !== "transaction") return Reflect.get(target, prop);
        return (cb: (tx: object) => Promise<unknown>) =>
          target.transaction(async (tx) =>
            cb(
              new Proxy(tx, {
                get(o, p) {
                  const v = Reflect.get(o, p) as unknown;
                  if (p === "select")
                    return (...x: unknown[]) =>
                      wrap((v as (...y: unknown[]) => object).apply(o, x));
                  return typeof v === "function" ? (v as (...x: unknown[]) => unknown).bind(o) : v;
                },
              }),
            ),
          );
      },
    });
    const caller = createCaller({
      db: db as never,
      session: { status: "active", authUserId: a },
    });
    const preview = await as(a).shopping.preview({ recipeId: pancakes });
    const before = { list: await listState(), n: await recordCount() };
    await expect(
      caller.shopping.addFromRecipe({
        idempotencyKey: key(),
        recipeId: pancakes,
        servings: 4,
        positions: [preview.offered[0]!.position],
      }),
    ).rejects.toMatchObject({ code: "CONFLICT", message: "BUSY" });
    expect(await listState()).toEqual(before.list);
    expect(await recordCount()).toBe(before.n);
  });
});

describe("household scope and authorization (AC7, AC9)", () => {
  it("applies the same key independently in two households and never leaks records", async () => {
    const k = key();
    const fromA = await add(a, k, [1]);
    const fromB = await add(b, k, [1]);
    expect(fromA.replayed).toBe(false);
    expect(fromB.replayed).toBe(false);
    const own = await rows<{ household_id: string }>(
      `select household_id from shopping_add_requests where idempotency_key = '${k}'`,
    );
    expect(new Set(own.map((r) => r.household_id)).size).toBe(2);
    // A different payload under B's own key is a conflict only inside B's household.
    await expect(add(b, k, [2])).rejects.toMatchObject({ message: "KEY_REUSED" });
    expect((await add(a, k, [1])).replayed).toBe(true);
  });

  it("denies anonymous and expired sessions and writes no record", async () => {
    const n = await recordCount();
    const input = { idempotencyKey: key(), recipeId: pancakes, servings: 4, positions: [1] };
    await expect(
      createCaller({ db: t.db, session: { status: "anonymous" } } as never).shopping.addFromRecipe(
        input,
      ),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(
      createCaller({ db: t.db, session: { status: "expired" } } as never).shopping.addFromRecipe(
        input,
      ),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(await recordCount()).toBe(n);
  });
});

describe("input and privacy (AC8, AC14)", () => {
  it("requires a UUID key and rejects extra fields, writing nothing", async () => {
    const n = await recordCount();
    const call = (extra: object) =>
      as(a).shopping.addFromRecipe({
        recipeId: pancakes,
        servings: 4,
        positions: [1],
        ...extra,
      } as never);
    await expect(call({})).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(call({ idempotencyKey: "not-a-uuid" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(await recordCount()).toBe(n);
  });

  it("stores only key, hash, counts, creator, and time, and logs neither keys nor contents", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined),
    );
    const k = key();
    const preview = await as(a).shopping.preview({ recipeId: pancakes });
    await add(a, k, [preview.offered[0]!.position]);
    await expect(add(a, k, [preview.offered[1]!.position])).rejects.toThrow();
    const logged = spies.flatMap((s) => s.mock.calls.flat().map(String)).join("\n");
    spies.forEach((s) => s.mockRestore());
    expect(logged).not.toContain(k);
    expect(logged).not.toMatch(/flour|pancake/i);
    const cols = await rows<{ column_name: string }>(
      `select column_name from information_schema.columns where table_name = 'shopping_add_requests' order by 1`,
    );
    expect(cols.map((c) => c.column_name)).toEqual([
      "added",
      "created_at",
      "created_by",
      "household_id",
      "id",
      "idempotency_key",
      "merged",
      "request_fingerprint",
    ]);
  });
});
