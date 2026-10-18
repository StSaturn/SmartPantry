import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const SRC = join(__dirname, "..", "src");
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );

/** Counts the client calls in an allowed-api source: members of the form `name: () => client.x.y.query|mutate(`. */
export function allowedApiCalls(source: string) {
  return [...source.matchAll(/client\.([a-z]+)\.([a-zA-Z]+)\.(query|mutate)\(/g)].map(
    (m) => `${m[1]}.${m[2]}:${m[3]}`,
  );
}

const EXPECTED = [
  "account.bootstrap:mutate",
  "pantry.list:query",
  "suggestions.list:query",
  "shopping.get:query",
];

describe("allow-list (AC9, Q7)", () => {
  it("the real AllowedApi has exactly the four members", () => {
    const calls = allowedApiCalls(readFileSync(join(SRC, "api", "allowed-api.ts"), "utf8"));
    expect([...calls].sort()).toEqual([...EXPECTED].sort());
  });
  it("a five-member AllowedApi fails the check", () => {
    const five = `
      account: { bootstrap: () => client.account.bootstrap.mutate() },
      pantry: { list: () => client.pantry.list.query({}), create: () => client.pantry.create.mutate({}) },
      suggestions: { list: () => client.suggestions.list.query({}) },
      shopping: { get: () => client.shopping.get.query() },`;
    expect([...allowedApiCalls(five)].sort()).not.toEqual([...EXPECTED].sort());
  });
  it(".mutate( appears only for account.bootstrap, and nothing outside src/api calls the tRPC client", () => {
    const offenders: string[] = [];
    for (const file of walk(SRC).filter((f) => /\.(ts|tsx)$/.test(f))) {
      const text = readFileSync(file, "utf8");
      if (/\.mutate\(/.test(text) && !file.endsWith(join("api", "allowed-api.ts")))
        offenders.push(file);
      if (/\.mutate\(/.test(text) && file.endsWith("allowed-api.ts")) {
        expect((text.match(/\.mutate\(/g) ?? []).length).toBe(1);
      }
    }
    expect(offenders).toEqual([]);
  });
  it("a rendered tree has no write control (no edit, add, archive, adjust, check, delete)", () => {
    const labels =
      /\b(Add|Edit|Archive|Adjust|Delete|Remove|Check off|Cook|Save|Increase|Decrease)\b/;
    for (const file of walk(SRC).filter((f) => f.endsWith(".tsx"))) {
      const labelProps = [...readFileSync(file, "utf8").matchAll(/label="([^"]+)"/g)].map(
        (m) => m[1]!,
      );
      expect(labelProps.filter((l) => labels.test(l))).toEqual([]);
    }
  });
});
