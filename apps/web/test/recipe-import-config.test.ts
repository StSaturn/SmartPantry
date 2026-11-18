import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("end-to-end settings keep pasted recipe data out of artifacts (AC9)", () => {
  it("the Playwright config turns no trace, video, or screenshot on", () => {
    const config = readFileSync(resolve(__dirname, "../playwright.config.ts"), "utf8");
    const on = (key: string) => new RegExp(`\\b${key}\\s*:\\s*["'](?!off)`);
    expect('use: { trace: "on" }').toMatch(on("trace")); // the pattern does fire
    for (const key of ["trace", "video", "screenshot"]) expect(config).not.toMatch(on(key));
  });
  it("the signed-out spec, which holds no pasted recipe text, is the only spec (a tripwire, not proof)", () => {
    expect(readdirSync(resolve(__dirname, "../e2e"))).toEqual(["signed-out.spec.ts"]);
    const spec = readFileSync(resolve(__dirname, "../e2e/signed-out.spec.ts"), "utf8");
    expect(spec).not.toMatch(/recipeIngredient|recipeInstructions/);
  });
});
