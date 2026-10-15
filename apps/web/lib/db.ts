import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@smartpantry/database";
import type { Db } from "@smartpantry/database";
import { databaseUrl } from "./env";

let cached: Db | undefined;

/**
 * Privileged connection. Request code never queries on it directly: the API
 * wraps every procedure in `withUserScope`, which drops to the `authenticated`
 * role so row-level security applies. The one reviewed exception (Task 011) is
 * the barcode catalog: `packages/database/src/catalog-store.ts` runs three fixed,
 * single-statement catalog function calls on this connection, outside any
 * transaction, through the narrowed lookup context of the API.
 */
export function getDb(): Db {
  if (!cached) {
    // prepare:false keeps this compatible with Supabase's transaction pooler.
    const client = postgres(databaseUrl(), { prepare: false, max: 5 });
    cached = drizzle(client, { schema }) as unknown as Db;
  }
  return cached;
}
