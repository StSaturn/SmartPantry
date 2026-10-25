import { readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { checkSourceMap } from "../scripts/bundle-check.cjs";
import {
  checkMergedManifestEntries,
  checkMergedPermissions,
  checkNativeConfig,
  REQUIRED_BLOCKED_ANDROID_PERMISSIONS,
} from "../scripts/native-config-check.cjs";
import { scanText } from "../scripts/secret-patterns.cjs";

const domain = ["/repo/packages/domain/src/index.ts", "/repo/packages/domain/src/format.ts"];
const goodConfig = () => ({
  name: "Pantry (internal)",
  scheme: "pantryinternal",
  orientation: "portrait",
  ios: {
    bundleIdentifier: "io.github.stsaturn.pantry.internal",
    supportsTablet: false,
    infoPlist: {
      NSAppTransportSecurity: { NSAllowsArbitraryLoads: false },
      NSLocalNetworkUsageDescription: "dev client",
      CFBundleURLTypes: [
        {
          CFBundleURLSchemes: ["pantryinternal"],
        },
        {
          CFBundleURLSchemes: ["exp+pantry-internal"],
        },
      ],
    },
    entitlements: { "com.apple.developer.applesignin": ["Default"] },
  },
  android: {
    package: "io.github.stsaturn.pantry.internal",
    permissions: ["android.permission.INTERNET"],
    blockedPermissions: [...REQUIRED_BLOCKED_ANDROID_PERMISSIONS],
  },
  _internal: {
    modResults: {
      android: {
        manifest: {
          manifest: {
            "uses-permission": [
              { $: { "android:name": "android.permission.INTERNET" } },
              { $: { "android:name": "android.permission.VIBRATE", "tools:node": "remove" } },
            ],
            application: [
              {
                activity: [
                  {
                    "intent-filter": [
                      {
                        data: [
                          { $: { "android:scheme": "pantryinternal" } },
                          { $: { "android:scheme": "exp+pantry-internal" } },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        },
      },
    },
  } as Record<string, any>, // eslint-disable-line @typescript-eslint/no-explicit-any
  plugins: [
    ["expo-secure-store", { faceIDPermission: false, configureAndroidBackup: true }],
    ["expo-build-properties", { android: { usesCleartextTraffic: false } }],
  ] as unknown[],
});

describe("bundle graph gate (AC22, Q7)", () => {
  it("passes a clean source map that includes the domain sources", () => {
    expect(
      checkSourceMap(
        { sources: [...domain, "/repo/node_modules/.pnpm/react@19/node_modules/react/index.js"] },
        "ios",
      ),
    ).toEqual([]);
  });
  it.each([
    "/repo/node_modules/.pnpm/drizzle-orm@0.45.4/node_modules/drizzle-orm/index.js",
    "/repo/node_modules/.pnpm/postgres@3.4.9/node_modules/postgres/src/index.js",
    "/repo/node_modules/.pnpm/pg@8.0.0/node_modules/pg/lib/index.js",
    "/repo/node_modules/.pnpm/server-only@0.0.1/node_modules/server-only/index.js",
    "/repo/node_modules/.pnpm/@supabase+ssr@0.12.7/node_modules/@supabase/ssr/dist/index.js",
    "/repo/node_modules/.pnpm/next@16.4.0/node_modules/next/dist/server.js",
    "/repo/apps/mobile/node_modules/@smartpantry/database/src/index.ts",
    "/repo/packages/database/src/schema.ts",
    "/repo/packages/api/src/cooking.ts",
    "node:crypto",
  ])("fails when %s is in the bundle", (bad) => {
    const problems = checkSourceMap({ sources: [...domain, bad] }, "ios");
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.join()).toContain("server-only module");
  });
  it("fails an empty scan and a bundle missing the shared domain sources", () => {
    expect(checkSourceMap({ sources: [] }, "ios").length).toBeGreaterThan(0);
    expect(
      checkSourceMap({ sources: ["/repo/node_modules/react/index.js"] }, "ios").join(),
    ).toContain("expected shared source missing");
  });
});

describe("native configuration gate (AC23, AC30, Q8)", () => {
  it("passes the expected configuration", () => {
    expect(checkNativeConfig(goodConfig())).toEqual([]);
  });
  it("fails each camera, location, contacts, microphone, notification, tracking, photo permission or entitlement", () => {
    for (const key of [
      "NSCameraUsageDescription",
      "NSLocationWhenInUseUsageDescription",
      "NSContactsUsageDescription",
      "NSMicrophoneUsageDescription",
      "NSUserTrackingUsageDescription",
      "NSPhotoLibraryUsageDescription",
      "NSFaceIDUsageDescription",
    ]) {
      const c = goodConfig();
      (c.ios.infoPlist as Record<string, unknown>)[key] = "why";
      expect(checkNativeConfig(c).length).toBeGreaterThan(0);
    }
    for (const perm of [
      "android.permission.CAMERA",
      "android.permission.ACCESS_FINE_LOCATION",
      "android.permission.RECORD_AUDIO",
      "android.permission.POST_NOTIFICATIONS",
      "android.permission.READ_CONTACTS",
      "android.permission.SYSTEM_ALERT_WINDOW",
    ]) {
      const c = goodConfig();
      c.android.permissions.push(perm);
      expect(checkNativeConfig(c).join()).toContain(perm);
    }
    const e = goodConfig();
    (e.ios.entitlements as Record<string, unknown>)["aps-environment"] = "development";
    expect(checkNativeConfig(e).join()).toContain("aps-environment");
  });
  it("fails a broad ATS exception and a foreign URL scheme", () => {
    const a = goodConfig();
    (a.ios.infoPlist.NSAppTransportSecurity as Record<string, unknown>).NSAllowsArbitraryLoads =
      true;
    expect(checkNativeConfig(a).join()).toContain("ATS");
    const s = goodConfig();
    s.ios.infoPlist.CFBundleURLTypes[0]!.CFBundleURLSchemes.push("evil");
    expect(checkNativeConfig(s).join()).toContain("evil");
  });
  it("is an allow-list: an unlisted Info.plist key fails, the cleartext flag must match the variant", () => {
    for (const key of [
      "UIBackgroundModes",
      "LSApplicationQueriesSchemes",
      "NSAppleMusicUsageDescription",
    ]) {
      const c = goodConfig();
      (c.ios.infoPlist as Record<string, unknown>)[key] = ["x"];
      expect(checkNativeConfig(c).join()).toContain(key);
    }
    const lan = goodConfig();
    lan.ios.infoPlist.NSAppTransportSecurity = { NSAllowsLocalNetworking: true } as never;
    expect(checkNativeConfig(lan).join()).toContain("ATS"); // https variant
    expect(checkNativeConfig(lan, { cleartext: true }).join()).toContain("usesCleartextTraffic");
    const http = goodConfig();
    http.ios.infoPlist.NSAppTransportSecurity = { NSAllowsLocalNetworking: true } as never;
    http.plugins = [
      ["expo-secure-store", { faceIDPermission: false, configureAndroidBackup: true }],
      ["expo-build-properties", { android: { usesCleartextTraffic: true } }],
    ];
    expect(checkNativeConfig(http, { cleartext: true })).toEqual([]);
  });
  it("fails when a library-added Android permission is not blocked (AC23, F3)", () => {
    for (const perm of REQUIRED_BLOCKED_ANDROID_PERMISSIONS) {
      const c = goodConfig();
      c.android.blockedPermissions = c.android.blockedPermissions.filter((p) => p !== perm);
      expect(checkNativeConfig(c).join()).toContain(perm);
    }
    const none = goodConfig();
    delete (none.android as { blockedPermissions?: string[] }).blockedPermissions;
    expect(checkNativeConfig(none).length).toBe(REQUIRED_BLOCKED_ANDROID_PERMISSIONS.length);
  });
  it("fails a permission the generated Android manifest requests unless it is removed (F3)", () => {
    const c = goodConfig();
    const list = c._internal.modResults.android.manifest.manifest["uses-permission"];
    list.push({ $: { "android:name": "android.permission.USE_BIOMETRIC" } });
    expect(checkNativeConfig(c).join()).toContain("android.permission.USE_BIOMETRIC");
    list[list.length - 1].$["tools:node"] = "remove";
    expect(checkNativeConfig(c)).toEqual([]);
  });
  it("fails an unapproved Android URL scheme and the iOS bundle-identifier alias (F4, AC30)", () => {
    const a = goodConfig();
    a._internal.modResults.android.manifest.manifest.application[0].activity[0][
      "intent-filter"
    ][0].data.push({ $: { "android:scheme": "io.github.stsaturn.pantry.internal" } });
    expect(checkNativeConfig(a).join()).toContain("android URL scheme not allowed");
    const i = goodConfig();
    i.ios.infoPlist.CFBundleURLTypes[0]!.CFBundleURLSchemes.push(
      "io.github.stsaturn.pantry.internal",
    );
    expect(checkNativeConfig(i).join()).toContain("ios URL scheme not allowed");
  });
  it("requires the exact identifiers, display name, scheme and portrait lock", () => {
    for (const [mutate, word] of [
      [
        (c: ReturnType<typeof goodConfig>) => {
          c.name = "Smart Pantry";
        },
        "name",
      ],
      [
        (c: ReturnType<typeof goodConfig>) => {
          c.scheme = "other";
        },
        "scheme",
      ],
      [
        (c: ReturnType<typeof goodConfig>) => {
          c.ios.bundleIdentifier = "com.example.app";
        },
        "bundleIdentifier",
      ],
      [
        (c: ReturnType<typeof goodConfig>) => {
          c.android.package = "com.example.app";
        },
        "package",
      ],
      [
        (c: ReturnType<typeof goodConfig>) => {
          c.orientation = "default";
        },
        "orientation",
      ],
    ] as const) {
      const c = goodConfig();
      mutate(c);
      expect(checkNativeConfig(c).join()).toContain(word);
    }
  });
});

type Cfg = ReturnType<typeof goodConfig> & {
  android: { allowBackup?: boolean };
  ios: { infoPlist: Record<string, unknown> };
};

describe("saved-data cache adds no native configuration (AC23, T013-S6; configuration evidence)", () => {
  it("passes the expected configuration with the cache dependency present", () => {
    expect(checkNativeConfig(goodConfig())).toEqual([]);
  });
  it.each([
    ["UIFileSharingEnabled", (c: Cfg) => (c.ios.infoPlist.UIFileSharingEnabled = true)],
    [
      "LSSupportsOpeningDocumentsInPlace",
      (c: Cfg) => (c.ios.infoPlist.LSSupportsOpeningDocumentsInPlace = true),
    ],
    ["allowBackup", (c: Cfg) => (c.android.allowBackup = true)],
    ["expo-file-system", (c: Cfg) => c.plugins.push("expo-file-system")],
    ["expo-file-system", (c: Cfg) => c.plugins.push(["expo-file-system", {}])],
    [
      "configureAndroidBackup",
      (c: Cfg) => (c.plugins[0] = ["expo-secure-store", { configureAndroidBackup: false }]),
    ],
    ["configureAndroidBackup", (c: Cfg) => (c.plugins = c.plugins.slice(1))],
    [
      "android.permission.WRITE_EXTERNAL_STORAGE",
      (c: Cfg) => c.android.permissions.push("android.permission.WRITE_EXTERNAL_STORAGE"),
    ],
  ])("fails %s", (word, mutate) => {
    const c = goodConfig() as Cfg;
    mutate(c);
    expect(checkNativeConfig(c).join()).toContain(word);
  });
});

describe("merged manifest providers and queries on a built APK (Not run until a build exists)", () => {
  const tree = (provider: string, exported: string, action: string) =>
    [
      "N: android=http://schemas.android.com/apk/res/android",
      "  E: manifest (line=2)",
      "    E: queries (line=10)",
      "      E: intent (line=11)",
      "        E: action (line=12)",
      `          A: android:name(0x01010003)="${action}" (Raw: "${action}")`,
      "    E: application (line=20)",
      "      E: provider (line=30)",
      `        A: android:name(0x01010003)="${provider}" (Raw: "${provider}")`,
      `        A: android:exported(0x01010010)=(type 0x12)${exported}`,
    ].join("\n");
  it("passes the file library's non-exported provider and its two query actions", () => {
    expect(
      checkMergedManifestEntries(
        tree("expo.modules.filesystem.FileSystemFileProvider", "0x0", "android.intent.action.VIEW"),
      ),
    ).toEqual([]);
  });
  it("fails an unknown provider, an exported provider and an unknown queries action", () => {
    expect(
      checkMergedManifestEntries(
        tree("com.other.Provider", "0x0", "android.intent.action.VIEW"),
      ).join(),
    ).toContain("com.other.Provider");
    expect(
      checkMergedManifestEntries(
        tree(
          "expo.modules.filesystem.FileSystemFileProvider",
          "0xffffffff",
          "android.intent.action.VIEW",
        ),
      ).join(),
    ).toContain("exported");
    expect(
      checkMergedManifestEntries(
        tree("expo.modules.filesystem.FileSystemFileProvider", "0x0", "android.intent.action.SEND"),
      ).join(),
    ).toContain("android.intent.action.SEND");
  });

  // expo-clipboard 58.0.4's real manifest: a relative `.ClipboardFileProvider` that the merger resolves
  // with the library namespace `expo.modules.clipboard`, plus a meta-data child with its own android:name.
  const clipboardProvider = (name: string, exported: string | null) =>
    [
      "      E: provider (line=40)",
      `        A: android:name(0x01010003)="${name}" (Raw: "${name}")`,
      '        A: android:authorities(0x01010018)="io.github.stsaturn.pantry.ClipboardFileProvider" (Raw: "io.github.stsaturn.pantry.ClipboardFileProvider")',
      ...(exported === null
        ? []
        : [`        A: android:exported(0x01010010)=(type 0x12)${exported}`]),
      "        A: android:grantUriPermissions(0x0101001b)=(type 0x12)0xffffffff",
      "        E: meta-data (line=45)",
      '          A: android:name(0x01010003)="expo.modules.clipboard.CLIPBOARD_FILE_PROVIDER_PATHS" (Raw: "expo.modules.clipboard.CLIPBOARD_FILE_PROVIDER_PATHS")',
      "          A: android:resource(0x01010025)=@0x7f150001",
    ].join("\n");
  const withProviders = (...providers: string[]) =>
    ["E: manifest (line=2)", "    E: application (line=20)", ...providers].join("\n");
  const CLIPBOARD = "expo.modules.clipboard.ClipboardFileProvider";
  const FILES = "expo.modules.filesystem.FileSystemFileProvider";
  it("accepts the exact clipboard provider when not exported, next to the file provider", () => {
    expect(
      checkMergedManifestEntries(
        withProviders(clipboardProvider(FILES, "0x0"), clipboardProvider(CLIPBOARD, "0x0")),
      ),
    ).toEqual([]);
  });
  it("rejects the clipboard provider when exported or when the exported attribute is missing", () => {
    expect(
      checkMergedManifestEntries(withProviders(clipboardProvider(CLIPBOARD, "0xffffffff"))).join(),
    ).toContain("exported");
    expect(
      checkMergedManifestEntries(withProviders(clipboardProvider(CLIPBOARD, null))).join(),
    ).toContain("exported");
  });
  it("rejects a look-alike name and any other provider, and does not read the meta-data name", () => {
    for (const name of [
      "com.example.ClipboardFileProvider",
      ".ClipboardFileProvider",
      `${CLIPBOARD}2`,
      "com.other.Provider",
    ]) {
      expect(
        checkMergedManifestEntries(withProviders(clipboardProvider(name, "0x0"))).join(),
      ).toContain(`not allowed: ${name}`);
    }
  });
});

describe("merged Android manifest check on a built APK (AC23, F3)", () => {
  const base = [
    "package: io.github.stsaturn.pantry.internal",
    "permission: io.github.stsaturn.pantry.internal.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION",
    "uses-permission: name='android.permission.INTERNET'",
    "uses-permission: name='io.github.stsaturn.pantry.internal.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'",
  ].join("\n");
  it("passes INTERNET plus the app's own signature-level receiver permission", () => {
    expect(checkMergedPermissions(base)).toEqual([]);
  });
  it.each(REQUIRED_BLOCKED_ANDROID_PERMISSIONS)(
    "fails when the merged manifest holds %s",
    (perm) => {
      const problems = checkMergedPermissions(`${base}\nuses-permission: name='${perm}'`);
      expect(problems.join()).toContain(perm);
    },
  );
  it("fails another app's receiver permission and a missing INTERNET", () => {
    expect(
      checkMergedPermissions(
        `${base}\nuses-permission: name='com.other.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'`,
      ).length,
    ).toBe(1);
    expect(checkMergedPermissions("uses-permission: name='x'").join()).toContain("INTERNET");
  });
});

describe("repository hygiene (AC12, Q13)", () => {
  const pkg = JSON.parse(readFileSync(join(__dirname, "..", "package.json"), "utf8")) as {
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
  };
  const all = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
  it("has no analytics, crash-reporting, tracking, or unprotected-storage dependency", () => {
    const banned =
      /sentry|crashlytics|firebase|amplitude|mixpanel|segment|posthog|bugsnag|datadog|appsflyer|adjust|branch|onesignal|async-storage|mmkv|google-signin|expo-tracking|expo-notifications|expo-camera|expo-location|expo-contacts/i;
    expect(all.filter((n) => banned.test(n))).toEqual([]);
  });
  it("the secret scanner finds seeded secrets and ignores clean text", () => {
    const fakeJwt = ["eyJhbGciOiJub25lIn0", "eyJzdWIiOiIxMjM0NTYifQ", "c2lnbmF0dXJl"].join(".");
    expect(scanText("f", `const t = "${fakeJwt}";`).length).toBe(1);
    expect(scanText("f", `const k = '${["sb", "secret", "abcdefghijkl"].join("_")}';`).length).toBe(
      1,
    );
    expect(scanText("f", `mail me at ${["real.person", "gmail.com"].join("@")}`).length).toBe(1);
    expect(scanText("f", "person@example.test and relay@privaterelay.appleid.com").length).toBe(0);
    expect(scanText("f", 'const apiBaseUrl = "http://localhost:3000";').length).toBe(0);
  });
  it("the repository scan of the mobile app and the web bearer files is clean", () => {
    const out = execFileSync("node", [join(__dirname, "..", "scripts", "secret-scan.mjs")], {
      encoding: "utf8",
    });
    expect(out).toContain("secret scan clean");
  });
});
