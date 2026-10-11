import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations");

export interface Migration {
  name: string;
  up: string;
  down: string;
}

/** Reads checked-in SQL migrations in order. Each has a paired `.down.sql`. */
export function loadMigrations(): Migration[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".sql") && !f.endsWith(".down.sql"))
    .sort()
    .map((f) => ({
      name: f.replace(/\.sql$/, ""),
      up: readFileSync(join(dir, f), "utf8"),
      down: readFileSync(join(dir, f.replace(/\.sql$/, ".down.sql")), "utf8"),
    }));
}
