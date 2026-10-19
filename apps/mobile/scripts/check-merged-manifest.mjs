// Release step (not part of `pnpm build`, which has no Android SDK in CI): check the permissions of a BUILT
// Android release APK, i.e. the merged manifest that includes every library manifest (AC23).
//   node apps/mobile/scripts/check-merged-manifest.mjs <app-release.apk>
//   node apps/mobile/scripts/check-merged-manifest.mjs --dump <file holding `aapt2 dump permissions` output>
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const { checkMergedManifestEntries, checkMergedPermissions } = require("./native-config-check.cjs");

function aapt2() {
  const home = process.env.ANDROID_HOME ?? join(process.env.HOME ?? "", "Library/Android/sdk");
  const tools = join(home, "build-tools");
  const versions = existsSync(tools) ? readdirSync(tools).sort() : [];
  if (versions.length === 0)
    throw new Error("aapt2 not found: set ANDROID_HOME to the Android SDK");
  return join(tools, versions[versions.length - 1], "aapt2");
}

const args = process.argv.slice(2);
const text =
  args[0] === "--dump" && args[1]
    ? readFileSync(args[1], "utf8")
    : args[0]
      ? execFileSync(aapt2(), ["dump", "permissions", args[0]], { encoding: "utf8" })
      : null;
if (text === null) {
  console.error("usage: check-merged-manifest.mjs <apk> | --dump <file>");
  process.exit(2);
}
const problems = checkMergedPermissions(text);
// With a real APK, also check providers and queries (the saved-data cache's file library, Task 013).
if (args[0] && args[0] !== "--dump") {
  problems.push(
    ...checkMergedManifestEntries(
      execFileSync(aapt2(), ["dump", "xmltree", args[0], "--file", "AndroidManifest.xml"], {
        encoding: "utf8",
      }),
    ),
  );
}
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("merged manifest within the allow-list");
