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
