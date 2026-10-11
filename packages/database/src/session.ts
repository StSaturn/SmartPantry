import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * Runs `fn` in a transaction that behaves like a Supabase request from the
 * signed-in user: role `authenticated` and JWT claims carrying only the user's
 * auth id. Row-level security therefore applies to every query inside `fn`,
 * even when the underlying connection is privileged. Settings are transaction
 * local and cannot leak between requests.
 */
export async function withUserScope<T>(
  db: Db,
  authUserId: string,
  fn: (tx: Db) => Promise<T>,
): Promise<T> {
  const claims = JSON.stringify({ sub: authUserId, role: "authenticated" });
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('role', 'authenticated', true), set_config('request.jwt.claims', ${claims}, true)`,
    );
    return fn(tx as unknown as Db);
  });
}

export interface ProvisionedAccount {
  profileId: string;
  householdId: string;
}

/** Idempotent first-sign-in provisioning; see private.provision_account(). */
export async function provisionAccount(tx: Db): Promise<ProvisionedAccount> {
  const result = await tx.execute<{ profile_id: string; household_id: string }>(
    sql`select profile_id, household_id from private.provision_account()`,
  );
  const rows = Array.isArray(result) ? result : (result as { rows: unknown[] }).rows;
  const row = rows[0] as { profile_id: string; household_id: string } | undefined;
  if (!row) throw new Error("provisioning returned no row");
  return { profileId: row.profile_id, householdId: row.household_id };
}
