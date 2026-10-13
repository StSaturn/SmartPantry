import { TRPCError } from "@trpc/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { provisionAccount, type Db } from "@smartpantry/database";
import { createAuthUser, createTestDb, type TestDb } from "@smartpantry/database/testing";
import { authedProcedure, createCallerFactory, router } from "../src/trpc";

let t: TestDb;

// A router with procedures that write and then fail, to prove a failure rolls back.
const probe = router({
  writeThenFail: authedProcedure.mutation(async ({ ctx }) => {
    await provisionAccount(ctx.tx as Db);
    throw new TRPCError({ code: "CONFLICT", message: "PROBE_FAILED" });
  }),
  writeThenSucceed: authedProcedure.mutation(async ({ ctx }) => {
    await provisionAccount(ctx.tx as Db);
    return "ok";
  }),
});
const call = (authUserId: string) =>
  createCallerFactory(probe)({ db: t.db, session: { status: "active", authUserId } });
const profiles = async (authUserId: string) =>
  (
    await t.pg.query<{ n: number }>(
      `select count(*)::int n from user_profiles where auth_user_id = '${authUserId}'`,
    )
  ).rows[0]!.n;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(() => t.pg.close());

describe("procedure transactions", () => {
  it("roll back every write when a procedure fails, and return the same error", async () => {
    const u = await createAuthUser(t.pg, "tx-fail");
    await expect(call(u).writeThenFail()).rejects.toMatchObject({
      code: "CONFLICT",
      message: "PROBE_FAILED",
    });
    expect(await profiles(u)).toBe(0);
  });

  it("commit the writes when a procedure succeeds", async () => {
    const u = await createAuthUser(t.pg, "tx-ok");
    await expect(call(u).writeThenSucceed()).resolves.toBe("ok");
    expect(await profiles(u)).toBe(1);
  });
});
