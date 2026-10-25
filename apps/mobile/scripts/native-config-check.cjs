// Checks the introspected native configuration (AC23, AC30): identifiers exact, permissions and
// entitlements limited to an allow-list, and development-tooling exceptions enumerated, never silent.
"use strict";

const EXPECTED = {
  name: "Pantry (internal)",
  scheme: "pantryinternal",
  bundleIdentifier: "io.github.stsaturn.pantry.internal",
  androidPackage: "io.github.stsaturn.pantry.internal",
};

/** Enumerated build-tooling exceptions (T012-A6). They exist only because of the development client. */
const DEV_TOOLING_EXCEPTIONS = [
  "ios:NSLocalNetworkUsageDescription (expo-dev-client)",
  "ios:NSBonjourServices (expo-dev-client)",
  "ios:URL scheme exp+pantry-internal (expo-dev-client; the launcher itself is Debug-only and absent from Release)",
  "android:URL scheme exp+pantry-internal (expo-dev-client; no launcher classes in the Release dex)",
  "android:permission <package>.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION (androidx.core; signature-level, own package)",
  "ios:NSAppTransportSecurity.NSAllowsLocalNetworking (only when the API address is http)",
  "android:usesCleartextTraffic (only when the API address is http)",
];

const ALLOWED_USAGE_KEYS = new Set(["NSLocalNetworkUsageDescription"]);
const ALLOWED_ANDROID_PERMISSIONS = new Set(["android.permission.INTERNET"]);
const ALLOWED_ENTITLEMENTS = new Set(["com.apple.developer.applesignin"]);
/** Expo adds the bundle identifier as a scheme; app.config.ts removes it again, so it is not allowed here. */
const ALLOWED_URL_SCHEMES = new Set([EXPECTED.scheme, "exp+pantry-internal"]);

/**
 * Permissions that libraries or the Expo template add to the merged Android manifest and that this app
 * does not use. The introspected configuration cannot see library manifests, so the build must BLOCK each
 * one explicitly (app.config.ts android.blockedPermissions) and the gate fails if one is missing.
 */
const REQUIRED_BLOCKED_ANDROID_PERMISSIONS = [
  "android.permission.READ_EXTERNAL_STORAGE",
  "android.permission.WRITE_EXTERNAL_STORAGE",
  "android.permission.SYSTEM_ALERT_WINDOW",
  "android.permission.VIBRATE",
  "android.permission.USE_BIOMETRIC",
  "android.permission.USE_FINGERPRINT",
  "com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE",
];

/**
 * The only permissions the merged release manifest may hold: INTERNET, and the app's own signature-level
 * DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION that androidx.core adds for non-exported receivers (it grants
 * access to nothing outside this app). Checked on a built APK by scripts/check-merged-manifest.mjs.
 */
const ALLOWED_MERGED_PERMISSION_NAMES = ["android.permission.INTERNET"];
const OWN_PERMISSION_SUFFIX = ".DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION";
const ALLOWED_ANDROID_SCHEMES = new Set([EXPECTED.scheme, "exp+pantry-internal"]);
const FORBIDDEN_WORDS =
  /camera|location|contacts|microphone|notification|tracking|photo|bluetooth|calendar|health|speech|motion|faceid/i;

/** Every Info.plist key the introspected configuration may contain (an allow-list, not a deny pattern). */
const ALLOWED_PLIST_KEYS = new Set([
  "CFBundleDevelopmentRegion",
  "CFBundleExecutable",
  "CFBundleIdentifier",
  "CFBundleName",
  "CFBundlePackageType",
  "CFBundleInfoDictionaryVersion",
  "CFBundleSignature",
  "CFBundleShortVersionString",
  "CFBundleVersion",
  "CFBundleURLTypes",
  "CFBundleDisplayName",
  "CFBundleAllowMixedLocalizations",
  "LSMinimumSystemVersion",
  "LSRequiresIPhoneOS",
  "UILaunchStoryboardName",
  "UIRequiredDeviceCapabilities",
  "UIViewControllerBasedStatusBarAppearance",
  "UIStatusBarStyle",
  "UIRequiresFullScreen",
  "UISupportedInterfaceOrientations",
  "UIUserInterfaceStyle",
  "CADisableMinimumFrameDurationOnPhone",
  "ITSAppUsesNonExemptEncryption",
  "RCTMetroPort",
  "NSAppTransportSecurity",
  // development-client tooling (enumerated exceptions)
  "NSLocalNetworkUsageDescription",
  "NSBonjourServices",
]);

/**
 * @param {any} config output of `expo config --type introspect --json`
 * @param {{ cleartext: boolean }} variant whether the API address is plain http (development builds only)
 */
function checkNativeConfig(config, variant = { cleartext: false }) {
  const problems = [];
  const eq = (what, actual, expected) => {
    if (actual !== expected)
      problems.push(`${what} is ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
  };
  eq("name", config.name, EXPECTED.name);
  eq("scheme", config.scheme, EXPECTED.scheme);
  eq("ios.bundleIdentifier", config.ios?.bundleIdentifier, EXPECTED.bundleIdentifier);
  eq("android.package", config.android?.package, EXPECTED.androidPackage);
  eq("orientation", config.orientation, "portrait");
  eq("ios.supportsTablet", config.ios?.supportsTablet, false);

  const plist = config.ios?.infoPlist ?? {};
  for (const key of Object.keys(plist)) {
    if (!ALLOWED_PLIST_KEYS.has(key))
      problems.push(`ios Info.plist key not on the allow-list: ${key}`);
    if (/^NS.*UsageDescription$/.test(key) && !ALLOWED_USAGE_KEYS.has(key)) {
      problems.push(`ios usage description not allowed: ${key}`);
    }
    if (FORBIDDEN_WORDS.test(key)) problems.push(`ios key not allowed: ${key}`);
  }
  const ats = plist.NSAppTransportSecurity;
  if (ats) {
    for (const k of Object.keys(ats)) {
      if (k === "NSAllowsArbitraryLoads" && ats[k] === false) continue;
      if (k === "NSAllowsLocalNetworking" && variant.cleartext) continue;
      problems.push(`ios ATS exception not allowed: ${k}`);
    }
  }
  for (const entry of plist.CFBundleURLTypes ?? []) {
    for (const s of entry.CFBundleURLSchemes ?? []) {
      if (!ALLOWED_URL_SCHEMES.has(s)) problems.push(`ios URL scheme not allowed: ${s}`);
    }
  }
  // Android cleartext is a build property (not in the manifest introspection): check the plugin option.
  const buildProps = (config.plugins ?? []).find(
    (p) => Array.isArray(p) && p[0] === "expo-build-properties",
  );
  const cleartext = buildProps?.[1]?.android?.usesCleartextTraffic === true;
  if (cleartext !== variant.cleartext) {
    problems.push(`android usesCleartextTraffic is ${cleartext}, expected ${variant.cleartext}`);
  }
  for (const key of Object.keys(config.ios?.entitlements ?? {})) {
    if (!ALLOWED_ENTITLEMENTS.has(key)) problems.push(`ios entitlement not allowed: ${key}`);
  }
  for (const perm of config.android?.permissions ?? []) {
    if (!ALLOWED_ANDROID_PERMISSIONS.has(perm))
      problems.push(`android permission not allowed: ${perm}`);
  }
  // Library-added permissions never appear in the introspected permissions: they must be blocked.
  const blocked = new Set(config.android?.blockedPermissions ?? []);
  for (const perm of REQUIRED_BLOCKED_ANDROID_PERMISSIONS) {
    if (!blocked.has(perm))
      problems.push(`android permission not blocked in blockedPermissions: ${perm}`);
  }
  // The generated app manifest (plugin output) is part of the introspection: check what it requests.
  const manifest = config._internal?.modResults?.android?.manifest?.manifest;
  if (manifest) {
    for (const entry of manifest["uses-permission"] ?? []) {
      const name = entry?.$?.["android:name"];
      if (entry?.$?.["tools:node"] === "remove") continue;
      if (!ALLOWED_ANDROID_PERMISSIONS.has(name))
        problems.push(`android manifest permission not allowed: ${name}`);
    }
    for (const app of manifest.application ?? []) {
      for (const activity of app.activity ?? []) {
        for (const filter of activity["intent-filter"] ?? []) {
          for (const data of filter.data ?? []) {
            const scheme = data?.$?.["android:scheme"];
            if (scheme && !ALLOWED_ANDROID_SCHEMES.has(scheme))
              problems.push(`android URL scheme not allowed: ${scheme}`);
          }
        }
      }
    }
  }
  // Task 013 (AC23, T013-S6): the saved-data cache adds no native configuration. Adding expo-file-system
  // must not bring its config plugin (it would add storage permissions and file-sharing keys), and the
  // keystore items (session, binding record, cache key) must stay out of Android Auto Backup.
  const pluginName = (p) => (Array.isArray(p) ? p[0] : p);
  const plugins = config.plugins ?? [];
  if (plugins.some((p) => pluginName(p) === "expo-file-system")) {
    problems.push("plugin expo-file-system must not be configured (it adds storage permissions)");
  }
  const secureStore = plugins.find((p) => pluginName(p) === "expo-secure-store");
  if (!(Array.isArray(secureStore) && secureStore[1]?.configureAndroidBackup === true)) {
    problems.push("expo-secure-store must keep configureAndroidBackup: true");
  }
  if (config.android?.allowBackup === true) problems.push("android.allowBackup must not be true");
  return problems;
}

/**
 * Checks `aapt2 dump permissions <apk>` output of a BUILT release APK (the merged manifest, which includes
 * library manifests). Run by scripts/check-merged-manifest.mjs as a documented release step.
 * @param {string} text
 * @param {string} [packageName]
 */
function checkMergedPermissions(text, packageName = EXPECTED.androidPackage) {
  const problems = [];
  const names = [...text.matchAll(/^uses-permission(?:-sdk-23)?: name='([^']+)'/gm)].map(
    (m) => m[1],
  );
  if (!names.includes("android.permission.INTERNET"))
    problems.push("merged manifest: expected permission missing: android.permission.INTERNET");
  for (const name of names) {
    if (ALLOWED_MERGED_PERMISSION_NAMES.includes(name)) continue;
    if (name === `${packageName}${OWN_PERMISSION_SUFFIX}`) continue;
    problems.push(`merged manifest permission not allowed: ${name}`);
  }
  return problems;
}

/** Task 013: the only provider the saved-data cache's file library adds (not exported). */
const ALLOWED_MERGED_PROVIDERS = [".FileSystemFileProvider"];
/** Task 014 (T014-S5, founder option 1): the one provider expo-clipboard adds, matched by exact resolved name. */
const EXACT_MERGED_PROVIDERS = ["expo.modules.clipboard.ClipboardFileProvider"];
const ALLOWED_QUERY_ACTIONS = [
  "android.intent.action.OPEN_DOCUMENT_TREE",
  "android.intent.action.VIEW",
];

/**
 * Checks `aapt2 dump xmltree <apk> --file AndroidManifest.xml` output of a BUILT release APK: every
 * provider must be on the allow-list and not exported, and every `<queries>` action must be one the file
 * library declares. Not run until a build exists (T013 section 4.1).
 * @param {string} text
 */
function checkMergedManifestEntries(text) {
  const problems = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s*E: provider\b/.test(lines[i])) continue;
    const indent = lines[i].search(/\S/);
    let name = "";
    let exported = null;
    for (let j = i + 1; j < lines.length; j++) {
      const at = lines[j].search(/\S/);
      if (at <= indent) break;
      const n = /android:name\([^)]*\)="([^"]+)"/.exec(lines[j]);
      if (n && !name && /^\s*A:/.test(lines[j])) name = n[1];
      const e = /android:exported\([^)]*\)=\(type 0x12\)(0x[0-9a-f]+)/.exec(lines[j]);
      if (e) exported = e[1] !== "0x0";
    }
    if (
      !ALLOWED_MERGED_PROVIDERS.some((a) => name.endsWith(a)) &&
      !EXACT_MERGED_PROVIDERS.includes(name)
    )
      problems.push(`merged manifest provider not allowed: ${name || "(unnamed)"}`);
    else if (exported !== false)
      problems.push(`merged manifest provider must set android:exported=false: ${name}`);
  }
  for (const m of text.matchAll(/E: action[^\n]*\n\s*A: android:name\([^)]*\)="([^"]+)"/g)) {
    const inQueries =
      text.lastIndexOf("E: queries", m.index) > text.lastIndexOf("E: application", m.index);
    if (inQueries && !ALLOWED_QUERY_ACTIONS.includes(m[1]))
      problems.push(`merged manifest queries action not allowed: ${m[1]}`);
  }
  return problems;
}

module.exports = {
  checkNativeConfig,
  checkMergedPermissions,
  checkMergedManifestEntries,
  DEV_TOOLING_EXCEPTIONS,
  REQUIRED_BLOCKED_ANDROID_PERMISSIONS,
  EXPECTED,
};
