// Regression for Task 009 hosted finding 7.6: pantry mutations waited without limit behind a held row
// lock. The rule now (shared by update, adjust, archive, restore, undo, and reconcile): a lock wait over
// about five seconds is a retryable CONFLICT BUSY, the transaction rolls back (no event, row unchanged),
// and a retry after the lock is released succeeds.
//
// PGlite has one connection, so a real blocked wait cannot be produced here. The tests inject exactly
// what Postgres does after `lock_timeout` expires (SQLSTATE 55P03 on the `select ... for update`), and
// check the setting is applied before that statement. The hosted run (direct and Session pooler) proves
// it against real separate connections.
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { createCaller } from "../src";
import { isLockTimeout, lockItem } from "../src/pantry";

let t: TestDb;
let user: string;
let loc: string;
const as = () => createCaller({ db: t.db, session: { status: "active", authUserId: user } });
const rows = async <T>(q: string) => (await t.pg.query<T>(q)).rows;

const lockTimeoutError = () =>
  Object.assign(new Error("failed query"), {
    cause: { code: "55P03", message: "canceling statement due to lock timeout" },
  });

beforeAll(async () => {
  t = await createTestDb();
  user = await createAuthUser(t.pg, "lock-timeout");
  await as().account.bootstrap();
  loc = (await as().storage.list())[0]!.id;
});
afterAll(() => t.pg.close());

describe("lockItem", () => {
  const fakeTx = (onFor: () => Promise<unknown>) => {
    const executed: string[] = [];
    const chain: Record<string, unknown> = {};
    for (const m of ["select", "from", "where"]) chain[m] = () => chain;
    chain.for = onFor;
    return {
      executed,
      tx: {
        execute: async (q: { queryChunks?: unknown[] }) => {
          executed.push(
            (q.queryChunks ?? [])
              .map((c) =>
                typeof c === "object"
                  ? ((c as { value?: string[] }).value?.join("") ?? "")
                  : String(c),
              )
              .join(""),
          );
        },
        select: () => chain,
      },
    };
  };

  it("sets a five second lock timeout BEFORE waiting for the row", async () => {
    const order: string[] = [];
    const { tx, executed } = fakeTx(async () => {
      order.push(`for-update after ${executed.length} statement(s)`);
      return [{ id: "i1" }];
    });
    await lockItem(tx as never, "h1", "i1");
    expect(executed.join(" ")).toMatch(/set local lock_timeout = '5s'/);
    expect(order).toEqual(["for-update after 1 statement(s)"]);
  });

  it("turns a lock timeout into a retryable CONFLICT BUSY, and leaves other errors alone", async () => {
    const { tx } = fakeTx(async () => {
      throw lockTimeoutError();
    });
    await expect(lockItem(tx as never, "h1", "i1")).rejects.toMatchObject({
      code: "CONFLICT",
      message: "BUSY",
    });
    const boom = new Error("boom");
    const other = fakeTx(async () => {
      throw boom;
    });
    await expect(lockItem(other.tx as never, "h1", "i1")).rejects.toBe(boom);
  });

  it("recognises the Postgres lock timeout by code or message, and nothing else", () => {
    expect(isLockTimeout(lockTimeoutError())).toBe(true);
    expect(isLockTimeout({ code: "55P03" })).toBe(true);
    expect(isLockTimeout({ cause: { message: "canceling statement due to lock timeout" } })).toBe(
      true,
    );
    expect(isLockTimeout(new Error("deadlock detected"))).toBe(false);
    expect(isLockTimeout({ cause: { code: "40P01" } })).toBe(false);
    expect(isLockTimeout(undefined)).toBe(false);
  });
});

/** A caller whose first item-lock `select ... for update` times out, like a wait behind a held lock. */
function timingOutCaller() {
  const state = { armed: true, statements: [] as string[], timeoutRaisedAt: -1 };
  const wrap = (obj: object): object =>
    new Proxy(obj, {
      get(target, prop) {
        const v = Reflect.get(target, prop) as unknown;
        if (prop === "then")
          return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(target) : v;
        if (prop === "for") {
          return (...args: unknown[]) => {
            if (state.armed && args[0] === "update") {
              state.armed = false;
              state.timeoutRaisedAt = state.statements.length;
              return Promise.reject(lockTimeoutError());
            }
            return (v as (...a: unknown[]) => unknown).apply(target, args);
          };
        }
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
        target.transaction(async (tx) => {
          const wrapped = new Proxy(tx, {
            get(o, p) {
              const v = Reflect.get(o, p) as unknown;
              if (p === "execute") {
                return async (q: { queryChunks?: unknown[] }) => {
                  state.statements.push(
                    (q.queryChunks ?? [])
                      .map((c) =>
                        typeof c === "object"
                          ? ((c as { value?: string[] }).value?.join("") ?? "")
                          : String(c),
                      )
                      .join(""),
                  );
                  return (v as (...a: unknown[]) => Promise<unknown>).call(o, q);
                };
              }
              if (p === "select")
                return (...a: unknown[]) => wrap((v as (...x: unknown[]) => object).apply(o, a));
              return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(o) : v;
            },
          });
          return cb(wrapped);
        });
    },
  });
  return {
    state,
    caller: createCaller({ db: db as never, session: { status: "active", authUserId: user } }),
  };
}

const hash = async () =>
  (
    await rows<{ h: string }>(
      `select md5(string_agg(x::text, '|' order by id)) h from (select id, quantity_value, quantity_unit, fullness, confidence, notes, archived_at, updated_at, package_size_value from pantry_items) x`,
    )
  )[0]!.h;
const events = async () =>
  (await rows<{ n: number }>("select count(*)::int n from inventory_events"))[0]!.n;
const make = async (name: string, amount: string, extra: object = {}) =>
  (
    await as().pantry.create({
      name,
      amount,
      locationId: loc,
      ingredientId: null,
      ...extra,
    } as never)
  ).item;

describe("every covered pantry mutation returns BUSY on a lock timeout, writes nothing, and succeeds on retry", () => {
  type Op = (
    c: ReturnType<typeof createCaller>,
    item: Awaited<ReturnType<typeof make>>,
    eventId: string,
  ) => Promise<{ eventId: string | null }>;
  const ops: [string, string, Op][] = [
    ["update", "about 500 g", (c, i) => c.pantry.update({ id: i.id, notes: "edited" })],
    ["adjust", "500 g", (c, i) => c.pantry.adjust({ id: i.id, direction: "up" })],
    ["archive", "500 g", (c, i) => c.pantry.archive({ id: i.id })],
    ["undo", "500 g", (c, _i, ev) => c.pantry.undo({ eventId: ev })],
    [
      "reconcile",
      "about 500 g",
      (c, i) =>
        c.pantry.reconcile({
          id: i.id,
          expectedUpdatedAt: i.updatedAt,
          action: { kind: "confirm" },
        }),
    ],
  ];
  for (const [name, amount, op] of ops) {
    it(`${name}: BUSY with nothing written, lock timeout set first, and a retry applies once`, async () => {
      const item = await make(`Lock ${name}`, amount);
      // `undo` needs a change to undo: make one and take its event.
      const ev =
        name === "undo"
          ? (await as().pantry.adjust({ id: item.id, direction: "up" })).eventId!
          : "";
      const fresh = (await as().pantry.list({ includeArchived: true })).find(
        (x) => x.id === item.id,
      )!;
      const before = { h: await hash(), n: await events() };
      const { caller, state } = timingOutCaller();
      await expect(op(caller, fresh, ev)).rejects.toMatchObject({
        code: "CONFLICT",
        message: "BUSY",
      });
      expect(state.statements.join(" ")).toMatch(/set local lock_timeout = '5s'/);
      expect(state.timeoutRaisedAt).toBeGreaterThanOrEqual(2); // the setting came before the failed wait
      expect({ h: await hash(), n: await events() }).toEqual(before);
      // The lock is released: the same request now succeeds, exactly once.
      const retry = await op(as(), fresh, ev);
      expect(retry.eventId).not.toBeNull();
      expect(await events()).toBe(before.n + 1);
    });
  }

  it("restore: BUSY with nothing written, and a retry restores the item once", async () => {
    const item = await make("Lock restore", "500 g");
    await as().pantry.archive({ id: item.id });
    const before = { h: await hash(), n: await events() };
    const { caller } = timingOutCaller();
    await expect(caller.pantry.restore({ id: item.id })).rejects.toMatchObject({
      code: "CONFLICT",
      message: "BUSY",
    });
    expect({ h: await hash(), n: await events() }).toEqual(before);
    expect((await as().pantry.restore({ id: item.id })).eventId).not.toBeNull();
    expect(await events()).toBe(before.n + 1);
  });

  it("a timeout in one request does not leave the lock setting behind for the next (it is transaction-local)", async () => {
    const r = await t.db.transaction(async (tx) => {
      await tx.execute(sql`set local lock_timeout = '5s'`);
      return 1;
    });
    expect(r).toBe(1);
    expect((await rows<{ lock_timeout: string }>("show lock_timeout"))[0]!.lock_timeout).toBe("0");
  });
});
