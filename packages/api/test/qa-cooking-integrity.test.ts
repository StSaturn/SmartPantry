// Independent QA probes (owner: Independent QA): the API after the integrity redesign (migration 0007
// rewritten). Normal confirm, replay, and undo must stay atomic with the new cooking_deductions rows,
// including when the database refuses the commit. Failure injection uses triggers created on the
// test database only; no product code is changed.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { createCaller } from "../src";

let t: TestDb;
const as = (authUserId: string) =>
  createCaller({ db: t.db, session: { status: "active", authUserId } });
const rows = async <T>(q: string) => (await t.pg.query<T>(q)).rows;
const key = () => crypto.randomUUID();
const n = async (table: string, where = "true") =>
  (await rows<{ n: number }>(`select count(*)::int n from ${table} where ${where}`))[0]!.n;
const qty = async (id: string) =>
  (
    await rows<{ v: string }>(`select quantity_value::text v from pantry_items where id = '${id}'`)
  )[0]!.v;
const snap = async () => ({
  cooks: await n("cooking_records"),
  deductions: await n("cooking_deductions"),
  events: await n("inventory_events"),
  consumes: await n("inventory_events", "event_type = 'consume'"),
  corrections: await n("inventory_events", "event_type = 'correct'"),
});

let user: string;
let w: ReturnType<typeof as>;
let rice: string;
let butter: string;
let versionId: string;

beforeAll(async () => {
  t = await createTestDb();
  user = await createAuthUser(t.pg, "qa-int-api");
  w = as(user);
  await w.account.bootstrap();
  const loc = (await w.storage.list())[0]!.id;
  const mk = async (name: string, amount: string, ing: string) =>
    (await w.pantry.create({ name, amount, locationId: loc, ingredientId: ing })).item.id;
  rice = await mk("Rice", "5 kg", "white-rice");
  butter = await mk("Butter", "1 kg", "butter");
  const made = await w.recipes.create({
    title: "QA integrity",
    baseServings: 4,
    ingredients: [
      { amount: "500 g", name: "rice", ingredientId: "white-rice" },
      { amount: "100 g", name: "butter", ingredientId: "butter" },
    ],
    steps: ["Cook it."],
  });
  versionId = (await w.cooking.preview({ recipeId: made.id })).recipeVersionId;
});
afterAll(() => t.pg.close());

const confirm = (allocs: [number, string, string][], idempotencyKey = key()) =>
  w.cooking.confirm({
    idempotencyKey,
    recipeVersionId: versionId,
    servings: 4,
    allocations: allocs.map(([position, pantryItemId, value]) => ({
      position,
      pantryItemId,
      value,
      unit: "g" as const,
    })),
  });

describe("QA integrity via the API", () => {
  it("confirm writes one deduction per item that matches its consume event and the pantry; replay writes nothing", async () => {
    const before = await snap();
    const k = key();
    const out = await confirm(
      [
        [1, rice, "500"],
        [2, butter, "100"],
      ],
      k,
    );
    const after = await snap();
    expect(after.cooks).toBe(before.cooks + 1);
    expect(after.deductions).toBe(before.deductions + 2);
    expect(after.consumes).toBe(before.consumes + 2);
    const d = await rows<{
      item: string;
      b: string;
      a: string;
      unit: string;
      cons: string;
      rev: string | null;
    }>(
      `select pantry_item_id item, before_value::text b, after_value::text a, unit, consume_event_id cons, revert_event_id rev
         from cooking_deductions where cooking_record_id = '${out.record.id}' order by pantry_item_id`,
    );
    expect(d).toHaveLength(2);
    for (const row of d) {
      expect(row.rev).toBeNull();
      expect(row.unit).toBe("g");
      expect(await qty(row.item)).toBe(row.a);
      const ev = await rows<{ t: string; item: string; a: string }>(
        `select event_type t, pantry_item_id item, payload->'after'->'quantity'->>'value' a from inventory_events where id = '${row.cons}'`,
      );
      expect(ev[0]).toEqual({ t: "consume", item: row.item, a: row.a });
    }
    const again = await confirm(
      [
        [2, butter, "100"],
        [1, rice, "500"],
      ],
      k,
    );
    expect(again).toMatchObject({ replayed: true, record: { id: out.record.id } });
    expect(await snap()).toEqual(after);
  });

  it("undo links every deduction to its correct event, restores exactly, and a replay after undo changes nothing", async () => {
    const k = key();
    const cook = await confirm(
      [
        [1, rice, "250"],
        [2, butter, "50"],
      ],
      k,
    );
    const riceBefore = await qty(rice);
    const mid = await snap();
    const out = await w.cooking.undo({ id: cook.record.id });
    expect(out.changed).toBe(true);
    const after = await snap();
    expect(after.corrections).toBe(mid.corrections + 2);
    expect(after.deductions).toBe(mid.deductions);
    const links = await rows<{ n: number }>(
      `select count(*)::int n from cooking_deductions d join inventory_events r on r.id = d.revert_event_id
        where d.cooking_record_id = '${cook.record.id}' and r.event_type = 'correct' and r.reverts_event_id = d.consume_event_id and r.pantry_item_id = d.pantry_item_id`,
    );
    expect(links[0]!.n).toBe(2);
    expect(Number(await qty(rice))).toBe(Number(riceBefore) + 250);
    expect(
      (
        await confirm(
          [
            [1, rice, "250"],
            [2, butter, "50"],
          ],
          k,
        )
      ).replayed,
    ).toBe(true);
    expect((await w.cooking.undo({ id: cook.record.id })).changed).toBe(false);
    expect(await snap()).toEqual(after);
  });

  it("item-level undo is blocked for both a cook's consume event and its correction, by deduction reference", async () => {
    const cook = await confirm([[1, rice, "10"]]);
    const consume = (
      await rows<{ id: string }>(
        `select consume_event_id id from cooking_deductions where cooking_record_id = '${cook.record.id}'`,
      )
    )[0]!.id;
    await expect(w.pantry.undo({ eventId: consume })).rejects.toMatchObject({
      message: "USE_COOK_UNDO",
    });
    await w.cooking.undo({ id: cook.record.id });
    const rev = (
      await rows<{ id: string }>(
        `select revert_event_id id from cooking_deductions where cooking_record_id = '${cook.record.id}'`,
      )
    )[0]!.id;
    await expect(w.pantry.undo({ eventId: rev })).rejects.toMatchObject({
      message: "USE_COOK_UNDO",
    });
  });

  it("a commit-time refusal by the database leaves nothing behind and frees the idempotency key (confirm)", async () => {
    await t.pg.exec(`
      create function public.qa_fail() returns trigger language plpgsql as $$ begin raise exception 'qa injected commit failure'; end $$;
      create constraint trigger qa_commit_fail after insert on public.cooking_deductions
        deferrable initially deferred for each row execute function public.qa_fail();`);
    const before = await snap();
    const k = key();
    await expect(confirm([[1, rice, "10"]], k)).rejects.toSatisfy((e: unknown) =>
      /qa injected/.test(String((e as { cause?: unknown }).cause ?? e)),
    );
    expect(await snap()).toEqual(before);
    await t.pg.exec("drop trigger qa_commit_fail on public.cooking_deductions");
    await expect(confirm([[1, rice, "10"]], k)).resolves.toMatchObject({ replayed: false });
  });

  it("a commit-time refusal during undo leaves the cook, the pantry, and the events untouched", async () => {
    const cook = await confirm([
      [1, rice, "20"],
      [2, butter, "20"],
    ]);
    await t.pg.exec(`
      create constraint trigger qa_undo_fail after update on public.cooking_records
        deferrable initially deferred for each row execute function public.qa_fail();`);
    const before = await snap();
    const riceNow = await qty(rice);
    const butterNow = await qty(butter);
    await expect(w.cooking.undo({ id: cook.record.id })).rejects.toSatisfy((e: unknown) =>
      /qa injected/.test(String((e as { cause?: unknown }).cause ?? e)),
    );
    expect(await snap()).toEqual(before);
    expect([await qty(rice), await qty(butter)]).toEqual([riceNow, butterNow]);
    expect(await n("cooking_records", `id = '${cook.record.id}' and undone_at is null`)).toBe(1);
    expect(
      await n(
        "cooking_deductions",
        `cooking_record_id = '${cook.record.id}' and revert_event_id is not null`,
      ),
    ).toBe(0);
    await t.pg.exec("drop trigger qa_undo_fail on public.cooking_records");
    expect((await w.cooking.undo({ id: cook.record.id })).changed).toBe(true);
  });

  it("an error in the middle of confirm (after the first deduction) rolls back the deductions too", async () => {
    // Second item named in the request does not exist: the first item was already written.
    const before = await snap();
    const ghost = "00000000-0000-4000-8000-0000000000aa";
    await expect(
      confirm([
        [1, rice, "10"],
        [2, ghost, "10"],
      ]),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await snap()).toEqual(before);
  });

  it("cooking.get reports deductions from the deduction rows, never from events another cook wrote", async () => {
    const one = await confirm([[1, rice, "5"]]);
    const two = await confirm([[1, rice, "7"]]);
    const g1 = await w.cooking.get({ id: one.record.id });
    const g2 = await w.cooking.get({ id: two.record.id });
    expect(g1.deductions).toHaveLength(1);
    expect(g2.deductions).toHaveLength(1);
    expect(g1.deductions[0]!.eventId).not.toBe(g2.deductions[0]!.eventId);
    expect(g1.canUndo).toBe(false);
    expect(g2.canUndo).toBe(true);
  });
});
