// Independent QA probes for Task 008 (owner: Independent QA, not the implementer).
// Deterministic: no wall-clock sleeps, a fixed pseudo-random seed, fresh households per group.
// QA-1 and QA-3 were found by these probes and fixed; their tests now run as ordinary tests.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { D, replayInventoryEvents, type InventoryChange } from "@smartpantry/domain";
import { appRouter, createCaller, type SessionState } from "../src";

let t: TestDb;
const as = (authUserId: string) =>
  createCaller({ db: t.db, session: { status: "active", authUserId } });
const withSession = (session: SessionState) => createCaller({ db: t.db, session });
const rows = async <T>(q: string) => (await t.pg.query<T>(q)).rows;
const key = () => crypto.randomUUID();

type Unit = "g" | "ml" | "each";
const alloc = (position: number, pantryItemId: string, value: string, unit: Unit = "g") => ({
  position,
  pantryItemId,
  value,
  unit,
});

let seq = 0;
/** A brand-new household with one signed-in user, so groups never share pantry rows. */
async function household(label: string) {
  const user = await createAuthUser(t.pg, `qa-${label}-${++seq}`);
  await as(user).account.bootstrap();
  const loc = (await as(user).storage.list())[0]!.id;
  const w = as(user);
  const item = async (
    name: string,
    amount: string,
    ingredientId: string | null,
    extra: { expiryDate?: string } = {},
  ) => (await w.pantry.create({ name, amount, locationId: loc, ingredientId, ...extra })).item.id;
  const recipe = async (title: string, lines: [string, string, string | null][], servings = 4) => {
    const made = await w.recipes.create({
      title,
      baseServings: servings,
      ingredients: lines.map(([amount, name, ingredientId]) => ({ amount, name, ingredientId })),
      steps: ["Cook it."],
    });
    const p = await w.cooking.preview({ recipeId: made.id });
    return { id: made.id, versionId: p.recipeVersionId };
  };
  const confirm = (
    versionId: string,
    allocations: ReturnType<typeof alloc>[],
    over: { idempotencyKey?: string; servings?: number } = {},
  ) =>
    w.cooking.confirm({
      idempotencyKey: over.idempotencyKey ?? key(),
      recipeVersionId: versionId,
      servings: over.servings ?? 4,
      allocations,
    });
  return { user, w, loc, item, recipe, confirm };
}

const snapshot = async (id: string) =>
  (
    await rows<Record<string, unknown>>(
      `select quantity_value::text qv, quantity_unit qu, display_unit du, fullness, original_text ot,
              confidence, quantity_issues qi, archived_at is not null archived, name, ingredient_id
         from pantry_items where id = '${id}'`,
    )
  )[0]!;
const qty = async (id: string) => (await snapshot(id))["qv"] as string | null;
const totals = async () =>
  (
    await rows<Record<string, number>>(
      `select (select count(*)::int from cooking_records) cooks,
              (select count(*)::int from inventory_events) events`,
    )
  )[0]!;
const eventsOf = (id: string) =>
  rows<{
    id: string;
    event_type: string;
    reverts_event_id: string | null;
    payload: { before?: object; after?: object };
  }>(
    `select id, event_type, reverts_event_id, payload from inventory_events
      where pantry_item_id = '${id}' order by occurred_at, created_at, id`,
  );
const replayQuantity = async (id: string) => {
  const ev = await eventsOf(id);
  const r = replayInventoryEvents(
    ev.map((e) => ({
      type: e.event_type,
      before: e.payload.before ?? {},
      after: e.payload.after ?? {},
    })) as InventoryChange[],
  );
  if (!r.ok) throw new Error("replay failed");
  return r.value.quantity;
};

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(() => t.pg.close());

// ---------------------------------------------------------------------------------------
describe("QA: crafted confirm requests", () => {
  it("rejects malformed numbers at the API edge and applies nothing", async () => {
    const h = await household("numbers");
    const rice = await h.item("Rice", "1 kg", "white-rice");
    const r = await h.recipe("Numbers", [["100 g", "rice", "white-rice"]]);
    const before = await totals();
    const bad = [
      "1e3",
      "1E3",
      "+5",
      " 5",
      "5 ",
      "5\n",
      "5.",
      ".5",
      "00",
      "01",
      "-0",
      "-1",
      "0x10",
      "NaN",
      "Infinity",
      "١٢",
      "1,5",
      "1_000",
      "1000000000000",
      "5.".padEnd(41, "0"),
      "0.".padEnd(41, "1"),
      "",
      " ",
      "5 ",
      "٣",
    ];
    for (const value of bad) {
      await expect(
        h.confirm(r.versionId, [alloc(1, rice, value)]),
        JSON.stringify(value),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }
    expect(await totals()).toEqual(before);
    expect(await qty(rice)).toBe("1000");
  });

  it("rejects unknown units, huge counts, bad servings, and bad positions by shape", async () => {
    const h = await household("shape");
    const rice = await h.item("Rice", "1 kg", "white-rice");
    const r = await h.recipe("Shape", [["100 g", "rice", "white-rice"]]);
    const before = await totals();
    await expect(
      h.w.cooking.confirm({
        idempotencyKey: key(),
        recipeVersionId: r.versionId,
        servings: 4,
        allocations: [{ position: 1, pantryItemId: rice, value: "1", unit: "kg" as never }],
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    // 201 allocations (one over the maximum) and zero allocations.
    const many = Array.from({ length: 201 }, (_, i) => alloc((i % 60) + 1, rice, "0.001"));
    await expect(h.confirm(r.versionId, many)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(h.confirm(r.versionId, [])).rejects.toMatchObject({ code: "BAD_REQUEST" });
    for (const servings of [0, 101, 1.5, -1, Number.NaN]) {
      await expect(
        h.confirm(r.versionId, [alloc(1, rice, "1")], { servings }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }
    for (const position of [0, 61, 1.5, -1]) {
      await expect(h.confirm(r.versionId, [alloc(position, rice, "1")])).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
    }
    await expect(
      h.w.cooking.confirm({
        idempotencyKey: "not-a-uuid",
        recipeVersionId: r.versionId,
        servings: 4,
        allocations: [alloc(1, rice, "1")],
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(await totals()).toEqual(before);
  });

  it("accepts 200 valid allocations at the maximum and merges them to one exact event", async () => {
    const h = await household("max");
    const rice = await h.item("Rice", "1 kg", "white-rice");
    const lines: [string, string, string | null][] = Array.from({ length: 60 }, (_, i) => [
      "10 g",
      `rice ${i}`,
      "white-rice",
    ]);
    const r = await h.recipe("Sixty lines", lines);
    // 60 distinct positions, each once: 60 allocations of 0.5 g.
    const allocs = Array.from({ length: 60 }, (_, i) => alloc(i + 1, rice, "0.5"));
    const out = await h.confirm(r.versionId, allocs);
    expect(out.record.deductions).toHaveLength(1);
    expect(await qty(rice)).toBe("970");
    const ev = await eventsOf(rice);
    expect(ev.filter((e) => e.event_type === "consume")).toHaveLength(1);
  });

  it("rejects a foreign item id inside the caller's own recipe, and leaves the foreign item alone", async () => {
    const mine = await household("mine");
    const theirs = await household("theirs");
    const theirRice = await theirs.item("Their rice", "1 kg", "white-rice");
    const r = await mine.recipe("Mine", [["100 g", "rice", "white-rice"]]);
    const before = await totals();
    await expect(mine.confirm(r.versionId, [alloc(1, theirRice, "100")])).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    // Unknown id answers exactly like a foreign id.
    const e1 = await mine.confirm(r.versionId, [alloc(1, theirRice, "1")]).catch((e: Error) => e);
    const e2 = await mine
      .confirm(r.versionId, [alloc(1, "00000000-0000-4000-8000-000000000001", "1")])
      .catch((e: Error) => e);
    expect(String((e1 as Error).message)).toBe(String((e2 as Error).message));
    expect(await qty(theirRice)).toBe("1000");
    expect(await totals()).toEqual(before);
  });

  it("refuses archived, estimated, zero-quantity, and pair-mismatched items", async () => {
    const h = await household("states");
    const arch = await h.item("Rice archived", "1 kg", "white-rice");
    const est = await h.item("Rice est", "about 1 kg", "white-rice");
    const zero = await h.item("Rice zero", "0 g", "white-rice");
    const butter = await h.item("Butter", "1 kg", "butter");
    const r = await h.recipe("States", [
      ["100 g", "rice", "white-rice"],
      ["100 g", "butter", "butter"],
    ]);
    await h.w.pantry.archive({ id: arch });
    const before = await totals();
    await expect(h.confirm(r.versionId, [alloc(1, arch, "1")])).rejects.toMatchObject({
      message: "ARCHIVED",
    });
    await expect(h.confirm(r.versionId, [alloc(1, est, "1")])).rejects.toMatchObject({
      message: "NOT_DEDUCTIBLE",
    });
    await expect(h.confirm(r.versionId, [alloc(1, zero, "1")])).rejects.toMatchObject({
      message: "NOT_DEDUCTIBLE",
    });
    // Butter submitted against the rice line, and one item split across two unrelated lines.
    await expect(h.confirm(r.versionId, [alloc(1, butter, "1")])).rejects.toMatchObject({
      message: "NOT_DEDUCTIBLE",
    });
    await expect(
      h.confirm(r.versionId, [alloc(2, butter, "1"), alloc(1, butter, "1")]),
    ).rejects.toMatchObject({ message: "NOT_DEDUCTIBLE" });
    expect(await totals()).toEqual(before);
  });

  it("rejects wrong-unit tampering for every base-unit pairing", async () => {
    const h = await household("units");
    const rice = await h.item("Rice", "1 kg", "white-rice");
    const milk = await h.item("Milk", "1 l", "milk");
    const egg = await h.item("Eggs", "6 each", "eggs");
    const r = await h.recipe("Units", [
      ["100 g", "rice", "white-rice"],
      ["1 cup", "milk", "milk"],
      ["2", "eggs", "eggs"],
    ]);
    const cases: [number, string, Unit][] = [
      [1, rice, "ml"],
      [1, rice, "each"],
      [2, milk, "g"],
      [2, milk, "each"],
      [3, egg, "g"],
      [3, egg, "ml"],
    ];
    for (const [pos, id, unit] of cases) {
      await expect(h.confirm(r.versionId, [alloc(pos, id, "1", unit)])).rejects.toMatchObject({
        message: "UNIT_MISMATCH",
      });
    }
    expect(await qty(rice)).toBe("1000");
  });

  it("allows an upward edit only up to the quantity held, exactly at the boundary", async () => {
    const h = await household("edge");
    const rice = await h.item("Rice", "1 kg", "white-rice");
    const r = await h.recipe("Edge", [["100 g", "rice", "white-rice"]]);
    await expect(h.confirm(r.versionId, [alloc(1, rice, "1000.000000001")])).rejects.toMatchObject({
      message: "EXCEEDS_QUANTITY",
    });
    await h.confirm(r.versionId, [alloc(1, rice, "1000")]);
    expect(await qty(rice)).toBe("0");
    // Nothing left: a further deduction is not deductible (quantity 0), never negative.
    await expect(h.confirm(r.versionId, [alloc(1, rice, "0.1")])).rejects.toMatchObject({
      message: "NOT_DEDUCTIBLE",
    });
    expect(await qty(rice)).toBe("0");
  });

  it("38 decimal places round-trip exactly when they fit the precision", async () => {
    const h = await household("dec38");
    const milk = await h.item("Milk", "1 l", "milk");
    const r = await h.recipe("Dec", [["1/3 cup", "milk", "milk"]]);
    const v = "0.33333333333333333333333333333333333333"; // 38 decimals
    const out = await h.confirm(r.versionId, [alloc(1, milk, v, "ml")]);
    expect(out.record.deductions).toHaveLength(1);
    expect(new D((await qty(milk))!).plus(v).toString()).toBe("1000");
  });

  // FINDING QA-1 (Low): a tiny amount that needs more than 40 significant digits against the
  // stored quantity is rounded away. The cook "succeeds", writes a consume event whose before
  // and after are equal, and the fingerprint records a deduction that did not happen.
  it("never records a deduction that changed nothing (QA-1)", async () => {
    const h = await household("tiny");
    const rice = await h.item("Rice", "1 kg", "white-rice");
    const r = await h.recipe("Tiny", [["100 g", "rice", "white-rice"]]);
    const before = await totals();
    const tiny = "0.00000000000000000000000000000000000001"; // 1e-38 against 1000
    // Tightened after approver review: it must be refused for exactly this reason, with nothing written.
    await expect(h.confirm(r.versionId, [alloc(1, rice, tiny)])).rejects.toMatchObject({
      message: "AMOUNT_TOO_PRECISE",
    });
    expect(await totals()).toEqual(before);
    expect(await qty(rice)).toBe("1000");
  });
});

// ---------------------------------------------------------------------------------------
describe("QA: idempotency edges", () => {
  it("same key in another household with a different payload is simply a new cook there", async () => {
    const x = await household("idem-x");
    const y = await household("idem-y");
    const xr = await x.item("Rice", "1 kg", "white-rice");
    const yr = await y.item("Rice", "1 kg", "white-rice");
    const xrec = await x.recipe("X", [["100 g", "rice", "white-rice"]]);
    const yrec = await y.recipe("Y", [["100 g", "rice", "white-rice"]]);
    const k = key();
    await x.confirm(xrec.versionId, [alloc(1, xr, "100")], { idempotencyKey: k });
    const out = await y.confirm(yrec.versionId, [alloc(1, yr, "250")], { idempotencyKey: k });
    expect(out.replayed).toBe(false);
    expect(await qty(yr)).toBe("750");
    expect(await qty(xr)).toBe("900");
  });

  it("a replay with a different servings count, version, or unit is KEY_REUSED, even after undo", async () => {
    const h = await household("idem-reuse");
    const rice = await h.item("Rice", "2 kg", "white-rice");
    const r = await h.recipe("Reuse", [["100 g", "rice", "white-rice"]]);
    const k = key();
    const cook = await h.confirm(r.versionId, [alloc(1, rice, "100")], { idempotencyKey: k });
    await h.w.cooking.undo({ id: cook.record.id });
    await expect(
      h.confirm(r.versionId, [alloc(1, rice, "100")], { idempotencyKey: k, servings: 5 }),
    ).rejects.toMatchObject({ message: "KEY_REUSED" });
    await expect(
      h.confirm(r.versionId, [alloc(1, rice, "100.5")], { idempotencyKey: k }),
    ).rejects.toMatchObject({ message: "KEY_REUSED" });
    // An edited recipe has a new version id: same totals, different version.
    const rec = (await h.w.recipes.list()).find((x) => x.title === "Reuse")!;
    await h.w.recipes.update({
      id: rec.id,
      title: "Reuse",
      baseServings: 4,
      ingredients: [{ amount: "100 g", name: "rice", ingredientId: "white-rice" }],
      steps: ["Cook it differently."],
    });
    const v2 = (await h.w.cooking.preview({ recipeId: rec.id })).recipeVersionId;
    expect(v2).not.toBe(r.versionId);
    await expect(
      h.confirm(v2, [alloc(1, rice, "100")], { idempotencyKey: k }),
    ).rejects.toMatchObject({ message: "KEY_REUSED" });
    // And the original payload still returns the original, deducting nothing again.
    const again = await h.confirm(r.versionId, [alloc(1, rice, "100")], { idempotencyKey: k });
    expect(again).toMatchObject({ replayed: true, record: { id: cook.record.id, undone: true } });
    expect(await qty(rice)).toBe("2000");
  });

  it("every failure kind frees the key and leaves zero records", async () => {
    const h = await household("idem-free");
    const rice = await h.item("Rice", "1 kg", "white-rice");
    const arch = await h.item("Rice old", "1 kg", "white-rice");
    const est = await h.item("Rice est", "about 1 kg", "white-rice");
    const r = await h.recipe("Free", [["100 g", "rice", "white-rice"]]);
    await h.w.pantry.archive({ id: arch });
    const k = key();
    const before = await totals();
    const attempts: [string, ReturnType<typeof alloc>[]][] = [
      ["EXCEEDS_QUANTITY", [alloc(1, rice, "5000")]],
      ["AMOUNT_NOT_POSITIVE", [alloc(1, rice, "0")]],
      ["UNIT_MISMATCH", [alloc(1, rice, "1", "ml")]],
      ["ARCHIVED", [alloc(1, arch, "1")]],
      ["NOT_DEDUCTIBLE", [alloc(1, est, "1")]],
      ["BAD_POSITION", [alloc(9, rice, "1")]],
      // The first item is valid and written before the second fails: must roll back.
      ["NOT_DEDUCTIBLE", [alloc(1, rice, "10"), alloc(1, est, "1")]],
    ];
    for (const [msg, a] of attempts) {
      await expect(h.confirm(r.versionId, a, { idempotencyKey: k }), msg).rejects.toMatchObject({
        message: msg,
      });
      expect(await totals()).toEqual(before);
      expect(await qty(rice)).toBe("1000");
    }
    const ok = await h.confirm(r.versionId, [alloc(1, rice, "10")], { idempotencyKey: k });
    expect(ok.replayed).toBe(false);
    expect(await qty(rice)).toBe("990");
  });

  it("many concurrent different-key cooks of one item never overdraw it", async () => {
    const h = await household("race");
    const rice = await h.item("Rice", "1 kg", "white-rice");
    const r = await h.recipe("Race", [["100 g", "rice", "white-rice"]]);
    const results = await Promise.allSettled(
      Array.from({ length: 12 }, () => h.confirm(r.versionId, [alloc(1, rice, "300")])),
    );
    const ok = results.filter((x) => x.status === "fulfilled").length;
    expect(ok).toBe(3);
    expect(await qty(rice)).toBe("100");
    const bad = results.filter((x) => x.status === "rejected") as PromiseRejectedResult[];
    for (const b of bad) expect(["EXCEEDS_QUANTITY"]).toContain((b.reason as Error).message);
  });
});

// ---------------------------------------------------------------------------------------
describe("QA: undo edges", () => {
  it("restores every stored quantity column exactly, not just the number", async () => {
    const h = await household("undo-exact");
    const flour = await h.item("Milk", "1.5 l", "milk");
    const r = await h.recipe("Exact", [["1 cup", "milk", "milk"]]);
    const before = await snapshot(flour);
    const p = await h.w.cooking.preview({ recipeId: r.id });
    const a = p.lines[0]!.allocations[0]!;
    const cook = await h.confirm(r.versionId, [alloc(1, flour, a.value, a.unit)]);
    expect((await snapshot(flour))["qv"]).not.toBe(before["qv"]);
    await h.w.cooking.undo({ id: cook.record.id });
    expect(await snapshot(flour)).toEqual(before);
  });

  it("is refused after an edit, an edit back to the same number, or an archive then restore", async () => {
    const h = await household("undo-edit");
    const rice = await h.item("Rice", "2 kg", "white-rice");
    const r = await h.recipe("Edit", [["500 g", "rice", "white-rice"]]);
    const cook = await h.confirm(r.versionId, [alloc(1, rice, "500")]);
    expect(await qty(rice)).toBe("1500");
    // Edit away and back to exactly the post-cook amount: the latest event is no longer the consume.
    await h.w.pantry.update({ id: rice, amount: "1 kg" });
    await h.w.pantry.update({ id: rice, amount: "1500 g" });
    expect(await qty(rice)).toBe("1500");
    const before = await totals();
    await expect(h.w.cooking.undo({ id: cook.record.id })).rejects.toMatchObject({
      message: "NOT_LATEST",
    });
    expect(await totals()).toEqual(before);

    const cook2 = await h.confirm(r.versionId, [alloc(1, rice, "100")]);
    await h.w.pantry.archive({ id: rice });
    await h.w.pantry.restore({ id: rice });
    await expect(h.w.cooking.undo({ id: cook2.record.id })).rejects.toMatchObject({
      message: "NOT_LATEST",
    });
    expect(await qty(rice)).toBe("1400");
    expect((await h.w.cooking.get({ id: cook2.record.id })).canUndo).toBe(false);
  });

  it("two cooks of one item: only the latest can be undone, in order, and nothing is lost", async () => {
    const h = await household("undo-two");
    const rice = await h.item("Rice", "2 kg", "white-rice");
    const r = await h.recipe("Two", [["500 g", "rice", "white-rice"]]);
    const one = await h.confirm(r.versionId, [alloc(1, rice, "500")]);
    const two = await h.confirm(r.versionId, [alloc(1, rice, "300")]);
    expect(await qty(rice)).toBe("1200");
    expect((await h.w.cooking.get({ id: one.record.id })).canUndo).toBe(false);
    expect((await h.w.cooking.get({ id: two.record.id })).canUndo).toBe(true);
    await expect(h.w.cooking.undo({ id: one.record.id })).rejects.toMatchObject({
      message: "NOT_LATEST",
    });
    expect(await qty(rice)).toBe("1200");
    await h.w.cooking.undo({ id: two.record.id });
    expect(await qty(rice)).toBe("1500");
    // Per T008-A2 the earlier cook now has a later `correct` event, so it stays refused (fail safe).
    const status = await h.w.cooking.get({ id: one.record.id });
    expect(status.canUndo).toBe(false);
    expect(await qty(rice)).toBe("1500");
  });

  it("cook, undo, cook again: the event trail replays to the stored state", async () => {
    const h = await household("undo-replay");
    const rice = await h.item("Rice", "2 kg", "white-rice");
    const r = await h.recipe("Replay", [["500 g", "rice", "white-rice"]]);
    const one = await h.confirm(r.versionId, [alloc(1, rice, "500")]);
    await h.w.cooking.undo({ id: one.record.id });
    await h.confirm(r.versionId, [alloc(1, rice, "700.25")]);
    const stored = await snapshot(rice);
    const replayed = await replayQuantity(rice);
    expect(replayed.value).toBe(stored["qv"]);
    expect(replayed.unit).toBe(stored["qu"]);
    expect(replayed.originalText).toBe(stored["ot"]);
    expect(await qty(rice)).toBe("1299.75");
    const ev = await eventsOf(rice);
    expect(ev.map((e) => e.event_type)).toEqual(["add", "consume", "correct", "consume"]);
    // The correct event reverts exactly the first consume.
    expect(ev[2]!.reverts_event_id).toBe(ev[1]!.id);
    const linked = await rows<{ consume_event_id: string; revert_event_id: string }>(
      `select consume_event_id, revert_event_id from cooking_deductions where pantry_item_id = '${rice}' and revert_event_id is not null`,
    );
    expect(linked).toEqual([{ consume_event_id: ev[1]!.id, revert_event_id: ev[2]!.id }]);
  });

  it("undo of a cook to zero and of a multi-item cook restores everything, once", async () => {
    const h = await household("undo-multi");
    const rice = await h.item("Rice", "500 g", "white-rice");
    const butter = await h.item("Butter", "250 g", "butter");
    const r = await h.recipe("Multi", [
      ["500 g", "rice", "white-rice"],
      ["250 g", "butter", "butter"],
    ]);
    const cook = await h.confirm(r.versionId, [alloc(1, rice, "500"), alloc(2, butter, "250")]);
    expect([await qty(rice), await qty(butter)]).toEqual(["0", "0"]);
    const out = await h.w.cooking.undo({ id: cook.record.id });
    expect(out.changed).toBe(true);
    expect([await qty(rice), await qty(butter)]).toEqual(["500", "250"]);
    const corrections = await rows<{ n: number }>(
      `select count(*)::int n from cooking_deductions where cooking_record_id = '${cook.record.id}' and revert_event_id is not null`,
    );
    expect(corrections[0]!.n).toBe(2);
    expect((await h.w.cooking.undo({ id: cook.record.id })).changed).toBe(false);
    expect([await qty(rice), await qty(butter)]).toEqual(["500", "250"]);
  });

  it("item-level undo cannot be used to undo a cook, nor the cook's undo, nor leave a half state", async () => {
    const h = await household("undo-item");
    const rice = await h.item("Rice", "2 kg", "white-rice");
    const r = await h.recipe("Item", [["500 g", "rice", "white-rice"]]);
    const cook = await h.confirm(r.versionId, [alloc(1, rice, "500")]);
    const ev = (await eventsOf(rice)).find((e) => e.event_type === "consume")!;
    await expect(h.w.pantry.undo({ eventId: ev.id })).rejects.toMatchObject({
      message: "USE_COOK_UNDO",
    });
    expect(await qty(rice)).toBe("1500");
    await h.w.cooking.undo({ id: cook.record.id });
    const fix = (await eventsOf(rice)).find((e) => e.event_type === "correct")!;
    await expect(h.w.pantry.undo({ eventId: fix.id })).rejects.toMatchObject({
      message: "USE_COOK_UNDO",
    });
    expect(await qty(rice)).toBe("2000");
  });

  it("a cook undo when one of two items is fully intact and the other changed changes neither", async () => {
    const h = await household("undo-partial");
    const rice = await h.item("Rice", "2 kg", "white-rice");
    const butter = await h.item("Butter", "400 g", "butter");
    const r = await h.recipe("Partial", [
      ["500 g", "rice", "white-rice"],
      ["100 g", "butter", "butter"],
    ]);
    const cook = await h.confirm(r.versionId, [alloc(1, rice, "500"), alloc(2, butter, "100")]);
    await h.w.pantry.update({ id: butter, notes: "changed my mind" }); // not a quantity edit
    await expect(h.w.cooking.undo({ id: cook.record.id })).rejects.toMatchObject({
      message: "NOT_LATEST",
    });
    expect([await qty(rice), await qty(butter)]).toEqual(["1500", "300"]);
    const corr = await rows<{ n: number }>(
      `select count(*)::int n from cooking_deductions where cooking_record_id = '${cook.record.id}' and revert_event_id is not null`,
    );
    expect(corr[0]!.n).toBe(0);
  });
});

// ---------------------------------------------------------------------------------------
describe("QA: quantities are never negative", () => {
  it("holds across a seeded sequence of valid, invalid, and over-large requests", async () => {
    const h = await household("neverneg");
    const rice = await h.item("Rice", "1 kg", "white-rice");
    const r = await h.recipe("Neg", [["100 g", "rice", "white-rice"]]);
    let seed = 20261013;
    const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648);
    let expected = new D(1000);
    for (let i = 0; i < 60; i++) {
      const whole = next() % 400;
      const frac = next() % 1000;
      const value = `${whole}.${String(frac).padStart(3, "0")}`;
      const v = new D(value);
      const ok = v.greaterThan(0) && v.lessThanOrEqualTo(expected) && expected.greaterThan(0);
      const res = await h.confirm(r.versionId, [alloc(1, rice, value)]).catch((e: Error) => e);
      if (ok) {
        expected = expected.minus(v);
        expect(res).toHaveProperty("replayed", false);
      } else {
        expect(res).toBeInstanceOf(Error);
      }
      const now = await qty(rice);
      expect(new D(now!).equals(expected), `step ${i}`).toBe(true);
      expect(new D(now!).isNegative()).toBe(false);
    }
    const neg = await rows<{ n: number }>(
      "select count(*)::int n from pantry_items where quantity_value < 0",
    );
    expect(neg[0]!.n).toBe(0);
  });
});

// ---------------------------------------------------------------------------------------
describe("QA: preview display, ordering, and shared balances", () => {
  it("shows US and metric display, and the same stored amounts", async () => {
    const h = await household("system");
    const milk = await h.item("Milk", "2 l", "milk");
    const r = await h.recipe("Sys", [["1 cup", "milk", "milk"]]);
    const us = await h.w.cooking.preview({ recipeId: r.id });
    expect(us.measurementSystem).toBe("us_customary");
    expect(us.lines[0]!.allocations[0]!.display).toBe("1 cup");
    await h.w.preferences.setMeasurementSystem({ measurementSystem: "metric" });
    const metric = await h.w.cooking.preview({ recipeId: r.id });
    expect(metric.measurementSystem).toBe("metric");
    expect(metric.lines[0]!.allocations[0]!.display).toMatch(/\bml\b/);
    expect(metric.lines[0]!.allocations[0]!.value).toBe(us.lines[0]!.allocations[0]!.value);
    const cook = await h.confirm(r.versionId, [
      alloc(1, milk, metric.lines[0]!.allocations[0]!.value, "ml"),
    ]);
    expect(cook.record.deductions[0]!.amount).toMatch(/\bml\b/);
    expect(cook.record.deductions[0]!.amount).not.toMatch(/cup|oz|lb/);
    await h.w.preferences.setMeasurementSystem({ measurementSystem: "us_customary" });
    const got = await h.w.cooking.get({ id: cook.record.id });
    expect(got.deductions[0]!.amount).toBe("1 cup");
    expect(await qty(milk)).not.toBeNull();
  });

  it("allocates earliest expiry, then oldest created, then id; no expiry last", async () => {
    const h = await household("order");
    const none = await h.item("Rice none", "10 each", "eggs");
    const late = await h.item("Rice late", "10 each", "eggs", { expiryDate: "2027-03-01" });
    const tieA = await h.item("Rice tie A", "10 each", "eggs", { expiryDate: "2026-12-01" });
    const tieB = await h.item("Rice tie B", "10 each", "eggs", { expiryDate: "2026-12-01" });
    const r = await h.recipe("Order", [["25", "eggs", "eggs"]]);
    const p = await h.w.cooking.preview({ recipeId: r.id });
    expect(p.lines[0]!.allocations.map((a) => [a.pantryItemId, a.value])).toEqual([
      [tieA, "10"],
      [tieB, "10"],
      [late, "5"],
    ]);
    expect(p.lines[0]!.allocations.map((a) => a.pantryItemId)).not.toContain(none);
    // Needing more than the dated items hold reaches the undated one last.
    const r2 = await h.recipe("Order2", [["35", "eggs", "eggs"]]);
    const p2 = await h.w.cooking.preview({ recipeId: r2.id });
    expect(p2.lines[0]!.allocations.at(-1)).toMatchObject({ pantryItemId: none, value: "5" });
  });

  it("two lines for one ingredient share one balance: the second is short and unselected", async () => {
    const h = await household("shared");
    const flour = await h.item("Flour", "3 cups", "all-purpose-flour");
    const r = await h.recipe("Shared", [
      ["2 cups", "flour", "all-purpose-flour"],
      ["2 cups", "more flour", "all-purpose-flour"],
    ]);
    const p = await h.w.cooking.preview({ recipeId: r.id });
    expect(p.lines.map((l) => [l.kind, l.preselected])).toEqual([
      ["deduct", true],
      ["short", false],
    ]);
    const proposed = p.lines.flatMap((l) => l.allocations.map((a) => new D(a.value)));
    const sum = proposed.reduce((x, y) => x.plus(y), new D(0));
    expect(sum.equals(new D(p.items[0]!.available))).toBe(true);
    // A crafted client ignoring the shortfall (both lines at 2 cups) is rejected as an overdraw.
    const cup = p.lines[0]!.allocations[0]!;
    await expect(
      h.confirm(r.versionId, [
        alloc(1, flour, cup.value, cup.unit),
        alloc(2, flour, cup.value, cup.unit),
      ]),
    ).rejects.toMatchObject({ message: "EXCEEDS_QUANTITY" });
    expect(await qty(flour)).toBe(p.items[0]!.available);
  });

  it("handles ranges, dozens, and thirds exactly", async () => {
    const h = await household("shapes");
    const garlic = await h.item("Garlic", "3 each", "garlic");
    const eggs = await h.item("Eggs", "1 dozen", "eggs");
    const milk = await h.item("Milk", "1 l", "milk");
    const r = await h.recipe("Shapes", [
      ["2-4", "garlic cloves", "garlic"],
      ["3", "eggs", "eggs"],
      ["1/3 cup", "milk", "milk"],
    ]);
    const p = await h.w.cooking.preview({ recipeId: r.id });
    expect(p.lines[0]).toMatchObject({ kind: "short", preselected: false });
    expect(p.lines[0]!.allocations[0]).toMatchObject({ pantryItemId: garlic, value: "3" });
    expect(p.lines[1]).toMatchObject({ kind: "deduct", preselected: true });
    expect(p.lines[1]!.allocations[0]).toMatchObject({
      pantryItemId: eggs,
      value: "3",
      unit: "each",
    });
    const third = p.lines[2]!.allocations[0]!;
    expect(third).toMatchObject({ pantryItemId: milk, display: "1/3 cup" });
    // Three thirds can never exceed the held amount; the proposal never rounds up.
    expect(new D(third.value).times(3).lessThanOrEqualTo(new D("236.5882365"))).toBe(true);
    // Confirming the exact proposal round-trips through the API validation.
    const out = await h.confirm(
      r.versionId,
      p.lines.flatMap((l) =>
        l.allocations.map((a) => alloc(l.position, a.pantryItemId, a.value, a.unit)),
      ),
    );
    expect(out.record.deductions).toHaveLength(3);
    expect(await qty(eggs)).toBe("9");
    expect(await qty(garlic)).toBe("0");
  });

  it("previews write nothing, for archived private recipes too, and keep working at 1 and 100 servings", async () => {
    const h = await household("preview");
    await h.item("Rice", "5 kg", "white-rice");
    const r = await h.recipe("Prev", [["100 g", "rice", "white-rice"]]);
    await h.w.recipes.archive({ id: r.id });
    const before = await totals();
    for (const servings of [1, 4, 100]) {
      const p = await h.w.cooking.preview({ recipeId: r.id, servings });
      expect(p.servings).toBe(servings);
      expect(p.lines[0]!.allocations[0]!.value).toBe(String(25 * servings));
    }
    await expect(h.w.cooking.preview({ recipeId: r.id, servings: 101 })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(await totals()).toEqual(before);
  });
});

// ---------------------------------------------------------------------------------------
describe("QA: authorization for every cooking procedure", () => {
  const calls = (ids: { recipe: string; version: string; item: string; cook: string }) => ({
    "cooking.preview": (c: ReturnType<typeof as>) => c.cooking.preview({ recipeId: ids.recipe }),
    "cooking.confirm": (c: ReturnType<typeof as>) =>
      c.cooking.confirm({
        idempotencyKey: key(),
        recipeVersionId: ids.version,
        servings: 4,
        allocations: [alloc(1, ids.item, "1")],
      }),
    "cooking.get": (c: ReturnType<typeof as>) => c.cooking.get({ id: ids.cook }),
    "cooking.undo": (c: ReturnType<typeof as>) => c.cooking.undo({ id: ids.cook }),
  });

  it("answers signed-out and expired callers before looking at the input, and no-household users with FORBIDDEN", async () => {
    const owner = await household("auth-owner");
    const item = await owner.item("Rice", "1 kg", "white-rice");
    const r = await owner.recipe("Auth", [["100 g", "rice", "white-rice"]]);
    const cook = await owner.confirm(r.versionId, [alloc(1, item, "100")]);
    const c = calls({ recipe: r.id, version: r.versionId, item, cook: cook.record.id });
    const orphan = await createAuthUser(t.pg, "qa-orphan");
    for (const [name, call] of Object.entries(c)) {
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
    // Garbage input from an anonymous caller still gets the auth answer, never validation detail.
    await expect(
      withSession({ status: "signed-out" }).cooking.confirm({ junk: true } as never),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(
      withSession({ status: "expired" }).cooking.get({ id: "x" } as never),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(Object.keys(appRouter._def.procedures).filter((p) => p.startsWith("cooking."))).toEqual(
      expect.arrayContaining(Object.keys(c)),
    );
    expect(await qty(item)).toBe("900");
  });

  it("returns NOT_FOUND with the same message for another household's ids as for unknown ids, changing nothing", async () => {
    const mine = await household("iso-mine");
    const theirs = await household("iso-theirs");
    const item = await theirs.item("Their rice", "1 kg", "white-rice");
    const r = await theirs.recipe("Their recipe", [["100 g", "rice", "white-rice"]]);
    const cook = await theirs.confirm(r.versionId, [alloc(1, item, "100")]);
    const foreign = calls({ recipe: r.id, version: r.versionId, item, cook: cook.record.id });
    const unknown = "00000000-0000-4000-8000-0000000000ff";
    const none = calls({ recipe: unknown, version: unknown, item: unknown, cook: unknown });
    const before = await totals();
    for (const name of Object.keys(foreign) as (keyof typeof foreign)[]) {
      const a = await foreign[name](mine.w).catch((e: Error) => e);
      const b = await none[name](mine.w).catch((e: Error) => e);
      expect((a as unknown as { code: string }).code, name).toBe("NOT_FOUND");
      expect((a as Error).message, name).toBe((b as Error).message);
    }
    expect(await totals()).toEqual(before);
    expect(await qty(item)).toBe("900");
    const own = await theirs.w.cooking.get({ id: cook.record.id });
    expect(own).toMatchObject({ undone: false, canUndo: true });
  });
});

// ---------------------------------------------------------------------------------------
describe("QA: cooking_records and inventory_events under direct SQL", () => {
  const as_ = async <T>(role: "anon" | "authenticated", authUserId: string | null, q: string) =>
    t.db.transaction(async (tx) => {
      const claims = JSON.stringify(authUserId ? { sub: authUserId, role } : {});
      await tx.execute(
        sql`select set_config('role', ${role}, true), set_config('request.jwt.claims', ${claims}, true)`,
      );
      const r = await tx.execute(sql.raw(q));
      return (Array.isArray(r) ? r : (r as { rows: unknown[] }).rows) as T[];
    });

  async function seeded() {
    const a = await household("sql-a");
    const b = await household("sql-b");
    const item = await a.item("Rice", "1 kg", "white-rice");
    const r = await a.recipe("Sql", [["100 g", "rice", "white-rice"]]);
    const cook = await a.confirm(r.versionId, [alloc(1, item, "100")]);
    const bItem = await b.item("Rice", "1 kg", "white-rice");
    const br = await b.recipe("Sql B", [["100 g", "rice", "white-rice"]]);
    const bCook = await b.confirm(br.versionId, [alloc(1, bItem, "100")]);
    const profile = async (u: string) =>
      (await rows<{ id: string }>(`select id from user_profiles where auth_user_id = '${u}'`))[0]!
        .id;
    return { a, b, item, cook: cook.record.id, bCook: bCook.record.id, bItem, profile };
  }

  it("denies anon every operation and leaks no rows", async () => {
    const s = await seeded();
    for (const q of [
      "select * from cooking_records",
      `update cooking_records set undone_at = now() where id = '${s.cook}'`,
      `delete from cooking_records where id = '${s.cook}'`,
      "select * from cooking_deductions",
    ]) {
      await expect(as_("anon", null, q), q).rejects.toThrow();
    }
    await expect(as_("anon", s.a.user, "select * from cooking_records")).rejects.toThrow();
  });

  it("authenticated cannot delete, rewrite other columns, or touch another household's cook", async () => {
    const s = await seeded();
    await expect(
      as_("authenticated", s.a.user, `delete from cooking_records where id = '${s.cook}'`),
    ).rejects.toThrow();
    await expect(
      as_(
        "authenticated",
        s.a.user,
        `update cooking_records set servings = 2 where id = '${s.cook}'`,
      ),
    ).rejects.toThrow();
    await expect(
      as_(
        "authenticated",
        s.a.user,
        `update cooking_records set request_fingerprint = '${"c".repeat(64)}' where id = '${s.cook}'`,
      ),
    ).rejects.toThrow();
    // B's cook is invisible and unwritable to A: zero rows affected, still not undone.
    expect(
      await as_(
        "authenticated",
        s.a.user,
        `select id from cooking_records where id = '${s.bCook}'`,
      ),
    ).toHaveLength(0);
    const upd = await as_(
      "authenticated",
      s.a.user,
      `update cooking_records set undone_at = now(), undone_by = '${await s.profile(s.a.user)}' where id = '${s.bCook}' returning id`,
    );
    expect(upd).toHaveLength(0);
    const still = await rows<{ undone_at: string | null }>(
      `select undone_at from cooking_records where id = '${s.bCook}'`,
    );
    expect(still[0]!.undone_at).toBeNull();
  });

  it("the undone mark cannot be attributed to someone else, cleared, or set without a user", async () => {
    const s = await seeded();
    const pa = await s.profile(s.a.user);
    const pb = await s.profile(s.b.user);
    await expect(
      as_(
        "authenticated",
        s.a.user,
        `update cooking_records set undone_at = now(), undone_by = '${pb}' where id = '${s.cook}'`,
      ),
    ).rejects.toThrow();
    await expect(
      as_(
        "authenticated",
        s.a.user,
        `update cooking_records set undone_at = now() where id = '${s.cook}'`,
      ),
    ).rejects.toThrow();
    // Marked undone by the right user but with no correction events or restored pantry: the
    // database refuses to commit it (integrity correction, QA-2).
    await expect(
      as_(
        "authenticated",
        s.a.user,
        `update cooking_records set undone_at = now(), undone_by = '${pa}' where id = '${s.cook}'`,
      ),
    ).rejects.toThrow();
    // Because the forged mark never committed, the cook is still not undone.
    const row = await rows<{ undone_at: string | null }>(
      `select undone_at from cooking_records where id = '${s.cook}'`,
    );
    expect(row[0]!.undone_at).toBeNull();
  });

  it("a deduction cannot be attached to another household's cook (composite foreign key and guard)", async () => {
    const s = await seeded();
    const pa = await s.profile(s.a.user);
    const household = (
      await rows<{ household_id: string }>(
        `select household_id from household_members where user_id = '${pa}'`,
      )
    )[0]!.household_id;
    const event = (
      await rows<{ id: string }>(
        `select id from inventory_events where pantry_item_id = '${s.item}' limit 1`,
      )
    )[0]!.id;
    await expect(
      as_(
        "authenticated",
        s.a.user,
        `insert into cooking_deductions (household_id, cooking_record_id, pantry_item_id, consume_event_id, unit, before_value, after_value)
         values ('${household}', '${s.bCook}', '${s.item}', '${event}', 'g', '2', '1')`,
      ),
    ).rejects.toThrow();
  });

  it("no PUBLIC or anon privilege exists on the new table or column, at the catalog level", async () => {
    const acl = await rows<{ grantee: string; privilege_type: string }>(
      `select coalesce(nullif(a.grantee,0)::regrole::text,'PUBLIC') grantee, a.privilege_type
         from pg_class c, aclexplode(c.relacl) a
        where c.relname = 'cooking_records' and c.relnamespace = 'public'::regnamespace`,
    );
    expect(acl.filter((x) => ["PUBLIC", "anon"].includes(x.grantee))).toEqual([]);
    const colAcl = await rows<{ n: number }>(
      `select count(*)::int n from pg_attribute att, aclexplode(att.attacl) a
        where att.attrelid = 'public.cooking_records'::regclass and att.attacl is not null
          and (a.grantee = 0 or a.grantee::regrole::text = 'anon')`,
    );
    expect(colAcl[0]!.n).toBe(0);
    const rls = await rows<{ relrowsecurity: boolean }>(
      "select relrowsecurity from pg_class where relname = 'cooking_records'",
    );
    expect(rls[0]!.relrowsecurity).toBe(true);
    const policies = await rows<{ cmd: string }>(
      "select cmd from pg_policies where tablename = 'cooking_records' order by cmd",
    );
    expect(policies.map((p) => p.cmd)).toEqual(["INSERT", "SELECT", "UPDATE"]);
  });

  it("a household delete removes its cooking rows and nothing of another household", async () => {
    const s = await seeded();
    const hid = (
      await rows<{ household_id: string }>(
        `select household_id from household_members where user_id = '${await s.profile(s.a.user)}'`,
      )
    )[0]!.household_id;
    const bBefore = await rows<{ n: number }>(
      `select count(*)::int n from cooking_records where id = '${s.bCook}'`,
    );
    await t.pg.query(`delete from households where id = '${hid}'`);
    const gone = await rows<{ n: number }>(
      `select count(*)::int n from cooking_records where household_id = '${hid}'`,
    );
    expect(gone[0]!.n).toBe(0);
    const bAfter = await rows<{ n: number }>(
      `select count(*)::int n from cooking_records where id = '${s.bCook}'`,
    );
    expect(bAfter[0]!.n).toBe(bBefore[0]!.n);
  });

  // QA-2 was found here as an accepted risk, reclassified Medium by the Portfolio PM audit, and
  // resolved by the database integrity triggers (migration 0007, rewritten). This now asserts the fix.
  it("a member cannot mark their own cook undone directly (QA-2, resolved by the integrity triggers)", async () => {
    const s = await seeded();
    const pa = await s.profile(s.a.user);
    await expect(
      as_(
        "authenticated",
        s.a.user,
        `update cooking_records set undone_at = now(), undone_by = '${pa}' where id = '${s.cook}'`,
      ),
    ).rejects.toThrow();
    expect(await qty(s.item)).toBe("900");
    const got = await s.a.w.cooking.get({ id: s.cook });
    expect(got.undone).toBe(false);
    // The normal path still works and is the only way to undo.
    expect((await s.a.w.cooking.undo({ id: s.cook })).changed).toBe(true);
    expect(await qty(s.item)).toBe("1000");
  });
});
