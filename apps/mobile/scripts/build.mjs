// `pnpm build` for the mobile app: a two-platform export with source maps, then the bundle-graph gate
// and the native-configuration gate. Exits non-zero on any violation.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { checkSourceMap } = require("./bundle-check.cjs");
const { checkNativeConfig, DEV_TOOLING_EXCEPTIONS } = require("./native-config-check.cjs");

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env, EXPO_NO_TELEMETRY: "1", CI: "1" };
const run = (args, extraEnv = {}) =>
  execFileSync("pnpm", ["exec", ...args], {
    cwd: root,
    env: { ...env, ...extraEnv },
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });

const out = join(root, "dist");
rmSync(out, { recursive: true, force: true });
run([
  "expo",
  "export",
  "--platform",
  "ios",
  "--platform",
  "android",
  "--source-maps",
  "--output-dir",
  "dist",
]);

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
const problems = [];
const maps = walk(out).filter((f) => f.endsWith(".map"));
const platforms = new Set();
for (const file of maps) {
  const platform = file.includes("/ios/") ? "ios" : file.includes("/android/") ? "android" : null;
  if (!platform) continue;
  platforms.add(platform);
  problems.push(...checkSourceMap(JSON.parse(readFileSync(file, "utf8")), platform));
}
for (const p of ["ios", "android"])
  if (!platforms.has(p)) problems.push(`${p}: no source map found`);

for (const apiUrl of ["", "http://localhost:3000"]) {
  const cleartext = apiUrl.startsWith("http://");
  const config = JSON.parse(
    run(["expo", "config", "--type", "introspect", "--json"], { EXPO_PUBLIC_API_BASE_URL: apiUrl }),
  );
  problems.push(
    ...checkNativeConfig(config, { cleartext }).map(
      (p) => `${cleartext ? "http" : "https"} variant: ${p}`,
    ),
  );
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(
  `mobile build gate passed: ${maps.length} source maps, no server-only modules, native config within allow-list`,
);
console.log(`development-tooling exceptions: ${DEV_TOOLING_EXCEPTIONS.length} enumerated`);
