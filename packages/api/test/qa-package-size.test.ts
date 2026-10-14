// Independent QA probes for Task 009 (package size, fullness estimates, reconciliation) through the
// real API on PGlite. Owner: Independent QA. Written from the acceptance criteria and the design
// amendments (A1 to A15), not from the implementer's tests. Deterministic: fixed seeds, a faked Date
// only where ordering is the point, no sleeps.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { replayInventoryEvents, type InventoryChange } from "@smartpantry/domain";
import { createCaller, type SessionState } from "../src";

let t: TestDb;
let a: string;
let b: string;
let orphan: string;
let locA: string;
let locB: string;
const as = (u: string) => createCaller({ db: t.db, session: { status: "active", authUserId: u } });
const withSession = (session: SessionState) => createCaller({ db: t.db, session });
const rows = async <T>(q: string) => (await t.pg.query<T>(q)).rows;
const key = () => crypto.randomUUID();
afterEach(() => vi.useRealTimers());

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "qa9-a");
  b = await createAuthUser(t.pg, "qa9-b");
  orphan = await createAuthUser(t.pg, "qa9-orphan");
  await as(a).account.bootstrap();
  await as(b).account.bootstrap();
  locA = (await as(a).storage.list())[0]!.id;
  locB = (await as(b).storage.list())[0]!.id;
});
afterAll(() => t.pg.close());

type Make = {
  amount?: string;
  fullness?: string;
  packageSize?: string;
  who?: string;
  loc?: string;
  ingredientId?: string;
};
const make = async (name: string, o: Make = {}) =>
  (
    await as(o.who ?? a).pantry.create({
      name: `${name} ${key().slice(0, 4)}`,
      amount: o.amount ?? "",
      locationId: o.loc ?? locA,
      ingredientId: o.ingredientId ?? null,
      ...(o.fullness ? { fullness: o.fullness } : {}),
      ...(o.packageSize !== undefined ? { packageSize: o.packageSize } : {}),
    })
  ).item;
const get = async (who: string, id: string) =>
  (await as(who).pantry.list({ includeArchived: true })).find((i) => i.id === id)!;
/** A hash of every pantry row and the event table, so "nothing was written" is exact. */
const snap = async () =>
  (
    await rows<{ h: string; n: number; e: string }>(
      `select (select coalesce(md5(string_agg(p.*::text, '|' order by id)), '') from pantry_items p) h,
              (select count(*)::int from inventory_events) n,
              (select coalesce(md5(string_agg(e.*::text, '|' order by id)), '') from inventory_events e) e`,
    )
  )[0]!;
const trail = (item: string) =>
  rows<{
    id: string;
    event_type: string;
    payload: { before?: object; after?: object };
    occurred_at: string;
  }>(
    `select id, event_type, payload, occurred_at::text from inventory_events where pantry_item_id = '${item}' order by occurred_at, created_at, id`,
  );
async function folded(item: string) {
  const ev = await trail(item);
  const r = replayInventoryEvents(
    ev.map((e) => ({
      type: e.event_type,
      before: e.payload.before ?? {},
      after: e.payload.after ?? {},
    })) as InventoryChange[],
  );
  expect(r.ok, "the event trail must replay").toBe(true);
  return r.ok ? r.value : null;
}
async function foldEqualsStored(who: string, id: string, label = "") {
  const state = (await folded(id))!;
  const cur = await get(who, id);
  expect(state.quantity, `quantity ${label}`).toEqual(cur.quantity);
  expect(state.packageSize ?? null, `package size ${label}`).toEqual(cur.packageSize);
  expect(state.archived, `archived ${label}`).toBe(cur.archived);
  expect(state.notes, `notes ${label}`).toBe(cur.notes);
}
const rec = (who: string, item: { id: string; updatedAt: string }, action: object) =>
  as(who).pantry.reconcile({
    id: item.id,
    expectedUpdatedAt: item.updatedAt,
    action: action as never,
  });

// ---------------------------------------------------------------------------------------------
describe("QA authorization: cross-household, anonymous, signed-out, expired, no household (AC15)", () => {
  it("every new or changed call refuses signed-out and expired sessions before looking at the input", async () => {
    const item = await make("Authz item", { amount: "about 1 kg" });
    const before = await snap();
    const calls: Record<string, (c: ReturnType<typeof withSession>) => Promise<unknown>> = {
      reconcile: (c) => rec2(c, item.id),
      reviewList: (c) => c.pantry.reviewList(),
      "update+size": (c) => c.pantry.update({ id: item.id, packageSize: "1 kg" }),
      "update+ack": (c) =>
        c.pantry.update({ id: item.id, fullness: "half", acknowledgeReplaceExact: true }),
      "create+size": (c) => c.pantry.create({ name: "x", locationId: locA, packageSize: "1 kg" }),
    };
    function rec2(c: ReturnType<typeof withSession>, id: string) {
      return c.pantry.reconcile({
        id,
        expectedUpdatedAt: item.updatedAt,
        action: { kind: "empty" },
      });
    }
    for (const [name, call] of Object.entries(calls)) {
      await expect(call(withSession({ status: "signed-out" })), name).rejects.toMatchObject({
        code: "UNAUTHORIZED",
        message: "SIGNED_OUT",
      });
      await expect(call(withSession({ status: "expired" })), name).rejects.toMatchObject({
        code: "UNAUTHORIZED",
        message: "SESSION_EXPIRED",
      });
      await expect(call(as(orphan)), name).rejects.toMatchObject({
        code: "FORBIDDEN",
        message: "NO_HOUSEHOLD",
      });
    }
    expect(await snap()).toEqual(before);
  });

  it("a second household gets NOT_FOUND identical to an unknown id, and nothing of the first changes", async () => {
    const mine = await make("Mine", { amount: "about 1 kg", packageSize: "1 kg" });
    const before = await snap();
    const unknown = crypto.randomUUID();
    const shape = (e: unknown) => {
      const x = e as { code: string; message: string };
      return { code: x.code, message: x.message };
    };
    const attempts: Array<[string, (id: string) => Promise<unknown>]> = [
      [
        "reconcile confirm",
        (id) =>
          as(b).pantry.reconcile({
            id,
            expectedUpdatedAt: mine.updatedAt,
            action: { kind: "confirm" },
          }),
      ],
      [
        "reconcile adjust",
        (id) =>
          as(b).pantry.reconcile({
            id,
            expectedUpdatedAt: mine.updatedAt,
            action: { kind: "adjust", amount: "1 g" },
          }),
      ],
      [
        "reconcile empty",
        (id) =>
          as(b).pantry.reconcile({
            id,
            expectedUpdatedAt: mine.updatedAt,
            action: { kind: "empty" },
          }),
      ],
      ["update size", (id) => as(b).pantry.update({ id, packageSize: "9 kg" })],
      ["update clear size", (id) => as(b).pantry.update({ id, packageSize: "" })],
      [
        "update ack",
        (id) => as(b).pantry.update({ id, fullness: "low", acknowledgeReplaceExact: true }),
      ],
    ];
    for (const [name, call] of attempts) {
      const foreign = await call(mine.id).catch(shape);
      const missing = await call(unknown).catch(shape);
      expect(foreign, name).toEqual({ code: "NOT_FOUND", message: expect.any(String) });
      expect(foreign, name).toEqual(missing);
    }
    // create into another household's storage location, with a size
    await expect(
      as(b).pantry.create({ name: "Stolen", locationId: locA, packageSize: "1 kg" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await snap()).toEqual(before);
    // reviewList of B never contains A's items; A's never B's.
    const theirs = await make("Theirs", { who: b, loc: locB, amount: "about 1 kg" });
    expect((await as(b).pantry.reviewList()).map((i) => i.id)).not.toContain(mine.id);
    expect((await as(a).pantry.reviewList()).map((i) => i.id)).not.toContain(theirs.id);
    // a stale-token probe cannot distinguish "exists in another household" from "unknown":
    const wrongToken = await as(b)
      .pantry.reconcile({
        id: mine.id,
        expectedUpdatedAt: "2001-01-01T00:00:00.000Z",
        action: { kind: "empty" },
      })
      .catch(shape);
    expect(wrongToken).toMatchObject({ code: "NOT_FOUND" });
  });

  it("the anonymous database role cannot reach the new columns through the API connection's role switch", async () => {
    const item = await make("Anon", { packageSize: "1 kg" });
    await expect(
      t.db.transaction(async (x) => {
        await x.execute(
          (await import("drizzle-orm")).sql.raw(`select set_config('role', 'anon', true)`),
        );
        await x.execute(
          (await import("drizzle-orm")).sql.raw(
            `update pantry_items set package_size_value = '1' where id = '${item.id}'`,
          ),
        );
      }),
    ).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------------------------
describe("QA D7: every dimension pairing, on every path that can create one (AC5)", () => {
  const amounts: Record<string, string> = { mass: "300 g", volume: "300 ml", count: "3 each" };
  const sizes: Record<string, string> = { mass: "1 kg", volume: "1 l", count: "12 each" };

  for (const [ad, amt] of Object.entries(amounts)) {
    for (const [sd, size] of Object.entries(sizes)) {
      const ok = ad === sd;
      it(`amount ${ad} with size ${sd}: ${ok ? "accepted" : "refused"} on create, size update, and amount update`, async () => {
        // size update on an item that has the amount
        const item = await make(`D7 ${ad}/${sd}`, { amount: amt });
        const before = await snap();
        const r = as(a).pantry.update({ id: item.id, packageSize: size });
        if (ok) await expect(r).resolves.toBeTruthy();
        else {
          await expect(r).rejects.toMatchObject({ message: "PACKAGE_SIZE_UNIT_MISMATCH" });
          expect(await snap()).toEqual(before);
        }
        // create with both
        const c = as(a).pantry.create({
          name: `D7 create ${ad}/${sd} ${key().slice(0, 4)}`,
          locationId: locA,
          amount: amt,
          packageSize: size,
        });
        if (ok) await expect(c).resolves.toBeTruthy();
        else await expect(c).rejects.toMatchObject({ message: "PACKAGE_SIZE_UNIT_MISMATCH" });
        // amount update against a stored size
        const sized = await make(`D7 sized ${ad}/${sd}`, { packageSize: size });
        const u = as(a).pantry.update({ id: sized.id, amount: amt });
        if (ok) await expect(u).resolves.toBeTruthy();
        else await expect(u).rejects.toMatchObject({ message: "PACKAGE_SIZE_UNIT_MISMATCH" });
        // reconcile adjust against a stored size
        const target = await make(`D7 rec ${ad}/${sd}`, { packageSize: size });
        const rr = rec(a, target, { kind: "adjust", amount: amt });
        if (ok) await expect(rr).resolves.toBeTruthy();
        else await expect(rr).rejects.toMatchObject({ message: "PACKAGE_SIZE_UNIT_MISMATCH" });
      });
    }
  }

  it("an item with no unit accepts any size, and a unit later set must agree with it", async () => {
    const six = await make("Unitless", { amount: "6" });
    for (const size of ["1 kg", "1 l", "12 each"]) {
      expect(
        (await as(a).pantry.update({ id: six.id, packageSize: size })).item.packageSize,
      ).toBeTruthy();
    }
    await expect(as(a).pantry.update({ id: six.id, amount: "2 cups" })).rejects.toMatchObject({
      message: "PACKAGE_SIZE_UNIT_MISMATCH",
    });
  });

  it("a fullness-derived amount follows a size in another dimension (recomputed, never converted)", async () => {
    const item = await make("Derived", { fullness: "half", packageSize: "1 kg" });
    expect(item.quantity.value).toBe("500");
    const moved = (await as(a).pantry.update({ id: item.id, packageSize: "1 l" })).item;
    expect(moved.quantity).toMatchObject({ value: "500", unit: "ml", confidence: "estimated" });
    await foldEqualsStored(a, item.id);
  });

  it("no mass-to-volume path exists: a matching decision never mixes a g size with ml stock", async () => {
    const item = await make("Never convert", { amount: "300 ml" });
    await expect(as(a).pantry.update({ id: item.id, packageSize: "300 g" })).rejects.toMatchObject({
      message: "PACKAGE_SIZE_UNIT_MISMATCH",
    });
    expect((await get(a, item.id)).quantity).toMatchObject({ value: "300", unit: "ml" });
  });
});

// ---------------------------------------------------------------------------------------------
describe("QA A15: acknowledgement is required on every path that lets a band replace a number", () => {
  const sizeOf = "1 kg";
  type Start = { name: string; amount: string; needsAck: boolean };
  const starts: Start[] = [
    { name: "exact", amount: "700 g", needsAck: true },
    { name: "typed approximate", amount: "about 700 g", needsAck: true },
    { name: "fullness-derived", amount: "", needsAck: false }, // built below from a band
    { name: "no amount", amount: "", needsAck: false },
  ];
  type Path = [string, (id: string, updatedAt: string, ack: boolean) => Promise<unknown>];
  const paths: Path[] = [
    [
      "update fullness",
      (id, _u, ack) =>
        as(a).pantry.update({
          id,
          fullness: "low",
          ...(ack ? { acknowledgeReplaceExact: true } : {}),
        }),
    ],
    [
      "reconcile adjust fullness",
      (id, u, ack) =>
        as(a).pantry.reconcile({
          id,
          expectedUpdatedAt: u,
          action: {
            kind: "adjust",
            fullness: "low",
            ...(ack ? { acknowledgeReplaceExact: true } : {}),
          },
        }),
    ],
    [
      "reconcile adjust typed band text",
      (id, u, ack) =>
        as(a).pantry.reconcile({
          id,
          expectedUpdatedAt: u,
          action: {
            kind: "adjust",
            amount: "running low",
            ...(ack ? { acknowledgeReplaceExact: true } : {}),
          },
        }),
    ],
  ];
  for (const s of starts) {
    for (const [pname, call] of paths) {
      it(`${pname} over ${s.name}: ${s.needsAck ? "refused without, applied with the acknowledgement" : "needs no acknowledgement"}`, async () => {
        const item =
          s.name === "fullness-derived"
            ? await make("A15", { fullness: "half", packageSize: sizeOf })
            : await make("A15", { amount: s.amount, packageSize: sizeOf });
        const before = await snap();
        if (s.needsAck) {
          await expect(call(item.id, item.updatedAt, false)).rejects.toMatchObject({
            message: "REPLACE_EXACT_ACK_REQUIRED",
          });
          expect(await snap()).toEqual(before);
          await call(item.id, item.updatedAt, true);
          expect((await get(a, item.id)).quantity).toMatchObject({
            value: "200",
            confidence: "estimated",
            fullness: "low",
          });
        } else {
          await call(item.id, item.updatedAt, false);
          expect((await get(a, item.id)).quantity).toMatchObject({ value: "200", fullness: "low" });
        }
        await foldEqualsStored(a, item.id, `${pname}/${s.name}`);
      });
    }
  }

  it("an acknowledgement that is not needed, or sent with an amount, changes nothing it should not", async () => {
    const item = await make("Ack extra", { amount: "700 g", packageSize: sizeOf });
    const r = await as(a).pantry.update({
      id: item.id,
      amount: "650 g",
      acknowledgeReplaceExact: true,
    });
    expect(r.item.quantity).toMatchObject({ value: "650", confidence: "confirmed" });
    const none = await make("Ack none", { amount: "700 g" });
    const same = await as(a).pantry.update({
      id: none.id,
      fullness: "half",
      acknowledgeReplaceExact: true,
    });
    expect(same.eventId).toBeNull();
    expect(same.item.quantity.value).toBe("700");
  });

  it("QA-5 (fixed): a known-empty 0 g amount needs the acknowledgement like any numeric amount", async () => {
    const item = await make("Empty then band", { amount: "500 g", packageSize: sizeOf });
    const e = await rec(a, item, { kind: "empty" });
    expect(e.item.quantity.value).toBe("0");
    await expect(as(a).pantry.update({ id: item.id, fullness: "half" })).rejects.toMatchObject({
      message: "REPLACE_EXACT_ACK_REQUIRED",
    });
    const r = await as(a).pantry.update({
      id: item.id,
      fullness: "half",
      acknowledgeReplaceExact: true,
    });
    expect(r.item.quantity).toMatchObject({ value: "500", confidence: "estimated" });
  });
});

// ---------------------------------------------------------------------------------------------
describe("QA 'empty' semantics: one meaning on every path (AC2, AC10, design A4)", () => {
  const known = (q: { confidence: string; fullness: string; issues: unknown[] }) =>
    q.confidence === "confirmed" && q.fullness === "empty";

  async function emptyPaths() {
    const results: Record<
      string,
      { quantity: Awaited<ReturnType<typeof make>>["quantity"]; archived: boolean }
    > = {};
    const sized = { packageSize: "1 kg" };
    results["create band, size"] = await make("E1", { fullness: "empty", ...sized });
    results["create band, no size"] = await make("E2", { fullness: "empty" });
    results["create text, no size"] = await make("E3", { amount: "empty" });
    results["create text, size"] = await make("E3b", { amount: "empty", ...sized });
    const u1 = await make("E4", { fullness: "half", ...sized });
    results["update band over estimate"] = (
      await as(a).pantry.update({ id: u1.id, fullness: "empty" })
    ).item;
    const u2 = await make("E5", { amount: "" });
    results["update band number-less"] = (
      await as(a).pantry.update({ id: u2.id, fullness: "empty" })
    ).item;
    const r1 = await make("E6", { amount: "about 500 g" });
    results["reconcile empty with unit"] = (await rec(a, r1, { kind: "empty" })).item;
    const r2 = await make("E7", { amount: "" });
    results["reconcile empty no unit"] = (await rec(a, r2, { kind: "empty" })).item;
    const r3 = await make("E8", { fullness: "half", ...sized });
    results["reconcile adjust band empty"] = (
      await rec(a, r3, { kind: "adjust", fullness: "empty" })
    ).item;
    const r4 = await make("E9", { fullness: "half", ...sized });
    results["reconcile adjust text empty"] = (
      await rec(a, r4, { kind: "adjust", amount: "empty" })
    ).item;
    const r5 = await make("E10", { amount: "" });
    results["reconcile adjust band empty, no size"] = (
      await rec(a, r5, { kind: "adjust", fullness: "empty" })
    ).item;
    return results;
  }
  const offenders = (results: Awaited<ReturnType<typeof emptyPaths>>, only?: RegExp) => {
    const bad: string[] = [];
    for (const [path, item] of Object.entries(results)) {
      if (only && !only.test(path)) continue;
      const q = item.quantity;
      if (!known(q) || item.archived) bad.push(`${path}: ${JSON.stringify(q)}`);
      if (q.value !== null && q.value !== "0") bad.push(`${path}: value ${q.value}`);
    }
    return bad;
  };

  it("every update and reconcile path, and every create path with a size, gives a confirmed zero that stays active", async () => {
    const results = await emptyPaths();
    const bad = offenders(results, /^(update|reconcile)|, size$/);
    expect(bad, bad.join("\n")).toEqual([]);
  });

  // QA-1 (Medium): creating an item with the empty band or the text "empty" and NO package size
  // stores confidence "estimated" with issues, not the confirmed known-empty that update and
  // reconcile give. Matching then counts it as an unknown amount. it.fails flips to a failure when
  // the defect is fixed, so the fix must remove this marker.
  it("QA-1: create with the empty band or text 'empty' and no size is also a confirmed zero", async () => {
    const results = await emptyPaths();
    const bad = offenders(results, /^create .*no size$/);
    expect(bad, bad.join("\n")).toEqual([]);
  });

  it("a known-empty item counts as zero in suggestions and shortfall, never as 'might have some'", async () => {
    const flour = await make("Known empty flour", {
      amount: "",
      ingredientId: "all-purpose-flour",
    });
    await rec(a, flour, { kind: "empty" });
    const made = await as(a).recipes.create({
      title: `Empty ${key().slice(0, 6)}`,
      baseServings: 4,
      ingredients: [{ amount: "200 g", name: "flour", ingredientId: "all-purpose-flour" }],
      steps: ["Mix."],
    });
    const explained = JSON.stringify(await as(a).suggestions.explain({ id: made.id }));
    expect(explained).not.toMatch(/unknown amount|might have|Probably enough/i);
  });
});

describe("QA-1 consequence in matching", () => {
  const explainFor = async (ingredientId: string, name: string) => {
    const made = await as(a).recipes.create({
      title: `${name} ${key().slice(0, 6)}`,
      baseServings: 4,
      ingredients: [{ amount: "200 g", name, ingredientId }],
      steps: ["Mix."],
    });
    return (await as(a).suggestions.explain({ id: made.id })).lines[0]!;
  };

  it("an item the user marked empty with Mark empty is MISSING in matching", async () => {
    const item = await make("Flour rec", { ingredientId: "baking-powder" });
    await rec(a, item, { kind: "empty" });
    expect(await explainFor("baking-powder", "baking powder")).toMatchObject({ status: "missing" });
  });

  it("QA-1: an item created with the empty band is also MISSING, not 'your pantry has this'", async () => {
    await make("Flour created empty", { fullness: "empty", ingredientId: "cornstarch" });
    expect(await explainFor("cornstarch", "cornstarch")).toMatchObject({ status: "missing" });
  });
});

// ---------------------------------------------------------------------------------------------
describe("QA stale tokens and double press (AC14)", () => {
  it("two simultaneous presses with one token: exactly one writes, the other is STALE, one event", async () => {
    const item = await make("Double", { amount: "about 500 g" });
    const before = (await trail(item.id)).length;
    const results = await Promise.allSettled([
      rec(a, item, { kind: "confirm" }),
      rec(a, item, { kind: "confirm" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const lost = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(lost.reason).toMatchObject({ code: "CONFLICT", message: "STALE" });
    expect((await trail(item.id)).length).toBe(before + 1);
    await foldEqualsStored(a, item.id);
  });

  it("any other change since the screen, even a note or a size change, makes the token stale", async () => {
    for (const change of [
      (id: string) => as(a).pantry.update({ id, notes: "note" }),
      (id: string) => as(a).pantry.update({ id, packageSize: "2 kg" }),
      (id: string) => as(a).pantry.adjust({ id, direction: "up" }),
    ]) {
      const item = await make("Stale any", { amount: "about 500 g" });
      await change(item.id);
      const before = await snap();
      await expect(rec(a, item, { kind: "adjust", amount: "1 g" })).rejects.toMatchObject({
        message: "STALE",
      });
      expect(await snap()).toEqual(before);
    }
  });

  it("a token for another item, in the future, in the past, or in a different format is stale or invalid; same instant in another format is accepted", async () => {
    const item = await make("Token", { amount: "about 500 g" });
    const other = await make("Token other", { amount: "about 500 g" });
    const before = await snap();
    for (const token of [
      other.updatedAt,
      "2999-01-01T00:00:00.000Z",
      "1970-01-01T00:00:00.000Z",
      new Date(new Date(item.updatedAt).getTime() + 1).toISOString(),
      new Date(new Date(item.updatedAt).getTime() - 1).toISOString(),
    ]) {
      await expect(
        as(a).pantry.reconcile({
          id: item.id,
          expectedUpdatedAt: token,
          action: { kind: "confirm" },
        }),
      ).rejects.toMatchObject({ message: "STALE" });
    }
    for (const bad of [
      "",
      "yesterday",
      "2024-13-45T00:00:00Z",
      "1696000000000",
      item.updatedAt.replace("Z", "+00:00"),
    ]) {
      await expect(
        as(a).pantry.reconcile({
          id: item.id,
          expectedUpdatedAt: bad,
          action: { kind: "confirm" },
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }
    expect(await snap()).toEqual(before);
    // Same instant written without milliseconds is a different instant unless ms are zero: skip; with
    // extra sub-millisecond digits the comparison is on whole milliseconds (documented R4 limit).
    const sub = item.updatedAt.replace("Z", "999Z");
    await expect(
      as(a).pantry.reconcile({ id: item.id, expectedUpdatedAt: sub, action: { kind: "confirm" } }),
    ).resolves.toBeTruthy();
  });

  it("the token returned by a write is the next valid token; the previous one is dead", async () => {
    const item = await make("Chain", { amount: "about 500 g" });
    const r1 = await rec(a, item, { kind: "confirm" });
    const r2 = await rec(a, r1.item, { kind: "adjust", amount: "250 g" });
    await expect(rec(a, r1.item, { kind: "empty" })).rejects.toMatchObject({ message: "STALE" });
    await expect(rec(a, item, { kind: "empty" })).rejects.toMatchObject({ message: "STALE" });
    const r3 = await rec(a, r2.item, { kind: "empty" });
    expect(r3.item.quantity.value).toBe("0");
    await foldEqualsStored(a, item.id);
  });

  it("a no-op press returns the item and the same token, and writes nothing", async () => {
    const item = await make("Noop", { amount: "500 g" });
    const before = await snap();
    const r = await rec(a, item, { kind: "confirm" });
    expect(r.eventId).toBeNull();
    expect(r.item.updatedAt).toBe(item.updatedAt);
    expect(await snap()).toEqual(before);
  });
});

// ---------------------------------------------------------------------------------------------
describe("QA nothing is written by viewing, skipping, or refused writes (AC8, AC12)", () => {
  it("reviewList, list, events, a skipped row, and every refusal leave rows and events byte-identical", async () => {
    const approx = await make("NW approx", { amount: "about 1 kg" });
    const band = await make("NW band", { fullness: "half" });
    const sized = await make("NW sized", { fullness: "half", packageSize: "1 kg" });
    const gone = await make("NW gone", { amount: "1 kg" });
    await as(a).pantry.archive({ id: gone.id });
    const before = await snap();
    await as(a).pantry.reviewList();
    await as(a).pantry.reviewList();
    await as(a).pantry.list({ includeArchived: true });
    await as(a).pantry.events({ id: approx.id });
    // refusals
    const refusals: Array<Promise<unknown>> = [
      rec(a, band, { kind: "confirm" }),
      rec(a, approx, { kind: "adjust", amount: "lots" }),
      rec(a, approx, { kind: "adjust", amount: "1 l" }), // fine without a size: but wrong token below
      rec(a, { id: approx.id, updatedAt: sized.updatedAt }, { kind: "empty" }),
      rec(a, gone, { kind: "empty" }),
      as(a).pantry.update({ id: sized.id, packageSize: "about 3 kg" }),
      as(a).pantry.update({ id: approx.id, packageSize: "1 kg", fullness: "bogus" as never }),
    ];
    const settled = await Promise.allSettled(refusals);
    // "adjust 1 l" on an item with no size is a legitimate write; everything else must be refused.
    const wrote = settled.filter((s) => s.status === "fulfilled").length;
    expect(wrote).toBeLessThanOrEqual(1);
    if (wrote === 0) expect(await snap()).toEqual(before);
    else expect((await snap()).n).toBe(before.n + 1);
  });

  it("a pure read sequence leaves the pantry hash unchanged even with 100 items present", async () => {
    for (let i = 0; i < 30; i++) await make(`Bulk ${i}`, { amount: i % 2 ? "about 1 kg" : "" });
    const before = await snap();
    for (let i = 0; i < 3; i++) await as(a).pantry.reviewList();
    expect(await snap()).toEqual(before);
  });

  it("review ordering: uncertain first; lastChangedAt is the latest event of ANY type including a cook (A14)", async () => {
    const rice = await make("LC rice", { amount: "3 kg", ingredientId: "white-rice" });
    const unsure = await make("LC unsure", { amount: "about 1 kg" });
    const made = await as(a).recipes.create({
      title: `LC ${key().slice(0, 6)}`,
      baseServings: 4,
      ingredients: [{ amount: "500 g", name: "rice", ingredientId: "white-rice" }],
      steps: ["Cook."],
    });
    const v = (await as(a).cooking.preview({ recipeId: made.id })).recipeVersionId;
    await as(a).cooking.confirm({
      idempotencyKey: key(),
      recipeVersionId: v,
      servings: 4,
      allocations: [{ position: 1, pantryItemId: rice.id, value: "500", unit: "g" }],
    });
    const list = await as(a).pantry.reviewList();
    const latest = (
      await rows<{ ms: string; t: string }>(
        `select (extract(epoch from occurred_at)*1000)::bigint::text ms, event_type t from inventory_events where pantry_item_id = '${rice.id}' order by occurred_at desc, created_at desc limit 1`,
      )
    )[0]!;
    expect(latest.t).toBe("consume");
    const row = list.find((i) => i.id === rice.id)!;
    expect(new Date(row.lastChangedAt).getTime()).toBe(Number(latest.ms));
    const idx = (id: string) => list.findIndex((i) => i.id === id);
    expect(idx(unsure.id)).toBeLessThan(idx(rice.id));
  });
});

// ---------------------------------------------------------------------------------------------
describe("QA fold equals stored across add, size, band, reconcile, and undo (AC11, AC17)", () => {
  it("a long scripted sequence: after each step, undo returns the exact earlier state and undoing the undo returns the later one", async () => {
    const item = await make("Fold", { fullness: "unopened" });
    const state = async () => {
      const c = await get(a, item.id);
      return JSON.stringify({ q: c.quantity, p: c.packageSize, n: c.notes, x: c.archived });
    };
    const step = async (label: string, p: () => Promise<{ eventId: string | null }>) => {
      const pre = await state();
      const r = await p();
      await foldEqualsStored(a, item.id, label);
      const post = await state();
      if (!r.eventId) {
        expect(post, `${label} no-op`).toBe(pre);
        return;
      }
      const undone = await as(a).pantry.undo({ eventId: r.eventId });
      await foldEqualsStored(a, item.id, `undo ${label}`);
      expect(await state(), `undo ${label} restores the earlier state`).toBe(pre);
      await as(a).pantry.undo({ eventId: undone.eventId! });
      await foldEqualsStored(a, item.id, `redo ${label}`);
      expect(await state(), `undoing the undo of ${label} restores the later state`).toBe(post);
    };
    const cur = () => get(a, item.id);
    await step("size", () => as(a).pantry.update({ id: item.id, packageSize: "750 g" }));
    await step("band", () => as(a).pantry.update({ id: item.id, fullness: "mostly_full" }));
    await step("size again", () => as(a).pantry.update({ id: item.id, packageSize: "1.5 kg" }));
    await step("confirm", async () => rec(a, await cur(), { kind: "confirm" }));
    await step("adjust band (ack)", async () =>
      rec(a, await cur(), { kind: "adjust", fullness: "low", acknowledgeReplaceExact: true }),
    );
    await step("adjust amount", async () =>
      rec(a, await cur(), { kind: "adjust", amount: "1.25 kg" }),
    );
    await step("empty", async () => rec(a, await cur(), { kind: "empty" }));
    await step("band again (ack)", () =>
      as(a).pantry.update({ id: item.id, fullness: "half", acknowledgeReplaceExact: true }),
    );
    await step("clear size", () => as(a).pantry.update({ id: item.id, packageSize: "" }));
    await step("archive", () => as(a).pantry.archive({ id: item.id }));
    await step("restore", () => as(a).pantry.restore({ id: item.id }));
  });

  it("seeded random walks of 40 operations keep fold equal to stored after every operation", async () => {
    let s = 20260721;
    const rnd = (n: number) => {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      return s % n;
    };
    for (let walk = 0; walk < 4; walk++) {
      const item = await make(
        `Walk ${walk}`,
        rnd(2) ? { amount: "about 400 g" } : { fullness: "half" },
      );
      const sizes = ["500 g", "1 kg", "2 lb", "0.25 kg", "1 l", "12 each"];
      const bands = ["unopened", "mostly_full", "half", "low", "empty"];
      const amounts = ["300 g", "about 2 cups", "1 kg", "12 each", "half a bag", "6"];
      const ids: string[] = [];
      for (let i = 0; i < 40; i++) {
        const cur = await get(a, item.id);
        const k = rnd(9);
        try {
          let r: { eventId: string | null } | null = null;
          if (k === 0)
            r = await as(a).pantry.update({ id: item.id, packageSize: sizes[rnd(sizes.length)]! });
          else if (k === 1) r = await as(a).pantry.update({ id: item.id, packageSize: "" });
          else if (k === 2)
            r = await as(a).pantry.update({
              id: item.id,
              fullness: bands[rnd(5)]!,
              acknowledgeReplaceExact: rnd(2) === 1,
            });
          else if (k === 3)
            r = await as(a).pantry.update({ id: item.id, amount: amounts[rnd(amounts.length)]! });
          else if (k === 4) r = await rec(a, cur, { kind: "confirm" });
          else if (k === 5) r = await rec(a, cur, { kind: "empty" });
          else if (k === 6)
            r = await rec(a, cur, {
              kind: "adjust",
              fullness: bands[rnd(5)]!,
              acknowledgeReplaceExact: true,
            });
          else if (k === 7)
            r = await rec(a, cur, { kind: "adjust", amount: amounts[rnd(amounts.length)]! });
          else {
            const ev = (await trail(item.id)).at(-1)!;
            r = await as(a)
              .pantry.undo({ eventId: ev.id })
              .catch(() => null);
          }
          if (r?.eventId) ids.push(r.eventId);
        } catch {
          // a refused operation must have written nothing; the fold check below proves it
        }
        await foldEqualsStored(a, item.id, `walk ${walk} step ${i} kind ${k}`);
      }
    }
  });

  it("legacy events written before 0008 (no packageSize key anywhere) still replay, edit, and undo", async () => {
    const item = await make("Legacy", { amount: "500 g" });
    // Rewrite this item's add event as an old client wrote it: no packageSize key in the payload.
    await t.pg.exec(
      `update inventory_events set payload = jsonb_set(payload, '{after}', (payload->'after') - 'packageSize') where pantry_item_id = '${item.id}'`,
    );
    const ev = (await trail(item.id))[0]!;
    expect(JSON.stringify(ev.payload)).not.toContain("packageSize");
    await foldEqualsStored(a, item.id, "legacy add");
    // An old-style adjust that never mentions a package size.
    const adj = await as(a).pantry.adjust({ id: item.id, direction: "up" });
    await t.pg.exec(
      `update inventory_events set payload = jsonb_build_object('before', (payload->'before') - 'packageSize', 'after', (payload->'after') - 'packageSize') where id = '${adj.eventId}'`,
    );
    await foldEqualsStored(a, item.id, "legacy adjust");
    // New-style writes on top of the old trail, and undo of both.
    const sized = await as(a).pantry.update({ id: item.id, packageSize: "1 kg" });
    await foldEqualsStored(a, item.id, "size over legacy");
    await as(a).pantry.undo({ eventId: sized.eventId! });
    expect((await get(a, item.id)).packageSize).toBeNull();
    await foldEqualsStored(a, item.id, "undo size over legacy");
  });
});

// ---------------------------------------------------------------------------------------------
describe("QA estimates through the real cooking.confirm (AC6, AC7)", () => {
  async function setup(band: string, name: string) {
    const ing = "all-purpose-flour";
    const item = await make(name, { fullness: band, packageSize: "1 kg", ingredientId: ing });
    const made = await as(a).recipes.create({
      title: `${name} ${key().slice(0, 6)}`,
      baseServings: 4,
      ingredients: [{ amount: "100 g", name: "flour", ingredientId: ing }],
      steps: ["Mix."],
    });
    const v = (await as(a).cooking.preview({ recipeId: made.id })).recipeVersionId;
    return { item, made, v };
  }
  const confirm = (v: string, id: string) =>
    as(a).cooking.confirm({
      idempotencyKey: key(),
      recipeVersionId: v,
      servings: 4,
      allocations: [{ position: 1, pantryItemId: id, value: "100", unit: "g" }],
    });

  for (const band of ["unopened", "mostly_full", "half", "low"]) {
    it(`band ${band}: cooking.confirm refuses it, preview marks it uncertain, nothing is written`, async () => {
      const { item, made, v } = await setup(band, `QA cook ${band}`);
      // Make this the only flour so the preview is about this item.
      const pv = await as(a).cooking.preview({ recipeId: made.id });
      expect(pv.lines[0]!.kind).not.toBe("deduct");
      const before = await snap();
      await expect(confirm(v, item.id)).rejects.toMatchObject({ message: "NOT_DEDUCTIBLE" });
      expect(await snap()).toEqual(before);
      expect(await rows<{ n: number }>("select count(*)::int n from cooking_records")).toBeTruthy();
    });
  }

  it("after the user confirms the estimate it becomes exact and deductible; the cook can be undone", async () => {
    const { item, v } = await setup("half", "QA cook confirm");
    const cur = await get(a, item.id);
    const c = await rec(a, cur, { kind: "confirm" });
    expect(c.item.quantity).toMatchObject({ value: "500", confidence: "confirmed" });
    const cooked = await confirm(v, item.id);
    expect((await get(a, item.id)).quantity.value).toBe("400");
    await as(a).cooking.undo({ id: cooked.record.id });
    expect((await get(a, item.id)).quantity.value).toBe("500");
    await foldEqualsStored(a, item.id);
  });

  it("an estimate that is edited by +/- is exact-looking but stays honest: not fullness-derived, band cleared", async () => {
    const { item } = await setup("half", "QA cook step");
    const r = await as(a).pantry.adjust({ id: item.id, direction: "up" });
    expect(r.item.quantity.fullness).toBe("unknown");
    await foldEqualsStored(a, item.id);
  });
});

// ---------------------------------------------------------------------------------------------
describe("QA boundary and parsing cases for package size", () => {
  const plain = /^\d+(\.\d+)?$/;
  const create = (size: string, extra: object = {}) =>
    as(a).pantry.create({
      name: `Parse ${key().slice(0, 6)}`,
      locationId: locA,
      packageSize: size,
      ...extra,
    });

  it.each([
    ["500 g", "500", "g", "g"],
    ["500g", "500", "g", "g"],
    ["500 G", "500", "g", "g"],
    ["  500 g  ", "500", "g", "g"],
    ["1 kg", "1000", "g", "kg"],
    ["500 grams", "500", "g", "g"],
    ["1 L", "1000", "ml", "l"],
    ["1 l", "1000", "ml", "l"],
    ["12 each", "12", "each", "each"],
    ["0.5 kg", "500", "g", "kg"],
    ["0.0000001 g", "0.0000001", "g", "g"],
    ["2 lb", "907.18474", "g", "lb"],
    ["1/2 kg", "500", "g", "kg"],
    ["½ kg", "500", "g", "kg"],
    ["1 dozen", "12", "each", "dozen"],
  ])("accepts %j as %s %s (shown as %s)", async (text, value, unit, display) => {
    const { item } = await create(text);
    expect(item.packageSize).toMatchObject({ value, unit, displayUnit: display });
    expect(item.packageSize!.value).toMatch(plain);
    expect((await get(a, item.id)).packageSize).toEqual(item.packageSize);
  });

  it.each([
    ["0 g"],
    ["0.0 g"],
    ["0.0000000 kg"],
    ["-1 g"],
    ["+500 g"],
    ["1e3 g"],
    ["1E3 g"],
    ["1,5 kg"],
    ["500"],
    ["g"],
    ["kg 500"],
    ["500 g g"],
    ["500 g flour"],
    ["about 500 g"],
    ["~500 g"],
    ["500-600 g"],
    ["500 to 600 g"],
    ["a big bag"],
    ["dozen"],
    ["NaN g"],
    ["Infinity g"],
    ["0x10 g"],
    ["500 g; drop table pantry_items"],
    ["500 \u0000 g"],
  ])("rejects %j with a specific PACKAGE_SIZE token and writes nothing", async (text) => {
    const before = await snap();
    const err = await create(text).then(
      () => null,
      (e: { code: string; message: string }) => e,
    );
    expect(err, `${JSON.stringify(text)} must be rejected`).not.toBeNull();
    expect(err!.code).toBe("BAD_REQUEST");
    expect(err!.message).toMatch(/^PACKAGE_SIZE_/);
    expect(await snap()).toEqual(before);
  });

  it("unicode digits, full-width and non-breaking spaces are either rejected with a token or stored as plain exact numbers, never garbage", async () => {
    for (const text of [
      "５００ g",
      "500 g",
      "500 g",
      "٥٠٠ g",
      "500 ㎏",
      "500 ｇ",
      "5００ g",
      "500​g",
    ]) {
      const r = await create(text).then(
        (x) => ({ ok: true as const, size: x.item.packageSize }),
        (e: { message: string }) => ({ ok: false as const, message: e.message }),
      );
      if (r.ok) {
        expect(r.size!.value, text).toMatch(plain);
        expect(["g", "ml", "each"]).toContain(r.size!.unit);
        expect(Number(r.size!.value)).toBeGreaterThan(0);
      } else expect(r.message, text).toMatch(/^PACKAGE_SIZE_/);
    }
  });

  it("whitespace-only: ignored on create, clears on update; empty string the same; over-long is refused", async () => {
    const made = (await create("   ")).item;
    expect(made.packageSize).toBeNull();
    expect((await create("")).item.packageSize).toBeNull();
    const sized = await make("Clear ws", { packageSize: "1 kg" });
    expect(
      (await as(a).pantry.update({ id: sized.id, packageSize: " \t\n " })).item.packageSize,
    ).toBeNull();
    await foldEqualsStored(a, sized.id);
    const before = await snap();
    await expect(create("1".repeat(61) + " g")).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(create("5 g" + " ".repeat(200))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(await snap()).toEqual(before);
  });

  it("QA-2: an enormous number is stored exactly or refused, never silently rounded (AC17 'no rounding in storage')", async () => {
    // 45 digits fits in 60 characters; the domain's 40-digit working precision must not silently alter it.
    const typed = "123456789012345678901234567890123456789012345 g";
    const r = await create(typed).then(
      (x) => ({ ok: true as const, v: x.item.packageSize!.value }),
      (e: { message: string }) => ({ ok: false as const, message: e.message }),
    );
    if (r.ok) expect(r.v).toBe("123456789012345678901234567890123456789012345");
    else expect(r.message).toMatch(/^PACKAGE_SIZE_/);
  });

  it("QA-2: a size with more than 40 significant digits survives the estimate arithmetic exactly or is refused", async () => {
    const digits = "0.1234567890123456789012345678901234567891 g"; // 40 significant digits
    const r = await create(digits, { fullness: "mostly_full" }).then(
      (x) => ({ ok: true as const, item: x.item }),
      (e: { message: string }) => ({ ok: false as const, message: e.message }),
    );
    if (r.ok) {
      // 0.75 x the size needs 41 digits; exact storage means either the exact product or a refusal.
      const q = r.item.quantity;
      expect(q.value).toBe("0.092592591759259259175925925917592592591825");
    } else expect(r.message).toMatch(/^PACKAGE_SIZE_/);
  });

  it("an oz size needs the explicit kind on create and on update; the kind is not remembered", async () => {
    await expect(create("5 oz")).rejects.toMatchObject({ message: "PACKAGE_SIZE_AMBIGUOUS_OUNCE" });
    const mass = await create("5 oz", { packageOunceKind: "mass" });
    expect(mass.item.packageSize).toMatchObject({ unit: "g" });
    const fluid = await create("5 oz", { packageOunceKind: "fluid" });
    expect(fluid.item.packageSize).toMatchObject({ unit: "ml" });
    const item = await make("Oz");
    await expect(as(a).pantry.update({ id: item.id, packageSize: "5 oz" })).rejects.toMatchObject({
      message: "PACKAGE_SIZE_AMBIGUOUS_OUNCE",
    });
    // a kind sent for a size that does not use oz is ignored, not an error
    expect((await create("5 g", { packageOunceKind: "fluid" })).item.packageSize).toMatchObject({
      unit: "g",
    });
  });

  it("original text is kept trimmed and never used to compute anything", async () => {
    const x = (await create("  2   kg ")).item;
    expect(x.packageSize).toMatchObject({ value: "2000", displayUnit: "kg" });
    expect(x.packageSize!.originalText.trim()).toBe(x.packageSize!.originalText);
  });

  it("quantity text boundaries on the amount: over-long and hostile strings never reach a size", async () => {
    const item = await make("Amount edge", { packageSize: "1 kg" });
    const before = await snap();
    await expect(
      as(a).pantry.update({ id: item.id, amount: "9".repeat(500) + " g" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(await snap()).toEqual(before);
  });
});

// ---------------------------------------------------------------------------------------------
// Deterministic fake-clock ordering for the new writes, in the style of event-ordering.test.ts.
describe("QA ordering: reconcile versus edit in both orders, and a queued double press", () => {
  const START = Date.UTC(2032, 5, 1, 12, 0, 0);
  let tick = 0;
  const at = (offset = 0) => vi.setSystemTime(new Date(START + (tick += 1000) + offset));
  function queued(startOffsetMs: number, waitMs: number, who = a) {
    vi.setSystemTime(new Date(Date.now() + startOffsetMs));
    const real = t.db as unknown as {
      transaction: (cb: (tx: object) => Promise<unknown>) => Promise<unknown>;
    };
    const db = new Proxy(real, {
      get(target, prop) {
        if (prop !== "transaction") return Reflect.get(target, prop);
        return (cb: (tx: object) => Promise<unknown>) =>
          target.transaction(async (tx) => {
            let waited = false;
            return cb(
              new Proxy(tx, {
                get(o, p) {
                  const v = Reflect.get(o, p) as unknown;
                  if (p !== "execute") return typeof v === "function" ? v.bind(o) : v;
                  return async (...args: unknown[]) => {
                    const r = await (v as (...x: unknown[]) => Promise<unknown>).apply(o, args);
                    if (!waited) {
                      waited = true;
                      vi.setSystemTime(new Date(Date.now() + waitMs));
                    }
                    return r;
                  };
                },
              }),
            );
          });
      },
    });
    return createCaller({ db: db as never, session: { status: "active", authUserId: who } });
  }
  const fresh = async (name: string, o: Make) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    at();
    return make(name, o);
  };
  const stamps = async (id: string) =>
    (
      await rows<{ ms: string }>(
        `select (extract(epoch from occurred_at) * 1000)::bigint::text ms from inventory_events where pantry_item_id = '${id}' order by occurred_at, created_at, id`,
      )
    ).map((r) => Number(r.ms));

  it("order 1: reconcile commits, then an edit that began earlier and queued behind it applies on top", async () => {
    const item = await fresh("Order1", { amount: "about 500 g", packageSize: "1 kg" });
    at();
    const r = await rec(a, item, { kind: "adjust", amount: "400 g" });
    await queued(-500, 1500).pantry.update({ id: item.id, notes: "after" });
    const cur = await get(a, item.id);
    expect(cur.quantity.value).toBe("400");
    expect(cur.notes).toBe("after");
    const s = await stamps(item.id);
    expect(s).toEqual([...s].sort((x, y) => x - y));
    expect(new Set(s).size).toBe(s.length);
    expect((await trail(item.id)).map((e) => e.event_type)).toEqual(["add", "correct", "correct"]);
    expect(r.eventId).toBeTruthy();
    await foldEqualsStored(a, item.id);
  });

  it("order 2: an edit commits, then a reconcile holding the old token queues behind it and is refused STALE with nothing written", async () => {
    const item = await fresh("Order2", { amount: "about 500 g", packageSize: "1 kg" });
    at();
    await as(a).pantry.update({ id: item.id, notes: "first" });
    const before = await snap();
    await expect(
      queued(-500, 1500).pantry.reconcile({
        id: item.id,
        expectedUpdatedAt: item.updatedAt,
        action: { kind: "confirm" },
      }),
    ).rejects.toMatchObject({ message: "STALE" });
    expect(await snap()).toEqual(before);
    await foldEqualsStored(a, item.id);
  });

  it("order 3: a package-size edit then a reconcile with the fresh token: the reconcile sorts after and the fold holds", async () => {
    const item = await fresh("Order3", { fullness: "half" });
    at();
    const sized = await as(a).pantry.update({ id: item.id, packageSize: "2 kg" });
    await queued(-500, 1500).pantry.reconcile({
      id: item.id,
      expectedUpdatedAt: sized.item.updatedAt,
      action: { kind: "confirm" },
    });
    const s = await stamps(item.id);
    expect(s).toEqual([...s].sort((x, y) => x - y));
    expect(new Set(s).size).toBe(s.length);
    expect((await get(a, item.id)).quantity).toMatchObject({
      value: "1000",
      confidence: "confirmed",
    });
    await foldEqualsStored(a, item.id);
  });

  it("double press where the second press queued behind the first: STALE, one event", async () => {
    const item = await fresh("Order4", { amount: "about 500 g" });
    at();
    await rec(a, item, { kind: "confirm" });
    const n = (await trail(item.id)).length;
    await expect(
      queued(-500, 1500).pantry.reconcile({
        id: item.id,
        expectedUpdatedAt: item.updatedAt,
        action: { kind: "confirm" },
      }),
    ).rejects.toMatchObject({ message: "STALE" });
    expect((await trail(item.id)).length).toBe(n);
    await foldEqualsStored(a, item.id);
  });

  it("row updated_at, event occurred_at and created_at are one instant for reconcile, after the wait", async () => {
    const item = await fresh("Order5", { amount: "about 500 g" });
    at();
    const startedAt = Date.now();
    const call = queued(0, 2000);
    await call.pantry.reconcile({
      id: item.id,
      expectedUpdatedAt: item.updatedAt,
      action: { kind: "confirm" },
    });
    const last = (
      await rows<{ o: string; c: string; u: string; ms: string }>(
        `select e.occurred_at::text o, e.created_at::text c, p.updated_at::text u, (extract(epoch from e.occurred_at)*1000)::bigint::text ms
           from inventory_events e join pantry_items p on p.id = e.pantry_item_id
          where e.pantry_item_id = '${item.id}' order by e.occurred_at desc limit 1`,
      )
    )[0]!;
    expect(last.o).toBe(last.c);
    expect(last.o).toBe(last.u);
    expect(Number(last.ms)).toBe(startedAt + 2000);
  });
});
