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
const fires = async (filePath, code) =>
  assert.ok((await messages(filePath, code)).length > 0, `expected a violation: ${code}`);
const clean = async (filePath, code) =>
  assert.deepEqual(await messages(filePath, code), [], `expected clean: ${code}`);

const SRC = "apps/mobile/src/features/x.ts";

test("server packages may be imported as types only", async () => {
  await fires(SRC, 'import { appRouter } from "@smartpantry/api";\nexport const a = appRouter;');
  await fires(SRC, 'import { db } from "@smartpantry/database";\nexport const a = db;');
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
    await fires(SRC, `import x from "${name}";\nexport default x;`);
    await fires("apps/mobile/test/x.test.ts", `import x from "${name}";\nexport default x;`);
  }
});

test("node: modules are forbidden in the app and allowed in tests", async () => {
  await fires(SRC, 'import { createHash } from "node:crypto";\nexport const a = createHash;');
  await clean(
    "apps/mobile/test/x.test.ts",
    'import { createHash } from "node:crypto";\nexport const a = createHash;',
  );
});

test("each library is confined to its folder", async () => {
  await fires(
    "apps/mobile/src/auth/x.ts",
    'import { createTRPCClient } from "@trpc/client";\nexport const a = createTRPCClient;',
  );
  await clean(
    "apps/mobile/src/api/x.ts",
    'import { createTRPCClient } from "@trpc/client";\nexport const a = createTRPCClient;',
  );
  await fires(
    "apps/mobile/src/api/x.ts",
    'import { createClient } from "@supabase/supabase-js";\nexport const a = createClient;',
  );
  await clean(
    "apps/mobile/src/auth/x.ts",
    'import { createClient } from "@supabase/supabase-js";\nexport const a = createClient;',
  );
  await fires(SRC, 'import * as S from "expo-secure-store";\nexport const a = S;');
  await clean(
    "apps/mobile/src/auth/x.ts",
    'import * as S from "expo-secure-store";\nexport const a = S;',
  );
  await fires(
    SRC,
    'import { createTRPCClient } from "@trpc/client";\nexport const a = createTRPCClient;',
  );
});

test("only process.env.EXPO_PUBLIC_* may be read", async () => {
  await clean(SRC, "export const a = process.env.EXPO_PUBLIC_API_BASE_URL;");
  await fires(SRC, "export const a = process.env.SECRET_THING;");
  await fires(SRC, "const k = 'x';\nexport const a = process.env[k];");
  await fires(SRC, "const { env } = process;\nexport const a = env;");
  await fires(SRC, "export const a = process.platform;");
});

test("text scaling can never be opted out of or capped", async () => {
  await fires(
    "apps/mobile/src/ui/x.tsx",
    'import { Text } from "react-native";\nexport const a = <Text allowFontScaling={false}>x</Text>;',
  );
  await fires(
    "apps/mobile/src/ui/x.tsx",
    'import { Text } from "react-native";\nexport const a = <Text maxFontSizeMultiplier={1.2}>x</Text>;',
  );
  await fires("apps/mobile/src/ui/x.ts", "export const style = { allowFontScaling: false };");
  await clean(
    "apps/mobile/src/ui/x.tsx",
    'import { Text } from "react-native";\nexport const a = <Text>x</Text>;',
  );
});

test("colors are defined only in the theme module", async () => {
  await fires(SRC, 'export const c = "#ffffff";');
  await fires(SRC, 'export const c = "rgb(0, 0, 0)";');
  await fires(SRC, 'export const c = "hsla(0, 0%, 0%, 1)";');
  await clean("apps/mobile/src/ui/theme.ts", 'export const c = "#ffffff";');
  await clean(SRC, 'export const c = "not a color";');
});
