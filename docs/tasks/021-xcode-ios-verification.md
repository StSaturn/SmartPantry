# Task 021: Xcode-backed iOS verification path

- Status: Done 2026-11-10
- Owner: Client Engineer and Delivery Lead (one session); reviewer must be a separate fresh session
- Related decision/docs: `tasks/012-device-verification-record.md` (earlier manual simulator run), `apps/mobile/README.md`, `delivery/phase-2-plan.md`

This is the one authoritative Task 021 file and the only active task. Task 020 is Done (PRs #66, #67). Task 021 was free. `PROJECT_INSTRUCTIONS.md` and `PROJECT_PM.md` do not exist in the repository; they were not read.

## User outcome

The team can reproduce, with one documented command, an Xcode build of the existing Expo app for the iOS Simulator and get honest iOS evidence, and Claude Code can drive Xcode through its MCP bridge.

## In scope

- Validate Claude Code's connection to Xcode's MCP bridge (`xcrun mcpbridge`).
- Inventory the native setup; build an ephemeral native project (git-ignored `ios/`, derived data outside the repository) and run it in the iOS Simulator.
- A repeatable script, `apps/mobile/scripts/ios-verify.mjs`, and its documentation.
- Honest Pass, Fail or Not run results for accessibility and device checks.

## Out of scope

Committing a generated `ios/` tree; any dependency, native module or Expo SDK change; Xcode's Claude Agent; Apple account, signing, team or terms; TestFlight or release; real sign-in; SwiftUI Previews (the project contains no SwiftUI, so `RenderPreview` is Not applicable); PR #31; Tasks 015 and 016.

## Acceptance criteria

- AC1: Xcode MCP connection validated and its tool inventory recorded.
- AC2: Existing mobile native setup inventoried (no committed `ios/`; Expo SDK 58 managed workflow).
- AC3: `ios/` and `android/` are git-ignored; nothing generated is committed; no dependency or lockfile change.
- AC4: A Release build for the iOS Simulator succeeds under Xcode, ad-hoc signed, with derived data outside the repository.
- AC5: The app installs and launches; a screenshot shows the sign-in screen.
- AC6: The script reproduces AC4 and AC5 from a clean checkout and exits 2 (Not run) when a prerequisite is missing and 1 on any failed step or uncaught error, and removes `ios/` on every exit including signals.
- AC7: Existing checks pass; every device or accessibility check not run is stated as Not run.

## Data and API impact

None. No schema, API or contract change.

## Privacy and safety

Placeholder public configuration only (`http://localhost` addresses and a dummy publishable-key string); no secret, token or personal data in source, logs or the screenshot. No Apple ID, signing identity or team is used.

## Decisions

- T021-D1 (ordinary default): register the Xcode bridge as a local-scope Claude Code MCP server (`claude mcp add --scope local xcode -- xcrun mcpbridge`), not committed (it lives in the user's `~/.claude.json`). The bridge is Apple-provided and already allowed by Xcode's setting.
- T021-D2 (ordinary default): generate the native project in place under the ignored `apps/mobile/ios/` and delete it at the start of each script run; derived data in the OS temp directory.
- T021-D3 (ordinary default): ad-hoc signing (`CODE_SIGN_IDENTITY=-`), as Task 012 F5 found a `CODE_SIGNING_ALLOWED=NO` build has no Keychain.
- No founder stop condition was hit.

## Evidence (2026-11-10, `main` `761cbe7`, Xcode 27.0 build 27A266a, iOS 27.0 simulator `sp-iphone`)

### AC1: Xcode MCP

`claude mcp add --scope local xcode -- xcrun mcpbridge`; `claude mcp list` reports `xcode: Connected`. A direct stdio handshake returned server `xcode-tools` (protocol 2025-06-18) and 53 tools, including `BuildProject`, `GetBuildLog`, `RunProject`, `StopProject`, `XcodeListRunDestinations`, `DeviceInteractionInstallAndRun`, `DeviceInteractionSynthesize`, `XcodeOpenWorkspace`, `RenderPreview`, `RunAllTests`. Claude Code loads MCP tools at session start, so the 53 tools are callable from the next session; in this session the bridge was exercised only by the protocol handshake (tool calls to Xcode itself, and Xcode-side visual or build-diagnostics tools: Not run). Build diagnostics here came from `xcodebuild` output and logs.

### AC2: inventory

- No `ios/` or `android/` is tracked. Config is `apps/mobile/app.config.ts` (bundle id `io.github.stsaturn.pantry.internal`, name `Pantry (internal)`, scheme `pantryinternal`, ATS `NSAllowsLocalNetworking` for the localhost API). Native modules come from Expo SDK 58 packages (secure-store, apple-authentication, web-browser, file-system, clipboard, crypto, application, dev-client). No Swift or SwiftUI source exists; `expo prebuild` produces an Objective-C and Swift Expo template project.

### AC4 and AC5: build and run

- `expo prebuild --platform ios --no-install` and `pod install` (CocoaPods 1.17.0) succeeded; `pnpm-lock.yaml` unchanged.
- `xcodebuild ... -configuration Release -sdk iphonesimulator CODE_SIGN_IDENTITY=- CODE_SIGNING_ALLOWED=YES build`: `** BUILD SUCCEEDED **`, 0 errors, 1169 warning lines (third-party Pods and Expo template; not triaged).
- Installed and launched (`simctl launch` returned a PID); screenshot shows heading "Sign in", the explanatory text, "Continue with Apple", "Continue with Google", and the privacy wording; heading clear of the status bar (the Task 012 F1 fix holds).
- Built `Info.plist`: identifier `io.github.stsaturn.pantry.internal`, name `Pantry (internal)`, URL schemes `pantryinternal` and `exp+pantry-internal`, no `*UsageDescription` keys, ATS `NSAllowsLocalNetworking` only.
- Finding F1: the first launch failed with "The system shell probably crashed" because `simctl boot` and `simctl bootstatus -b` raced; after `shutdown all` and a clean boot it worked. The script now uses `bootstatus -b` alone.
- Finding F3: a leftover generated `ios/` directory changes what `expo config` introspects and makes `pnpm build`'s native-configuration gate fail (`RCTNewArchEnabled`, `UIApplicationSceneManifest` not on the allow-list). The script therefore deletes `ios/` on every exit (`--keep` opts out). The gate and its allow-list are unchanged.
- Finding F4: a second run that reused derived data (incremental build over a regenerated project) left `NSLocalNetworkUsageDescription` (Expo Dev Launcher) in the Release `Info.plist`, and the script's plist check correctly failed. Cause not root-caused further; a clean build gives 0 usage descriptions on two runs, so the script now deletes derived data before building. Task 012 recorded the key absent in Release; a shipped-build check on a real release archive stays Not run.
- Finding F2 (carried from Task 012): Xcode runs Metro with plain `node`; the script sets `NODE_PATH` to pnpm's hoisted modules.

### AC6: script run

See the Delivery log.

### Device and accessibility checks

| Check | Result |
| --- | --- |
| Launch to sign-in on iOS 27.0 simulator (Release) | Pass |
| Safe area / layout of sign-in screen | Pass (screenshot) |
| Built identifiers and absent usage descriptions | Pass |
| Xcode MCP tool calls beyond the handshake (build, run, screenshot through Xcode) | Not run (tools load next session) |
| SwiftUI Preview | Not applicable (no SwiftUI) |
| VoiceOver / screen-reader pass | Not run |
| Largest text, dark appearance (re-run) | Not run (Pass in Task 012 on `aacdda7`; not repeated) |
| Signed-in screens, real Apple or Google sign-in | Not run (no legitimate session path) |
| Real device, signing, Apple entitlements (`applesignin`) | Not run |
| Accessibility Inspector audit | Not run |

## Test plan

- Existing: `pnpm check`, `pnpm test`, `pnpm build`, `node apps/mobile/scripts/secret-scan.mjs` (mobile Jest 580 passed, secret scan clean on 145 files before the script and docs were added).
- New: `node apps/mobile/scripts/ios-verify.mjs`.

## Delivery record

```text
- Gate: Implementation built; independent review next
- Roles held: Client Engineer, Delivery Lead (one session)
- Locks (migration number, API contract owner): none; no migration
- Migration class: not applicable
- Decisions: T021-D1 to T021-D3 (ordinary)
- Authority: founder authorization of Task 021 and routine reversible phase work
```

### Delivery log

- Script run (`node apps/mobile/scripts/ios-verify.mjs`, from a shut-down simulator, `ios/` deleted first): all 11 steps Pass (Release build, 290 distinct warning lines; install; launch; screenshot; Info.plist identifiers). Exit 0.
- `pnpm check`: pass. `pnpm test`: pass (domain 544, database 171, api 545 with 1 skipped, web 342, mobile 580). `pnpm build`: pass after removing the generated `ios/` (F3).
- Re-runs: run 2 (incremental) failed the plist check (F4); run 3 after the clean-build change passed all 11 steps and left no `ios/` behind. `pnpm build` pass and `pnpm --filter @smartpantry/web e2e` 23 of 23 pass on the final tree.
- Independent review (fresh read-only reviewer): PASS WITH CHANGES. Scope clean (no dependency, lockfile, gate or allow-list change). Corrected in one pass: exit code was 0 after a failed plist check (now 1); `ios/` was not removed on uncaught errors or Ctrl-C (now an exit handler); shell-string quoting replaced by argument-array spawn; option parsing validated; `--debug` no longer fails the usage-description check; screenshot content is inspected by eye, not by the script (AC5 was verified by eye); CLAUDE.md header note. Reviewer did not re-run the Xcode build; the corrected script was re-run once: all 11 steps Pass, exit 0, no `ios/` left behind.
- `pnpm check`, mobile build gates and secret scan re-run on the final tree: pass.
- CI and merge: PR #68 head `ca34dc63f10d55c5ab19fd124b33179409789803`, check `verify` success (run 42826190892); merged with the head pinned (no drift) as `9b7eed3c9069ea432abbb397ffe83e187a62173b`; `main` run 42830768160 success.
- Closure: AC1 to AC7 met within the stated limits. Residual, accepted and not passes: Xcode MCP tool calls beyond the handshake, VoiceOver, signed-in screens, real device and signing, largest-text and dark-mode re-runs, and the 290 distinct build warnings are Not run or untriaged. Follow-up candidates (no gate): call the Xcode MCP tools in a session that has them loaded and record the result; root-cause F4.
