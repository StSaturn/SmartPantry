# Task 020: F9 dependency-security triage and routine remediation

- Status: Done 2026-11-02 (PR #66 merged as `56b6cb02aa085b12019cc5dd3e4c4c3bc682a832`, `main` run 41512606768 success)
- Owner: Technical Lead and Delivery Lead (F9 owners)
- Related decision/docs: `delivery/status.md` (Blockers, risk F9), `delivery/phase-2-plan.md`, `tasks/014-closure-package.md` (where F9 was recorded)

This is the one authoritative Task 020 file. It is the only active task. Task 019 is Done (PR #65) and none of its files are changed.

## User outcome

The web app no longer ships a Next.js version with known critical advisories, so a later release or hosted exposure does not carry them.

## In scope

- Confirm the current `pnpm audit --prod` result and the Next.js dependency graph on `origin/main` (`3ac84c8`).
- If strictly patch-level and compatible: raise the `next` declaration in `apps/web/package.json` and regenerate `pnpm-lock.yaml`.
- Fresh `pnpm audit --prod`, `pnpm check`, `pnpm test`, `pnpm build` (includes the mobile bundle-graph and native-configuration gates), and web e2e.
- Honest report of the advisories that remain.

## Out of scope

- Any major or minor version bump, Expo SDK change, new dependency, native module change, or lockfile override.
- Upgrading the Expo CLI tree (`@expo/cli`, `@expo/config`, `@expo/config-plugins`).
- `@next/eslint-plugin-next` in `packages/config` (dev only, not in the audit, not required).
- Migrations, hosted data, PR #31, Task 015, Task 016, any release.

## Acceptance criteria

- AC1: Before the change, the audit and graph are recorded from `origin/main`.
- AC2: `next` resolves to a patch release of 16.4 at or above 16.4.1, and no Next.js advisory remains in `pnpm audit --prod`.
- AC3: The diff is limited to the `next` line in `apps/web/package.json` and the `next` entries in `pnpm-lock.yaml` (`next` and its own `@next/env` and `@next/swc-*` packages).
- AC4: `pnpm check`, `pnpm test`, `pnpm build` (both mobile gates), and the web e2e suite pass.
- AC5: The remaining advisories are listed with their paths and none is upgraded here.

## Data and API impact

None. No schema, API, or contract change.

## Privacy and safety

No data collected or changed. No secrets involved.

## Decisions

- T020-D1 (ordinary, default taken): raise the declaration to `^16.4.1` and let the lockfile take the newest 16.4 patch. Basis: the advisories list the patched range as `>=16.4.1`; the resolver chose 16.4.4, the same minor with the same peer ranges (`react ^19`, `react-dom ^19`), so no founder trigger applies.
- Founder stop conditions (none hit): major-version bump, Expo SDK 58 incompatibility, additional dependency or native module, cost or external terms, hosted exposure, release.

## Test plan

- Unit: `pnpm test`.
- Integration: `pnpm build`, including the mobile two-platform export and gates.
- End-to-end: `pnpm --filter @smartpantry/web e2e`.

## Delivery record

```text
- Gate: Closed (Done)
- Roles held: Technical Lead, Delivery Lead (one session); reviewer must be a separate fresh session
- Locks (migration number, API contract owner): none; 0011 is applied by Task 019 and no new migration is used
- Migration class (A or B) and delegation: not applicable, no migration
- Decisions: T020-D1
- Authority: founder authorization of F9 as the next active task; standing delegation of 2026-10-18
```

### Baseline (AC1), `origin/main` 3ac84c8

`apps/web/package.json` declared `"next": "^16.4.0"`; the lockfile pinned `next@16.4.0` (single copy, only consumer `apps/web`). `pnpm audit --prod` reported 20 advisories: 2 critical, 8 high, 6 moderate, 4 low.

| Package | Advisories | Path |
| --- | --- | --- |
| next (`>=16.0.0 <=16.4.0`, patched `>=16.4.1`) | 3: GHSA-2464-fhr4-w9xw (critical, image optimization RCE), GHSA-673q-mjm6-r5xr (critical, `use cache` RCE), GHSA-p3m5-59mp-jv5r (high, Server Actions DoS) | `apps__web>next` |
| node-forge | 12 (6 high, 3 moderate, 3 low; one high has no patched version) | `apps__mobile>expo>@expo/cli>node-forge` |
| zod | 1 high | `apps__mobile>expo>@expo/cli>zod` |
| uuid | 1 moderate | `apps__mobile>expo>@expo/config-plugins>xcode>uuid` |
| minimatch, glob | 1 moderate each | `apps__mobile>expo>@expo/cli>glob...` |
| deepmerge | 1 low (no patch) | `apps__mobile>expo>@expo/config>deepmerge` |

### Change (AC2, AC3)

- `apps/web/package.json`: `"next": "^16.4.0"` to `"^16.4.1"`.
- `pnpm-lock.yaml`: `next` 16.4.0 to 16.4.4, with `@next/env` and the eight `@next/swc-*` packages moved to 16.4.4 (41 lines replaced, all `next`-related). No other package changed.

### Evidence (AC2, AC4, AC5)

After the change `pnpm audit --prod` reports 17 advisories: 0 critical, 7 high, 6 moderate, 4 low. All three Next.js advisories are gone and the critical count is 0.

Remaining, not remediated here (Expo CLI tree only, build-time tooling reached through `apps__mobile>expo`): node-forge (`@expo/cli`), zod (`@expo/cli`), uuid (`@expo/config-plugins>xcode`), minimatch and glob (`@expo/cli`), deepmerge (`@expo/config`). Several have no patched version at all (node-forge GHSA-86w9-cpqp-85rv, deepmerge). Fixing the rest means moving `expo` or adding overrides, which is an Expo SDK 58 or dependency-scope decision for the founder. They are not runtime code in the shipped web app.

Gate results are in the Delivery log below.

### Delivery log

- Audit after: done (above).
- `pnpm check`: pass (lint, typecheck, Prettier).
- `pnpm test`: pass (web 342 tests in 23 files, mobile 580 tests in 36 suites, plus the other workspaces).
- `pnpm build`: pass, including the mobile two-platform export with the bundle-graph and native-configuration gates.
- `pnpm --filter @smartpantry/web e2e`: pass, 23 of 23.
- Independent review (fresh read-only reviewer, not the implementer): PASS WITH CHANGES. Confirmed diff scope (two files plus this record, lockfile limited to `next`, `@next/env`, eight `@next/swc-*`), peer ranges satisfied (react and react-dom 19.3.0, @playwright/test 1.64.0, babel-plugin-react-compiler 1.0.0), audit 17 advisories with no `next` entry, and no other workspace depends on `next`. Two documentary fixes (node-forge severity split, lockfile line count) applied. The reviewer did not re-run build or e2e; those were run by the implementer (above). Note: `^16.4.1` also admits 16.4.1 to 16.4.3 on a fresh resolve, acceptable because the lockfile pins 16.4.4.
- CI and merge: PR #66 head `ef6fc362aa5bb281a83861acb931e986b5d0fa0b`, check `verify` success; merged with the head pinned (no drift) as `56b6cb02aa085b12019cc5dd3e4c4c3bc682a832`; `main` run 41512606768 success.

### Closure

All AC1 to AC5 met. F9's Next.js part is closed. Residual: the Expo CLI-tree advisories (17 in the audit: 7 high, 6 moderate, 4 low; none critical) stay open and are the next genuine dependency-scope decision for the founder (Expo SDK upgrade or overrides). No release, migration, hosted change, PR #31, Task 015, or Task 016 was touched or started.
