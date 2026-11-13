# Task 023: Expo CLI-tree dependency security remediation (zero cost)

- Status: Done 2026-11-13 (PR #72 merged as `eed1a7004568a264fd2a4204a93c6d14f9b8e71c` at reviewed head `7d975e63c3a4fba8adecca0f82b493a5c2763e91`, PR check `verify` success, `main` run 43443913000 success)
- Owner: Technical Lead and Delivery Lead (one session); reviewer must be a separate fresh session
- Related decision/docs: `tasks/020-f9-dependency-security-triage.md`, `tasks/021-xcode-ios-verification.md`, `tasks/022-xcode-mcp-tool-evidence.md`, `delivery/status.md` (risk F9)

This is the one authoritative Task 023 file and the only active task. Base: `origin/main` `2e0617f` (Task 022 closure PR #71; `main` run success; status showed no active task; Task 023 was free). Founder delegated selection with a hard zero-cost constraint. `PROJECT_PM.md` does not exist in the repository (as already noted in `status.md`); `status.md` and this file are the records.

## User outcome

The mobile build tooling no longer carries known security advisories that an in-SDK update can remove, at no cost and with no behavior change.

## In scope

Updating Expo SDK 58 packages to the versions Expo's own tooling expects (`npx expo install --fix`), and re-resolving transitive packages within their already-declared ranges (`pnpm update -r node-forge glob minimatch`; `minimatch` stayed at 10.2.6). Gates and native verification.

## Out of scope

Any product feature, schema, API or privacy change; Expo SDK upgrade to 59 or beyond; new dependency; native module; lockfile `overrides`; committed `ios/` or `android/`; release, TestFlight, App Store; paid service, account or provider; PR #31; Tasks 015, 016, 018.

## Acceptance criteria

- AC1: Baseline `pnpm audit --prod` and graph recorded from `origin/main`.
- AC2: Dependencies move only within SDK 58 (patch/minor per `expo install --check`); no override and no new direct dependency.
- AC3: Audit after the change is lower; remaining advisories listed honestly with upstream-fix status.
- AC4: `pnpm check`, `pnpm test`, `pnpm build` (mobile gates), web e2e and the secret scan pass.
- AC5: Task 021 script and Xcode MCP path pass on the updated graph; no `ios/` or `android/` left.

## Data and API impact

None. Privacy and safety: no secrets, data or telemetry change; screenshots kept outside the repository.

## Decisions

- T023-D1 (ordinary default): accept all changes `expo install --check` listed (expo 58.0.12 to 58.0.23, react-native 0.88.0 to 0.88.1, and nine other Expo packages), the set Expo declares compatible, rather than only `expo`. Basis: official compatibility tooling.
- T023-D2 (ordinary default): no override for `glob`/`minimatch`. The patched `glob >=14.0.2` is a major above `@expo/cli`'s declared `^13` (latest `@expo/cli` 58.1.19 still declares `^13`), so forcing it would mask the advisory on an untested, unsupported combination.
- No founder stop condition was hit.

## Baseline (AC1), `origin/main` `2e0617f`

`pnpm audit --prod`: 22 advisories (0 critical, 9 high, 7 moderate, 6 low), all under `apps__mobile>expo`: node-forge 16 (`@expo/cli`, pinned 1.4.0; one high, GHSA-86w9-cpqp-85rv, has no patch), zod 1 high (`@expo/cli`), uuid 1 moderate (`@expo/config-plugins>xcode`), glob 1 and minimatch 1 moderate (`@expo/cli`), deepmerge 1 low (`@expo/config`, no patch). Up from 17 in Task 020 because new advisories were published since.

## Change (AC2)

- `apps/mobile/package.json`: `expo ~58.0.23`, `expo-application ~58.1.2`, `expo-build-properties ~58.0.12`, `expo-crypto ~58.0.7`, `expo-dev-client ~58.0.18`, `expo-file-system ~58.0.13`, `expo-status-bar ~58.0.4`, `expo-web-browser ~58.0.7`, `react-native 0.88.1`, `react-native-safe-area-context ~5.11.1`, `react-native-screens ~4.30.1`, `jest-expo ~58.0.14`.
- `pnpm-lock.yaml`: regenerated; `@expo/cli` 58.1.10 to 58.1.19, `node-forge` 1.4.0 to 1.4.3 (inside `@expo/cli`'s `^1.4.0`), `glob` 13.0.6 to 13.0.7.
- Transitive changes in the lockfile: new `expo-modules-cli@0.4.0` and the Linux `@expo/modules-macros-*` optional packages (from newer `expo-modules-macros`); `uuid`, `zod`, `uuid@7.0.3` and `xcode@3.0.1` removed; `xcode` moved 3.0.1 to 4.0.0 (a major, pulled in by `@expo/config-plugins`; the iOS script and Xcode MCP build exercised the prebuild path and passed).
- `npx expo install --fix` printed an error on its last step after rewriting the manifest and lockfile; `jest-expo` was then set with `pnpm up`. The independent reviewer re-ran `npx expo install --check` afterwards: pass ("Dependencies are up to date"; `jest` and `@types/jest` are excluded by `expo.install.exclude`).

## Evidence (AC3 to AC5)

After: 2 advisories (0 critical, 0 high, 2 moderate, 0 low): glob GHSA-3g3m-2fjr-6pw4 and minimatch GHSA-g3hv-75wg-m249, both `apps__mobile>expo>@expo/cli`, fixed only in `glob >=14.0.2` / `minimatch >=11.0.1`, newer majors than `@expo/cli` accepts. Upstream fix path: a future `@expo/cli`. Build-time tooling only, not shipped runtime code. Zod, uuid, deepmerge and all node-forge advisories are gone (including the two with no patch, removed by the dependency graph change, not an override).

| Gate | Result |
| --- | --- |
| `pnpm check` | Pass |
| `pnpm test` | Pass (domain 544, mobile 580 in 36 suites, web, database, config) |
| `pnpm build` | Pass, mobile bundle-graph and native-configuration gates passed |
| `pnpm --filter @smartpantry/web e2e` | Pass, 23 of 23 |
| Secret scan | Clean (146 files default; 220 files for docs, packages, .github, .env.example) |
| `ios-verify.mjs --keep` | Pass, 11 of 11 steps, exit 0; screenshot shows the sign-in screen |
| Xcode MCP (`sp-iphone`, iOS 27.0, Debug) | Pass: open workspace, switch destination, `BuildProject` success (52.7 s, 0 errors), `GetBuildLog` no app-source issues, `DeviceInteractionInstallAndRun`, `GetConsoleOutput` (3 lines, as Task 022), tap via `DeviceInteractionSynthesize` returned screenshot and hierarchy, session ended, app stopped, workspace closed |
| `ios/` removed | Yes; `git status` shows only the two dependency files plus docs |

Not run: real device, signed-in flows, Android build, Release via Xcode MCP (script covers Release), Pods warning triage. The Xcode MCP Debug launch shows the Dev Launcher as in Task 022; its screenshot was not re-inspected.

## Delivery record

```text
- Gate: Closed (Done)
- Roles held: Technical Lead, Delivery Lead (one session)
- Locks: none; migration none
- Decisions: T023-D1, T023-D2
- Authority: founder delegation (zero cost); standing delegation of 2026-10-18
```

- Independent review (fresh read-only reviewer): PASS WITH CHANGES. Confirmed scope (four files), no overrides, `expo install --check` pass, audit of 2 moderate. It did not re-run check, test, build, e2e, secret scan or iOS verification (run by the implementer). Four documentary corrections applied in one pass: transitive additions and the `xcode` major bump, `minimatch` unchanged, `--check` re-run, and the status Blockers cell.

### Closure

AC1 to AC5 met. Residual: glob and minimatch advisories (2 moderate, build-time tooling under `@expo/cli`), awaiting an upstream `@expo/cli` release; no founder decision needed. No release, migration, hosted change, PR #31, Task 015, 016 or 018 touched.
