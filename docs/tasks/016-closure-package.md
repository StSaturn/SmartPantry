# Task 016 Closure package (Gate 7)

- Status: **Closure PASSED 2026-11-20; Task 016 is Done** (Closure PR #97 merged as `5dca2c82abf5a28fc1c059f1f4f1f128b3995af2` at reviewed head `faadc0e31dcf39de04d1fda2476e1dcc6ea67076`, PR check `verify` success; merge-commit `main` run 44757447240 success). Hosted verification for the web surface passed; the items under section 9 stay Not run.
- Authoritative task file: `016-permitted-recipe-import.md`. Evidence: `016-independent-qa-record.md`, `016-hosted-verification-record.md`, `016-hosted-verification-script.md`. Decision record: `../decisions/0006-permitted-recipe-import-policy.md` (Accepted, policy).

## 1. Gate reached

Gates 1 to 6 passed: Intake and Specification (PR #79), Design/Architecture (PR #80), Implementation (PRs #81 to #91, thirteen reviewed slices), Independent QA (PR #92), Hosted Verification (PRs #94, #95, #96; the record is `016-hosted-verification-record.md`). Gate 7 Closure is this package.

## 2. Work completed

A signed-in household member can paste Schema.org Recipe JSON-LD, attest "my own recipe" or "I have permission to import and store this", review a preview showing exactly what is and is not imported and the exact source strings that will be saved, and save a private recipe with its source attached. Nothing is fetched; descriptions, photos, ratings, nutrition, and diet claims are never imported; markup, scripts, invisible characters, and oversize or over-deep data are refused whole with a plain reason that never repeats the input; rejected input is never logged or stored; imported attribution (marked `Imported.`) cannot be removed by editing. $0, no provider, no account, no dependency, no migration.

Founder packet item 5 says attribution "remains attached after save and export". It is met for save and display (stored in the version, shown on the detail page, carried by edit and copy, and locked against removal). No recipe or account export exists in the product, so carrying attribution through export is not met and cannot be verified; it is the recorded precondition F-016-1 of any future export task (ADR 0006 consequences).

PR size: Gate 5 package PR #92 (about 2,100 added lines: 1,830 lines of QA-authored table-driven tests and two documents, no product code) exceeded the 500-line slice stop. It was disclosed in its PR, reviewed whole by a separate approver, and is not a stop condition in the founder's packet; every implementation slice (PRs #81 to #91) stayed within 500 lines, splitting where needed.

Authority anchors: Q-TESTACCT was decided by the founder on 2026-10-13 (Oversight table of `../delivery/status.md`, `../delivery/quality-strategy.md`); the founder confirmed on 2026-11-19 that it applies to this task and on 2026-11-20 supplied the verified hosted endpoints and authorized building the Session pooler URL in memory from the existing password.

## 3. Changed files and migrations

No migration (0012 stays free); `pnpm-lock.yaml` and every `package.json` unchanged. Domain: `packages/domain/src/recipe-import-text.ts`, `recipe-import-split.ts`, `recipe-import-select.ts`, `recipe-import.ts`, `recipe-import-build.ts`, `recipe-import-wording.ts`. API: `packages/api/src/recipe-import.ts`, `recipe-import-limiter.ts`, `recipe-write.ts` (code moved unchanged out of `recipes.ts`), the attribution guard in `recipes.update`, `context.ts` (an optional test seam). Web: `apps/web/app/recipes/import/page.tsx`, `apps/web/components/recipe-import.tsx`, the `import` screen-error kind in `apps/web/lib/trpc-client.ts` and `error-message.tsx`, a library link. Tests: 11 implementer test files plus 2 QA files (160 QA probes), Playwright signed-out additions, a mobile compile-time type test. Docs: this task's files, ADR 0006, `status.md`, `phase-2-plan.md`, `open-questions.md`, `integrations.md`, `security-privacy.md`.

## 4. Acceptance-criterion evidence

AC1 to AC16 are traced in `016-independent-qa-record.md` (final matrix read against the code by an independent session and reviewed by a separate approver). AC17 (hosted verification) passed at `421e3e3` as recorded in `016-hosted-verification-record.md`, with its listed limits.

## 5. Automated and manual test results

Fresh run at the Closure base (`main` `982754c3e24a834ca1cb952d22e4e6545988a2ac`): `pnpm check` exit 0; `pnpm test` exit 0: domain 829 (31 files), database 171 (10), api 658 passed and 2 skipped (27 files and 1 skipped; the skips are the QA finding F1 test and a pre-existing skip), web 366 (25), mobile 581 (37 suites); `pnpm build` exit 0 (web build and the mobile two-platform export gates); `pnpm --filter @smartpantry/web e2e` 24 passed on the Gate 6 run (the first start of each e2e or build session stops once on the Next.js security-advisory check, the known F9 risk, and passes on one retry; nothing was upgraded); wider secret scan clean over 257 files. Manual: the signed-in Chrome run (14 steps) against the hosted backend; no screen-reader session.

## 6. Independent QA findings

Gate 5: PASS WITH FINDINGS, no Critical or High. F1 (a label of only invisible characters passes the attribution lock, Low) accepted, follow-up F-016-3; F2 (secret-scan false positive on a test fixture, Medium) fixed; F3 (web files outside the static scan, Medium) fixed; F4, F5 (Low) accepted; F6 to F10 Info, accepted. Gate 6 found F-016-4 (Medium, accessibility): focus stayed on the Preview button after Preview because a zero-delay timer could fire before the render; fixed in PR #95 with an independent review and two regression tests, then the hosted runs were repeated at the fix commit.

## 7. Hosted verification and cleanup

Hosted development project only (`smartpantry-dev`, founder-verified endpoint; Session pooler URL built in memory from the existing password; Q-TESTACCT ephemeral identities). Phase A (21 steps) and the signed-in Chrome phase B (14 steps) passed at `421e3e3`; cleanup exact: all counted tables, the curated checksum, and the marker-version count equal the BEFORE record; no founder data touched; no migration. A first attempt on 2026-11-19 stopped at preflight (the hosted host did not resolve, no hosted access); the failed phase B attempts before the focus fix each ended with counts equal to BEFORE (see the hosted record).

## 8. CI runs

| Item | Head or commit | Run |
| --- | --- | --- |
| PR #79 Intake and Specification (Gates 1, 2) | head `09941eab65`; merged `8bfe1ca766663a47582a299dd3bc043541aa506d` | `main` 44335357050 success |
| PR #80 Design/Architecture (Gate 3) | head `b4b9f24a55`; merged `aad428c98da2d74cd7140a8628160d002306eec2` | `main` 44338517528 success |
| PR #81 Slice W1 hygiene and normalizer | head `8c93d50e30`; merged `ea1108077186a8ed7f49180125385cc381395e77` | `main` 44340936649 success |
| PR #82 Slice W1b ingredient-line splitter | head `f6bfbaceba`; merged `109969e182b68223c4ca26dc59b4fec811c0f010` | `main` 44343436085 success |
| PR #83 Slice W2a structural checks | head `1b2ac3d3a8`; merged `d37f8514b431ffe38865d1c9def59ed720e028f4` | `main` 44346711090 success |
| PR #84 Slice W2b field map and parser | head `78bdf78eed`; merged `972662251b271de1937a4b1d35011fc4a35e03c7` | `main` 44348648530 success |
| PR #85 Slice W2c attribution composer and builder | head `687c5488b1`; merged `e7b0d327eefe690f0476dd66e57cb8ca34c98ca5` | `main` 44351191660 success |
| PR #86 Slice W2d wording | head `1c1d628533`; merged `5a87fcce21c355e7516116edc128e1f6a54cbfed` | `main` 44353412165 success |
| PR #87 Slice A1a write helpers and attribution lock | head `608247277f`; merged `36533ae1a7db0507b1f268b545f76c868aabedfb` | `main` 44355584203 success |
| PR #88 Slice A1b procedures and limiter | head `9694e783d3`; merged `fb915eacfd7cbe484e141114e4a9aeffb2e77e1a` | `main` 44358588567 success |
| PR #89 Slice A1c guard, privacy, static tests | head `536f786fb7`; merged `07bc56ab85b859ee36f7f370c3735d9d109744d2` | `main` 44361384362 success |
| PR #90 Slice U1a web surface | head `395f0901bb`; merged `1122c601429f8dab871dca45fc63ce0663c30c21` | `main` 44364326670 success |
| PR #91 Slice U1b component tests, Playwright, mobile types | head `8f465627ed`; merged `14a8896c81605baf4137b7745bae9431059cf87d` | `main` 44367242700 success |
| PR #92 Gate 5 Independent QA package | head `9ca7d6052e`; merged `773db0763d2da0c1ba8697959db267d0f730124b` | `main` 44373268397 success |
| PR #93 Record Gate 5 merge and Gate 6 hold | head `95234095bd`; merged `94fba363a51b029b266d76fe2a4a2ff57e0f2979` | `main` 44374834085 success |
| PR #94 Record Gate 6 blocked (2026-11-19) | head `b0a8e03d95`; merged `a71734c16974f6835373093bfac3c576a0827751` | `main` 44540293230 success |
| PR #95 Fix F-016-4 focus after Preview and errors | head `8a901150ed`; merged `421e3e3679442f477751b9486a5798b1d1556e13` | `main` 44752448953 success |
| PR #96 Gate 6 hosted verification record | head `1b6bb366f3`; merged `982754c3e24a834ca1cb952d22e4e6545988a2ac` | `main` 44755435946 success |
| PR #97 Gate 7 Closure | head `faadc0e31d`; merged `5dca2c82abf5a28fc1c059f1f4f1f128b3995af2` | `main` 44757447240 success |

## 9. Residual risks, follow-ups, and Not run

Residual risks R-016-1 to R-016-9 remain open and accepted (task file Delivery record): the attestation is unverifiable and steps are verbatim; provenance is text with no actor or time record and can be mimicked in a new manual recipe; the limiter is in process and per instance; a repeated Save can create a duplicate; the legal posture is a conservative product policy on U.S. guidance, not a legal opinion; mobile import is deferred; content outside the product's control (platform request capture, extensions, clipboard history); stored text is untrusted input to any future AI feature; retention follows recipe rules. Follow-ups: F-016-1 any recipe or account export must carry the attribution; F-016-2 mobile import (backlog); F-016-3 use the domain normalizer for the attribution lock's blank-label test; a structured provenance field (its own migration) before any sharing of imported recipes. Not run: a screen-reader session, a contrast and colour-only review, a disabled control being announced, legibility at 375 px, the multi-instance limiter, the 200-recipe limit on hosted, the mobile screen and real devices, `pnpm audit --prod`, and the legal review (a public-launch gate).

## 10. Human release gates

Unchanged and still open: founder review of the 12 curated recipes (D6), legal review of recipe import and the attestation wording (open question 6 before public launch), terms and privacy policy, food-safety review, store and release steps. Nothing was released; Task 018 and draft PR #31 were not touched.
