# Task 012 Technical Lead delta review: exact patches (docs only, not applied)

Date: 2026-10-17. Author: independent Technical Lead (delta review). Base: product commit `aacdda7` on
`task-012-implementation` (PR #23). These patches were applied in a scratch worktree outside the repository and
verified there; nothing was committed to `task-012-implementation`. The implementer applies them verbatim in the one
consolidated bounded correction pass (`git apply`, from the repository root), then reruns every gate.

Verified on the patched scratch tree: `pnpm install --frozen-lockfile` valid; `pnpm check` exit 0; mobile Jest 193 of
193 (was 181; +12 gate tests); `pnpm --filter @smartpantry/mobile build` passes both gates (https and http variants);
Android `prebuild` plus `./gradlew :app:assembleRelease` with NO `NODE_PATH`: BUILD SUCCESSFUL; `aapt2 dump
permissions` lists only `INTERNET` and the app's own `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`; the APK installed
and launched on the emulator `sp-pixel`, the Google button reached Chrome, and the secure-store write path ran with
no error (see the delta review section in `012-mobile-client-foundation.md`). The iOS change (F4 plugin) was verified
at `expo prebuild` (Info.plist URL schemes) and by the gate; the iOS Release build was not rerun by the reviewer, so
the correction pass must rebuild and relaunch iOS.

Order of application: F2 first (it moves `pnpm-lock.yaml`), then F3 and F4 (same files, one patch).

## F2: declare `babel-preset-expo` (build tooling only)

`babel.config.js` names `babel-preset-expo`; Xcode and Gradle run Metro with plain `node`, so under pnpm the preset
was not resolvable from `apps/mobile`. `expo` itself depends on `~58.0.16`; declaring the same range adds no new
package (the lockfile gains one importer entry resolving to the version already installed). Without the patch, plain
`node node_modules/expo/bin/cli export:embed` fails; with it, it succeeds and the Gradle release build bundles.

```diff
diff --git a/apps/mobile/package.json b/apps/mobile/package.json
index 959d4c3..97789a3 100644
--- a/apps/mobile/package.json
+++ b/apps/mobile/package.json
@@ -39,6 +39,7 @@
     "@types/jest": "^30.0.0",
     "@types/node": "^26.6.5",
     "@types/react": "~19.3.0",
+    "babel-preset-expo": "~58.0.16",
     "jest": "^30.5.2",
     "jest-expo": "~58.0.11",
     "react-test-renderer": "19.3.0",
diff --git a/pnpm-lock.yaml b/pnpm-lock.yaml
index f162344..548fc31 100644
--- a/pnpm-lock.yaml
+++ b/pnpm-lock.yaml
@@ -108,6 +108,9 @@ importers:
       '@types/react':
         specifier: ~19.3.0
         version: 19.3.0
+      babel-preset-expo:
+        specifier: ~58.0.16
+        version: 58.0.16(@babel/core@7.29.7)(@babel/runtime@7.29.10)(expo@58.0.12)(react-refresh@0.14.2)
       jest:
         specifier: ^30.5.2
         version: 30.5.2(@types/node@26.6.5)
```

## F3 and F4: block unused library permissions, drop the bundle-identifier URL scheme, extend the gates

What each permission is and why blocking is safe:

| Permission                                                               | Added by                                                                                                       | Needed?                                                                                                                 | Ruling                                  |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `android.permission.USE_BIOMETRIC`, `USE_FINGERPRINT`                    | `androidx.biometric:1.1.0`, a dependency of `expo-secure-store` (biometric prompt for `requireAuthentication`) | No: the app never sets `requireAuthentication`; the secure-store write ran on the emulator with the permissions blocked | Block                                   |
| `com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE` | `com.android.installreferrer:2.2`, a dependency of `expo-application` (`getInstallReferrerAsync`)              | No: the app calls only `getInstallationTimeAsync` (package manager install time) and `nativeApplicationVersion`         | Block                                   |
| `android.permission.VIBRATE`                                             | Expo's prebuild template (app manifest), not a library                                                         | No: no `Vibration` use; the gate never saw it because the introspected config carries no `permissions` field            | Block                                   |
| `<package>.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`                     | `androidx.core:1.17.0`, the app's own signature-level permission for non-exported receivers                    | Needed by the platform library on API below 33; grants access to nothing outside this app                               | Do not block; enumerate as an exception |

URL schemes: `io.github.stsaturn.pantry.internal` is added by Expo core (`@expo/config-plugins` iOS `Scheme`, "for
Google auth parity") and is unused; the patch removes it in the iOS Info.plist (Android never had it).
`exp+pantry-internal` comes from `expo-dev-client` and cannot be removed per build type from one `app.config.ts`
without a separate dev variant; it stays as an enumerated development-tooling exception. It is inert in Release:
the iOS launcher pod is `debugOnly`, and the Android Release dex holds no `DevLauncher` class (checked). The
approved redirect `pantryinternal://auth-callback` is unchanged.

Gate changes: (1) the gate now fails if `android.blockedPermissions` lacks any of the seven enumerated
permissions; (2) it reads the generated app manifest from the introspection (`_internal.modResults.android.manifest`)
and fails on any `uses-permission` not removed with `tools:node="remove"` and not on the allow-list, and on any
Android activity URL scheme other than the two allowed; (3) the iOS scheme allow-list drops the bundle identifier;
(4) new `checkMergedPermissions` plus `scripts/check-merged-manifest.mjs`, a documented release step that reads the
BUILT APK (`aapt2 dump permissions`), so a permission added by a future library cannot pass unseen. The new gate was
also run against the unpatched `aacdda7` introspection and reports the alias scheme, the four unblocked permissions
and `VIBRATE`, i.e. it would have caught all of F3 and F4.

```diff
diff --git a/apps/mobile/README.md b/apps/mobile/README.md
index f4f0aca..2a0213b 100644
--- a/apps/mobile/README.md
+++ b/apps/mobile/README.md
@@ -13,6 +13,9 @@ Business rules stay in `packages/domain`; this app imports the router type only
 - `pnpm --filter @smartpantry/mobile typecheck`
 - `pnpm --filter @smartpantry/mobile build`: two-platform `expo export` with source maps, then the bundle-graph gate
   (no server-only module may reach the bundle) and the native-configuration gate (permissions, entitlements, identifiers)
+- `node apps/mobile/scripts/check-merged-manifest.mjs <app-release.apk>`: release step for a built Android APK (needs the
+  Android SDK, so it is not part of `pnpm build`): fails if the merged manifest, which includes library manifests, holds any
+  permission other than `INTERNET` and the app's own `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`
 - `node apps/mobile/scripts/secret-scan.mjs`: the named, repeatable secret scan (patterns in `scripts/secret-patterns.cjs`)

 ## Configuration
diff --git a/apps/mobile/app.config.ts b/apps/mobile/app.config.ts
index 0eab186..eb76c34 100644
--- a/apps/mobile/app.config.ts
+++ b/apps/mobile/app.config.ts
@@ -1,3 +1,5 @@
+import type { ConfigPlugin } from "expo/config-plugins";
+import { withInfoPlist } from "expo/config-plugins";
 import type { ExpoConfig } from "expo/config";

 // Public build configuration only (T012-D4 identifiers are exact). No secret belongs here.
@@ -7,6 +9,20 @@ const apiUrl = process.env.EXPO_PUBLIC_API_BASE_URL ?? "";
 // crosses a LAN in cleartext (design note 5.2): loopback only for real sign-ins.
 const cleartextDev = apiUrl.startsWith("http://");

+// Expo adds the bundle identifier as an iOS URL scheme "for Google auth parity". This app uses only the
+// approved scheme (AC30), so the alias is removed again. (The dev-client scheme stays: see the AC30 note.)
+const withoutBundleIdScheme: ConfigPlugin = (c) =>
+  withInfoPlist(c, (m) => {
+    const alias = m.ios?.bundleIdentifier;
+    m.modResults.CFBundleURLTypes = (m.modResults.CFBundleURLTypes ?? [])
+      .map((t: { CFBundleURLSchemes: string[] }) => ({
+        ...t,
+        CFBundleURLSchemes: t.CFBundleURLSchemes.filter((s) => s !== alias),
+      }))
+      .filter((t: { CFBundleURLSchemes: string[] }) => t.CFBundleURLSchemes.length > 0);
+    return m;
+  });
+
 const config: ExpoConfig = {
   name: "Pantry (internal)",
   slug: "pantry-internal",
@@ -32,6 +48,13 @@ const config: ExpoConfig = {
       "android.permission.READ_EXTERNAL_STORAGE",
       "android.permission.WRITE_EXTERNAL_STORAGE",
       "android.permission.SYSTEM_ALERT_WINDOW",
+      // Added by Expo's template (VIBRATE) and by libraries (androidx.biometric via expo-secure-store,
+      // the Play install referrer via expo-application). The app uses none of those features:
+      // secure storage without biometric authentication, and getInstallationTimeAsync only.
+      "android.permission.VIBRATE",
+      "android.permission.USE_BIOMETRIC",
+      "android.permission.USE_FINGERPRINT",
+      "com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE",
     ],
   },
   plugins: [
@@ -42,4 +65,4 @@ const config: ExpoConfig = {
   ],
 };

-export default config;
+export default withoutBundleIdScheme(config);
diff --git a/apps/mobile/scripts/check-merged-manifest.mjs b/apps/mobile/scripts/check-merged-manifest.mjs
new file mode 100644
index 0000000..01b679e
--- /dev/null
+++ b/apps/mobile/scripts/check-merged-manifest.mjs
@@ -0,0 +1,38 @@
+// Release step (not part of `pnpm build`, which has no Android SDK in CI): check the permissions of a BUILT
+// Android release APK, i.e. the merged manifest that includes every library manifest (AC23).
+//   node apps/mobile/scripts/check-merged-manifest.mjs <app-release.apk>
+//   node apps/mobile/scripts/check-merged-manifest.mjs --dump <file holding `aapt2 dump permissions` output>
+import { execFileSync } from "node:child_process";
+import { existsSync, readdirSync, readFileSync } from "node:fs";
+import { createRequire } from "node:module";
+import { join } from "node:path";
+
+const require = createRequire(import.meta.url);
+const { checkMergedPermissions } = require("./native-config-check.cjs");
+
+function aapt2() {
+  const home = process.env.ANDROID_HOME ?? join(process.env.HOME ?? "", "Library/Android/sdk");
+  const tools = join(home, "build-tools");
+  const versions = existsSync(tools) ? readdirSync(tools).sort() : [];
+  if (versions.length === 0)
+    throw new Error("aapt2 not found: set ANDROID_HOME to the Android SDK");
+  return join(tools, versions[versions.length - 1], "aapt2");
+}
+
+const args = process.argv.slice(2);
+const text =
+  args[0] === "--dump" && args[1]
+    ? readFileSync(args[1], "utf8")
+    : args[0]
+      ? execFileSync(aapt2(), ["dump", "permissions", args[0]], { encoding: "utf8" })
+      : null;
+if (text === null) {
+  console.error("usage: check-merged-manifest.mjs <apk> | --dump <file>");
+  process.exit(2);
+}
+const problems = checkMergedPermissions(text);
+if (problems.length > 0) {
+  console.error(problems.join("\n"));
+  process.exit(1);
+}
+console.log("merged manifest permissions within the allow-list");
diff --git a/apps/mobile/scripts/gates.d.ts b/apps/mobile/scripts/gates.d.ts
index fade8e4..5562883 100644
--- a/apps/mobile/scripts/gates.d.ts
+++ b/apps/mobile/scripts/gates.d.ts
@@ -3,7 +3,9 @@ declare module "*bundle-check.cjs" {
 }
 declare module "*native-config-check.cjs" {
   export function checkNativeConfig(config: unknown, variant?: { cleartext: boolean }): string[];
+  export function checkMergedPermissions(text: string, packageName?: string): string[];
   export const DEV_TOOLING_EXCEPTIONS: string[];
+  export const REQUIRED_BLOCKED_ANDROID_PERMISSIONS: string[];
 }
 declare module "*secret-patterns.cjs" {
   export function scanText(file: string, text: string): string[];
diff --git a/apps/mobile/scripts/native-config-check.cjs b/apps/mobile/scripts/native-config-check.cjs
index b09002b..a7b0cf0 100644
--- a/apps/mobile/scripts/native-config-check.cjs
+++ b/apps/mobile/scripts/native-config-check.cjs
@@ -13,7 +13,9 @@ const EXPECTED = {
 const DEV_TOOLING_EXCEPTIONS = [
   "ios:NSLocalNetworkUsageDescription (expo-dev-client)",
   "ios:NSBonjourServices (expo-dev-client)",
-  "ios:URL scheme exp+pantry-internal (expo-dev-client)",
+  "ios:URL scheme exp+pantry-internal (expo-dev-client; the launcher itself is Debug-only and absent from Release)",
+  "android:URL scheme exp+pantry-internal (expo-dev-client; no launcher classes in the Release dex)",
+  "android:permission <package>.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION (androidx.core; signature-level, own package)",
   "ios:NSAppTransportSecurity.NSAllowsLocalNetworking (only when the API address is http)",
   "android:usesCleartextTraffic (only when the API address is http)",
 ];
@@ -21,11 +23,32 @@ const DEV_TOOLING_EXCEPTIONS = [
 const ALLOWED_USAGE_KEYS = new Set(["NSLocalNetworkUsageDescription"]);
 const ALLOWED_ANDROID_PERMISSIONS = new Set(["android.permission.INTERNET"]);
 const ALLOWED_ENTITLEMENTS = new Set(["com.apple.developer.applesignin"]);
-const ALLOWED_URL_SCHEMES = new Set([
-  EXPECTED.scheme,
-  EXPECTED.bundleIdentifier,
-  "exp+pantry-internal",
-]);
+/** Expo adds the bundle identifier as a scheme; app.config.ts removes it again, so it is not allowed here. */
+const ALLOWED_URL_SCHEMES = new Set([EXPECTED.scheme, "exp+pantry-internal"]);
+
+/**
+ * Permissions that libraries or the Expo template add to the merged Android manifest and that this app
+ * does not use. The introspected configuration cannot see library manifests, so the build must BLOCK each
+ * one explicitly (app.config.ts android.blockedPermissions) and the gate fails if one is missing.
+ */
+const REQUIRED_BLOCKED_ANDROID_PERMISSIONS = [
+  "android.permission.READ_EXTERNAL_STORAGE",
+  "android.permission.WRITE_EXTERNAL_STORAGE",
+  "android.permission.SYSTEM_ALERT_WINDOW",
+  "android.permission.VIBRATE",
+  "android.permission.USE_BIOMETRIC",
+  "android.permission.USE_FINGERPRINT",
+  "com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE",
+];
+
+/**
+ * The only permissions the merged release manifest may hold: INTERNET, and the app's own signature-level
+ * DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION that androidx.core adds for non-exported receivers (it grants
+ * access to nothing outside this app). Checked on a built APK by scripts/check-merged-manifest.mjs.
+ */
+const ALLOWED_MERGED_PERMISSION_NAMES = ["android.permission.INTERNET"];
+const OWN_PERMISSION_SUFFIX = ".DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION";
+const ALLOWED_ANDROID_SCHEMES = new Set([EXPECTED.scheme, "exp+pantry-internal"]);
 const FORBIDDEN_WORDS =
   /camera|location|contacts|microphone|notification|tracking|photo|bluetooth|calendar|health|speech|motion|faceid/i;

@@ -115,7 +138,61 @@ function checkNativeConfig(config, variant = { cleartext: false }) {
     if (!ALLOWED_ANDROID_PERMISSIONS.has(perm))
       problems.push(`android permission not allowed: ${perm}`);
   }
+  // Library-added permissions never appear in the introspected permissions: they must be blocked.
+  const blocked = new Set(config.android?.blockedPermissions ?? []);
+  for (const perm of REQUIRED_BLOCKED_ANDROID_PERMISSIONS) {
+    if (!blocked.has(perm))
+      problems.push(`android permission not blocked in blockedPermissions: ${perm}`);
+  }
+  // The generated app manifest (plugin output) is part of the introspection: check what it requests.
+  const manifest = config._internal?.modResults?.android?.manifest?.manifest;
+  if (manifest) {
+    for (const entry of manifest["uses-permission"] ?? []) {
+      const name = entry?.$?.["android:name"];
+      if (entry?.$?.["tools:node"] === "remove") continue;
+      if (!ALLOWED_ANDROID_PERMISSIONS.has(name))
+        problems.push(`android manifest permission not allowed: ${name}`);
+    }
+    for (const app of manifest.application ?? []) {
+      for (const activity of app.activity ?? []) {
+        for (const filter of activity["intent-filter"] ?? []) {
+          for (const data of filter.data ?? []) {
+            const scheme = data?.$?.["android:scheme"];
+            if (scheme && !ALLOWED_ANDROID_SCHEMES.has(scheme))
+              problems.push(`android URL scheme not allowed: ${scheme}`);
+          }
+        }
+      }
+    }
+  }
+  return problems;
+}
+
+/**
+ * Checks `aapt2 dump permissions <apk>` output of a BUILT release APK (the merged manifest, which includes
+ * library manifests). Run by scripts/check-merged-manifest.mjs as a documented release step.
+ * @param {string} text
+ * @param {string} [packageName]
+ */
+function checkMergedPermissions(text, packageName = EXPECTED.androidPackage) {
+  const problems = [];
+  const names = [...text.matchAll(/^uses-permission(?:-sdk-23)?: name='([^']+)'/gm)].map(
+    (m) => m[1],
+  );
+  if (!names.includes("android.permission.INTERNET"))
+    problems.push("merged manifest: expected permission missing: android.permission.INTERNET");
+  for (const name of names) {
+    if (ALLOWED_MERGED_PERMISSION_NAMES.includes(name)) continue;
+    if (name === `${packageName}${OWN_PERMISSION_SUFFIX}`) continue;
+    problems.push(`merged manifest permission not allowed: ${name}`);
+  }
   return problems;
 }

-module.exports = { checkNativeConfig, DEV_TOOLING_EXCEPTIONS, EXPECTED };
+module.exports = {
+  checkNativeConfig,
+  checkMergedPermissions,
+  DEV_TOOLING_EXCEPTIONS,
+  REQUIRED_BLOCKED_ANDROID_PERMISSIONS,
+  EXPECTED,
+};
diff --git a/apps/mobile/test/guards.test.ts b/apps/mobile/test/guards.test.ts
index b9e00b3..a2c8187 100644
--- a/apps/mobile/test/guards.test.ts
+++ b/apps/mobile/test/guards.test.ts
@@ -2,7 +2,11 @@ import { readFileSync } from "node:fs";
 import { join } from "node:path";
 import { execFileSync } from "node:child_process";
 import { checkSourceMap } from "../scripts/bundle-check.cjs";
-import { checkNativeConfig } from "../scripts/native-config-check.cjs";
+import {
+  checkMergedPermissions,
+  checkNativeConfig,
+  REQUIRED_BLOCKED_ANDROID_PERMISSIONS,
+} from "../scripts/native-config-check.cjs";
 import { scanText } from "../scripts/secret-patterns.cjs";

 const domain = ["/repo/packages/domain/src/index.ts", "/repo/packages/domain/src/format.ts"];
@@ -18,11 +22,10 @@ const goodConfig = () => ({
       NSLocalNetworkUsageDescription: "dev client",
       CFBundleURLTypes: [
         {
-          CFBundleURLSchemes: [
-            "pantryinternal",
-            "io.github.stsaturn.pantry.internal",
-            "exp+pantry-internal",
-          ],
+          CFBundleURLSchemes: ["pantryinternal"],
+        },
+        {
+          CFBundleURLSchemes: ["exp+pantry-internal"],
         },
       ],
     },
@@ -31,7 +34,38 @@ const goodConfig = () => ({
   android: {
     package: "io.github.stsaturn.pantry.internal",
     permissions: ["android.permission.INTERNET"],
+    blockedPermissions: [...REQUIRED_BLOCKED_ANDROID_PERMISSIONS],
   },
+  _internal: {
+    modResults: {
+      android: {
+        manifest: {
+          manifest: {
+            "uses-permission": [
+              { $: { "android:name": "android.permission.INTERNET" } },
+              { $: { "android:name": "android.permission.VIBRATE", "tools:node": "remove" } },
+            ],
+            application: [
+              {
+                activity: [
+                  {
+                    "intent-filter": [
+                      {
+                        data: [
+                          { $: { "android:scheme": "pantryinternal" } },
+                          { $: { "android:scheme": "exp+pantry-internal" } },
+                        ],
+                      },
+                    ],
+                  },
+                ],
+              },
+            ],
+          },
+        },
+      },
+    },
+  } as Record<string, any>, // eslint-disable-line @typescript-eslint/no-explicit-any
   plugins: [["expo-build-properties", { android: { usesCleartextTraffic: false } }]] as unknown[],
 });

@@ -130,6 +164,36 @@ describe("native configuration gate (AC23, AC30, Q8)", () => {
     http.plugins = [["expo-build-properties", { android: { usesCleartextTraffic: true } }]];
     expect(checkNativeConfig(http, { cleartext: true })).toEqual([]);
   });
+  it("fails when a library-added Android permission is not blocked (AC23, F3)", () => {
+    for (const perm of REQUIRED_BLOCKED_ANDROID_PERMISSIONS) {
+      const c = goodConfig();
+      c.android.blockedPermissions = c.android.blockedPermissions.filter((p) => p !== perm);
+      expect(checkNativeConfig(c).join()).toContain(perm);
+    }
+    const none = goodConfig();
+    delete (none.android as { blockedPermissions?: string[] }).blockedPermissions;
+    expect(checkNativeConfig(none).length).toBe(REQUIRED_BLOCKED_ANDROID_PERMISSIONS.length);
+  });
+  it("fails a permission the generated Android manifest requests unless it is removed (F3)", () => {
+    const c = goodConfig();
+    const list = c._internal.modResults.android.manifest.manifest["uses-permission"];
+    list.push({ $: { "android:name": "android.permission.USE_BIOMETRIC" } });
+    expect(checkNativeConfig(c).join()).toContain("android.permission.USE_BIOMETRIC");
+    list[list.length - 1].$["tools:node"] = "remove";
+    expect(checkNativeConfig(c)).toEqual([]);
+  });
+  it("fails an unapproved Android URL scheme and the iOS bundle-identifier alias (F4, AC30)", () => {
+    const a = goodConfig();
+    a._internal.modResults.android.manifest.manifest.application[0].activity[0][
+      "intent-filter"
+    ][0].data.push({ $: { "android:scheme": "io.github.stsaturn.pantry.internal" } });
+    expect(checkNativeConfig(a).join()).toContain("android URL scheme not allowed");
+    const i = goodConfig();
+    i.ios.infoPlist.CFBundleURLTypes[0]!.CFBundleURLSchemes.push(
+      "io.github.stsaturn.pantry.internal",
+    );
+    expect(checkNativeConfig(i).join()).toContain("ios URL scheme not allowed");
+  });
   it("requires the exact identifiers, display name, scheme and portrait lock", () => {
     for (const [mutate, word] of [
       [
@@ -170,6 +234,33 @@ describe("native configuration gate (AC23, AC30, Q8)", () => {
   });
 });

+describe("merged Android manifest check on a built APK (AC23, F3)", () => {
+  const base = [
+    "package: io.github.stsaturn.pantry.internal",
+    "permission: io.github.stsaturn.pantry.internal.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION",
+    "uses-permission: name='android.permission.INTERNET'",
+    "uses-permission: name='io.github.stsaturn.pantry.internal.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'",
+  ].join("\n");
+  it("passes INTERNET plus the app's own signature-level receiver permission", () => {
+    expect(checkMergedPermissions(base)).toEqual([]);
+  });
+  it.each(REQUIRED_BLOCKED_ANDROID_PERMISSIONS)(
+    "fails when the merged manifest holds %s",
+    (perm) => {
+      const problems = checkMergedPermissions(`${base}\nuses-permission: name='${perm}'`);
+      expect(problems.join()).toContain(perm);
+    },
+  );
+  it("fails another app's receiver permission and a missing INTERNET", () => {
+    expect(
+      checkMergedPermissions(
+        `${base}\nuses-permission: name='com.other.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'`,
+      ).length,
+    ).toBe(1);
+    expect(checkMergedPermissions("uses-permission: name='x'").join()).toContain("INTERNET");
+  });
+});
+
 describe("repository hygiene (AC12, Q13)", () => {
   const pkg = JSON.parse(readFileSync(join(__dirname, "..", "package.json"), "utf8")) as {
     dependencies: Record<string, string>;
```

## Tests the patch adds (in `apps/mobile/test/guards.test.ts`)

- the gate fails for each of the seven permissions when missing from `blockedPermissions` (and all seven when absent);
- the gate fails for a `uses-permission` in the generated manifest unless it carries `tools:node="remove"`;
- the gate fails for an unapproved Android URL scheme and for the bundle-identifier iOS scheme;
- `checkMergedPermissions` passes `INTERNET` plus the own receiver permission, fails each of the seven, fails another
  package's receiver permission, and fails a missing `INTERNET`.

## Documentation the correction pass must change in the same commit

- AC30 wording (see "Technical Lead delta review (2026-10-17)" in `012-mobile-client-foundation.md`, ruling 5).
- `012-device-verification-record.md`, "AC23 and AC30 on the built artifacts": add a dated note that F3 and F4 are
  resolved by the correction, and replace the permission and scheme rows with the re-measured values from the
  rebuilt artifacts on both platforms.
- `apps/mobile/README.md` is already in the patch (release step).
