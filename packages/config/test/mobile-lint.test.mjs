// Proves the mobile ESLint guards fire (Task 012, Q7). Uses ESLint.lintText on virtual paths, so no
// violating file exists in the repository and `pnpm check` stays green.
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const eslint = new ESLint({ cwd: root });

async function messages(filePath, code) {
  const [result] = await eslint.lintText(code, { filePath: join(root, filePath) });
  return result.messages.filter((m) => m.ruleId !== null).map((m) => `${m.ruleId}: ${m.message}`);
}
const fires = async (filePath, code, rule) => {
  const found = await messages(filePath, code);
  assert.ok(
    found.some((m) => m.startsWith(`${rule}:`)),
    `expected ${rule} for: ${code}; got ${JSON.stringify(found)}`,
  );
};
const clean = async (filePath, code) =>
  assert.deepEqual(await messages(filePath, code), [], `expected clean: ${code}`);

const IMPORT_RULE = "@typescript-eslint/no-restricted-imports";
const SYNTAX_RULE = "no-restricted-syntax";
const SRC = "apps/mobile/src/features/x.ts";

test("server packages may be imported as types only", async () => {
  await fires(
    SRC,
    'import { appRouter } from "@smartpantry/api";\nexport const a = appRouter;',
    IMPORT_RULE,
  );
  await fires(
    SRC,
    'import { db } from "@smartpantry/database";\nexport const a = db;',
    IMPORT_RULE,
  );
  await clean(
    SRC,
    'import type { AppRouter } from "@smartpantry/api";\nexport type A = AppRouter;',
  );
  await clean(
    SRC,
    'import { type AppRouter } from "@smartpantry/api";\nexport type A = AppRouter;',
  );
});

test("server-only and unprotected-storage packages are never allowed", async () => {
  for (const name of [
    "drizzle-orm",
    "postgres",
    "pg",
    "server-only",
    "next",
    "@supabase/ssr",
    "@react-native-async-storage/async-storage",
  ]) {
    await fires(SRC, `import x from "${name}";\nexport default x;`, IMPORT_RULE);
    await fires(
      "apps/mobile/test/x.test.ts",
      `import x from "${name}";\nexport default x;`,
      IMPORT_RULE,
    );
  }
});

test("node: modules are forbidden in the app and allowed in tests", async () => {
  await fires(
    SRC,
    'import { createHash } from "node:crypto";\nexport const a = createHash;',
    IMPORT_RULE,
  );
  await clean(
    "apps/mobile/test/x.test.ts",
    'import { createHash } from "node:crypto";\nexport const a = createHash;',
  );
});

test("each library is confined to its folder", async () => {
  await fires(
    "apps/mobile/src/auth/x.ts",
    'import { createTRPCClient } from "@trpc/client";\nexport const a = createTRPCClient;',
    IMPORT_RULE,
  );
  await clean(
    "apps/mobile/src/api/x.ts",
    'import { createTRPCClient } from "@trpc/client";\nexport const a = createTRPCClient;',
  );
  await fires(
    "apps/mobile/src/api/x.ts",
    'import { createClient } from "@supabase/supabase-js";\nexport const a = createClient;',
    IMPORT_RULE,
  );
  await clean(
    "apps/mobile/src/auth/x.ts",
    'import { createClient } from "@supabase/supabase-js";\nexport const a = createClient;',
  );
  await fires(SRC, 'import * as S from "expo-secure-store";\nexport const a = S;', IMPORT_RULE);
  await clean(
    "apps/mobile/src/auth/x.ts",
    'import * as S from "expo-secure-store";\nexport const a = S;',
  );
  await fires(
    SRC,
    'import { createTRPCClient } from "@trpc/client";\nexport const a = createTRPCClient;',
    IMPORT_RULE,
  );
});

test("only process.env.EXPO_PUBLIC_* may be read", async () => {
  await clean(SRC, "export const a = process.env.EXPO_PUBLIC_API_BASE_URL;");
  await fires(SRC, "export const a = process.env.SECRET_THING;", SYNTAX_RULE);
  await fires(SRC, "const k = 'x';\nexport const a = process.env[k];", SYNTAX_RULE);
  await fires(SRC, "const { env } = process;\nexport const a = env;", SYNTAX_RULE);
  await fires(SRC, "export const a = process.platform;", SYNTAX_RULE);
});

test("text scaling can never be opted out of or capped", async () => {
  await fires(
    "apps/mobile/src/ui/x.tsx",
    'import { Text } from "react-native";\nexport const a = <Text allowFontScaling={false}>x</Text>;',
    SYNTAX_RULE,
  );
  await fires(
    "apps/mobile/src/ui/x.tsx",
    'import { Text } from "react-native";\nexport const a = <Text maxFontSizeMultiplier={1.2}>x</Text>;',
    SYNTAX_RULE,
  );
  await fires(
    "apps/mobile/src/ui/x.ts",
    "export const style = { allowFontScaling: false };",
    SYNTAX_RULE,
  );
  await clean(
    "apps/mobile/src/ui/x.tsx",
    'import { Text } from "react-native";\nexport const a = <Text>x</Text>;',
  );
});

test("colors are defined only in the theme module", async () => {
  await fires(SRC, 'export const c = "#ffffff";', SYNTAX_RULE);
  await fires(SRC, 'export const c = "rgb(0, 0, 0)";', SYNTAX_RULE);
  await fires(SRC, 'export const c = "hsla(0, 0%, 0%, 1)";', SYNTAX_RULE);
  await clean("apps/mobile/src/ui/theme.ts", 'export const c = "#ffffff";');
  await clean(SRC, 'export const c = "not a color";');
});

test("Task 013: expo-file-system only in src/cache/native-bindings.ts", async () => {
  const code = 'import { Paths } from "expo-file-system";\nexport const a = Paths.cache;';
  await fires(SRC, code, IMPORT_RULE);
  await fires("apps/mobile/src/cache/service.ts", code, IMPORT_RULE);
  await fires("apps/mobile/src/auth/x.ts", code, IMPORT_RULE);
  await clean("apps/mobile/src/cache/native-bindings.ts", code);
});

test("Task 014: expo-clipboard only under src/export/", async () => {
  const code = 'import * as C from "expo-clipboard";\nexport const a = C.setStringAsync;';
  await fires(SRC, code, IMPORT_RULE);
  await fires("apps/mobile/src/cache/service.ts", code, IMPORT_RULE);
  await fires("apps/mobile/src/auth/x.ts", code, IMPORT_RULE);
  await fires("apps/mobile/src/api/x.ts", code, IMPORT_RULE);
  await clean("apps/mobile/src/export/native-ports.ts", code);
  await fires(
    "apps/mobile/src/export/native-ports.ts",
    'import x from "drizzle-orm";\nexport default x;',
    IMPORT_RULE,
  );
});

test("Task 013: Paths.document and Paths.bundle are banned in the app", async () => {
  await fires(
    SRC,
    'import { Paths } from "expo-file-system";\nexport const a = Paths.document;',
    SYNTAX_RULE,
  );
  await fires(
    "apps/mobile/src/cache/native-bindings.ts",
    'import { Paths } from "expo-file-system";\nexport const a = Paths.bundle;',
    SYNTAX_RULE,
  );
  await clean(
    "apps/mobile/src/cache/native-bindings.ts",
    'import { Paths } from "expo-file-system";\nexport const a = Paths.cache;',
  );
});

test("Task 013: the cache never reads a clock, logs, or imports the domain", async () => {
  const cache = "apps/mobile/src/cache/policy.ts";
  await fires(cache, "export const a = Date.now();", SYNTAX_RULE);
  await fires(cache, "export const a = new Date();", SYNTAX_RULE);
  await fires(cache, 'export const a = () => console.log("x");', SYNTAX_RULE);
  await fires(cache, 'import { x } from "@smartpantry/domain";\nexport const a = x;', IMPORT_RULE);
  await clean("apps/mobile/src/cache/native-bindings.ts", "export const a = Date.now();");
  await clean(SRC, "export const a = Date.now();");
});

test("Task 013 QA-F1: the cache guards refuse every known bypass form", async () => {
  const cache = "apps/mobile/src/cache/policy.ts";
  for (const code of [
    'export const a = Paths["document"];',
    "export const { document } = Paths;",
    "const P = Paths;\nexport const a = P.bundle;",
    'export const a = Date["now"]();',
    "export const a = globalThis.Date.now();",
    "export const a = performance.now();",
  ]) {
    await fires(cache, code, SYNTAX_RULE);
  }
  await clean(
    "apps/mobile/src/cache/native-bindings.ts",
    'import { Paths } from "expo-file-system";\nexport const a = Paths.cache;\nexport const b = Date.now();',
  );
});
