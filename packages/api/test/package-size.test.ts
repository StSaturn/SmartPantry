// Task 009: package size, fullness-derived estimates, and reconciliation through the real API.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { replayInventoryEvents, type InventoryChange } from "@smartpantry/domain";
import { createCaller } from "../src";

let t: TestDb;
let a: string;
let b: string;
let locA: string;
let locB: string;
const as = (u: string) => createCaller({ db: t.db, session: { status: "active", authUserId: u } });
const rows = async <T>(q: string) => (await t.pg.query<T>(q)).rows;
const key = () => crypto.randomUUID();
afterEach(() => vi.useRealTimers());

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "pkg-a");
  b = await createAuthUser(t.pg, "pkg-b");
  await as(a).account.bootstrap();
  await as(b).account.bootstrap();
  locA = (await as(a).storage.list())[0]!.id;
  locB = (await as(b).storage.list())[0]!.id;
});
afterAll(() => t.pg.close());

const get = async (who: string, id: string) =>
  (await as(who).pantry.list({ includeArchived: true })).find((i) => i.id === id)!;
const make = async (
  name: string,
  over: {
    amount?: string;
    fullness?: string;
    packageSize?: string;
    who?: string;
    loc?: string;
  } = {},
) =>
  (
    await as(over.who ?? a).pantry.create({
      name,
      amount: over.amount ?? "",
      locationId: over.loc ?? locA,
      ingredientId: null,
      ...(over.fullness ? { fullness: over.fullness } : {}),
      ...(over.packageSize !== undefined ? { packageSize: over.packageSize } : {}),
    })
  ).item;
const snapshot = async () =>
  (
    await rows<{ h: string; n: number }>(
      `select (select md5(string_agg(p.*::text, '|' order by id)) from pantry_items p) h,
              (select count(*)::int from inventory_events) n`,
    )
  )[0]!;
const trail = (item: string) =>
  rows<{
    id: string;
    event_type: string;
    payload: { before?: object; after?: object };
    occurred_at: string;
    updated: string;
  }>(
    `select e.id, e.event_type, e.payload, e.occurred_at::text, p.updated_at::text updated
       from inventory_events e join pantry_items p on p.id = e.pantry_item_id
      where e.pantry_item_id = '${item}' order by e.occurred_at, e.created_at, e.id`,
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
  expect(r.ok).toBe(true);
  return r.ok ? r.value : null;
}
async function expectFoldEqualsStored(who: string, id: string) {
  const state = (await folded(id))!;
  const cur = await get(who, id);
  expect(state.quantity).toEqual(cur.quantity);
  expect(state.packageSize ?? null).toEqual(cur.packageSize);
}

describe("package size entry (AC1, AC5, AC17)", () => {
  it("stores it normalized with the original text, shows it back, and blank clears it", async () => {
    const item = await make("Flour AC1", { amount: "", packageSize: "1 kg" });
    expect(item.packageSize).toEqual({
      value: "1000",
      unit: "g",
      displayUnit: "kg",
      originalText: "1 kg",
    });
    const changed = await as(a).pantry.update({ id: item.id, packageSize: "2 lb" });
    expect(changed.item.packageSize).toMatchObject({
      unit: "g",
      displayUnit: "lb",
      originalText: "2 lb",
    });
    const cleared = await as(a).pantry.update({ id: item.id, packageSize: "   " });
    expect(cleared.item.packageSize).toBeNull();
    await expectFoldEqualsStored(a, item.id);
  });

  it.each([
    ["about 500 g", "PACKAGE_SIZE_NOT_EXACT"],
    ["0 g", "PACKAGE_SIZE_NOT_POSITIVE"],
    ["-1 g", "PACKAGE_SIZE_INVALID"],
    ["500", "PACKAGE_SIZE_INVALID"],
    ["a big bag", "PACKAGE_SIZE_INVALID"],
    ["500 g g", "PACKAGE_SIZE_INVALID"],
    ["5 oz", "PACKAGE_SIZE_AMBIGUOUS_OUNCE"],
  ])("rejects %j with %s and writes nothing", async (text, token) => {
    const item = await make(`Reject ${text}`, { amount: "100 g" });
    const before = await snapshot();
    await expect(as(a).pantry.update({ id: item.id, packageSize: text })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: token,
    });
    await expect(
      as(a).pantry.create({ name: "Never", locationId: locA, packageSize: text }),
    ).rejects.toMatchObject({ message: token });
    expect(await snapshot()).toEqual(before);
  });

  it("takes an explicit ounce kind", async () => {
    const item = await make("Ounces");
    const r = await as(a).pantry.update({
      id: item.id,
      packageSize: "5 oz",
      packageOunceKind: "fluid",
    });
    expect(r.item.packageSize).toMatchObject({ unit: "ml", displayUnit: "fl_oz" });
  });

  it("refuses a mass size on a volume amount and the reverse, and a count against mass (D7)", async () => {
    const ml = await make("Milk D7", { amount: "500 ml" });
    await expect(as(a).pantry.update({ id: ml.id, packageSize: "1 kg" })).rejects.toMatchObject({
      message: "PACKAGE_SIZE_UNIT_MISMATCH",
    });
    const sized = await make("Sized D7", { amount: "300 g", packageSize: "1 kg" });
    await expect(as(a).pantry.update({ id: sized.id, amount: "2 cups" })).rejects.toMatchObject({
      message: "PACKAGE_SIZE_UNIT_MISMATCH",
    });
    await expect(
      as(a).pantry.update({ id: sized.id, packageSize: "12 each" }),
    ).rejects.toMatchObject({ message: "PACKAGE_SIZE_UNIT_MISMATCH" });
    expect((await get(a, sized.id)).quantity.value).toBe("300");
  });

  it("accepts any size for an item with no unit", async () => {
    const six = await make("Unitless", { amount: "6" });
    expect(
      (await as(a).pantry.update({ id: six.id, packageSize: "1 kg" })).item.packageSize,
    ).not.toBeNull();
  });
});

describe("fullness to amount (AC2, AC3, AC4, T009-D4)", () => {
  it("a band with a known size gives the exact estimate, labelled estimated", async () => {
    const item = await make("Flour AC2", { fullness: "half", packageSize: "1 kg" });
    expect(item.quantity).toMatchObject({
      value: "500",
      unit: "g",
      confidence: "estimated",
      fullness: "half",
      issues: [],
    });
    const low = await as(a).pantry.update({ id: item.id, fullness: "low" });
    expect(low.item.quantity.value).toBe("200");
    const empty = await as(a).pantry.update({ id: item.id, fullness: "empty" });
    expect(empty.item.quantity.value).toBe("0");
    expect(empty.item.archived).toBe(false);
    await expectFoldEqualsStored(a, item.id);
  });

  it("without a size no number is invented (AC3), then setting a size produces the estimate", async () => {
    const item = await make("Flour AC3", { fullness: "half" });
    expect(item.quantity).toMatchObject({ value: null, fullness: "half" });
    const sized = await as(a).pantry.update({ id: item.id, packageSize: "2 kg" });
    expect(sized.item.quantity).toMatchObject({ value: "1000", confidence: "estimated" });
  });

  it("a size change recomputes a derived amount but never an exact or typed one", async () => {
    const derived = await make("Derived", { fullness: "half", packageSize: "1 kg" });
    expect(
      (await as(a).pantry.update({ id: derived.id, packageSize: "2 kg" })).item.quantity.value,
    ).toBe("1000");
    const exact = await make("Exact", { amount: "700 g", packageSize: "1 kg" });
    expect(
      (await as(a).pantry.update({ id: exact.id, packageSize: "2 kg" })).item.quantity.value,
    ).toBe("700");
    const typed = await make("Typed", { amount: "about 500 g", packageSize: "1 kg" });
    const after = await as(a).pantry.update({ id: typed.id, packageSize: "2 kg" });
    expect(after.item.quantity).toMatchObject({
      value: "500",
      confidence: "estimated",
      fullness: "unknown",
    });
  });

  it("clearing the size removes the estimate, guesses nothing, and is undoable", async () => {
    const item = await make("Clear", { fullness: "half", packageSize: "1 kg" });
    const cleared = await as(a).pantry.update({ id: item.id, packageSize: "" });
    expect(cleared.item.quantity).toMatchObject({
      value: null,
      unit: null,
      fullness: "half",
      issues: ["package_size_unknown"],
    });
    await as(a).pantry.undo({ eventId: cleared.eventId! });
    const back = await get(a, item.id);
    expect(back.quantity.value).toBe("500");
    expect(back.packageSize?.value).toBe("1000");
    await expectFoldEqualsStored(a, item.id);
  });

  it("a band over a numeric amount needs the acknowledgement; nothing changes without it (T009-D4)", async () => {
    for (const amount of ["700 g", "about 700 g"]) {
      const item = await make(`Ack ${amount}`, { amount, packageSize: "1 kg" });
      const before = await snapshot();
      await expect(as(a).pantry.update({ id: item.id, fullness: "half" })).rejects.toMatchObject({
        message: "REPLACE_EXACT_ACK_REQUIRED",
      });
      expect(await snapshot()).toEqual(before);
      const done = await as(a).pantry.update({
        id: item.id,
        fullness: "half",
        acknowledgeReplaceExact: true,
      });
      expect(done.item.quantity).toMatchObject({ value: "500", confidence: "estimated" });
      // Undo restores the exact amount.
      await as(a).pantry.undo({ eventId: done.eventId! });
      expect((await get(a, item.id)).quantity.value).toBe("700");
    }
  });

  it("an unneeded acknowledgement is ignored; without a size an exact amount stays exact", async () => {
    const free = await make("Ack free", { packageSize: "1 kg" });
    expect(
      (await as(a).pantry.update({ id: free.id, fullness: "half", acknowledgeReplaceExact: true }))
        .item.quantity.value,
    ).toBe("500");
    const exact = await make("No size", { amount: "700 g" });
    const r = await as(a).pantry.update({ id: exact.id, fullness: "half" });
    expect(r.item.quantity.value).toBe("700");
    expect(r.eventId).toBeNull();
  });

  it("an amount wins over a band in the same call", async () => {
    const item = await make("Amount wins", { packageSize: "1 kg" });
    const r = await as(a).pantry.update({ id: item.id, amount: "300 g", fullness: "half" });
    expect(r.item.quantity).toMatchObject({ value: "300", confidence: "confirmed" });
  });

  it("stepping an estimate with +/- ends its derivation so a later size change cannot overwrite it", async () => {
    const item = await make("Step", { fullness: "half", packageSize: "1 kg" });
    await as(a).pantry.adjust({ id: item.id, direction: "up" });
    const stepped = await get(a, item.id);
    expect(stepped.quantity.fullness).toBe("unknown");
    const kept = await as(a).pantry.update({ id: item.id, packageSize: "2 kg" });
    expect(kept.item.quantity.value).toBe(stepped.quantity.value);
  });
});

describe("estimates stay out of cooking and are never called enough (AC6, AC7)", () => {
  async function recipeFor(lines: [string, string, string][]) {
    const made = await as(a).recipes.create({
      title: `Estimates ${key().slice(0, 6)}`,
      baseServings: 4,
      ingredients: lines.map(([amount, name, ingredientId]) => ({ amount, name, ingredientId })),
      steps: ["Cook it."],
    });
    const p = await as(a).cooking.preview({ recipeId: made.id });
    return { id: made.id, versionId: p.recipeVersionId };
  }

  it("cooking.confirm refuses a fullness-derived amount and writes nothing", async () => {
    const flour = (
      await as(a).pantry.create({
        name: "Flour cook",
        amount: "",
        locationId: locA,
        ingredientId: "all-purpose-flour",
        fullness: "mostly_full",
        packageSize: "1 kg",
      } as never)
    ).item;
    expect(flour.quantity.value).toBe("750");
    const r = await recipeFor([["200 g", "flour", "all-purpose-flour"]]);
    const preview = await as(a).cooking.preview({ recipeId: r.id });
    expect(preview.lines[0]!.kind).toBe("uncertain");
    expect(preview.lines[0]!.preselected).toBe(false);
    const before = await snapshot();
    await expect(
      as(a).cooking.confirm({
        idempotencyKey: key(),
        recipeVersionId: r.versionId,
        servings: 4,
        allocations: [{ position: 1, pantryItemId: flour.id, value: "200", unit: "g" }],
      }),
    ).rejects.toMatchObject({ message: "NOT_DEDUCTIBLE" });
    expect(await snapshot()).toEqual(before);
  });

  it("a confirmed and an estimated ingredient together: only the confirmed one is deductible", async () => {
    const rice = (
      await as(a).pantry.create({
        name: "Rice mix",
        amount: "2 kg",
        locationId: locA,
        ingredientId: "white-rice",
      })
    ).item;
    const flour = (
      await as(a).pantry.create({
        name: "Flour mix",
        amount: "",
        locationId: locA,
        ingredientId: "all-purpose-flour",
        fullness: "half",
        packageSize: "1 kg",
      } as never)
    ).item;
    const r = await recipeFor([
      ["500 g", "rice", "white-rice"],
      ["200 g", "flour", "all-purpose-flour"],
    ]);
    const preview = await as(a).cooking.preview({ recipeId: r.id });
    expect(preview.lines.map((l) => l.kind)).toEqual(["deduct", "uncertain"]);
    const before = await snapshot();
    await expect(
      as(a).cooking.confirm({
        idempotencyKey: key(),
        recipeVersionId: r.versionId,
        servings: 4,
        allocations: [
          { position: 1, pantryItemId: rice.id, value: "500", unit: "g" },
          { position: 2, pantryItemId: flour.id, value: "200", unit: "g" },
        ],
      }),
    ).rejects.toMatchObject({ message: "NOT_DEDUCTIBLE" });
    expect(await snapshot()).toEqual(before);
  });

  it("matching says probably, not enough, for an estimated amount", async () => {
    await as(a).pantry.create({
      name: "Spaghetti est",
      amount: "",
      locationId: locA,
      ingredientId: "spaghetti",
      fullness: "mostly_full",
      packageSize: "1 kg",
    } as never);
    const r = await recipeFor([["500 g", "spaghetti", "spaghetti"]]);
    const m = await as(a).suggestions.explain({ id: r.id });
    expect(JSON.stringify(m)).toMatch(/approximate|Probably/);
    expect(JSON.stringify(m)).not.toMatch(/Enough: needs/);
  });
});

describe("reconcile (AC9 to AC14)", () => {
  const stamp = (item: { updatedAt: string }) => item.updatedAt;

  it("confirm keeps a numeric amount and makes it exact; one correct event; undoable", async () => {
    const item = await make("Confirm", { amount: "about 500 g" });
    const r = await as(a).pantry.reconcile({
      id: item.id,
      expectedUpdatedAt: stamp(item),
      action: { kind: "confirm" },
    });
    expect(r.item.quantity).toMatchObject({
      value: "500",
      confidence: "confirmed",
      fullness: "unknown",
      issues: [],
    });
    const ev = await trail(item.id);
    expect(ev.at(-1)!.event_type).toBe("correct");
    expect(ev.at(-1)!.occurred_at).toBe(ev.at(-1)!.updated);
    await expectFoldEqualsStored(a, item.id);
    await as(a).pantry.undo({ eventId: r.eventId! });
    expect((await get(a, item.id)).quantity.confidence).toBe("estimated");
    await expectFoldEqualsStored(a, item.id);
  });

  it("confirm is refused without a number or a unit, and writes nothing", async () => {
    for (const [name, amount] of [
      ["No number", ""],
      ["Band only", "half a bag"],
      ["Unitless", "6"],
    ] as const) {
      const item = await make(`Confirm ${name}`, { amount });
      const before = await snapshot();
      await expect(
        as(a).pantry.reconcile({
          id: item.id,
          expectedUpdatedAt: stamp(item),
          action: { kind: "confirm" },
        }),
      ).rejects.toMatchObject({ message: "NOT_CONFIRMABLE" });
      expect(await snapshot()).toEqual(before);
    }
  });

  it("a confirm that changes nothing writes no event", async () => {
    const item = await make("Already exact", { amount: "500 g" });
    const before = await snapshot();
    const r = await as(a).pantry.reconcile({
      id: item.id,
      expectedUpdatedAt: stamp(item),
      action: { kind: "confirm" },
    });
    expect(r.eventId).toBeNull();
    expect(await snapshot()).toEqual(before);
  });

  it("adjust takes an exact amount or a band (with size), and refuses nonsense", async () => {
    const item = await make("Adjust", { amount: "about 500 g", packageSize: "1 kg" });
    await expect(
      as(a).pantry.reconcile({
        id: item.id,
        expectedUpdatedAt: stamp(item),
        action: { kind: "adjust", amount: "lots" },
      }),
    ).rejects.toMatchObject({ message: "AMOUNT_INVALID" });
    await expect(
      as(a).pantry.reconcile({
        id: item.id,
        expectedUpdatedAt: stamp(item),
        action: { kind: "adjust", amount: "2 cups" },
      }),
    ).rejects.toMatchObject({ message: "PACKAGE_SIZE_UNIT_MISMATCH" });
    await expect(
      as(a).pantry.reconcile({
        id: item.id,
        expectedUpdatedAt: stamp(item),
        action: { kind: "adjust", fullness: "low" },
      }),
    ).rejects.toMatchObject({ message: "REPLACE_EXACT_ACK_REQUIRED" });
    const exact = await as(a).pantry.reconcile({
      id: item.id,
      expectedUpdatedAt: stamp(item),
      action: { kind: "adjust", amount: "450 g" },
    });
    expect(exact.item.quantity).toMatchObject({ value: "450", confidence: "confirmed" });
    const band = await as(a).pantry.reconcile({
      id: item.id,
      expectedUpdatedAt: exact.item.updatedAt,
      action: { kind: "adjust", fullness: "low", acknowledgeReplaceExact: true },
    });
    expect(band.item.quantity).toMatchObject({ value: "200", confidence: "estimated" });
    await expectFoldEqualsStored(a, item.id);
  });

  it("adjust by band on an exact amount without a size is refused", async () => {
    const item = await make("No size band", { amount: "500 g" });
    await expect(
      as(a).pantry.reconcile({
        id: item.id,
        expectedUpdatedAt: stamp(item),
        action: { kind: "adjust", fullness: "low", acknowledgeReplaceExact: true },
      }),
    ).rejects.toMatchObject({ message: "PACKAGE_SIZE_REQUIRED" });
  });

  it("mark empty is zero (or a known empty without a unit), stays active, and is a correct event", async () => {
    const withUnit = await make("Empty unit", { amount: "500 g" });
    const r = await as(a).pantry.reconcile({
      id: withUnit.id,
      expectedUpdatedAt: stamp(withUnit),
      action: { kind: "empty" },
    });
    expect(r.item.quantity).toMatchObject({
      value: "0",
      unit: "g",
      fullness: "empty",
      confidence: "confirmed",
    });
    expect(r.item.archived).toBe(false);
    const noUnit = await make("Empty none", { amount: "half a bag" });
    const r2 = await as(a).pantry.reconcile({
      id: noUnit.id,
      expectedUpdatedAt: stamp(noUnit),
      action: { kind: "empty" },
    });
    expect(r2.item.quantity).toMatchObject({
      value: null,
      fullness: "empty",
      confidence: "confirmed",
    });
    await expectFoldEqualsStored(a, withUnit.id);
    await expectFoldEqualsStored(a, noUnit.id);
  });

  it("a stale screen cannot overwrite, and a double press writes once (AC14)", async () => {
    const item = await make("Stale", { amount: "about 500 g" });
    const token = stamp(item);
    const first = await as(a).pantry.reconcile({
      id: item.id,
      expectedUpdatedAt: token,
      action: { kind: "adjust", amount: "400 g" },
    });
    const before = await snapshot();
    await expect(
      as(a).pantry.reconcile({
        id: item.id,
        expectedUpdatedAt: token,
        action: { kind: "adjust", amount: "400 g" },
      }),
    ).rejects.toMatchObject({ code: "CONFLICT", message: "STALE" });
    expect(await snapshot()).toEqual(before);
    expect(first.item.quantity.value).toBe("400");
    const other = await make("Other item", { amount: "1 kg" });
    await expect(
      as(a).pantry.reconcile({
        id: item.id,
        expectedUpdatedAt: other.updatedAt,
        action: { kind: "confirm" },
      }),
    ).rejects.toMatchObject({ message: "STALE" });
    // Pin the R4 limit: the comparison is on whole milliseconds.
    expect(new Date(token).getTime() % 1).toBe(0);
  });

  it("refuses archived items and gives foreign and unknown ids the same answer", async () => {
    const item = await make("Archived R");
    await as(a).pantry.archive({ id: item.id });
    await expect(
      as(a).pantry.reconcile({
        id: item.id,
        expectedUpdatedAt: new Date().toISOString(),
        action: { kind: "empty" },
      }),
    ).rejects.toMatchObject({ message: "ARCHIVED" });
    const theirs = await make("Theirs", { who: b, loc: locB });
    const unknown = crypto.randomUUID();
    const err = async (id: string) =>
      as(a)
        .pantry.reconcile({
          id,
          expectedUpdatedAt: new Date().toISOString(),
          action: { kind: "empty" },
        })
        .catch((e: { code: string; message: string }) => ({ code: e.code, message: e.message }));
    expect(await err(theirs.id)).toEqual(await err(unknown));
    expect((await get(b, theirs.id)).quantity).toEqual(theirs.quantity);
  });

  it("reconcile after a cook refuses the cook's undo; a cook after a reconcile sees the new amount", async () => {
    const rice = (
      await as(a).pantry.create({
        name: "Rice rc",
        amount: "3 kg",
        locationId: locA,
        ingredientId: "white-rice",
      })
    ).item;
    const made = await as(a).recipes.create({
      title: `Rc ${key().slice(0, 6)}`,
      baseServings: 4,
      ingredients: [{ amount: "500 g", name: "rice", ingredientId: "white-rice" }],
      steps: ["Cook."],
    });
    const v = (await as(a).cooking.preview({ recipeId: made.id })).recipeVersionId;
    const cook = await as(a).cooking.confirm({
      idempotencyKey: key(),
      recipeVersionId: v,
      servings: 4,
      allocations: [{ position: 1, pantryItemId: rice.id, value: "500", unit: "g" }],
    });
    const cur = await get(a, rice.id);
    await as(a).pantry.reconcile({
      id: rice.id,
      expectedUpdatedAt: cur.updatedAt,
      action: { kind: "adjust", amount: "2.4 kg" },
    });
    await expect(as(a).cooking.undo({ id: cook.record.id })).rejects.toMatchObject({
      message: "NOT_LATEST",
    });
    const second = await as(a).cooking.confirm({
      idempotencyKey: key(),
      recipeVersionId: v,
      servings: 4,
      allocations: [{ position: 1, pantryItemId: rice.id, value: "500", unit: "g" }],
    });
    expect(second.record.deductions[0]).toMatchObject({ pantryItemId: rice.id });
    expect((await get(a, rice.id)).quantity.value).toBe("1900");
    await expectFoldEqualsStored(a, rice.id);
  });
});

describe("review list and views write nothing (AC8, AC9, AC12)", () => {
  it("orders approximate first, reports last change, and leaves every row and event untouched", async () => {
    const exact = await make("Review exact", { amount: "1 kg" });
    const approx = await make("Review approx", { amount: "about 1 kg" });
    const none = await make("Review none", { amount: "" });
    const gone = await make("Review gone", { amount: "1 kg" });
    await as(a).pantry.archive({ id: gone.id });
    const before = await snapshot();
    const list = await as(a).pantry.reviewList();
    const names = list.map((i) => i.name);
    expect(names).not.toContain("Review gone");
    const pos = (n: string) => names.indexOf(n);
    expect(Math.max(pos("Review approx"), pos("Review none"))).toBeLessThan(pos("Review exact"));
    expect(list.find((i) => i.id === exact.id)).toMatchObject({ needsReview: false });
    expect(list.find((i) => i.id === approx.id)).toMatchObject({ needsReview: true });
    expect(list.find((i) => i.id === none.id)!.lastChangedAt).toBeTruthy();
    expect(await snapshot()).toEqual(before);
    // Another household sees none of it.
    expect((await as(b).pantry.reviewList()).map((i) => i.name)).not.toContain("Review exact");
  });

  it("the old list and a view add nothing, and old items start with no package size", async () => {
    const before = await snapshot();
    const all = await as(a).pantry.list({ includeArchived: true });
    expect(all.length).toBeGreaterThan(0);
    expect(await snapshot()).toEqual(before);
    expect(all.find((i) => i.name === "Review exact")!.packageSize).toBeNull();
  });
});

describe("event ordering for the new writes (HV-1 rule, deterministic)", () => {
  it("a reconcile that queued behind an edit sorts after it, and the trail folds to the stored state", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(Date.UTC(2031, 0, 1, 12)));
    const item = await make("Order R", { amount: "about 500 g", packageSize: "1 kg" });
    vi.setSystemTime(new Date(Date.now() + 1000));
    const edit = await as(a).pantry.update({ id: item.id, notes: "edited" });
    vi.setSystemTime(new Date(Date.now() + 1000));
    const rec = await as(a).pantry.reconcile({
      id: item.id,
      expectedUpdatedAt: edit.item.updatedAt,
      action: { kind: "confirm" },
    });
    const ev = await trail(item.id);
    expect(ev.map((e) => e.event_type)).toEqual(["add", "correct", "correct"]);
    expect(ev.at(-1)!.id).toBe(rec.eventId);
    await expectFoldEqualsStored(a, item.id);
  });
});
