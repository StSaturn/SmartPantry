# Task 014 Closure package (Gate 7, PREPARED, not passed until merged with a green merge-commit CI)

- Status: **Closure prepared 2026-10-25 under the founder's standing authority update of 2026-10-25.** Task 014 becomes Done when this package merges at an exact head with green PR CI and the merge-commit `main` CI is green; the merge commit and that CI run are recorded in the minimal follow-up that this section 8 names (a commit cannot record its own SHA). **US-2.8 is implemented on web and mobile with component evidence and is NOT end-to-end complete; Phase 2 journey step 6 is NOT satisfied end to end.** No release.
- Authoritative task file: `014-generic-shopping-list-export.md`. Evidence record: `014-independent-qa-record.md`.

## 1. Gate reached

Gate 7 Closure, prepared. Gates 1 to 5 passed (Intake PR #42; Specification PR #44; Design/Architecture PR #45; Implementation in three slices, PRs #47, #49, #51; Independent QA PASS, PR #54). **Gate 6 Hosted Verification is N/A** (section 7). Closure is not passed until the conditions in section 12 are met.

## 2. Work completed

A generic, provider-neutral plain-text export of the household shopping list, previewed before anything leaves the app, on web and in the Expo mobile app:

- **Slice A (PR #47):** a pure formatter and centralized wording in `packages/domain` (`shopping-export.ts`, `shopping-export-copy.ts`): one `- ` line per unchecked item in list order, quantity text from the existing `describeShoppingQuantity` (no conversion), dated header `Shopping list, YYYY-MM-DD`, the saved-copy line `Saved copy from {YYYY-MM-DD}. It may be out of date.` when exporting the displayed mobile saved copy, neutralization of hostile text (invisible and bidirectional controls, line breaks, leading markers), calendar-checked date inputs, 100 percent branch coverage enforced.
- **Slice B (PR #49):** the web export panel (`Export as text`: preview, Copy, Share, Refresh preview, Close preview) over injectable clipboard and Web Share ports, with the list-changed notice, disabled reasons, focus and live-region behavior.
- **Slice C (PR #51):** the mobile equivalent (`ExportBlock`, `apps/mobile/src/export/`), `expo-clipboard ~58.0.4` confined to `src/export/native-ports.ts` by an ESLint folder guard, React Native `Share`, and the founder-approved (T014-S5, option 1, 2026-10-23) single exact-match merged-manifest allow-list entry `expo.modules.clipboard.ClipboardFileProvider` (must be `exported=false`) with its guard test.
- **Boundaries held:** the preview is the exact text Copy and Share send; nothing is copied, shared, fetched, stored, logged, counted, or sent as an analytics or crash event by the export (T014-D1c); no retailer, account, coupon, price, server, or API; no markup; Share receives only the text (no title, URL, or second argument); the export is offered from the displayed data and never reads the saved-data cache module (only the pure `ageLabel`).
- **Decisions:** T014-D1 (founder, 2026-10-22), T014-S5 and the AC18 amendment (founder, 2026-10-23), T014-D2 to D7 (ordinary, approved at Gate 2).

## 3. Changed files and migrations

- **No migration.** Migration 0011 is still free and was never reserved. No API contract owner was held. Nothing changed under `packages/api`, `packages/database`, `apps/web/app`, `docs/adr`, `docs/decisions`, or `.github`; `AllowedApi` and the web `shopping.*` calls are byte-unchanged; draft PR #31 (head `0b1325d77156eed0df664e23ba8596b4b43a6f6d`) is untouched and still open as a draft.
- Product and tooling files over the whole task (`git diff --name-only bc1b982e230babf81594b1def805fe53a33ca8f9..fc7978e3725f47d77814c2cca5f9a19f16d9ce3e`, 30 non-doc files, the base being the Task 013 Done record `bc1b982`): `packages/domain` (2 new source files, `index.ts`, `vitest.config.ts` coverage threshold, 2 new test files); `apps/web` (`lib/shopping-export-ports.ts`, `components/shopping-export-panel.tsx`, `components/shopping-list-screen.tsx`, 3 test files); `apps/mobile` (`App.tsx`, `package.json`, `scripts/native-config-check.cjs`, `src/a11y/announce.ts`, `src/export/{native-ports,ports-context,ports}`, `src/features/ResourceView.tsx`, `src/features/shopping/{ExportBlock,ShoppingScreen}.tsx`, `src/ui/components.tsx`, 4 test files); `packages/config` (`eslint.mjs`, `test/mobile-lint.test.mjs`); `pnpm-lock.yaml` (the one new package, 16 lines).
- **Slice size against the 500-line stop** (Design section 10 rule: `git diff --numstat` additions of the planned production files, tests, docs, and lockfile excluded; re-measured by Independent QA on each merge commit): slice A **193** (4 files; plan about 170), slice B **286** (3 files; plan about 260), slice C **297** (12 files; plan about 342). All below the 500 stop; the A and B overruns were accepted and recorded at the slice reviews; no split trigger fired.
- Docs: the task file, this package, the QA record, `status.md`, `phase-2-plan.md`, `integrations.md` (this closure).

## 4. Acceptance-criterion evidence

AC1 to AC20 are traced one by one, with test names, mutants, and honest limits, in `014-independent-qa-record.md` section 4 (and in the task file's traceability matrix). Summary, every row **unit/component/configuration evidence on fake ports, fake files, jsdom, and jest-expo, NOT browser or device evidence**:

| AC | Subject | Result | Limit |
| --- | --- | --- | --- |
| AC1 to AC5 | Layout, quantity text, scope counts, neutralization, module purity | pass | unit; cross-client equality is one golden in two suites |
| AC6, AC8 | Nothing happens before the user acts; no network, storage, log, analytics, crash, or counter | pass | spies and static scans; real platform behavior Not run |
| AC7 | Copy and Share send exactly the previewed text | pass | fake ports |
| AC9, AC19 | Scope, disclosure, and wording verbatim; no order or purchase words | pass | component |
| AC10, AC11 | Empty and all-checked states; loading, reload, and list-changed behavior | pass | component |
| AC12, AC14, AC15 | Failure, cancel, unavailable facilities, session end | pass, with F1 (mobile clearing asserted by absence only) | component; platform clipboard outside the product |
| AC13 | Mobile saved copy labeled with its age and dated line | pass | fake files; Task 013 suites unchanged |
| AC16 | Accessibility: axe, keyboard, focus, live regions, mobile props | pass | jsdom with `color-contrast` off; **VoiceOver and TalkBack Not run** |
| AC17 | No regression; gates green | pass | command output; one reviewed edit to an existing web test (F7) |
| AC18 (as amended 2026-10-23) | Component-level journey for step 6 | pass | **component evidence, not end to end; no signed-in browser run** |
| AC20 | Calendar-checked dates, bad clock gives the preparation message | pass | unit, component |

## 5. Automated and manual test results

At the commit under test `5e38dd796477e556ab2cc8e2aedb39ae3c29e610` (product code identical to the merged slices; later commits are docs-only), a fresh run with `node_modules` removed and the Turborepo cache bypassed: `pnpm check`, `pnpm lint`, typecheck (5 tasks, 0 cached), `pnpm format:check`, `pnpm test` (domain 22 files / 542 tests; database 8 / 159; api 19 / 508 with 1 skipped; web 23 / 335; config 12 of 12; mobile 36 suites / 580 tests), `pnpm build` (web build and the mobile two-platform export with the bundle-graph and native-configuration gates), domain coverage (`shopping-export.ts` branches 29/29, `shopping-export-copy.ts` 6/6; the 100 percent threshold proven to bite), Playwright 23 of 23 (the first local attempt failed to start the web server because Next.js printed a security-advisory stop; the unchanged re-run passed; see F9), secret scan clean over 186 files, log and console review with no match. Independent QA also ran a 20,000-case differential fuzz of the formatter against an independent oracle (0 differences) and **100 mutants: 98 killed, 2 survived** (D22 equivalent, X07 the F1 gap). Manual: none; no screen reader, device, simulator, or real signed-in session was used.

## 6. Independent QA findings and resolutions

Gate 5 verdict **PASS** (no Critical, High, or Medium finding), reviewed once by a fresh read-only reviewer (APPROVE WITH CHANGES, four documentary corrections applied; record merged as PR #54). Dispositions at Closure:

| ID | Sev | Finding | Disposition |
| --- | --- | --- | --- |
| F1 | Low | Mobile preview-clearing is asserted by absence only; the state-clearing effect in `ExportBlock.tsx` can be removed with no test failing (mutant X07). Product behavior is correct | **Carried follow-up, owner Client Engineer under the Technical Lead.** One added assertion (failed reload then successful retry shows no old text block) in the existing mobile test; tests only, no product change, no new gate. Not done here because Closure is docs-only; bundle it with the next mobile change or a tests-only PR. Risk while open: a future refactor could regress it unnoticed |
| F3 | Low | `phase-2-plan.md` still said "Design/Architecture is next"; `integrations.md` had no "export is not an integration" note | **Fixed in this closure** (section 13) |
| F2 | Info | Trim regular expression is quadratic on a long run of spaces separated by removable invisible characters (100,000 pairs about 5.3 s) | Accepted: unreachable at API bounds (name 120, amount text 200). Optional index-scan trim in a later formatter touch |
| F4 | Info | `month > 12` clause redundant (equivalent mutant D22) | Accepted, harmless |
| F5 | Info | `Share` from `react-native` has no ESLint confinement (only a static test over a file list; `expo-clipboard` is lint-guarded) | Carried optional follow-up, owner Client Engineer: add `Share` to the `export` folder guard with a lint test |
| F6 | Info | Axe runs with `color-contrast` off in jsdom; loading and empty states show only a jsdom landmark artifact | Accepted; contrast and landmarks need a real-browser pass (Not run) |
| F7 | Info | One existing web test edited (loading text now `role="status"`; the page has two polite status regions) | Accepted, reviewed in slice B |
| F8 | Info | The pre-existing `.FileSystemFileProvider` suffix rule admits a look-alike provider (R-014-25) | Carried **candidate follow-up outside Task 014**, owner Technical Lead; founder decided to leave it unchanged |
| F9 | Info, project-level | `pnpm audit --prod` reports advisories on pinned `next` 16.4.0 (patch `>=16.4.1`) and the Expo CLI tree; the local web server once refused to start on that notice. State of `main`, not a Task 014 change | **Flagged for the Technical Lead and Delivery Lead to triage as its own dependency task**; relevant to any release or hosted exposure. Not actioned here (dependency change out of scope; the advisory data was not independently verified) |

## 7. Hosted verification and cleanup results

**Gate 6 Hosted Verification: N/A.** Rationale (`phase-gates.md` rule 6 forbids N/A only for a task that touches the database or API): no table, migration, RLS, or grant change (0011 free); no procedure, input, output, or server file (`packages/api`, `packages/database`, `apps/web/app` have no diff); `AllowedApi` and web `shopping.*` unchanged; the formatter is a pure function; the clients make no export-specific network call (static scans and spies); no ADR change. Nothing hosted was created, so there is nothing to clean up. This is **not hosted evidence**: it rests on the diff path list (no database, API, server, or migration path; 0011 absent; `AllowedApi` unchanged), and the browser evidence limit is a scope consequence of the founder's AC18 amendment, not something a hosted step was prevented from producing. The native-surface change (the exact merged-manifest provider entry) and the Not-run list in section 9 stay residual risks, outside the N/A. The Technical Lead-seat approval (against `fc7978e3725f47d77814c2cca5f9a19f16d9ce3e`, a docs-only successor of the commit under test) and the QA-seat review are recorded in section 12. **Signed-in browser verification: Not run** (no ephemeral non-personal test identity, Q-TESTACCT); recorded as an evidence limit, never as a pass.

## 8. CI runs

| Item | Head or commit | Run |
| --- | --- | --- |
| PR #45 Design (docs) | reviewed head `81ac3faea0ed073976a1cd1d63f5daced581073f`; merged `e19b4823004d97a79ba6e6226f82d6b3e6a0a1ac` | PR 39977879598 (attempt 3) success; `main` 40007821993 success |
| PR #46 Gate 3 record | head `9642e541ad`; merged `a619861b400bb6eef9dab88ad4b3aea3794725e8` | PR 40009105018 success; `main` 40010668547 success |
| PR #47 slice A | reviewed head `86bb4358b9012c4a7994aa6efcffbe539fe0e660`; merged `d33742844af5b06d7fa1a69b60a54a2e0c26c6b7` | PR 40029711442 success; `main` 40032911325 success |
| PR #48 slice A record | head `b46195ef7b`; merged `30dec6068d92c2cf26390c40b58e2e367ae9d401` | PR 40036947841 success; `main` 40037907961 success |
| PR #49 slice B | reviewed head `95dd57873a658fc87cd6e7ef5d95e74f973c886c`; merged `a3864a4610eb93f74da8282ab3cff268a1084f0e` | PR 40039182822 success; `main` 40044282548 success |
| PR #50 slice B record | head `38edd61f2e`; merged `d321a310d8a0f65c659d999aaaf9200f79689481` | PR 40045048899 success; `main` 40045777781 success |
| PR #51 slice C | reviewed head `447fe1c4534f9ae1799531df52bd6f3d5f3f30c3`; merged `93a54791ac2da49b3a1479a551d8338fbf90f289` | PR 40239329589 success; `main` 40240749188 success |
| PR #52 slice C record | head `b152aa8817`; merged `ac9853efdca8e97ac62296929218a5be18753ae4` | PR 40241470500 success; `main` 40242146451 success |
| PR #53 Gate 4 complete, Gate 5 go | head `400bb789d9`; merged `5e38dd796477e556ab2cc8e2aedb39ae3c29e610` | PR 40242184906 success; `main` 40243341811 success |
| PR #54 Gate 5 QA record | head `392a1e5f91`; merged `fc7978e3725f47d77814c2cca5f9a19f16d9ce3e` | PR 40245374875 success; `main` 40245974271 success |
| `main` tip `fc7978e3725f47d77814c2cca5f9a19f16d9ce3e` | merge of PR #54 | `main` 40245974271 success (verified green on the current tip before this PR) |
| This closure PR | head and PR run: in the PR comment (a commit cannot record its own head); merge commit and its `main` run: recorded in the minimal follow-up after merge | |

PR #43 (Gate 1 record) and PRs #42 and #44 are recorded in the task file.

## 9. Residual risks (retained, never closed here)

- **Not run, never a pass:** signed-in browser run of the real preview, Copy, and Share (no ephemeral test identity); any device or simulator run and a development-client rebuild (`expo-clipboard` is an autolinked native module); real clipboard and share-sheet behavior on iOS, Android, and browsers, including whether Android reports a Share dismissal; VoiceOver, TalkBack, real focus order and announcement timing, color contrast in a real browser; the merged-manifest check on a built APK (the resolved name `expo.modules.clipboard.ClipboardFileProvider` rests on the library namespace and is unit-tested only against its manifest shape).
- **Task 014 risks:** R-014-1 to R-014-11 as written in the Intake (private free text exported by mistake, scope creep to retailers, preview versus copied text, quantity misrepresentation, stale saved data, platform differences R-014-6, hostile text R-014-7, log leakage R-014-8, purchase wording, concurrent list change R-014-10, clipboard and share destinations outside the product R-014-11); R-014-12 (Web Share and Clipboard availability by browser), R-014-13 (destination interprets text, bidirectional reordering), R-014-14 (stale preview, mitigated by the notice), R-014-15 (no mobile clipboard dependency, resolved by T014-S5), R-014-16 (wrong device date), R-014-17 (clipboard history or sync), R-014-18 (share completion not reliably reported); R-014-19 (port mapping drift, mitigated by one adapter per client and a shared case table), R-014-20 (entry proof, passed), R-014-21 (scope line versus live count, accepted), R-014-22 (no dedicated `Refresh preview` announcement, accepted), **R-014-23 (no browser-proven step 6, open until a signed-in browser run exists or the founder accepts the limit)**, R-014-24 (shared `ResourceView`/`Button` regression, mitigated by unchanged suites), R-014-25 (suffix match of the pre-existing provider rule, candidate follow-up).
- **Carried from earlier tasks, unchanged:** Task 013 residuals (US-2.5 and journey step 9 open; R-012-22 refresh cooldown; R-013-9, R-013-14, R-013-16 to R-013-21), R8 (VoiceOver and TalkBack), Deferred-1 and Deferred-2 (real provider sign-in, a real signed-in mobile session), transaction-mode pooling (R7), and the earlier tasks' recorded risks.
- **Project-level, not Task 014:** F9 (Next.js advisories on `main`).

## 10. Decisions requiring the founder

One item, an **acknowledgement, not a blocker** (the founder already approved the AC18 amendment on 2026-10-23): **acknowledge the accepted evidence limits for US-2.8.** US-2.8 is implemented on web and mobile with component-level evidence only. It is **not** marked complete and journey step 6 is **not** marked satisfied: both close only when a signed-in browser run of the real preview, Copy, and Share exists (it needs an ephemeral test identity, Q-TESTACCT) or the founder records an accepted limit for them, and mobile device behavior additionally needs a real signed-in device run once provider setup exists. Task 018 (Phase 2 closure) will need that outcome.

No release, provider, retailer, account, credential, term, fee, migration, or scope change is requested. No other founder-only item arose.

## 11. Recommended next gate or task

After Closure, Task 014 is Done and the non-schema slot is free. **The authoritative plan (`phase-2-plan.md`) does not name a single successor; this package does not start one.** Candidates it lists: Task 015 (AI-guided suggestions) and Task 016 (permitted recipe import), each behind a decision gate that is a founder boundary (provider and model, cost, privacy, retention and training, ADR 0003; source and legal terms), and Task 019 (shopping-list add idempotency, Proposed, parallel-safe only if it needs no migration). Task 015 is not started. A tests-only F1 follow-up, an F9 dependency-upgrade triage, and the founder acknowledgement in section 10 are small items that do not need a gate. A real signed-in device and browser run remains the path to close US-2.5, US-2.8, and journey steps 6 and 9.

## 12. Closure checks and authority (2026-10-25)

- **Founder authority:** the standing authority update of 2026-10-25 authorizes the remaining Task 014 gates through routine reversible work, including merging reviewed-green docs, evidence, and closure PRs at exact-head green CI with no head drift. It does not authorize Task 015, a release, a migration, a provider or retailer, an account or credential, cost or terms, or any change to PR #31.
- **Facts verified by the Delivery Lead with `gh` and `git` (2026-10-25):** the merge commits and runs in section 8; PRs #45 to #54 merged and PR #31 open and draft at `0b1325d`; the QA-measured slice sizes (193, 286, 297); no change under `packages/api`, `packages/database`, `apps/web/app`, `docs/adr`, `.github` over the task range; migration 0011 not present; non-doc changes limited to the files listed in section 3.
- **Gate 6 N/A (two fresh read-only subagent reviewers, neither wrote these docs):** Technical Lead seat **APPROVE WITH CHANGES** against `fc7978e` (rule 6 narrow wording confirmed; `git diff --name-only bc1b982..fc7978e` has no `packages/api`, `packages/database`, `apps/web/app`, `docs/adr`, `docs/decisions`, `.github`, `apps/mobile/src/api`, or migration path; 0011 absent; no fetch, API client, or supabase use in the new code, only a type import in `ExportBlock.tsx`; the dependency change is `expo-clipboard` alone). Changes applied: N/A stated as "no database or API touched", explicitly not hosted evidence; the native-surface entry and the Not-run list cross-referenced as residual risks; approval recorded against `fc7978e`. QA seat **CONCUR with N/A**: recomputed slice sizes 193, 286, 297; Not-run list complete; F1, F3, F9 correctly classified; **F1 accepted as a carried follow-up and not required before Closure**, on the condition that it is listed with an owner (section 6) and F3 is fixed in this change (section 13). Wording tweak (browser limit is a scope consequence of the AC18 amendment) applied in section 7.
- **Release Manager completeness check and Portfolio PM-seat audit:** **TO RECORD** (fresh read-only reviewers, one bounded correction pass).
- **Remaining conditions:** exact-head PR CI green; head unchanged and `main` unmoved at merge; merge-commit `main` CI green; then the Done recording (section 8 follow-up).

## 13. Documentation updated by this closure

`phase-2-plan.md` (Task 014 status and journey step 6 status: not satisfied end to end); `integrations.md` (export is not an integration); `user-flows.md` unchanged (step 6 wording still correct: retailer send stays Phase 4); `CLAUDE.md` Commands unchanged (no new command was added by this task); `status.md` and the task file (final status, links, follow-ups).
