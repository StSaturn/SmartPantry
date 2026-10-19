# Task 012 Closure decision package (consolidated task report, Gate 7 input)

Date: 2026-10-17. Prepared by the implementing session acting as Delivery Lead from the repository records. Status: **superseded by the Closure record (2026-10-18): PR #23 and #24 merged, Task 012 Done** (see `012-mobile-client-foundation.md`, "Closure record (Gate 7, 2026-10-18)"). The text below is the pre-merge package, kept as written.

Authority notes: the founder deferred paid Apple enrollment, provider-console setup, provider accounts and credentials, and all evidence that depends on them; these are accepted as explicit residual risk at Closure, never as a pass (task file "Next steps" items 8 to 9a, `PROJECT_PM.md`).

## 1. Gate reached

Hosted Verification (Gate 6) complete for everything that can run without the deferred setup: hosted bearer probe 16 of 16, signed-in web run, exact cleanup, free iOS Simulator and Android emulator verification, Technical Lead and QA delta reviews of the final correction pass. Next gate: Closure (Gate 7), which needs the completeness audit, the merge of the delivery PRs, a green CI run on the merge commit, and the founder's acknowledgement of the residual risks below.

## 2. Work completed

- Bearer-token path for the existing typed API (ADR 0004, Accepted): `Authorization: Bearer` resolved to the unchanged `SessionState` inside `apps/web` context construction, verified by the Supabase Auth server (`getUser(jwt)`), hardened verifier (timeout, failure-only cache, concurrency cap), cookie path unchanged. 221 code lines of server production code.
- Mobile app `apps/mobile` (Expo SDK 58): keystore-only chunked session storage with an install marker, PKCE (Google) and nonce (Apple) sign-in with the expo-crypto S256 shim, session machine, typed API client with single-flight refresh, exactly four allowed procedures, Pantry / Suggestions / Shopping list read tabs, Account sheet, safe-area layout, accessibility tokens, build gates (bundle graph, native configuration, merged Android manifest release step), ESLint guards.
- Tooling and evidence: Jest 30 with jest-expo, Vitest bearer and parity tests, CI route probe, hosted probe script `apps/web/scripts/bearer-probe.mjs`, secret scan.
- Process: server slice reviewed first; independent Technical Lead and QA reviews corrected in one pass; Gate 5 approved by the Portfolio PM; completeness check COMPLETE; hosted and device verification; delta reviews of the correction pass `cbf5aee`.

## 3. Changed files and migrations

- Migrations: **none** (0011 unreserved). Nothing under `packages/api`, `packages/domain`, or `packages/database`. `Context`, `SessionState` and every router input and output unchanged. No new privileged writer (design note section 4: all effects N/A, none Class A or B).
- Product branch `task-012-implementation` (PR #23), head `cbf5aee`: 91 files, +15415/-279 against `main` at `e702929`, in `apps/mobile` (new app), `apps/web/lib/auth` and `lib/trpc-*` plus `app/api/trpc` route (the token path), `apps/web/test`, `apps/web/e2e`, `apps/web/scripts`, `packages/config` (ESLint block and Node test), `turbo.json`, `.github/workflows/ci.yml` (one environment variable), `.env.example`, `pnpm-lock.yaml`, `CLAUDE.md` commands, docs.
- Records branch `task-012-qa` (PR #24): the Gate 5, Gate 6 and device records, the QA-authored tests (web 16, mobile 23), and record updates. It branched from `d52e135`, so it does not contain `aacdda7` and `cbf5aee`.

## 4. Acceptance-criterion evidence

The full final matrix (AC1 to AC30, Q1 to Q14) is in `012-mobile-client-foundation.md`, "Independent QA (Gate 5, 2026-10-16)", with the updates in "Correction pass" and "QA delta review of `cbf5aee`". Summary by disposition:

- Automated Pass with evidence read by QA and a separate-session test review: AC3, AC5 to AC13 (server and client logic), AC14 to AC17 and AC15a, AC18 to AC22 (component level), AC24, AC25, AC26 (static styles and contrast), AC27 (no-opt-out rule), AC29.
- Hosted Pass (Gate 6, `012-hosted-verification-record.md`): bearer path against the hosted development project: AC3, AC5 to AC8, AC11 (ended-session token refused at once), AC15a counts, AC25 (cookie path unchanged), Q10.
- Device Pass, signed-out half, iOS 27 simulator and Android 16 emulator Release builds (`012-device-verification-record.md`): launch to sign-in, privacy wording, transport-block banner, provider sheet launch and cancel, largest text, dark appearance, safe-area layout, AC23 and AC30 on built artifacts (identifiers exact; permissions `INTERNET` plus the app's own receiver permission only; URL schemes `pantryinternal` plus the inert development-client scheme `exp+pantry-internal`), URL support without a polyfill, S256 PKCE observed.
- Not run, deferred by the founder ruling and accepted at Closure as residual risk, never a pass: see section 9.

## 5. Automated and manual test results (at `cbf5aee`; fresh runs by the QA delta reviewer, cache bypassed)

`pnpm check` clean; `pnpm test`: domain 427, database 159, API 508 (1 skipped file), web 288 (304 with the QA files), mobile 193 (216 with the QA files, 18 suites), config 7; `pnpm build` passes both mobile gates (https and http variants); Playwright 23 of 23; secret scan clean (257 files); mobile Jest also green under `--randomize` apart from finding F-A below. Manual: simulator and emulator runs recorded in the device record; signed-in web browser run recorded in the hosted record.

## 6. Independent QA findings and resolutions

Implementation reviews: TL-1 to TL-14 and QA-1 to QA-15 corrected in one pass (TL-6 / R-012-22 open Medium, accepted by the Technical Lead re-check with the N1 change). Gate 5 QA: no Critical, High or Medium finding; QA-1 to QA-10 and R1 to R6 dispositioned (QA-authored tests reviewed by a separate session; R1 to R3 corrected). Technical Lead delta review: `aacdda7` ACCEPT; F2, F3, F4 resolved by `cbf5aee`; R-012-24 to Low. QA delta review of `cbf5aee`: PASS WITH CHANGES, no Critical, High or Medium; F-B to F-G fixed in docs; open Low items: F-A (the one-line `corrections.test.tsx` randomize fix lives on PR #24 only) and F-H (optional gate hardening). Medium dispositions: none open except R-012-22.

## 7. Hosted verification and cleanup results

Run 2026-10-17 on the hosted development project only, product commit `d52e135` (the delta to `cbf5aee` touches only `apps/mobile`, so the server and web evidence is unaffected): probe 16 of 16, 0 skipped (H1 to H13, including the full one-hour natural-expiry wait H6(b); ended-session and deleted-user tokens refused at once with 401 `SESSION_EXPIRED`; H12 key names for the email test identity limited to `email_verified` and `email, email_verified, phone_verified, sub`); signed-in browser steps 1 to 7 pass; exact cleanup, all 16 counted tables identical to the baseline after both runs, no `qa-012-` row left; QA-1 cleanup query dry-run on a throwaway local Postgres first. Connection via the Session pooler on port 5432 (never transaction mode; R7 stays untested). No secret exposed.

## 8. CI runs

- PR #23 (`task-012-implementation`) head `cbf5aee`: run 39089292781, success.
- PR #24 (`task-012-qa`) latest recorded head with CI at the time of the delta review: `9c07696`, run 39089712530, success; later docs-only commits are verified by their own runs (see `status.md`).
- Earlier: `10fe86f` run 38927329025; `d52e135` lineage runs recorded in the task file. Required for Closure and not yet possible: a green CI run on the merge commit.
- Also verified in the completeness audit (2026-10-17): `d52e135` run 38928529194 and `aacdda7` run 39087095996, both success; PR #24 docs-only heads `70aab28` / `1c91907` and the audit head are checked by their own runs (not yet merge-commit CI). The audit verdict is INCOMPLETE with one blocking gap (G-1, an Independent QA review of the Gate 6 evidence is not recorded); see the task file, "Closure completeness audit".

## 9. Residual risks (to be acknowledged by the founder at Closure)

Deferred or accepted, none a pass:

| ID         | Risk                                                                                                                                                                                                                                            | Status                                                                                                                                                                                   |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deferred-1 | Real Apple and Google sign-in, the AC4 web-email link case, H12 on real identities, the Apple nonce claim: provider consoles, Apple enrollment and credentials not created                                                                      | Not run, deferred and accepted at Closure                                                                                                                                                |
| Deferred-2 | Signed-in mobile views on a device or simulator (AC13 to AC21 on device, Account, tab roles, refresh, offline on a loaded tab, expired and no-household states)                                                                                 | Not run: needs a real provider session; no injector exists by design (Q3)                                                                                                                |
| Deferred-3 | Physical-device internal installs (AC30 on one iPhone and one Android device), LAN reachability (R-012-19)                                                                                                                                      | Not run                                                                                                                                                                                  |
| R8         | Manual VoiceOver and TalkBack passes (AC28)                                                                                                                                                                                                     | Accepted by the founder 2026-10-16, never a pass                                                                                                                                         |
| R-012-22   | auth-js suppresses a repeat refresh with the same refresh token for 60 seconds after a failure; Retry after an offline launch can say No connection again; the session is never discarded                                                       | Medium, open, deferred (reproduction needs a real session); mitigated by the offline-launch hint                                                                                         |
| R-012-24   | PKCE S256 with the expo-crypto shim                                                                                                                                                                                                             | Low, residual: verified on iOS 27 simulator and Android 16 emulator Release builds; physical device and a real code exchange deferred; sign-in fails closed if the challenge is not S256 |
| R-012-23   | Verifier saturation by forged future-expiry tokens degrades the mobile path briefly                                                                                                                                                             | Low, accepted                                                                                                                                                                            |
| R7         | Transaction-mode pooler untested                                                                                                                                                                                                                | Carried unchanged                                                                                                                                                                        |
| Others     | R-012-15 to R-012-21 (stolen-token power, vendor-stored Google name and photo URL (T012-D6, accepted), vendor outage, toolchain churn, cleartext LAN development transport (T012-D7), Node types in the mobile type check, wording duplication) | Recorded in the design note; carried; R1 to R6, H-R1-3, L-010-1, L-011-1 to L-011-4 unchanged                                                                                            |

## 10. Decisions requiring the founder

1. Authority to merge the delivery PRs. Recommended order: merge PR #23 (product, `cbf5aee`) first; then bring PR #24 (records and QA tests, based on `d52e135`) up to date with it (a mechanical docs merge) and retarget it to `main`, or cherry-pick its one-line `corrections.test.tsx` fix into PR #23 before merging; PR #20 and #22 (older docs-only records) are decided separately and may conflict trivially on `status.md`.
2. Acknowledge the residual risks in section 9 (founder-only classes: deferred provider setup, R8, R-012-22, R-012-24).
3. Authority to close Task 012 after the merge-commit CI run is green and the Portfolio PM audit is recorded.
4. Optional, not blocking: when to do the deferred provider setup (a later task or a follow-up), so the signed-in and real-provider evidence can run.

## 11. Recommended next gate or task

Closure (Gate 7) after the merges and the green merge-commit CI. Do not start Task 013 until Closure passes and the founder gives its own go; Task 013 (mobile offline read cache) depends on a signed-in mobile session, which the deferred provider setup would enable.
