import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createTestDb, type TestDb } from "@smartpantry/database/testing";
import { runGoldenScenario } from "./support/golden-scenario";

// One-off capture. Skipped unless CAPTURE_GOLDEN=1. Run ONLY on the Task 009 product code
// (`57e4f5d`, product tree of merge `6b47ec2`), before any Task 010 product change.
let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(() => t.pg.close());

it.skipIf(process.env.CAPTURE_GOLDEN !== "1")("captures the Task 009 golden output", async () => {
  const out = await runGoldenScenario(t, "golden");
  const file = join(
    dirname(fileURLToPath(import.meta.url)),
    "fixtures",
    "suggestions-task009-golden.json",
  );
  writeFileSync(file, JSON.stringify({ capturedAt: "57e4f5d", scenario: out }, null, 1) + "\n");
  expect(out).toBeTruthy();
});
