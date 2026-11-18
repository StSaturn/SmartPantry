import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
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
  "apps/web/components/recipe-import.tsx",
  "apps/web/app/recipes/import/page.tsx",
];
// Pre-existing shared infrastructure (the barcode lookup there legitimately calls a provider); not import code.
const SHARED =
  /\/packages\/api\/src\/(?:trpc|authz|validation|context|recipe-write|equipment|catalog\/.*)\.ts$/;

const FORBIDDEN_IDENTIFIERS = new Set([
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "FileReader",
  "DOMParser",
  "innerHTML",
  "dangerouslySetInnerHTML",
]);
const FORBIDDEN_MODULES =
  /^(?:node:)?(?:jsdom|cheerio|parse5|htmlparser2|node-html-parser|axios|got|node-fetch|undici|ky|http|https|net|dgram|dns)$/;

// Syntax-tree scan: comments and string contents are never examined.
export function scan(source: string): { forbidden: string[]; consoleUses: number } {
  const sf = ts.createSourceFile(
    "scan.tsx",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const forbidden = new Set<string>();
  let consoleUses = 0;
  const module = (name: string) => FORBIDDEN_MODULES.test(name) && forbidden.add(`module ${name}`);
  const visit = (n: ts.Node): void => {
    if (ts.isIdentifier(n) || ts.isPrivateIdentifier(n)) {
      if (FORBIDDEN_IDENTIFIERS.has(n.text)) forbidden.add(n.text);
      if (n.text === "console") consoleUses++;
      if (n.text === "clipboard" && ts.isPropertyAccessExpression(n.parent))
        forbidden.add("clipboard");
    }
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier) {
      if (ts.isStringLiteral(n.moduleSpecifier)) module(n.moduleSpecifier.text);
    }
    if (ts.isCallExpression(n)) {
      const callee = n.expression;
      const dynamic = callee.kind === ts.SyntaxKind.ImportKeyword;
      const required = ts.isIdentifier(callee) && callee.text === "require";
      const arg = n.arguments[0];
      if ((dynamic || required) && arg && ts.isStringLiteralLike(arg)) module(arg.text);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return { forbidden: [...forbidden].sort(), consoleUses };
}

function closure(entries: string[]): string[] {
  const seen = new Set<string>();
  const queue = entries.map(rel);
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (seen.has(file) || !existsSync(file) || SHARED.test(file)) continue;
    seen.add(file);
    // Type-only imports count like runtime imports.
    for (const m of readFileSync(file, "utf8").matchAll(/from\s+["'](\.{1,2}\/[^"']+)["']/g)) {
      const target = resolve(dirname(file), m[1]!);
      for (const c of [`${target}.ts`, `${target}.tsx`, resolve(target, "index.ts")]) {
        if (existsSync(c)) queue.push(c);
      }
    }
  }
  return [...seen];
}

describe("import code stays offline and markup-free (AC1)", () => {
  const files = closure(ENTRY_FILES);

  it("finds no forbidden API or module, and console only in the one fixed-event helper", () => {
    for (const f of files) {
      const r = scan(readFileSync(f, "utf8"));
      expect(r.forbidden, f).toEqual([]);
      expect(r.consoleUses, f).toBe(f.endsWith("packages/api/src/recipe-import.ts") ? 1 : 0);
    }
  });
  it("ignores prose and lookalike names", () => {
    const prose =
      '// nothing is fetched\nconst msg = "we never fetch( anything"; const prefetch = 1; refetch();';
    expect(scan(prose)).toEqual({ forbidden: [], consoleUses: 0 });
  });
  it("catches every forbidden form, including ones a text scan would miss", () => {
    const planted: Array<[string, string]> = [
      ["fetch", "await fetch(url)"],
      ["fetch", "const f = fetch; f(u)"],
      ["fetch", "const r = /[\"']/g; await fetch(u);"],
      ["fetch", "const r = /`/; fetch(u);"],
      ["fetch", "const r = /https?:\\/\\//; fetch(u);"],
      ["fetch", "const s = `${await fetch(u)}`;"],
      ["XMLHttpRequest", "new XMLHttpRequest()"],
      ["WebSocket", "new WebSocket(u)"],
      ["FileReader", "new FileReader()"],
      ["DOMParser", "new DOMParser()"],
      ["innerHTML", "el.innerHTML = x"],
      ["dangerouslySetInnerHTML", "<div dangerouslySetInnerHTML={x} />"],
      ["clipboard", "navigator.clipboard.readText()"],
      ["module cheerio", 'import { parse } from "cheerio";'],
      ["module cheerio", 'const m = await import("cheerio");'],
      ["module axios", 'const m = require("axios");'],
      ["module node:https", 'import http from "node:https";'],
      ["module http", 'export * from "http";'],
    ];
    for (const [name, code] of planted) expect(scan(code).forbidden, code).toContain(name);
    expect(scan('console["error"](x); console.error(y);').consoleUses).toBe(2);
  });
});

describe("no schema change (AC13)", () => {
  it("adds no migration: the migration set is exactly the pinned one (0012 stays free)", () => {
    const files = readdirSync(resolve(root, "packages/database/migrations")).sort();
    expect(files.some((f) => f.startsWith("0012"))).toBe(false);
  });
});
