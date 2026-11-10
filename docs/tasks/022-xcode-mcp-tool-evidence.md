# Task 022: Xcode MCP tool-call evidence

- Status: Done 2026-11-10
- Owner: Client Engineer and Delivery Lead (one session); reviewer must be a separate fresh session
- Related decision/docs: `tasks/021-xcode-ios-verification.md`, `apps/mobile/README.md`, `delivery/phase-2-plan.md`

This is the one authoritative Task 022 file and the only active task. Task 021 is Done (PRs #68, #69); `main` CI for the PR #69 merge commit `55d752e` was `success` before work began. Task 022 was free.

## User outcome

The team has trustworthy evidence of what Xcode's MCP tools can and cannot do for this project, and how that compares with the Task 021 script.

## In scope

Calls to Xcode's own MCP tools (server `xcode`, `xcrun mcpbridge`) against the disposable Expo-generated iOS workspace (created with `node apps/mobile/scripts/ios-verify.mjs --keep`): open, inspect, build, run, read logs, interact with the existing iOS 27 simulator, screenshot. Comparison with Task 021. Removal of the generated `ios/` before final gates.

## Out of scope

Any product feature, dependency, Expo SDK, native module, signing, team or account change; terms; cost; release, TestFlight, App Store; migration; hosted data; PR #31; Tasks 015 and 016; the native-configuration allow-list; committing a generated native tree. SwiftUI Preview (no SwiftUI exists).

## Acceptance criteria

- AC1: Xcode MCP access works from this session, and the permission state is recorded.
- AC2: Project inspected, built, run, logs read, simulator interacted with and screenshot captured through Xcode MCP tool calls (not shell `xcodebuild`).
- AC3: MCP results compared with the Task 021 script evidence.
- AC4: `apps/mobile/ios/` removed; nothing generated committed; no dependency or lockfile change.
- AC5: Existing gates pass; every unrun check is stated as Not run.

## Data and API impact

None.

## Privacy and safety

Placeholder public configuration only (as Task 021). No secret, token or personal data in source, logs or screenshots; the screenshots show only the Expo Dev Launcher UI and are kept outside the repository.

## Decisions

- T022-D1 (ordinary default): use the Debug configuration that the generated scheme provides for the MCP build and run; do not edit the scheme. Release remains the script's job (Task 021).
- No founder stop condition was hit after the founder approved the agent in Xcode (see AC1).

## Evidence (2026-11-10, `main` `55d752e`, Xcode 27.0 build 27A266a, iOS 27.0 simulator `sp-iphone`)

### AC1: access

- First attempt: `XcodeListWorkspaces` returned "This agent isn't approved to use Xcode's tools yet"; `XcodeOpenWorkspace` returned "Xcode is waiting for the user to approve this request". The session stopped; the agent did not approve itself or change permissions.
- After the founder's approval in Xcode: `XcodeListWorkspaces` returned "No workspaces are currently open"; `XcodeOpenWorkspace` on `apps/mobile/ios/Pantryinternal.xcworkspace` succeeded (scheme `Pantryinternal`, default destination `iPhone 18 Pro`).
- Prerequisite found: a fresh worktree needs `pnpm install --frozen-lockfile` before the script can run `expo prebuild` (the first `--keep` run failed with `Command "expo" not found`, exit 1; no lockfile change).

### AC2: tool calls and results

| MCP tool | Result |
| --- | --- |
| `XcodeListWorkspaces`, `XcodeOpenWorkspace`, `XcodeCloseWorkspace` | Pass |
| `XcodeListSchemes`, `XcodeListTargets` | Pass: one shared scheme and one application target, both `Pantryinternal` |
| `XcodeListRunDestinations`, `XcodeSwitchRunDestination` | Pass: 16 destinations (12 simulators incl. `sp-iphone`); switched from `iPhone 18 Pro` to the existing `sp-iphone` |
| `GetTargetBuildSettings` | Pass (572 settings, written to a file): bundle id `io.github.stsaturn.pantry.internal`, deployment target 16.4, `CODE_SIGN_IDENTITY=-`, empty `DEVELOPMENT_TEAM`, SDK `iphonesimulator27.0` |
| `BuildProject` | Pass: "The project built successfully", 60.0 s, 0 errors (Debug configuration) |
| `GetBuildLog` (severity warning, glob limited to the app's own sources) | Pass: succeeded; no issues in the app's own tasks. Pods and Expo template warnings were not triaged |
| `DeviceInteractionStartWorkspaceSession`, `DeviceInteractionInstallAndRun` | Pass: "Application installed and running" on `sp-iphone` |
| `GetConsoleOutput` | Pass: PID, 3 lines (one XPC "Ignoring activation message" error-level line; "Packager server access is disabled in this environment") |
| `DeviceInteractionSynthesize` (tap) | Pass: each call returned a screenshot, UI hierarchy and logs; a tap on the Settings tab opened the Expo Dev Launcher Settings screen |
| Screenshot (AC2) | Pass: returned by `DeviceInteractionSynthesize` after the install and run (status-bar tap) and after the Settings tap; the first showed the Expo Dev Launcher home ("Pantry (internal)", "Development Build", "Searching for development servers"), the second its Settings screen. Not the sign-in screen (see AC3) |
| `DeviceInteractionEndSession`, `RunProject` (5.5 s, launched), `StopProject` | Pass |
| `XcodeLS`, `XcodeGrep` | Pass: no `import SwiftUI` or `#Preview` in the app (SwiftUI Preview `RenderPreview` Not applicable) |

Finding F1: `DeviceInteractionSynthesize` has no documented command list in this session. The error text says to review the `device-interaction` skill, which is not available here; the commands `screenshot`, `capture`, `state`, `snapshot`, `dump`, `hierarchy`, `help`, `s` and `wait` were rejected as invalid, and only the tap form (`t <x> <y>`, from the tool's own description) was found to work. Taps were placed from the returned hierarchy, not guessed from the image. Swipe, type, button and orientation commands were not tried.

Finding F2: the tool's own output instructs that interaction is to be done by a subagent that loads that skill. This session called it directly.

### AC3: comparison with Task 021

| Aspect | Task 021 script | Xcode MCP (Task 022) |
| --- | --- | --- |
| Configuration | Release, derived data outside the repository, cleaned first | Debug (the scheme's default), Xcode-managed derived data |
| What launched | Sign-in screen from the embedded JS bundle | Expo Dev Launcher ("Pantry (internal)", "Searching for development servers"); a Debug build needs Metro, and no dev server was started |
| Signing | Ad-hoc | Ad-hoc (`CODE_SIGN_IDENTITY=-`, no team); no account used |
| Diagnostics | 290 to 291 distinct warning lines (Release) | Structured result with 0 errors; app-source tasks had no issues; Pods warnings not triaged |
| Simulator | `sp-iphone`, iOS 27.0 | The same `sp-iphone`, iOS 27.0, selected through the tool |
| Result | 11 of 11 steps Pass (Task 021 recorded it on `761cbe7`; a fresh re-run in this task on `55d752e`, with `--keep`, passed all 11 steps, exit 0) | All listed calls Pass |

Consequence: the Xcode MCP path shows the Debug development build, not the signed-out product screen, so it does not replace the script for AC5 of Task 021 (sign-in screen) or for the "no usage descriptions" Release check. It does add structured build results, console capture and tap-level interaction.

### Device and accessibility checks

| Check | Result |
| --- | --- |
| Xcode MCP open, inspect, build, run, console, tap, screenshot | Pass |
| Release build or sign-in screen through Xcode MCP | Not run (scheme not edited, T022-D1) |
| Sign-in screen via the script (re-run) | Pass |
| SwiftUI Preview | Not applicable (no SwiftUI) |
| `InvokeDebuggerCommand` (lldb), `RunAllTests` (no Xcode test target exists), localization, crash and field-performance tools | Not run |
| VoiceOver, real device, signed-in screens, largest text, dark appearance, Accessibility Inspector | Not run |

## Test plan

- Existing: `pnpm check`, `pnpm test`, `pnpm build`, `node apps/mobile/scripts/secret-scan.mjs` (it does not scan Markdown, so it does not cover this file; a manual grep of the file for keys, tokens and personal data found none).
- No new automated test (evidence only; no code change).

## Delivery record

```text
- Gate: Evidence gathered; independent review next
- Roles held: Client Engineer, Delivery Lead (one session)
- Locks (migration number, API contract owner): none; no migration
- Migration class: not applicable
- Decisions: T022-D1 (ordinary)
- Authority: founder authorization of Task 022 and routine reversible phase work
```

### Delivery log

- Gates on the final tree: `pnpm check` pass; `pnpm test` pass (mobile 580); `pnpm build` pass after `apps/mobile/ios/` was removed (Task 021 F3); secret scan clean on 172 files (code only).
- Independent review (fresh read-only reviewer): PASS WITH CHANGES, all documentary: scan coverage wording, an explicit screenshot row, the re-run baseline commit, and status wording. Corrected in one pass. Scope clean (no dependency, lockfile, native, allow-list or code change).
- This task closes the Task 021 follow-up "Xcode MCP tool calls beyond the handshake".
- CI: PR #70 head `dbb86726cee37e56a38a624334a5864a84dcf6fe` run 42885384013 success; merged as `13e1884`.
