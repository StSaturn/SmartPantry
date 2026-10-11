import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DOMAIN_PACKAGE } from "../src/index";

describe("domain package placeholder", () => {
  it("exports its package name", () => {
    expect(DOMAIN_PACKAGE).toBe("@smartpantry/domain");
  });

  it("declares no runtime dependency on UI, framework, or database packages", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
      dependencies?: Record<string, string>;
    };
    const forbidden =
      /^(react|react-dom|react-native|next|expo|drizzle-orm|pg|postgres|@supabase\/|@trpc\/|@smartpantry\/(?!config$))/;
    const offenders = Object.keys(pkg.dependencies ?? {}).filter((name) => forbidden.test(name));
    expect(offenders).toEqual([]);
  });
});
