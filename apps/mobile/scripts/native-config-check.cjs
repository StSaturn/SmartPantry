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
  "ios:URL scheme exp+pantry-internal (expo-dev-client)",
  "ios:NSAppTransportSecurity.NSAllowsLocalNetworking (only when the API address is http)",
  "android:usesCleartextTraffic (only when the API address is http)",
];

const ALLOWED_USAGE_KEYS = new Set(["NSLocalNetworkUsageDescription"]);
const ALLOWED_ANDROID_PERMISSIONS = new Set(["android.permission.INTERNET"]);
const ALLOWED_ENTITLEMENTS = new Set(["com.apple.developer.applesignin"]);
const ALLOWED_URL_SCHEMES = new Set([
  EXPECTED.scheme,
  EXPECTED.bundleIdentifier,
  "exp+pantry-internal",
]);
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
  return problems;
}

module.exports = { checkNativeConfig, DEV_TOOLING_EXCEPTIONS, EXPECTED };
