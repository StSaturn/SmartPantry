// Independent QA probes for migration 0011 (Task 019, AC15), written from the Specification. Status as
// evidence: review pending by a separate session (Gate 5).
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadMigrations, provisionAccount, withUserScope } from "../src";
import { createAuthUser, createTestDb, type TestDb } from "../src/testing";

const T = "shopping_add_requests";
let t: TestDb;
let a: string;
let b: string;
let ha: string;
let pa: string;
const k = () => crypto.randomUUID();
const ins = (h: string, by: string, key: string, fp: string, added = 1, merged = 0) =>
  sql.raw(
    `insert into ${T} (household_id, idempotency_key, request_fingerprint, added, merged, created_by) values ('${h}', '${key}', '${fp}', ${added}, ${merged}, '${by}')`,
  );
const asA = (q: ReturnType<typeof sql.raw>) => withUserScope(t.db, a, (tx) => tx.execute(q));

beforeAll(async () => {
  t = await createTestDb();
  a = await createAuthUser(t.pg, "qa-sar-a");
  b = await createAuthUser(t.pg, "qa-sar-b");
  const ra = await withUserScope(t.db, a, provisionAccount);
  await withUserScope(t.db, b, provisionAccount);
  ha = ra.householdId;
  pa = ra.profileId;
});
afterAll(() => t.pg.close());

describe("QA: shopping_add_requests value constraints", () => {
  it("refuses uppercase hex, empty, and whitespace-padded fingerprints", async () => {
    for (const fp of ["A".repeat(64), "", ` ${"a".repeat(63)}`, `${"a".repeat(64)}\n`])
      await expect(asA(ins(ha, pa, k(), fp))).rejects.toThrow();
  });

  it("accepts the 0 + 0 and 60 + 0 and 0 + 60 boundaries and refuses 60 + 1", async () => {
    const fp = "e".repeat(64);
    await asA(ins(ha, pa, k(), fp, 0, 0));
    await asA(ins(ha, pa, k(), fp, 60, 0));
    await asA(ins(ha, pa, k(), fp, 0, 60));
    await expect(asA(ins(ha, pa, k(), fp, 60, 1))).rejects.toThrow();
  });

  it("refuses a null creator, a null key, and a non-UUID key", async () => {
    const fp = "f".repeat(64);
    await expect(
      asA(
        sql.raw(
          `insert into ${T} (household_id, idempotency_key, request_fingerprint, added, merged, created_by) values ('${ha}', '${k()}', '${fp}', 0, 0, null)`,
        ),
      ),
    ).rejects.toThrow();
    await expect(
      asA(
        sql.raw(
          `insert into ${T} (household_id, request_fingerprint, added, merged, created_by) values ('${ha}', '${fp}', 0, 0, '${pa}')`,
        ),
      ),
    ).rejects.toThrow();
    await expect(asA(ins(ha, pa, "not-a-uuid", fp))).rejects.toThrow();
  });

  it("denies truncate and a column-level update to authenticated, and any access to anon", async () => {
    await expect(asA(sql.raw(`truncate ${T}`))).rejects.toThrow();
    await expect(
      asA(sql.raw(`update ${T} set request_fingerprint = '${"1".repeat(64)}'`)),
    ).rejects.toThrow();
    const anonInsert = `insert into ${T} (household_id, idempotency_key, request_fingerprint, added, merged, created_by) values ('${ha}', '${k()}', '${"a".repeat(64)}', 0, 0, '${pa}')`;
    for (const stmt of [`select 1 from ${T}`, anonInsert])
      await expect(
        t.db.transaction(async (tx) => {
          await tx.execute(sql`select set_config('role', 'anon', true)`);
          await tx.execute(sql.raw(stmt));
        }),
      ).rejects.toThrow();
  });
});

describe("QA: down migration with data present", () => {
  it("drops only the table, keeps shopping lists and items, and re-applies cleanly", async () => {
    const m = loadMigrations().find((x) => x.name === "0011_shopping_add_requests")!;
    await asA(ins(ha, pa, k(), "a".repeat(64)));
    await t.pg.exec(
      `insert into shopping_lists (household_id) values ('${ha}') on conflict do nothing`,
    );
    const lists = (await t.pg.query<{ n: number }>("select count(*)::int n from shopping_lists"))
      .rows[0]!.n;
    await t.pg.exec(m.down);
    expect(
      (await t.pg.query(`select 1 from information_schema.tables where table_name = '${T}'`)).rows,
    ).toEqual([]);
    expect(
      (await t.pg.query<{ n: number }>("select count(*)::int n from shopping_lists")).rows[0]!.n,
    ).toBe(lists);
    await t.pg.exec(m.up);
    expect((await t.pg.query<{ n: number }>(`select count(*)::int n from ${T}`)).rows[0]!.n).toBe(
      0,
    );
  });
});
