// Xcode-backed iOS verification (Task 021): generate a disposable native project, build it for the iOS
// Simulator with Xcode, install and launch it, and capture a screenshot. Not part of `pnpm build`: it needs
// macOS, Xcode, an iOS Simulator runtime and CocoaPods. Nothing it generates is committed (`ios/` is git-ignored).
//
//   node apps/mobile/scripts/ios-verify.mjs [--device "<simulator name or UDID>"] [--out <dir>] [--debug] [--keep]
//
// --debug skips the "no usage descriptions" expectation (the Debug dev launcher adds one). The screenshot is evidence
// for a person to inspect; the script does not read it.
//
// Public placeholder configuration only; no secret is read, written or printed. The build is ad-hoc signed
// (`CODE_SIGN_IDENTITY=-`, no team, no Apple account), which the simulator accepts and which gives the app a real Keychain.
import { execFileSync, spawnSync } from "node:child_process";
import { closeSync, mkdirSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = join(root, "..", "..");
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  if (!args.includes(name)) return fallback;
  const value = args[args.indexOf(name) + 1];
  if (value === undefined || value.startsWith("--")) {
    console.error(`${name} needs a value`);
    process.exit(2);
  }
  return value;
};
const deviceName = opt("--device", "sp-iphone");
const out = opt("--out", join(tmpdir(), "smartpantry-ios-verify"));
const configuration = args.includes("--debug") ? "Debug" : "Release";
const derived = join(out, "derived-data");
const bundleId = "io.github.stsaturn.pantry.internal";

const env = {
  ...process.env,
  LANG: "en_US.UTF-8",
  CI: "1",
  EXPO_NO_TELEMETRY: "1",
  // Xcode runs Metro with plain node, outside pnpm, so pnpm's hoisted modules must be on NODE_PATH (Task 012, F2).
  NODE_PATH: join(repo, "node_modules", ".pnpm", "node_modules"),
  EXPO_PUBLIC_API_BASE_URL: "http://localhost:3000",
  EXPO_PUBLIC_SUPABASE_URL: "http://localhost:54321",
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "placeholder-public-key",
};

const results = [];
const record = (step, status, note = "") => {
  results.push({ step, status, note });
  console.log(`[${status}] ${step}${note ? `: ${note}` : ""}`);
};
const capture = (cmd, a, cwd = root) =>
  execFileSync(cmd, a, { cwd, env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
const stream = (cmd, a, cwd, log) => {
  const fd = openSync(log, "w");
  try {
    return spawnSync(cmd, a, { cwd, env, stdio: ["ignore", fd, fd] }).status === 0;
  } finally {
    closeSync(fd);
  }
};
// A leftover ios/ changes what `expo config` introspects, so `pnpm build`'s native-config gate would fail on it:
// the generated project is removed on every exit unless --keep is passed.
const keep = args.includes("--keep");
const cleanup = () => {
  if (!keep) rmSync(join(root, "ios"), { recursive: true, force: true });
};
// Runs on every exit, including an uncaught throw (below) and Ctrl-C during the long build.
process.on("exit", cleanup);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(130));
process.on("uncaughtException", (error) => {
  record("script", "Fail", String(error.message).split("\n")[0]);
  process.exit(1);
});
const finish = (code) => {
  console.log(`\nEvidence directory: ${out}`);
  console.log(JSON.stringify(results, null, 2));
  process.exit(code === 0 && results.some((r) => r.status === "Fail") ? 1 : code);
};

if (process.platform !== "darwin") {
  record("platform", "Not run", "iOS builds need macOS");
  finish(2);
}
mkdirSync(out, { recursive: true });

try {
  record("xcode", "Pass", capture("xcodebuild", ["-version"]).replace(/\n/g, " "));
} catch {
  record("xcode", "Not run", "xcodebuild unavailable");
  finish(2);
}
const runtimes = capture("xcrun", ["simctl", "list", "runtimes", "available"]);
if (!/iOS \d/.test(runtimes)) {
  record("simulator runtime", "Not run", "no iOS Simulator runtime installed");
  finish(2);
}
record(
  "simulator runtime",
  "Pass",
  runtimes
    .split("\n")
    .find((l) => /iOS \d/.test(l))
    .trim(),
);
try {
  record("cocoapods", "Pass", capture("pod", ["--version"]).split("\n").pop());
} catch {
  record("cocoapods", "Not run", "pod unavailable");
  finish(2);
}

const devices = JSON.parse(
  capture("xcrun", ["simctl", "list", "devices", "available", "-j"]),
).devices;
const device = Object.values(devices)
  .flat()
  .find((d) => d.name === deviceName || d.udid === deviceName);
if (!device) {
  record(
    "simulator device",
    "Not run",
    `no available simulator named or identified "${deviceName}"`,
  );
  finish(2);
}
record("simulator device", "Pass", `${device.name} (${device.state})`);

// 1. Disposable native project from the Expo config (ios/ is git-ignored and never committed).
rmSync(join(root, "ios"), { recursive: true, force: true });
if (
  !stream(
    "pnpm",
    ["exec", "expo", "prebuild", "--platform", "ios", "--no-install"],
    root,
    join(out, "prebuild.log"),
  )
) {
  record("expo prebuild", "Fail", `see ${join(out, "prebuild.log")}`);
  finish(1);
}
record("expo prebuild", "Pass");
if (!stream("pod", ["install"], join(root, "ios"), join(out, "pod-install.log"))) {
  record("pod install", "Fail", `see ${join(out, "pod-install.log")}`);
  finish(1);
}
record("pod install", "Pass");

// 2. Xcode build for the simulator, ad-hoc signed, derived data outside the repository.
// Always a clean build: an incremental build over a regenerated project left the dev launcher's
// NSLocalNetworkUsageDescription in the Release Info.plist (Task 021, F4).
rmSync(derived, { recursive: true, force: true });
const buildLog = join(out, "xcodebuild.log");
const built = stream(
  "xcodebuild",
  [
    "-workspace",
    "Pantryinternal.xcworkspace",
    "-scheme",
    "Pantryinternal",
    "-configuration",
    configuration,
    "-sdk",
    "iphonesimulator",
    "-destination",
    `id=${device.udid}`,
    "-derivedDataPath",
    derived,
    "CODE_SIGN_IDENTITY=-",
    "CODE_SIGNING_ALLOWED=YES",
    "build",
  ],
  join(root, "ios"),
  buildLog,
);
const log = readFileSync(buildLog, "utf8");
const warnings = new Set(log.match(/^.*: warning: .*$/gm) ?? []).size;
if (!built) {
  const errors = [...new Set(log.match(/^.*: error: .*$/gm) ?? [])].slice(0, 5);
  record("xcodebuild", "Fail", `${errors.join(" | ") || "see log"} (${buildLog})`);
  finish(1);
}
record("xcodebuild", "Pass", `${configuration}, ${warnings} distinct warning lines`);

// 3. Install, launch, screenshot.
const app = join(
  derived,
  "Build",
  "Products",
  `${configuration}-iphonesimulator`,
  "Pantryinternal.app",
);
// `bootstatus -b` boots a shut-down device and waits; a separate `boot` raced it on the first run (Task 021).
capture("xcrun", ["simctl", "bootstatus", device.udid, "-b"]);
capture("xcrun", ["simctl", "install", device.udid, app]);
record("simctl install", "Pass");
const launch = capture("xcrun", ["simctl", "launch", device.udid, bundleId]);
record("simctl launch", "Pass", launch);
execFileSync("sleep", ["6"]);
const shot = join(out, "launch.png");
capture("xcrun", ["simctl", "io", device.udid, "screenshot", shot]);
record(
  "screenshot",
  "Pass",
  `${shot} (written; content is not checked by the script, inspect it by eye)`,
);

// 4. Built-artifact identifiers (AC30 of Task 012).
const plist = JSON.parse(
  capture("plutil", ["-convert", "json", "-o", "-", join(app, "Info.plist")]),
);
const schemes = (plist.CFBundleURLTypes ?? []).flatMap((t) => t.CFBundleURLSchemes);
const usage = Object.keys(plist).filter((k) => k.endsWith("UsageDescription"));
record(
  "built Info.plist",
  plist.CFBundleIdentifier === bundleId && (configuration === "Debug" || usage.length === 0)
    ? "Pass"
    : "Fail",
  `id=${plist.CFBundleIdentifier} name=${plist.CFBundleDisplayName} schemes=${schemes.join(",")} usageDescriptions=${usage.length}`,
);
finish(0);
