import { defineConfig } from "@playwright/test";

const PORT = 3100;

// Placeholder public values so the app renders without real credentials. The
// auth host is unreachable on purpose: tests that need Supabase mock the network.
const env = {
  NEXT_PUBLIC_SUPABASE_URL: "https://e2e-placeholder.invalid",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "e2e-placeholder-key",
  NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`,
  NEXT_DIST_DIR: ".next-e2e",
  DATABASE_URL: "postgres://placeholder.invalid/postgres",
};

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Locally use the installed Chrome; CI installs Playwright's Chromium.
    ...(process.env.CI ? {} : { channel: "chrome" }),
  },
  webServer: {
    command: `pnpm exec next build && pnpm exec next start --port ${PORT}`,
    url: `http://localhost:${PORT}/sign-in`,
    reuseExistingServer: false,
    timeout: 240_000,
    env,
  },
});
