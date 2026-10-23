import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      reporter: ["text"],
      thresholds: {
        "src/shopping-export.ts": { branches: 100 },
        "src/shopping-export-copy.ts": { branches: 100 },
      },
    },
  },
});
