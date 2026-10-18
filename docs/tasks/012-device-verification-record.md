# Task 012 device verification record (Gate 6 continuation: free iOS Simulator and Android emulator)

Date: 2026-10-17. Role: Release Manager / Client Engineer (a fresh session).
Authority: the founder's recorded authority (`012-mobile-client-foundation.md`, "Next steps" item 8): install only
the official no-cost iOS Simulator runtime and Android SDK/emulator tooling, accept only the standard no-cost
licenses those installations require, run every Task 012 simulator/emulator check those tools enable. Payments
deferred. No payment, enrollment, provider account, credential, hosted migration, merge, release or closure was
made. Nothing here closes Task 012.

**Result: the unauthenticated half of the app (launch, sign-in screen, privacy wording, transport block, provider
sheet launch and cancel, largest text, dark appearance, built-artifact identifiers and permissions) ran on both
platforms. One in-scope defect was found on the first launch (content drawn under the status bar and notch on both
platforms) and fixed in one bounded correction pass; the commit under test for device evidence is now `aacdda7`.
Everything that needs a signed-in session is Not run, because no legitimate session path exists (providers not
enabled, no injector may be added). R-012-22 and R8 are unchanged; R-012-24 now has simulator and emulator
evidence.**

No secret, token, email or key value appears here. The hosted project host name was visible in an iOS system
sheet and is not repeated. No hosted row was created (the app never signed in); the hosted counts were not
re-measured and the probe was not run.

## Commits and branches

| Item | Value |
| --- | --- |
| Product commit under test first (defect found on it) | `d52e135` (detached worktree outside the repo, `pnpm install --frozen-lockfile`) |
| Bounded correction (one pass) | `aacdda7` on `task-012-implementation` (PR #23): safe-area padding on every screen, 3 new component tests |
| Commit under test for the device evidence below | `aacdda7`, except where a row says `d52e135` |
| Records | `task-012-qa` (PR #24), docs only |
| Server | `apps/web` of `d52e135` (`aacdda7` changes only `apps/mobile`), loopback `next start`, Session pooler 5432, no secret key in its environment |

## Environment and installs (all official, no-cost, no sign-in, no prompt)

| Item | Source and version | Size | Notes |
| --- | --- | --- | --- |
| Xcode (already installed) | Xcode 27.0 (27A266a) | n/a | |
| iOS Simulator runtime | `xcodebuild -downloadPlatform iOS`: iOS 27.0 (24A434) arm64 | 8.05 GB download | No Apple ID or terms prompt. Device `sp-iphone`: iPhone 17 Pro |
| JDK | Homebrew `openjdk@17` 17.0.20.1 | 305 MB | Needed by sdkmanager/Gradle |
| Android command-line tools | Homebrew cask `android-commandlinetools` (Google's official package, build 15859902) | about 0.2 GB | Linked into `~/Library/Android/sdk/cmdline-tools/latest` |
| Android SDK packages | `sdkmanager`: platform-tools 37.0.1, emulator 37.2.12, platforms android-36 and android-37.0, build-tools 37.0.0, ndk 27.1.12297006, system image android-36 Google APIs arm64-v8a (rev 7) | SDK dir 8.7 GB (images 4.3 GB, ndk 2.4 GB, emulator 1.2 GB) | Location `~/Library/Android/sdk` |
| CocoaPods | Homebrew `cocoapods` 1.17.0 | 65 MB | `expo run:ios` needs it |
| AVD | `sp-pixel`, Pixel 8 profile, android-36 Google APIs arm64 | in `~/.android` (1.8 GB) | `avdmanager` could not see the SDK from the Homebrew location, so `config.ini` was written by hand; the emulator booted from it |
| Disk | 105 GB free before, 67 GB free after (runtimes, SDK, builds, Gradle and Pods caches) | | No storage failure |

Licenses accepted: `sdkmanager --licenses` accepted every Android SDK license at once. The extra, unneeded ones
(Google TV, Google XR, GDK, MicroXR system image, MIPS system image) were removed again by deleting their license
files; what remains accepted is `android-sdk-license`, `android-sdk-preview-license`, `android-sdk-arm-dbt-license`
(names only). No Apple Developer Program, Google Play or other separate terms were accepted. Chrome's first-run
page on the emulator asks for a Terms of Service acceptance or an account; it was NOT accepted (see C9).

## Builds (public configuration only)

`EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` came from the git-ignored `.env.local` and were
loaded per command without printing. `EXPO_PUBLIC_API_BASE_URL=http://localhost:3000` (iOS Simulator) and
`http://10.0.2.2:3000` (Android emulator).

```text
npx expo prebuild --platform ios|android --no-install          (apps/mobile; ios/ and android/ are untracked, not committed)
iOS:     xcodebuild -workspace Pantryinternal.xcworkspace -scheme Pantryinternal -configuration Release
         -sdk iphonesimulator -destination id=<udid> CODE_SIGN_IDENTITY=- CODE_SIGNING_ALLOWED=YES build
Android: ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a      (JAVA_HOME=openjdk@17)
```

Release builds embed the JavaScript (no Metro, no dev launcher). Two build facts, both recorded as findings:

- F2: Xcode and Gradle run Metro with plain `node`, outside `pnpm exec`, so pnpm's `NODE_PATH` is missing and
  `babel-preset-expo` does not resolve ("Cannot find module 'babel-preset-expo'", bundling failed). Worked around
  per command with `NODE_PATH=<repo>/node_modules/.pnpm/node_modules`. `pnpm build` (which uses `pnpm exec`) is
  unaffected. Follow-up candidate: declare `babel-preset-expo` in `apps/mobile` devDependencies, or document the
  variable. Not changed (it would move the lockfile).
- F5: an iOS simulator build with `CODE_SIGNING_ALLOWED=NO` has no keychain entitlement; the secure-store write of
  the PKCE verifier failed (`StorageWriteError: secure storage write failed`) and the app showed "Sign-in did not
  complete. Try again." The standard ad-hoc signed simulator build (`CODE_SIGN_IDENTITY=-`, what `expo run:ios`
  does) writes fine. So the secure-store write path is proven on a real Keychain, and a missing keychain maps to
  the generic sign-in failure message, as designed.

## Defect found and corrected (one pass)

| | |
| --- | --- |
| Defect (F1) | With navigation headers off, every screen drew its first heading under the status bar and the Dynamic Island on iOS and under the clock on Android 16 (edge to edge). Found on the very first launch of `d52e135` on both platforms (screenshots in the scratch directory, not committed). Affects AC26/AC27 (reachability and clipping) on every screen, including the tabs and Account, which a sign-in cannot reach here |
| Fix | `useScreenPadding` in `src/ui/theme.ts`: stack screens pad top, bottom, left and right by the safe-area insets plus 16; tab screens pad top, left and right (the tab bar covers the bottom). Used by `screens.tsx` `Screen` and `ResourceView.tsx` |
| Tests | `test/safe-area.test.tsx` (3 tests: sign-in with insets 59/34 gives 75/50, a tab gives 75/16, no insets gives 16/16); they fail without the change (3 failed) and pass with it. Harness gained an optional `insets` option |
| Gates on `aacdda7` | `pnpm check` exit 0; `pnpm test` exit 0 (mobile 181 passed, was 178); `pnpm build` exit 0 ("mobile build gate passed: 2 source maps, no server-only modules, native config within allow-list"); `pnpm --filter @smartpantry/web e2e` 23 passed |
| Prior evidence affected | Only the layout of the screens. Hosted verification (server and web) is unaffected: `git diff d52e135..aacdda7` touches only `apps/mobile/src/ui/theme.ts`, `apps/mobile/src/screens/screens.tsx`, `apps/mobile/src/features/ResourceView.tsx`, `apps/mobile/test/safe-area.test.tsx` and `apps/mobile/test/support/harness.tsx`. The Gate 5 verdict was on `d52e135`; this pass is a delta for the Technical Lead to review |
| After the fix | Both platforms: heading clear of the status bar and island, nothing under the home indicator (screenshots `ios-fixed-01`, `and-fixed-01`) |

## Checks

Result key: Pass, Fail, Not run (reason). "iOS" is the iPhone 17 Pro simulator, iOS 27.0; "Android" is the Pixel 8
emulator, Android 16 (API 36).

| # | Check | iOS | Android | Notes |
| --- | --- | --- | --- | --- |
| C1 | Launch to sign-in (no stored session) | Pass | Pass | Heading "Sign in", explanation, buttons, privacy wording (T012-D6 text) all present |
| C2 | Apple button present only where available | Pass (shown; the simulator reports native Apple sign-in available) | Pass (not shown, no error) | AC2. Tapping Apple was not attempted (needs an Apple ID) |
| C3 | Sign-in screen layout and safe area | Fail on `d52e135`, Pass on `aacdda7` | Fail on `d52e135`, Pass on `aacdda7` | Defect F1 |
| C4 | Transport block banner with a cleartext LAN API URL | Pass | Not run | iOS dev client served by Metro with `EXPO_PUBLIC_API_BASE_URL=http://192.168.1.50:3000` (a dummy address; nothing is contacted): banner "Sign-in is turned off in this build because the API address would send your sign-in over an unencrypted network. Use localhost or an https address." shown and the buttons dimmed (disabled). Android would need another native build for no new information; the component tests cover it |
| C5 | Google button, system browser launch, cancel | Pass | Pass (browser leg blocked, see C9) | iOS: the system sheet "wants to use ... to Sign In" appeared, Continue opened the in-app Safari view on the hosted auth host, closing it returned `authsession type=cancel` and the sign-in screen with no error (AC10). Android: tapping Google launched Chrome (VIEW intent to the hosted auth host); Back returned to the sign-in screen with no error (AC10). No credentials were entered anywhere |
| C6 | Largest text (iOS `xcrun simctl ui <udid> content_size accessibility-extra-extra-extra-large`; Android `adb shell settings put system font_scale 2.0`) | Pass | Pass | Sign-in screen only: text wraps, nothing clipped, no horizontal scroll; the buttons are reachable by scrolling (iOS: swipe shows both buttons and the privacy text). Observation (F6): on iOS a running app did not re-render after the change; a relaunch applies it. Tabs and Account: Not run (no session) |
| C7 | Dark appearance (iOS `xcrun simctl ui <udid> appearance dark`; Android `adb shell cmd uimode night yes`) | Pass | Pass | Background, text, muted text and buttons all switch; contrast looked sufficient by eye. Not measured on device; the contrast pairs are tested in `account-theme.test.ts`. Android note: `expo` printed "userInterfaceStyle: install expo-system-ui to enable this feature" for Android; dark mode followed the system anyway |
| C8 | Launch "Opening", offline at launch then Retry | Not run | Not run | These states need a stored session (renewal fails offline); a signed-out launch goes straight to sign-in. "Opening" is too brief to capture |
| C9 | Complete a real Google consent | Not run | Not run | Hosted auth answers "provider is not enabled" (see the hosted record); on Android, Chrome's first run needs a Terms of Service acceptance or an account, which is outside the authority and was not accepted |
| C10 | Real Apple sign-in | Not run | n/a | No enrollment, no credential |
| C11 | Signed-in tabs (Pantry, Suggestions, Shopping list), Account sheet and Close, tab roles and selected state, Refresh, pull-to-refresh, slow server, server error, expired, no household, airplane mode on a loaded tab (AC13 to AC21) | Not run | Not run | A session can only come from a real provider sign-in; no injector or bypass exists or was added (Q3). Automated evidence stands as in the Gate 5 matrix |
| C12 | Offline sign-in message (AC20, sign-in screen) | Not run | Not run | For Google the offline leg happens inside the browser; the message appears only when the app's own token exchange fails offline |
| C13 | Install-time marker semantics (simulator reinstall), Hermes chunk-store purge and read | Not run (partial) | Not run (partial) | Evidence: the chunk-store write path ran on a real Keychain (iOS, with ad-hoc signing) and a real Keystore (Android) during C5 without error. The marker and purge need a stored session or local logging added to the app; not done |
| C14 | URL support without a polyfill (Q11 Unverified list) | Pass | Pass | `signInWithOAuth` built and opened the authorize URL on both platforms with no `URL` polyfill |
| C15 | R-012-24: PKCE S256 with the expo-crypto shim | Pass | Pass (by control flow, not logged) | iOS: with a local, uncommitted log line the app reported `error=null hasUrl=true method=code_challenge_method=s256 hasChallenge=true redirect_to_ok=true` (flags only, no values). Android: the shipping code (`providers.ts`, `signInWithGoogle`) returns "failed" unless the URL contains `code_challenge_method=s256`, and the system browser was launched, so the check passed on the emulator; the URL itself was not logged. The log line was never committed (`git status` clean for that file) |
| C16 | Emulator reaches the host API through the alias | Pass | Pass | `adb shell` `nc 10.0.2.2 3000` returned `HTTP/1.1 200 OK` from the loopback Next server; iOS loopback `localhost:3000` reached from the host by curl 200. The app itself made no API call (no session) |
| C17 | Real focus helper and announcements | Not run | Not run | Needs VoiceOver/TalkBack (R8) or a screen reader; never a pass |

## AC23 and AC30 on the built artifacts (Q8)

Release build of `aacdda7` (`d52e135` identical for these values).

iOS (`plutil -p Pantryinternal.app/Info.plist`, `codesign -dv`):

| Item | Value |
| --- | --- |
| Bundle identifier | `io.github.stsaturn.pantry.internal` (exact) |
| Display name | `Pantry (internal)` (exact) |
| URL schemes | `pantryinternal` (approved), plus `io.github.stsaturn.pantry.internal` and `exp+pantry-internal`, both added by Expo (bundle-id scheme and dev-client scheme). AC30 says "no other" scheme: see F4 |
| ATS | `NSAppTransportSecurity = { NSAllowsLocalNetworking = true }` only (no `NSAllowsArbitraryLoads`): the enumerated loopback exception for the cleartext-API build |
| Usage descriptions | none (`NSCameraUsageDescription`, location, contacts, microphone, tracking, notifications, `NSLocalNetworkUsageDescription`, `NSFaceIDUsageDescription` all absent in the Release build) |
| Other keys | `ITSAppUsesNonExemptEncryption=false`, `UIUserInterfaceStyle=Automatic`, orientations Portrait and PortraitUpsideDown (a portrait lock; upside-down is listed, iPhone only) |
| Signature and entitlements | ad-hoc, no team; the simulator binary embeds no entitlements (`<dict/>`). The project entitlements file holds `com.apple.developer.applesignin = Default`, which only takes effect in a device build; not exercised |

Android (`aapt2 dump permissions`, `aapt2 dump badging`, `aapt2 dump xmltree`):

| Item | Value |
| --- | --- |
| Package | `io.github.stsaturn.pantry.internal` (exact); label `Pantry (internal)` (exact); versionName 0.0.0; compileSdk 37, targetSdk 36 |
| Permissions in the merged manifest | `INTERNET`, `VIBRATE`, `USE_BIOMETRIC`, `USE_FINGERPRINT`, `com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE`, and the app's own `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`. Removed as designed: external-storage read/write and `SYSTEM_ALERT_WINDOW` |
| Prohibited classes | camera, location, contacts, microphone, tracking, notifications: none present |
| Cleartext | `usesCleartextTraffic=true` in this loopback build (the enumerated AC23 exception; absent in an https build) |
| Backup | `allowBackup=true` with the Expo secure-store backup exclusion rules referenced (`fullBackupContent`, `dataExtractionRules`); the exclusion content was not inspected |
| Schemes | `pantryinternal` (approved) and `exp+pantry-internal` (Expo dev client) |
| ABI | arm64-v8a only (the build flag); APK 25.9 MB |

Results: AC23 literal text (no camera, location, contacts, notification, tracking or microphone request): **Pass**
on both. Two honest gaps, F3 and F4 below. AC30 install and launch on a simulator and an emulator with the exact
identifier, package and display name: **Pass**. The internal install on one physical iPhone and one Android device:
**Not run** (no device, and the iPhone path depends on Apple enrollment).

## New findings

| ID | Severity | Finding | State |
| --- | --- | --- | --- |
| F1 | Medium (every screen unreadable at the top) | Content under the status bar and notch | Fixed in `aacdda7`, tests added |
| F2 | Low | Native builds cannot resolve `babel-preset-expo` without pnpm's `NODE_PATH` | Open, workaround recorded; follow-up candidate |
| F3 | Low to Medium | Android merged manifest holds `USE_BIOMETRIC`, `USE_FINGERPRINT` and the Play install-referrer permission, added by libraries. The built-configuration gate reads the introspected config, which does not include library manifests, so it cannot see them. None is in AC23's prohibited list, but the "requests only the identity data listed" half of AC23 and the unseen-permission gap need a Technical Lead ruling (options: add them to `blockedPermissions` with a test, or list them as enumerated exceptions). Not changed: this is a product and policy decision | Open, for the Technical Lead |
| F4 | Low | Extra URL schemes on both platforms (`io.github.stsaturn.pantry.internal`, `exp+pantry-internal`) added by Expo, against AC30's "no other" wording. They are the bundle identifier and the dev-client scheme, not a new capability; same ruling as F3 | Open, for the Technical Lead |
| F5 | Info | Unsigned simulator builds cannot use the Keychain; use ad-hoc signing | Recorded |
| F6 | Info | iOS needs a relaunch to apply a changed system text size | Recorded |

## Device-only unknowns (Q11 dispositions), status after this run

| Unknown | Status |
| --- | --- |
| URL polyfill need | Not needed on iOS 27 and Android 16 (C14) |
| Hermes storage behaviour with the real store | Write path Pass on both (C5); read, purge and install-marker semantics Not run (C13) |
| LAN reachability (R-012-19) | Loopback and the emulator alias reach the host server (C16); a physical device over the LAN Not run |
| Apple nonce claim | Not run (needs Apple sign-in) |
| Face ID plugin option | `NSFaceIDUsageDescription` absent in the Release Info.plist (the option has the intended effect) |
| R-012-24 PKCE S256 with the shim | Observed S256 on iOS (logged flags) and on Android (control flow) with the real build; a physical device Not run. Evidence recorded; status for the Technical Lead and Portfolio PM to set (recommendation: downgrade to Low, physical device only) |
| R-012-22 refresh retry cooldown | Not reproducible without a real session: unchanged, Medium, open |
| R8 VoiceOver and TalkBack | Not run, accepted, never a pass |

## Not run, and why

Real Google and Apple sign-in and everything behind a session (C8 to C12, C13 in part, C17): no provider is enabled
on the hosted project, no credential or enrollment exists, creating them is founder-only, and no session injector
may be added. AC1, AC3 to AC4 on a device, AC13 to AC21 on a device, AC27 on tabs and Account, AC28 (R8), internal
installs on physical devices.

## Cleanup

Emulator and simulator shut down; the loopback server and Metro stopped; scratch logs and the instrumented
worktree removed (the screenshots stayed in the session scratch directory, not committed). The SDKs, runtime,
JDK and CocoaPods stay installed (locations and sizes above). The `ios/` and `android/` native directories in the
scratch worktrees are untracked and were not committed.

## Addendum (2026-10-17): F2 to F4 resolved, rebuilt on `cbf5aee`

The Technical Lead delta review ruled on F2 to F4 and R-012-24; the one correction pass is commit `cbf5aee` (see the task file, "Correction pass"). Re-measured on rebuilt artifacts, replacing the rows above: Android merged permissions are only `INTERNET` and the app's own signature-level receiver permission; URL schemes on both platforms are `pantryinternal` plus the inert development-client scheme `exp+pantry-internal` (no bundle-identifier alias); F2 is proven by building both platforms with `NODE_PATH` unset; the Android backup rules exclude the SecureStore shared preferences from cloud backup and device transfer (L3). R-012-24 is Low (residual, open): S256 verified on the iOS 27 simulator and Android 16 emulator Release builds, not on a physical device or through a real provider code exchange (deferred, accepted at Closure, never a pass).
