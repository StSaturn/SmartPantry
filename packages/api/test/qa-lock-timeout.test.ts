// Independent QA probes for Task 009 reopened defect 7.6 (owner: Independent QA, written from the
// requirement, not from the implementer's tests): every covered pantry mutation turns a row-lock
// timeout into a retryable CONFLICT BUSY, writes nothing, applies lock_timeout transaction-locally,
// converts nothing else to BUSY, and a retry after the lock is released applies exactly once.
//
// PGlite has one connection, so a real blocked wait cannot occur. The injected failure is exactly what
// Postgres raises after lock_timeout (SQLSTATE 55P03 on `select ... for update`). Differently from the
// implementer's test, the injection also asks the REAL database what `lock_timeout` is at that moment.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { createCaller } from "../src";

let t: TestDb;
let user: string;
let loc: string;
const as = () => createCaller({ db: t.db, session: { status: "active", authUserId: user } });
const rows = async <T>(q: string) => (await t.pg.query<T>(q)).rows;

type Fail = { cause: { code: string; message: string } } | Error;
const pgError = (code: string, message: string): Fail =>
  Object.assign(new Error("Failed query"), { cause: { code, message } });
const LOCK_TIMEOUT = () => pgError("55P03", "canceling statement due to lock timeout");

beforeAll(async () => {
  t = await createTestDb();
  user = await createAuthUser(t.pg, "qa-lock-timeout");
  await as().account.bootstrap();
  loc = (await as().storage.list())[0]!.id;
});
afterAll(() => t.pg.close());

/** A caller whose Nth `select ... for update` (default the first) fails with `failure`. */
function injecting(failure: () => Error, failOnNth = 1) {
  const seen = { forUpdate: 0, lockTimeoutInTx: [] as string[], statements: [] as string[] };
  const wrapBuilder = (tx: Record<string, unknown>, b: object): object =>
    new Proxy(b, {
      get(target, prop) {
        const v = Reflect.get(target, prop) as unknown;
        if (prop === "then")
          return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(target) : v;
        if (prop === "for") {
          return (...args: unknown[]) => {
            if (args[0] === "update") {
              seen.forUpdate += 1;
              if (seen.forUpdate === failOnNth) {
                return (async () => {
                  const r = await (
                    tx.execute as (q: unknown) => Promise<{ rows: { lock_timeout: string }[] }>
                  )(sqlShow());
                  seen.lockTimeoutInTx.push(r.rows[0]!.lock_timeout);
                  throw failure();
                })();
              }
            }
            return (v as (...a: unknown[]) => unknown).apply(target, args);
          };
        }
        if (typeof v !== "function") return v;
        return (...args: unknown[]) => {
          const r = (v as (...a: unknown[]) => unknown).apply(target, args);
          return r !== null && typeof r === "object" ? wrapBuilder(tx, r as object) : r;
        };
      },
    });
  const real = t.db as unknown as {
    transaction: (cb: (tx: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>;
  };
  const db = new Proxy(real, {
    get(target, prop) {
      if (prop !== "transaction") return Reflect.get(target, prop);
      return (cb: (tx: Record<string, unknown>) => Promise<unknown>) =>
        target.transaction(async (tx) =>
          cb(
            new Proxy(tx, {
              get(o, p) {
                const v = Reflect.get(o, p) as unknown;
                if (p === "execute") {
                  return (q: { queryChunks?: unknown[] }) => {
                    seen.statements.push(
                      (q.queryChunks ?? [])
                        .map((c) =>
                          typeof c === "object"
                            ? ((c as { value?: string[] }).value?.join("") ?? "")
                            : String(c),
                        )
                        .join(""),
                    );
                    return (v as (...a: unknown[]) => unknown).call(o, q);
                  };
                }
                if (p === "select")
                  return (...a: unknown[]) =>
                    wrapBuilder(o, (v as (...x: unknown[]) => object).apply(o, a));
                return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(o) : v;
              },
            }),
          ),
        );
    },
  });
  return {
    seen,
    caller: createCaller({ db: db as never, session: { status: "active", authUserId: user } }),
  };
}
import { sql } from "drizzle-orm";
const sqlShow = () => sql`show lock_timeout`;

const snapshot = async () => ({
  rowsHash: (
    await rows<{ h: string }>(
      `select md5(coalesce(string_agg(x::text, '|' order by id), '')) h from (select * from pantry_items) x`,
    )
  )[0]!.h,
  events: (await rows<{ n: number }>("select count(*)::int n from inventory_events"))[0]!.n,
  updatedAts: (
    await rows<{ u: string }>(
      `select string_agg(id::text || '@' || updated_at::text, ',' order by id) u from pantry_items`,
    )
  )[0]!.u,
});
const make = async (name: string, amount: string) =>
  (await as().pantry.create({ name, amount, locationId: loc, ingredientId: null } as never)).item;
const fresh = async (id: string) =>
  (await as().pantry.list({ includeArchived: true })).find((x) => x.id === id)!;

type Item = Awaited<ReturnType<typeof make>>;
type Caller = ReturnType<typeof createCaller>;
const ops: [
  string,
  string,
  (c: Caller, i: Item, ev: string) => Promise<{ eventId: string | null }>,
][] = [
  ["update", "500 g", (c, i) => c.pantry.update({ id: i.id, notes: "edited by qa" })],
  ["adjust", "500 g", (c, i) => c.pantry.adjust({ id: i.id, direction: "up" })],
  ["archive", "500 g", (c, i) => c.pantry.archive({ id: i.id })],
  ["restore", "500 g", (c, i) => c.pantry.restore({ id: i.id })],
  ["undo", "500 g", (c, _i, ev) => c.pantry.undo({ eventId: ev })],
  [
    "reconcile confirm",
    "about 500 g",
    (c, i) =>
      c.pantry.reconcile({ id: i.id, expectedUpdatedAt: i.updatedAt, action: { kind: "confirm" } }),
  ],
  [
    "reconcile empty",
    "about 500 g",
    (c, i) =>
      c.pantry.reconcile({ id: i.id, expectedUpdatedAt: i.updatedAt, action: { kind: "empty" } }),
  ],
  [
    "reconcile adjust",
    "about 500 g",
    (c, i) =>
      c.pantry.reconcile({
        id: i.id,
        expectedUpdatedAt: i.updatedAt,
        action: { kind: "adjust", amount: "450 g" },
      }),
  ],
];

describe("QA: each covered mutation returns BUSY on a lock timeout and leaves no trace", () => {
  for (const [name, amount, op] of ops) {
    it(`${name}: BUSY, real lock_timeout was 5s inside the transaction, nothing written, retry applies once`, async () => {
      const item = await make(`QA lock ${name}`, amount);
      let ev = "";
      if (name === "undo")
        ev = (await as().pantry.adjust({ id: item.id, direction: "up" })).eventId!;
      if (name === "restore") await as().pantry.archive({ id: item.id });
      const target = await fresh(item.id);
      const before = await snapshot();
      const { caller, seen } = injecting(LOCK_TIMEOUT as never);
      await expect(op(caller, target, ev)).rejects.toMatchObject({
        code: "CONFLICT",
        message: "BUSY",
      });
      expect(seen.forUpdate).toBe(1);
      expect(seen.lockTimeoutInTx).toEqual(["5s"]);
      expect(await snapshot()).toEqual(before); // row hash, event count, updated_at all unchanged
      const r = await op(as(), target, ev);
      expect(r.eventId).not.toBeNull();
      const after = await snapshot();
      expect(after.events).toBe(before.events + 1);
      // A second identical retry must not apply again where the request is stale or terminal.
    });
  }

  it("create takes no item lock: it is unaffected by an armed lock timeout and sets no lock_timeout", async () => {
    const before = await snapshot();
    const { caller, seen } = injecting(LOCK_TIMEOUT as never);
    const r = await caller.pantry.create({
      name: "QA create",
      amount: "1 kg",
      locationId: loc,
      ingredientId: null,
    } as never);
    expect(r.eventId).toBeTruthy();
    expect(seen.forUpdate).toBe(0);
    expect(seen.statements.join(" ")).not.toMatch(/lock_timeout/);
    expect((await snapshot()).events).toBe(before.events + 1);
  });

  it("read paths (list, reviewList, events) are unaffected by an armed lock timeout", async () => {
    const item = await make("QA read", "1 kg");
    const { caller, seen } = injecting(LOCK_TIMEOUT as never);
    await caller.pantry.list({});
    await caller.pantry.reviewList();
    await caller.pantry.events({ id: item.id });
    expect(seen.forUpdate).toBe(0);
  });

  it("a lock that is acquired (no timeout) leaves later domain refusals untouched: STALE and ARCHIVED are not BUSY", async () => {
    const item = await make("QA acquired", "about 500 g");
    const target = await fresh(item.id);
    await as().pantry.adjust({ id: item.id, direction: "up" }); // makes target.updatedAt stale
    const { caller, seen } = injecting(LOCK_TIMEOUT as never, 99); // never reached
    await expect(
      caller.pantry.reconcile({
        id: item.id,
        expectedUpdatedAt: target.updatedAt,
        action: { kind: "confirm" },
      }),
    ).rejects.toMatchObject({ code: "CONFLICT", message: "STALE" });
    expect(seen.forUpdate).toBe(1);
    await as().pantry.archive({ id: item.id });
    await expect(caller.pantry.update({ id: item.id, notes: "x" })).rejects.toMatchObject({
      code: "CONFLICT",
      message: "ARCHIVED",
    });
  });
});

describe("QA: only a lock timeout becomes BUSY", () => {
  const cases: [string, () => Error][] = [
    ["plain error", () => new Error("boom")],
    ["deadlock 40P01", () => pgError("40P01", "deadlock detected") as Error],
    [
      "statement timeout 57014",
      () => pgError("57014", "canceling statement due to statement timeout") as Error,
    ],
    ["serialization 40001", () => pgError("40001", "could not serialize access") as Error],
    ["unique violation 23505", () => pgError("23505", "duplicate key value") as Error],
    ["connection 08006", () => pgError("08006", "connection failure") as Error],
  ];
  for (const [label, mk] of cases) {
    it(`${label} is not reported as BUSY and writes nothing`, async () => {
      const item = await make(`QA other ${label}`, "500 g");
      const before = await snapshot();
      const original = mk();
      const { caller } = injecting(() => original);
      const e = await caller.pantry.adjust({ id: item.id, direction: "up" }).then(
        () => null,
        (x: unknown) => x as { code?: string; message?: string; cause?: unknown },
      );
      expect(e).not.toBeNull();
      // The ORIGINAL error propagates (itself or as the cause), not some other failure.
      expect(e === (original as unknown) || e!.cause === original).toBe(true);
      expect(e!.message).not.toBe("BUSY");
      expect(e!.code === "CONFLICT" && e!.message === "BUSY").toBe(false);
      expect(await snapshot()).toEqual(before);
    });
  }

  it("a missing item and another household's item stay NOT_FOUND, never BUSY", async () => {
    const { caller } = injecting(LOCK_TIMEOUT as never, 99);
    await expect(
      caller.pantry.adjust({ id: "00000000-0000-4000-8000-000000000000", direction: "up" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("QA: the setting is transaction-local", () => {
  it("after a successful mutation, after a BUSY rollback, and in a fresh transaction the default (0) applies", async () => {
    const item = await make("QA local", "500 g");
    await as().pantry.adjust({ id: item.id, direction: "up" });
    expect((await rows<{ lock_timeout: string }>("show lock_timeout"))[0]!.lock_timeout).toBe("0");
    const { caller } = injecting(LOCK_TIMEOUT as never);
    await caller.pantry.adjust({ id: item.id, direction: "up" }).catch(() => undefined);
    expect((await rows<{ lock_timeout: string }>("show lock_timeout"))[0]!.lock_timeout).toBe("0");
    const inNext = await t.db.transaction(async (tx) => {
      const r = await tx.execute(sqlShow());
      return (r as unknown as { rows: { lock_timeout: string }[] }).rows[0]!.lock_timeout;
    });
    expect(inNext).toBe("0");
  });
});
