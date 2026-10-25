import js from "@eslint/js";
import nextPlugin from "@next/eslint-plugin-next";
import jsxA11y from "eslint-plugin-jsx-a11y";
import tseslint from "typescript-eslint";

// Packages that packages/domain must never depend on: UI, framework, database,
// auth, and API layers. Business rules stay pure and testable without them.
const domainForbidden = [
  "react",
  "react-dom",
  "react-native",
  "next",
  "expo",
  "drizzle-orm",
  "pg",
  "postgres",
  "@supabase/*",
  "@trpc/*",
  "@smartpantry/ui",
  "@smartpantry/database",
  "@smartpantry/api",
  "@smartpantry/web",
  "@smartpantry/mobile",
];

// Task 012: mobile bundle separation (design note section 7, layer 1). The router type graph is
// imported as types only; server-only packages never. Each concern is limited to its folder.
const mobileNever = [
  "drizzle-orm",
  "postgres",
  "pg",
  "server-only",
  "next",
  "@supabase/ssr",
  "@react-native-async-storage/async-storage",
].map((name) => ({
  name,
  message: "Not allowed in the mobile app (server-only or unprotected storage).",
}));

const mobileTypeOnly = ["@smartpantry/api", "@smartpantry/database"].map((name) => ({
  name,
  allowTypeImports: true,
  message: "The mobile app may import server packages as types only (`import type`).",
}));

const mobileFolderOnly = (allowedIn, names) =>
  names
    .filter((n) => n.folder !== allowedIn)
    .map(({ name, folder }) => ({
      name,
      allowTypeImports: true,
      message: `Import ${name} only in apps/mobile/src/${folder}/.`,
    }));

const mobileFolderPackages = [
  { name: "@trpc/client", folder: "api" },
  { name: "@supabase/supabase-js", folder: "auth" },
  { name: "expo-secure-store", folder: "auth" },
  { name: "expo-file-system", folder: "cache" },
  { name: "expo-clipboard", folder: "export" },
];

const mobileImports = (folder, { nodeAllowed = false } = {}) => [
  "error",
  {
    paths: [...mobileNever, ...mobileTypeOnly, ...mobileFolderOnly(folder, mobileFolderPackages)],
    ...(nodeAllowed
      ? {}
      : {
          patterns: [{ group: ["node:*"], message: "node: modules are not available in the app." }],
        }),
  },
];

const COLOR_LITERAL = "^(#[0-9a-fA-F]{3,8}|(rgb|hsl)a?\\(.*)$";
const mobileSyntax = {
  env: [
    {
      selector:
        "MemberExpression[object.object.name='process'][object.property.name='env']:not([property.name=/^EXPO_PUBLIC_/])",
      message: "Only process.env.EXPO_PUBLIC_* may be read.",
    },
    {
      selector: ":not(MemberExpression) > Identifier[name='process']",
      message: "Only process.env.EXPO_PUBLIC_* may be read.",
    },
    {
      selector: "MemberExpression[object.name='process']:not([property.name='env'])",
      message: "Only process.env.EXPO_PUBLIC_* may be read.",
    },
  ],
  fontScaling: [
    {
      selector: "JSXAttribute[name.name=/^(allowFontScaling|maxFontSizeMultiplier)$/]",
      message:
        "Text scaling follows the system setting; never set allowFontScaling or maxFontSizeMultiplier.",
    },
    {
      selector: "Property[key.name=/^(allowFontScaling|maxFontSizeMultiplier)$/]",
      message:
        "Text scaling follows the system setting; never set allowFontScaling or maxFontSizeMultiplier.",
    },
  ],
  colors: [
    {
      selector: `Literal[value=/${COLOR_LITERAL}/]`,
      message: "Colors are defined only in src/ui/theme.ts.",
    },
  ],
};

// Task 013: saved-data cache. Files go to the cache directory only (documented backup exclusion);
// the cache holds no business rules, reads no clock directly and never writes to a console.
const mobileSyntaxAll = [...mobileSyntax.env, ...mobileSyntax.fontScaling, ...mobileSyntax.colors];
const cacheSyntax = {
  directories: [
    {
      // Only the literal `Paths.cache` is allowed: computed access (`Paths["document"]`, `Paths[k]`)
      // and `Paths.document` / `Paths.bundle` are all refused.
      selector:
        "MemberExpression[object.name='Paths']:not([computed=false][property.name='cache'])",
      message:
        "Saved data lives in Paths.cache only (excluded from backup); never document or bundle.",
    },
    {
      // Aliasing or destructuring the object (`const P = Paths`, `const { document } = Paths`).
      selector: ":not(MemberExpression, ImportSpecifier) > Identifier[name='Paths']",
      message: "Use Paths.cache directly; never alias or destructure Paths.",
    },
  ],
  console: [
    {
      selector: "Identifier[name='console']",
      message: "The cache never logs: no console in src/cache.",
    },
  ],
  clock: [
    {
      // Any mention of Date (Date.now, Date["now"], globalThis.Date.now, new Date, aliases) or
      // performance (performance.now, globalThis.performance), as an identifier or a string key.
      selector: "Identifier[name=/^(Date|performance)$/], Literal[value=/^(Date|performance)$/]",
      message:
        "Read time through the injected Clock (src/cache/native-bindings.ts binds the default).",
    },
  ],
};
const cacheDomainBan = {
  name: "@smartpantry/domain",
  message: "The cache holds no business rules (AC10): never import @smartpantry/domain here.",
};

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/.next/**",
      "**/.next-e2e/**",
      "**/test-results/**",
      "**/playwright-report/**",
      "**/.turbo/**",
      "**/dist/**",
      "**/next-env.d.ts",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    plugins: { "jsx-a11y": jsxA11y, "@next/next": nextPlugin },
    settings: { next: { rootDir: "apps/web" } },
    rules: {
      ...jsxA11y.flatConfigs.recommended.rules,
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs["core-web-vitals"].rules,
    },
  },
  {
    // CommonJS tooling files (Babel, Jest, build gates) run under Node.
    files: ["**/*.cjs", "apps/mobile/*.js"],
    languageOptions: {
      sourceType: "commonjs",
      globals: { module: "writable", require: "readonly", process: "readonly" },
    },
  },
  {
    // Release Manager scripts run under Node directly.
    files: ["**/scripts/**/*.mjs"],
    languageOptions: {
      globals: {
        console: "readonly",
        process: "readonly",
        fetch: "readonly",
        Buffer: "readonly",
        setTimeout: "readonly",
      },
    },
  },
  {
    files: ["apps/mobile/**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-restricted-imports": mobileImports(""),
      "no-restricted-syntax": ["error", ...mobileSyntaxAll, ...cacheSyntax.directories],
    },
  },
  {
    files: ["apps/mobile/src/cache/**/*.ts"],
    ignores: ["apps/mobile/src/cache/native-bindings.ts"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            ...mobileNever,
            ...mobileTypeOnly,
            ...mobileFolderOnly("cache-pure", mobileFolderPackages),
            cacheDomainBan,
          ],
          patterns: [{ group: ["node:*"], message: "node: modules are not available in the app." }],
        },
      ],
      "no-restricted-syntax": [
        "error",
        ...mobileSyntaxAll,
        ...cacheSyntax.directories,
        ...cacheSyntax.console,
        ...cacheSyntax.clock,
      ],
    },
  },
  {
    files: ["apps/mobile/src/cache/native-bindings.ts"],
    rules: {
      "@typescript-eslint/no-restricted-imports": mobileImports("cache"),
      "no-restricted-syntax": [
        "error",
        ...mobileSyntaxAll,
        ...cacheSyntax.directories,
        ...cacheSyntax.console,
      ],
    },
  },
  {
    files: ["apps/mobile/src/api/**/*.{ts,tsx}"],
    rules: { "@typescript-eslint/no-restricted-imports": mobileImports("api") },
  },
  {
    files: ["apps/mobile/src/auth/**/*.{ts,tsx}"],
    rules: { "@typescript-eslint/no-restricted-imports": mobileImports("auth") },
  },
  {
    files: ["apps/mobile/src/export/**/*.{ts,tsx}"],
    rules: { "@typescript-eslint/no-restricted-imports": mobileImports("export") },
  },
  {
    files: ["apps/mobile/src/ui/theme.ts"],
    rules: {
      "no-restricted-syntax": ["error", ...mobileSyntax.env, ...mobileSyntax.fontScaling],
    },
  },
  {
    // Tests may use Node modules and the real libraries; server-only packages stay forbidden.
    files: ["apps/mobile/test/**/*.{ts,tsx}"],
    rules: {
      // Jest module-registry tests (isolateModules, doMock) need CommonJS require.
      "@typescript-eslint/no-require-imports": "off",
      "@typescript-eslint/no-restricted-imports": [
        "error",
        { paths: [...mobileNever, ...mobileTypeOnly] },
      ],
      "no-restricted-syntax": ["error", ...mobileSyntax.fontScaling],
    },
  },
  {
    files: ["packages/domain/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: domainForbidden.filter((name) => !name.endsWith("/*")),
          patterns: [
            ...domainForbidden.filter((name) => name.endsWith("/*")),
            "next/*",
            "react/*",
            "**/apps/**",
            "**/packages/!(domain)/**",
          ],
        },
      ],
    },
  },
);
