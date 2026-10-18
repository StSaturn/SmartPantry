import type { ConfigPlugin } from "expo/config-plugins";
import { withInfoPlist } from "expo/config-plugins";
import type { ExpoConfig } from "expo/config";

// Public build configuration only (T012-D4 identifiers are exact). No secret belongs here.
const apiUrl = process.env.EXPO_PUBLIC_API_BASE_URL ?? "";
// Cleartext HTTP is allowed only when the configured API address is plain http (development builds
// against a developer machine). An https address keeps the platform defaults. No real person's token
// crosses a LAN in cleartext (design note 5.2): loopback only for real sign-ins.
const cleartextDev = apiUrl.startsWith("http://");

// Expo adds the bundle identifier as an iOS URL scheme "for Google auth parity". This app uses only the
// approved scheme (AC30), so the alias is removed again. (The dev-client scheme stays: see the AC30 note.)
const withoutBundleIdScheme: ConfigPlugin = (c) =>
  withInfoPlist(c, (m) => {
    const alias = m.ios?.bundleIdentifier;
    m.modResults.CFBundleURLTypes = (m.modResults.CFBundleURLTypes ?? [])
      .map((t: { CFBundleURLSchemes: string[] }) => ({
        ...t,
        CFBundleURLSchemes: t.CFBundleURLSchemes.filter((s) => s !== alias),
      }))
      .filter((t: { CFBundleURLSchemes: string[] }) => t.CFBundleURLSchemes.length > 0);
    return m;
  });

const config: ExpoConfig = {
  name: "Pantry (internal)",
  slug: "pantry-internal",
  version: "0.0.0",
  scheme: "pantryinternal",
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  ios: {
    bundleIdentifier: "io.github.stsaturn.pantry.internal",
    supportsTablet: false,
    usesAppleSignIn: true,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      // Always set explicitly: the Expo default for development builds disables ATS broadly.
      NSAppTransportSecurity: cleartextDev
        ? { NSAllowsLocalNetworking: true }
        : { NSAllowsArbitraryLoads: false },
    },
  },
  android: {
    package: "io.github.stsaturn.pantry.internal",
    blockedPermissions: [
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
      "android.permission.SYSTEM_ALERT_WINDOW",
      // Added by Expo's template (VIBRATE) and by libraries (androidx.biometric via expo-secure-store,
      // the Play install referrer via expo-application). The app uses none of those features:
      // secure storage without biometric authentication, and getInstallationTimeAsync only.
      "android.permission.VIBRATE",
      "android.permission.USE_BIOMETRIC",
      "android.permission.USE_FINGERPRINT",
      "com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE",
    ],
  },
  plugins: [
    ["expo-secure-store", { faceIDPermission: false, configureAndroidBackup: true }],
    "expo-web-browser",
    "expo-apple-authentication",
    ["expo-build-properties", { android: { usesCleartextTraffic: cleartextDev } }],
  ],
};

export default withoutBundleIdScheme(config);
