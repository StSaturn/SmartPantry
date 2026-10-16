// Usage: node apps/mobile/scripts/secret-scan.mjs [paths...]. Prints file:line and the pattern name only.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { scanText } = require("./secret-patterns.cjs");
const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const roots = process.argv.slice(2).length
  ? process.argv.slice(2)
  : [
      "apps/mobile",
      "apps/web/lib",
      "apps/web/test",
      "apps/web/scripts",
      "apps/web/app/api",
      "apps/web/e2e",
    ];
const files = execFileSync("git", ["ls-files", "-z", ...roots], { cwd: repo, encoding: "utf8" })
  .split("\0")
  .filter((f) => f && !/\.(png|jpg|ico|lock)$/.test(f) && !f.endsWith("pnpm-lock.yaml"));
const findings = files.flatMap((f) => scanText(f, readFileSync(join(repo, f), "utf8")));
if (findings.length) {
  console.error(findings.join("\n"));
  process.exit(1);
}
console.log(`secret scan clean: ${files.length} files`);
