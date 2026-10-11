import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { loadMigrations } from "../migrations";
import * as schema from "../schema";
import type { Db } from "../session";

const shim = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "supabase-shim.sql"),
  "utf8",
);

export interface TestDb {
  pg: PGlite;
  db: Db;
}

export async function createTestDb(): Promise<TestDb> {
  const pg = new PGlite();
  await pg.exec(shim);
  for (const m of loadMigrations()) await pg.exec(m.up);
  return { pg, db: drizzle(pg, { schema }) as unknown as Db };
}

/** Creates a fake auth user. Only reserved example.test addresses are used. */
export async function createAuthUser(pg: PGlite, label: string): Promise<string> {
  const res = await pg.query<{ id: string }>(
    "insert into auth.users (email) values ($1) returning id",
    [`${label}@example.test`],
  );
  return res.rows[0]!.id;
}
