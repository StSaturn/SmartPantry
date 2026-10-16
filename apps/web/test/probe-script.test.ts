import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// The hosted probe cannot run in CI, so its static contract is checked: every table it counts must exist
// in the migrations (a misspelled table aborted a hosted run before this test existed).
describe("hosted probe script (static)", () => {
  const script = readFileSync(resolve(process.cwd(), "scripts/bearer-probe.mjs"), "utf8");
  const migrations = resolve(process.cwd(), "../../packages/database/migrations");
  const created = new Set(
    readdirSync(migrations)
      .filter((f) => f.endsWith(".sql") && !f.endsWith(".down.sql"))
      .flatMap((f) =>
        [
          ...readFileSync(join(migrations, f), "utf8").matchAll(
            /create table\s+(?:if not exists\s+)?(public\.\w+)/gi,
          ),
        ].map((m) => m[1]!),
      ),
  );
  const tables = [
    ...(script.match(/const TABLES = \[([\s\S]*?)\];/)?.[1] ?? "").matchAll(/"([\w.]+)"/g),
  ].map((m) => m[1]!);

  it("counts only tables that exist and covers every table the probes seed", () => {
    expect(tables.length).toBeGreaterThan(10);
    for (const t of tables.filter((t) => t.startsWith("public."))) expect(created, t).toContain(t);
    for (const t of [
      "public.shopping_lists",
      "public.shopping_list_items",
      "public.inventory_events",
      "public.pantry_items",
      "public.recipes",
      "public.household_equipment",
      "public.dietary_restrictions",
    ]) {
      expect(tables).toContain(t);
    }
  });
  it("refuses a non-loopback API address and prints no secret-bearing values", () => {
    expect(script).toMatch(/loopback http address/);
    // Nothing prints a token, secret key, or id variable by name.
    expect(script).not.toMatch(
      /console\.\w+\([^\n]*\$\{[^}]*(\.token|\.refresh|SECRET_KEY|\.id\b|\.email)/,
    );
  });
});
