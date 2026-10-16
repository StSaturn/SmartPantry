import type { ExpoConfig } from "expo/config";

// Public build configuration only (T012-D4 identifiers are exact). No secret belongs here.
const apiUrl = process.env.EXPO_PUBLIC_API_BASE_URL ?? "";
// Cleartext HTTP is allowed only when the configured API address is plain http (development builds
// against a developer machine). An https address keeps the platform defaults. No real person's token
// crosses a LAN in cleartext (design note 5.2): loopback only for real sign-ins.
const cleartextDev = apiUrl.startsWith("http://");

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
    ],
  },
  plugins: [
    ["expo-secure-store", { faceIDPermission: false, configureAndroidBackup: true }],
    "expo-web-browser",
    "expo-apple-authentication",
    ["expo-build-properties", { android: { usesCleartextTraffic: cleartextDev } }],
  ],
};

export default config;
