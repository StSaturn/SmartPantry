import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const rel = (p: string) => resolve(root, p);

// The import code: the pure domain modules and the API module, plus their relative imports.
const ENTRY_FILES = [
  "packages/domain/src/recipe-import-text.ts",
  "packages/domain/src/recipe-import-split.ts",
  "packages/domain/src/recipe-import-select.ts",
  "packages/domain/src/recipe-import.ts",
  "packages/domain/src/recipe-import-build.ts",
  "packages/domain/src/recipe-import-wording.ts",
  "packages/api/src/recipe-import.ts",
  "packages/api/src/recipe-import-limiter.ts",
];

/** Code with comments and string literals removed, so prose such as "nothing is fetched" cannot match. */
export function stripNonCode(source: string): string {
  return source.replace(
    /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/g,
    "",
  );
}

/** Comments removed only; import specifiers stay visible. */
export function stripComments(source: string): string {
  return source.replace(
    /\/\*[\s\S]*?\*\/|\/\/[^\n]*|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/g,
    (m, str) => (str ? m : ""),
  );
}

export const FORBIDDEN: Array<[string, RegExp, "code" | "imports"]> = [
  ["fetch call", /\bfetch\s*\(/, "code"],
  ["XMLHttpRequest", /\bXMLHttpRequest\b/, "code"],
  ["WebSocket", /\bWebSocket\b/, "code"],
  ["EventSource", /\bEventSource\b/, "code"],
  ["navigator.clipboard", /\bnavigator\s*\.\s*clipboard\b/, "code"],
  ["FileReader", /\bFileReader\b/, "code"],
  ["DOMParser", /\bDOMParser\b/, "code"],
  ["innerHTML", /\binnerHTML\b/, "code"],
  ["dangerouslySetInnerHTML", /\bdangerouslySetInnerHTML\b/, "code"],
  [
    "HTML parser import",
    /from\s+["'](?:jsdom|cheerio|parse5|htmlparser2|node-html-parser)["']/,
    "imports",
  ],
  ["http client import", /from\s+["'](?:axios|got|node-fetch|undici|ky)["']/, "imports"],
  ["node network import", /from\s+["']node:(?:http|https|net|dgram|dns)["']/, "imports"],
];

// Pre-existing shared infrastructure that the procedures are built on. It is reviewed with its own tasks
// (the barcode lookup there legitimately calls a provider) and is not part of the import code.
const SHARED =
  /\/packages\/api\/src\/(?:trpc|authz|validation|context|recipe-write|equipment|catalog\/.*)\.ts$/;

function closure(entries: string[]): string[] {
  const seen = new Set<string>();
  const queue = entries.map(rel);
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (seen.has(file) || !existsSync(file) || SHARED.test(file)) continue;
    seen.add(file);
    const source = readFileSync(file, "utf8");
    // Type-only imports count like runtime imports.
    for (const m of source.matchAll(/from\s+["'](\.{1,2}\/[^"']+)["']/g)) {
      const target = resolve(dirname(file), m[1]!);
      for (const candidate of [`${target}.ts`, `${target}.tsx`, resolve(target, "index.ts")]) {
        if (existsSync(candidate)) queue.push(candidate);
      }
    }
  }
  return [...seen];
}

export function scan(source: string): string[] {
  const code = stripNonCode(source);
  const withImports = stripComments(source);
  return FORBIDDEN.filter(([, re, kind]) => re.test(kind === "code" ? code : withImports)).map(
    ([name]) => name,
  );
}

describe("import code stays offline and markup-free (AC1)", () => {
  const files = closure(ENTRY_FILES);

  it("scans the named files and their relative imports", () => {
    expect(files.length).toBeGreaterThanOrEqual(ENTRY_FILES.length);
    for (const f of ENTRY_FILES) expect(files).toContain(rel(f));
  });

  it("finds none of the forbidden calls, APIs, or imports", () => {
    const found = files.flatMap((f) =>
      scan(readFileSync(f, "utf8")).map((name) => `${f.replace(root, "")}: ${name}`),
    );
    expect(found).toEqual([]);
  });

  it("does not trip on prose or identifiers that merely contain the words", () => {
    const prose =
      '// nothing is fetched\nconst msg = "we never fetch( anything"; const prefetch = 1; refetch();';
    expect(scan(prose)).toEqual([]);
  });

  it("uses the console only through the one fixed-event helper", () => {
    for (const f of files) {
      const code = stripNonCode(readFileSync(f, "utf8"));
      const uses = [...code.matchAll(/\bconsole\s*\./g)].length;
      expect(uses, f).toBe(f.endsWith("packages/api/src/recipe-import.ts") ? 1 : 0);
    }
  });

  it("has a working negative control: every forbidden token is caught in a fixture", () => {
    const fixtures: Record<string, string> = {
      "fetch call": "await fetch(url)",
      XMLHttpRequest: "new XMLHttpRequest()",
      WebSocket: "new WebSocket(u)",
      EventSource: "new EventSource(u)",
      "navigator.clipboard": "navigator.clipboard.readText()",
      FileReader: "new FileReader()",
      DOMParser: "new DOMParser()",
      innerHTML: "el.innerHTML = x",
      dangerouslySetInnerHTML: "<div dangerouslySetInnerHTML={x} />",
      "HTML parser import": 'import { parse } from "cheerio";',
      "http client import": 'import axios from "axios";',
      "node network import": 'import http from "node:https";',
    };
    for (const [name] of FORBIDDEN) expect(scan(fixtures[name]!)).toContain(name);
    expect(scan("const total = 1;")).toEqual([]);
  });
});

describe("no schema change (AC13)", () => {
  it("adds no migration: the migration set is exactly the pinned one (0012 stays free)", () => {
    const files = readdirSync(resolve(root, "packages/database/migrations")).sort();
    expect(files).toEqual([
      "0001_identity.down.sql",
      "0001_identity.sql",
      "0002_pantry.down.sql",
      "0002_pantry.sql",
      "0003_seed_ingredients.down.sql",
      "0003_seed_ingredients.sql",
      "0004_recipes.down.sql",
      "0004_recipes.sql",
      "0005_seed_curated_recipes.down.sql",
      "0005_seed_curated_recipes.sql",
      "0006_shopping.down.sql",
      "0006_shopping.sql",
      "0007_cooking.down.sql",
      "0007_cooking.sql",
      "0008_package_size.down.sql",
      "0008_package_size.sql",
      "0009_equipment.down.sql",
      "0009_equipment.sql",
      "0010_catalog.down.sql",
      "0010_catalog.sql",
      "0011_shopping_add_requests.down.sql",
      "0011_shopping_add_requests.sql",
    ]);
  });
});
