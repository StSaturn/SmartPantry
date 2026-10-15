import { eq, sql } from "drizzle-orm";
import { catalogProducts } from "./schema";
import type { Db } from "./session";

// ---------------------------------------------------------------------------
// Task 011: the ONE module that calls the privileged private.catalog_* functions.
//
// The functions have an empty EXECUTE grant list, so only the server's existing privileged
// connection (the owner role) can run them. Every call here is a single autocommit statement
// made OUTSIDE withUserScope: never pass a transaction that holds the signed-in user's role,
// and never call these from request code except through the lookup service. A structural test
// fails if any other source file mentions them.
// ---------------------------------------------------------------------------

export type ReserveOutcome = "ok" | "tripped" | "household_cap" | "global_cap";

export interface StoreProductInput {
  gtin14: string;
  status: "found" | "not_found";
  provider: string;
  sourceId: string | null;
  name: string | null;
  brand: string | null;
  packageText: string | null;
  packageValue: string | null;
  packageUnit: "g" | "ml" | null;
  sourceModifiedOn: string | null;
  observedAt: Date;
  expiresAt: Date;
}

export interface CatalogRow {
  gtin14: string;
  status: "found" | "not_found";
  provider: string;
  sourceId: string | null;
  name: string | null;
  brand: string | null;
  packageText: string | null;
  packageValue: string | null;
  packageUnit: "g" | "ml" | null;
  sourceModifiedOn: string | null;
  observedAt: Date;
  expiresAt: Date;
}

function firstRow<T>(result: unknown): T | undefined {
  const rows = Array.isArray(result) ? result : (result as { rows: unknown[] }).rows;
  return rows[0] as T | undefined;
}

/** Atomically takes one provider call from the household cap and the global hourly budget. */
export async function reserveLookup(
  db: Db,
  args: { householdId: string; now: Date; householdCap: number; globalCap: number },
): Promise<ReserveOutcome> {
  const result = await db.execute(
    sql`select private.catalog_reserve(${args.householdId}::uuid, ${args.now.toISOString()}::timestamptz, ${args.householdCap}::integer, ${args.globalCap}::integer) as outcome`,
  );
  const outcome = firstRow<{ outcome: string }>(result)?.outcome;
  if (
    outcome !== "ok" &&
    outcome !== "tripped" &&
    outcome !== "household_cap" &&
    outcome !== "global_cap"
  ) {
    throw new Error("catalog reserve returned an unexpected value");
  }
  return outcome;
}

/** Refuses further provider calls for one hour after the provider answered 429. */
export async function tripBreaker(db: Db, now: Date): Promise<void> {
  await db.execute(sql`select private.catalog_trip(${now.toISOString()}::timestamptz)`);
}

/** Stores one normalized provider answer. Last write wins. Times are truncated to the UTC hour by the function. */
export async function storeProduct(db: Db, p: StoreProductInput): Promise<void> {
  await db.execute(
    sql`select private.catalog_store(
      ${p.gtin14}::text, ${p.status}::text, ${p.provider}::text, ${p.sourceId}::text, ${p.name}::text,
      ${p.brand}::text, ${p.packageText}::text, ${p.packageValue}::numeric, ${p.packageUnit}::text,
      ${p.sourceModifiedOn}::date, ${p.observedAt.toISOString()}::timestamptz,
      ${p.expiresAt.toISOString()}::timestamptz
    )`,
  );
}

/** Reads one cache row. Run it inside withUserScope: the authenticated SELECT grant is the read control. */
export async function findCatalogRow(tx: Db, gtin14: string): Promise<CatalogRow | null> {
  const rows = await tx.select().from(catalogProducts).where(eq(catalogProducts.gtin14, gtin14));
  return rows[0] ?? null;
}
