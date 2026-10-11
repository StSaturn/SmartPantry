import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PRODUCTION_DENSITIES } from "../src/density";

const srcDir = new URL("../src/", import.meta.url);

describe("production code stays free of test fixtures and floats", () => {
  const files = readdirSync(srcDir).filter((f) => f.endsWith(".ts"));

  it("has an empty production density table", () => {
    expect(PRODUCTION_DENSITIES).toEqual([]);
  });

  it("never imports from the test directory or mentions test-only densities", () => {
    for (const file of files) {
      const text = readFileSync(new URL(file, srcDir), "utf8");
      expect(text, file).not.toMatch(/from ["'][^"']*test\//);
      expect(text, file).not.toMatch(/fixtures?\//);
      expect(text, file).not.toMatch(/test-only/i);
    }
  });

  it("does not use parseFloat or Number() on user amounts", () => {
    for (const file of files) {
      const text = readFileSync(new URL(file, srcDir), "utf8");
      expect(text, file).not.toMatch(/parseFloat\(/);
    }
  });
});
