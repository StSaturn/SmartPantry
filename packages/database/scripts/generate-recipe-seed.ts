import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCuratedRecipeSeedSql } from "../src/recipe-seed";

const target = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "migrations",
  "0005_seed_curated_recipes.sql",
);
writeFileSync(target, buildCuratedRecipeSeedSql());
console.log("wrote 0005_seed_curated_recipes.sql");
