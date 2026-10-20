# Task 013 slice 013b: Independent QA record (Gate 5, scoped; covers the complete Task 013 acceptance criteria AC1 to AC28 on the combined 013a + 013b tree)

- Date: 2026-10-19
- Owner: Independent QA Engineer (fresh session; did not write or review the 013a or 013b code, the Specification, the Design, or the 013a QA).
- Approver: not yet recorded. The owner never approves its own gate; a separate fresh Gate 5 approver and the Portfolio PM audit are still required.
- **Commit under test: `4f0141c46a92db5086e34d06497927d64c5840a9`** (PR #37, branch `task-013b-saved-views`, base `main` `c48832678ffd9c8179c48c50072e94fcf4f805bf`, PR run 39240680655: success).
- QA branch `task-013b-qa` (cut from the commit under test), draft PR with base `task-013b-saved-views`. It adds this record, two QA-authored test files and a `status.md` gate-log row. **No product code was modified.** The exact QA head and CI run IDs are posted as a comment on the QA PR (a record cannot contain its own commit id).
- Evidence type for every row below is **unit/component/configuration evidence on fake storage, a fake clock and fake session/auth ports, NOT device evidence.** A real signed-in simulator/device offline run, VoiceOver and TalkBack, backup exclusion on a device, native file and AES behavior (Hermes), the merged-APK check and the R-012-22 cooldown reproduction are **Not run** and stay so. No session injector or auth bypass was added. US-2.5 and Phase 2 journey step 9 stay open.

## Verdict (Independent QA owner's verdict)

**PASS** for slice 013b at `4f0141c46a92db5086e34d06497927d64c5840a9`: no Critical, High, Medium or Low finding; six Info findings logged (section 5); no product-code change is needed, so no Client Engineer correction pass was requested. Task 013 is **not** Done: it needs this record's approver, the Portfolio PM audit, the 013b merge and Closure. PASS is on unit/component/configuration evidence only.

## 1. Fresh run at the commit under test (turbo cache bypassed)

Run from the QA worktree (product code and all existing tests byte-identical to the commit under test; the only additions are the two QA test files).

| Check | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | pass |
| `pnpm lint`, `pnpm exec turbo run typecheck --force`, `pnpm format:check` (equals `pnpm check`; note `pnpm check --force` forwards `--force` only to Prettier, so typecheck was forced separately) | pass; typecheck 5 tasks, 0 cached |
| `pnpm test --force` | pass: domain 427, database 159, api 508 (1 skipped), web 304, config 11, mobile all green; 6 tasks, 0 cached ("cache bypass, force executing") |
| `pnpm build --force` (web, mobile two-platform export, bundle-graph and native-configuration gates) | pass: "mobile build gate passed: 2 source maps, no server-only modules, native config within allow-list"; 2 tasks, 0 cached |
| Mobile Jest `--randomize`, seeds 11, 4242, 987654 at the commit under test | 32 suites / 491 tests pass on each seed |
| Mobile Jest `--randomize`, seeds 5, 31337, 777777, 20261019 and unseeded at the QA head (with the QA files) | 34 suites / 544 tests pass on each |
| `pnpm --filter @smartpantry/config test` | pass, 11 of 11 |
| `pnpm --filter @smartpantry/web e2e` (Playwright) | 23 passed |
| `node apps/mobile/scripts/secret-scan.mjs` | clean (134 files) |
| Secret scan, roots `docs packages .github .env.example` | clean (197 files) |
| Size (task file section 9 measuring rule, `git diff --numstat` additions, comments included, base `c488326`) | **13 files, 461 lines** added (planned 455, stop 500). Deletions are not counted by the rule (63) |
| `git diff --check`; forbidden paths (`packages/api`, `packages/domain`, `packages/database`, `apps/web`, migrations) | clean; none touched; 0011 free |
| Docs touched by 013b | task file, `status.md`, `security-privacy.md` (one sentence), `apps/mobile/README.md`; no bulk reformat; Prettier was run only on QA's own two test files |

### Equality of the 013a + 013b union with the original PR #31 tree

`git diff 0b1325d HEAD -- . ':(exclude)docs'` (PR #31 head `0b1325d77156eed0df664e23ba8596b4b43a6f6d`, fetched read-only, not touched) differs in exactly six paths, all explained:

| Path | Difference | Explanation |
| --- | --- | --- |
| `apps/mobile/src/features/use-resource.ts` (+6) | `wasEnabled` state reset | Independent Technical Lead review correction TL-1 |
| `apps/mobile/src/features/ResourceView.tsx` (1 line) | `resetKey={saved.data}` | Review correction TL-2 |
| `apps/mobile/test/saved-launch.test.tsx` (+17) | final-state guard test | Added with TL-1 (disclosed as unable to fail alone; see QA-F2) |
| `packages/config/eslint.mjs`, `packages/config/test/mobile-lint.test.mjs` | stricter cache guards | The merged 013a QA-F1 correction |
| `apps/mobile/test/qa-013a-probes.test.ts` | 734-line QA suite | The merged 013a QA probes, absent from PR #31 |

Nothing else differs; `apps/mobile/README.md` equals PR #31. This matches the implementer's record.

## 2. QA-authored probes (`apps/mobile/test/qa-013b-policy.test.ts` 28 tests, `apps/mobile/test/qa-013b-probes.test.tsx` 25 tests)

Not written by the implementer. Policy file: exact age classification (0, 7 d, 7 d + 1 ms, -5 min, -5 min - 1 ms, far past/future); age-label and banner buckets at 59,999 ms, 1 min, 59 min 59.999 s, 1 h, 23 h 59 min 59.999 s, 24 h, 6 d 23 h, 7 d with the "more than a day old" line only from 24 h and the forbidden-word regex on every bucket; a property loop that drives `nextWakeMs` from eight starting points and proves the first ineligible millisecond is reached exactly at +1 ms and never overshot, every delay within 1 ms to 5 min, including a clock behind the save time and an already late wake; the store at exactly 1 MiB of envelope text (saved) and +1 byte (not saved, older copy removed), multi-byte text counted in bytes, NaN/Infinity/-Infinity saved times never readable and the file deleted, a future-stamped snapshot discarded.
Probes file: cross-household (household H2 bound over H1 data: offline view shows nothing, files gone); cross-user at a ready launch and at an offline launch (different user: nothing shown, files purged); corruption at the screen over a simulated relaunch (random bytes, truncated, empty, non-base64: No connection, other view still saved, bad file deleted, no console error, no throw); a cross-view file copy rejected; in-flight save versus session end and versus user switch write nothing, with a positive control that the same held load does write; `SessionRejectedError` on Shopping hides and purges Pantry's snapshot too, session stays `ready`, no sign-out; 429 and a malformed answer keep the snapshot and never purge; offline launch under tab hopping, repeated failed Try to reconnect, and pull to refresh makes zero API calls; on-screen age words for 1 min, 3 h, 25 h, 7 d with the old warning and no forbidden word; a saved-clock tick does not re-announce the banner; control inventory by accessible name over all three tabs in both saved states (no add/edit/delete/buy/save control, bootstrap never called); synthetic-marker capture across console, error and unhandled-rejection sinks on a path that renders the marker, then purges on a rejection and discards a corrupt file; a foreground event deletes expired and stray temp files although no saved view is displayed; a successful reconnect never announces "Still offline".

### Review of the QA-authored tests (separate fresh read-only subagent; recorded before the tests count)

Verdict **ACCEPT WITH CHANGES** (no vacuous test, no real personal data; three Medium and several Low). All were addressed in the committed files: (M1) the AC24 write-nothing tests had no positive control: added; (M2) the AC11 inventory read `accessibilityLabel ?? children` and could pass on "[object Object]": rewritten with accessible-name queries, a positive expected name and all three tabs; (M3) the AC25 probe never rendered its marker: rewritten to render it, then purge, with sink restore in `finally`; Low: file-existence asserted in the NaN tests, 1 MiB test renamed "of envelope text", pull-to-refresh and the loose `Sugar|Flour` matcher fixed (the reviewer's claim that "Sugar" is in `shoppingFixtures.us` was wrong: the unique shopping text is "Napkins", and the cross-view test was strengthened to use it), the act-warning filter narrowed. Probes added after that review (the foreground/stray-file test, the reconnect announcement test and the positive-control test) were written in response to mutation results and were checked by the author against the same criteria; the post-fix files were re-reviewed by a second fresh read-only subagent: ACCEPT WITH CHANGES (all earlier fixes confirmed effective; remaining: a precondition that files exist before the foreground test, a positive control that Still offline is announced on a failed reconnect, a control that the sink capture captures). Those three were applied (two small control tests and one assertion) and the suite reran green (53 QA tests).

## 3. Mutation experiments (each applied to product code, whole mobile suite run, then reverted; the tree was clean afterwards)

32 runs over 26 distinct valid mutants: 25 killed, 1 equivalent (M2). Two invalid mutants (M13, and a first M13b) were discarded and corrected; M12, M13b and M21 were rerun after QA added probes. Killers marked QA are QA-authored.

| Mutant | Result | Killed by |
| --- | --- | --- |
| M1 age `>` to `>=` (7 d exactly expires) | killed | cache-policy, cache-service, cache-store, qa-013a, QA policy, QA probes, saved-expiry |
| M2 expiry wake one ms early | **equivalent** | `nextWakeMs` returns 1 ms when the wake is due (`max(1, ...)`), so the next wake lands on the same +1 ms; no observable behavior differs |
| M2b expiry term removed from `nextWakeMs` | killed | cache-policy, qa-013a, QA policy, saved-expiry |
| M3 wake one ms late (a grace) | killed | cache-policy, qa-013a, QA policy |
| M4 `rejected` no longer purges | killed | saved-failure-table, QA probes |
| M5 offline launch calls the API | killed | saved-launch, saved-expiry, QA probes |
| M6 `rejected` falls through to saved display | killed | derive-view (the screen is protected a second time because the purge empties memory) |
| M7 `denied` falls through to saved display | killed | derive-view |
| M8 Account shown at offline launch | killed | saved-accessibility, saved-launch |
| M9 `reevaluate` keeps the file | killed | cache-service, qa-013a, saved-expiry |
| M10 banner drops "Changes need a connection" | killed | cache-policy, qa-013a, QA policy, saved-views |
| M11 snapshot saved before the display probe | killed | saved-views, saved-failure-table, QA probes |
| M12 no foreground sweep in `RootNavigator` | killed (QA) | QA probe (foreground removes a stray temp file and expired files with no saved view shown); it survived until the probe was added because `useSavedClock` already re-evaluates expiry on foreground (QA-F5) |
| M13 "no timer" (invalid: the mutation still armed the real timer) | invalid | replaced by M13b |
| M13b scheduled expiry timer deferred 20 days (a first try with 30 days overflowed the 32-bit timer limit and fired at once: invalid, corrected) | killed | saved-expiry, saved-launch, QA probes |
| M14 `quiet` removed (generic alert on a saved view) | killed | saved-views |
| M15 stale request not ignored | killed | qa-adversarial-refresh, saved-views |
| M16 banner announced assertively | killed | saved-views |
| M17 Try to reconnect does not retry restore | killed | saved-launch, QA probes |
| M18 backward-clock rule removed | killed | cache-policy, cache-service, cache-store, qa-013a, QA policy, saved-expiry |
| M19 stale-sequence save allowed | killed | cache-service, qa-013a, saved-views |
| M20 request timeout 20 s | killed | api-client |
| M21 TL-1 `wasEnabled` reset removed | killed (QA) | QA reconnect-announcement probe. The implementer disclosed that its own test could not fail without the fix; QA's can (QA-F2) |
| M22 saved clock ignores foreground | killed | saved-expiry, QA probes |
| M23 `reloadByUser` skips `reevaluate` | killed | saved-expiry |
| M24 `rejected` also ends the session | killed | saved-failure-table, QA probes |
| M25 timeout classified as `unknown` instead of offline | killed | api-client |

## 4. Traceability matrix AC1 to AC28 (evidence type for every row: unit/component/configuration, NOT device evidence)

Test file names are under `apps/mobile/test/` unless stated. All PASS in the runs of section 1.

| AC | Evidence (tests) | Type | Result |
| --- | --- | --- | --- |
| AC1 | saved-views "AC1: offline with a live session..." (both rows); saved-failure-table "offline and timeout"; api-client "request deadline" | component, unit | PASS |
| AC2 | saved-launch "AC2" (4 tests, zero API calls, Suggestions No connection, no Account); saved-expiry "offline launch makes no API call even after 15 s"; QA probe "offline launch makes no API call under any interaction" | component | PASS |
| AC3 | saved-failure-table (one test per row incl. `SessionRejectedError`: hidden and purged, session and credentials kept, no machine event); QA: rejected on Shopping hides both views, session `ready`; 429 and malformed answer keep the snapshot; derive-view table; api-client mapping | component, unit | PASS |
| AC4 | saved-views banner/age tests; cache-policy "age wording"; derive-view; QA policy bucket table + forbidden words; QA screen age words (1 min, 3 h, 25 h, 7 d) | unit, component | PASS |
| AC5 | saved-views "AC5" (replace as a whole, unrenderable response not saved); QA positive-control save | component | PASS |
| AC6 | saved-views "AC6" (offline status line, error alert, loading during attempt, announcements); saved-launch "still offline" | component | PASS |
| AC7 | saved-views AC1 second test; saved-launch; QA corruption/cross-user rows show No connection with no saved wording | component | PASS |
| AC8 | saved-views "AC8"; saved-launch empty-pantry row | component | PASS |
| AC9 | saved-views "AC9"; saved-launch "while pending no saved banner"; QA reconnect-announcement probe (kills TL-1 mutant) | component | PASS |
| AC10 | saved-views "AC10" (identical rows live vs snapshot); cache-privacy "source boundaries" (no domain import in cache) | component, source inspection | PASS |
| AC11 | saved-views "AC11"; QA control inventory by accessible name over three tabs in both saved states; bootstrap never called | component | PASS |
| AC12 | saved-views "AC12" (stored data holds only the two view files, no Suggestions payload); SuggestionsScreen reads `useResource` only | component | PASS |
| AC13 | saved-launch "AC13" (success, still offline with hint, renewal refused, expiry while displayed); R-012-22 cooldown reproduction | component; cooldown **Not run** | PASS / Not run |
| AC14 | saved-expiry (7 d exact, +1 ms, no grace, foreground, backward clock, delayed timer); cache-policy and QA policy wake loop; QA foreground sweep; mutants M1, M2b, M3, M13b, M22, M23 killed | component, unit | PASS |
| AC15 | cache-lifecycle "controller purge paths, one row each"; session-machine; qa-013a controller paths; saved-launch renewal refused; saved-failure-table UNAUTHORIZED | unit, component | PASS |
| AC16 | cache-lifecycle `READ_DENIED`; saved-failure-table NO_HOUSEHOLD; QA cross-household and removal rows; qa-013a | unit, component | PASS |
| AC17 | cache-service "binding"; qa-013a separation; QA cross-user at screen (ready and offline launch) | unit, component | PASS |
| AC18 | cache-service; qa-013a; QA household H2 at the screen | unit, component | PASS |
| AC19 | saved-launch "AC19" (unreadable identity, locked keystore/absent binding: nothing shown, nothing purged; provable mismatch purges); cache-service "fail closed"; qa-013a | component, unit | PASS |
| AC20 | cache-codec, cache-store "corruption and tampering", qa-013a (random bytes, truncated, future version, other view, missing fields); QA four corruption kinds at the screen over a relaunch, cross-view copy | unit, component | PASS |
| AC21 | cache-store "size bounds", "age bounds"; qa-013a; QA policy exact 1 MiB, +1 byte, bytes not characters, non-finite times | unit | PASS |
| AC22 | cache-policy; saved-expiry backward clock; QA policy -5 min / -5 min - 1 ms and far-forward | unit, component | PASS |
| AC23 | native-configuration gate in `pnpm build` ("native config within allow-list"), `scripts/native-config-check.cjs` `allowBackup` assertion, cache-native-bindings storage-module test; **on-device backup exclusion Not run** | configuration, unit; device **Not run** | PASS (configuration) / Not run |
| AC24 | saved-views "AC24"; cache-service "save guards"; qa-013a race rows; QA in-flight-after-session-end and after-user-switch with a positive control; M15, M19 killed | component, unit | PASS |
| AC25 | cache-privacy capture and source tests; QA marker capture on a rendering, purging and corrupt-file path; secret scans clean (134 and 197 files) | unit, scan | PASS |
| AC26 | saved-accessibility (polite status, alert, labels, roles, 44 pt, order, no truncation/fixed height, contrast); QA no re-announce on tick; M16 killed. **Manual VoiceOver/TalkBack: R8, accepted, Not run** | component; manual **Not run** | PASS (automated) / Not run |
| AC27 | This matrix: every row is labelled, device rows are explicit Not run, no injector or bypass exists (grep of the diff: none) | inspection | PASS |
| AC28 | Section 1 (check, test, build with both gates, Playwright 23, config 11, Task 012 mobile suites unchanged: the only changed assertions are three `mapApiError` expectations that now read `rejected` (the intended Task 012 exception) and the additive harness `saved` field, all listed in the implementer record); no forbidden path touched | gates | PASS |

## 5. Findings log (no product-code change requested)

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| QA-F1 | Info | Mutant M2 (expiry wake one ms early) is equivalent: `max(1, ...)` self-corrects | Documented; no action |
| QA-F2 | Info | The implementer's TL-1 guard test cannot fail without the TL-1 fix (disclosed by them) | QA added a test that observes the same defect through the announcement and kills the mutant; no product change |
| QA-F3 | Info | ADR 0005 item 8 still says the slice builds the store only ("nothing saves a snapshot and no screen shows saved data"); true of 013a, stale once 013b merges | For the Closure docs pass (Delivery Lead / Technical Lead); not a defect |
| QA-F4 | Info | The implementer record says mobile 490 tests; the commit under test runs 491 (32 suites) | Count drift in the record only; correct at Closure |
| QA-F5 | Info | The `RootNavigator` foreground listener's expiry duty is redundant with the listener inside `useSavedClock` while any Pantry or Shopping screen is mounted (always, once ready); its unique duty is the stray-temp and orphan sweep | QA probe now pins the sweep; no action |
| QA-F6 | Info | Carried review items TL-3 to TL-6 (late `rejected` result ignored until the next load; `quiet` can judge before the first disk read, so a failure that lands first may announce the generic alert and then the saved line) | Accepted, unchanged; low impact |

## 6. Not run (unchanged; recorded, never a pass)

Real signed-in simulator/emulator/device offline run; VoiceOver and TalkBack (R8); backup exclusion confirmed on a device (R-013-14); native file and AES behavior under Hermes and the merged-APK provider/queries check; R-012-22 cooldown reproduction (AC13); US-2.5 stays open; Phase 2 journey step 9 stays unsatisfied. Hosted Verification is **N/A** under T013-D13: no database, API, server or web change (verified: no file under `packages/api`, `packages/domain`, `packages/database`, `apps/web`, or migrations changed), so `phase-gates.md` rule 6 does not forbid N/A.

## 7. Reviews and completeness check

- Test review by a separate fresh read-only subagent: section 2.
- Release Manager completeness check (separate fresh read-only subagent): made after the QA head was pushed; the exact commits it covered and its result are posted on the QA PR and are not claimed here for any other commit. No check is claimed at any commit it did not cover.

## 8. Next action

Gate 5 approver (fresh session) reviews this record against the task file; Portfolio PM audit; then 013b merge and Task 013 Closure. QA does not merge PR #37, does not touch PR #31, performs no release.

## Gate 5 approver review (authored by the Gate 5 approver, 2026-10-19; separate from sections 1 to 8, which are the Independent QA owner's text and are not edited)

- Approver: fresh session. It wrote neither the 013a or 013b code, nor the Specification or Design, nor the 013a or 013b QA evidence. Read-only on product code; no product file, QA-authored test or QA-authored section was changed.
- Reading note: the header line "Approver: not yet recorded" and the verdict paragraph near the top are the QA owner's text and predate this section. For approver status, this section supersedes them; the QA text is left as written.
- Commits read: PR #37 `4f0141c46a92db5086e34d06497927d64c5840a9` (base `main` `c48832678ffd9c8179c48c50072e94fcf4f805bf`, PR run 39240680655, re-checked: success on that head); QA PR #38 `1682b51fb31b7c252ab92d394d55440f328daf5f` (CI run 39359717740, re-checked: success on that head). The only differences between them are the two QA test files, this record and one `status.md` row (`git diff --name-only`). Evidence type for everything below is **unit/component/configuration evidence on fake storage, a fake clock and fake session/auth ports, NOT device evidence.**

### Verdict: **APPROVE**

No Critical, High, Medium or Low finding. Four Info findings (AP-F1 to AP-F4), all accepted with the stated disposition. No product-code change is requested, so no Client Engineer correction pass is needed. This approves Gate 5 for slice 013b at the commit under test on unit/component/configuration evidence only. It does not close Task 013: the Portfolio PM audit, the 013b merge and Closure remain, and every device item in "Not run" below stays Not run.

### A. Matrix read against the task file (AC1 to AC28)

I read section 4 against the numbered criteria in the task file, not against the QA summary. AC3 was compared row by row with the table (success, offline/timeout, 5xx/429/malformed, `SessionRejectedError`, `UNAUTHORIZED`/expired/signed-out, `NO_HOUSEHOLD`) against `deriveView`, `useSavedResource.onFailure` and `mapApiError`.

| Group | Approver reading |
| --- | --- |
| 013b-owned display clauses: AC1 to AC14, AC19 (screen side), AC24 (screen side), AC26 (automated), AC27 | Each row names a test that exists and passed in my runs; the evidence matches the clause, including the exact-millisecond and no-grace wording of AC14 and the "no API call at offline launch" wording of AC2. **Closed** on unit/component evidence |
| 013a-owned clauses: AC15 to AC18, AC20 to AC23 (store, binding, purge, bounds) | **Carried** from the merged 013a Gate 5 (`013a-independent-qa-record.md`); 013b adds only display clauses and the `SessionRejectedError` trigger. My mutants on the binding, purge, epoch and bound rules (section C) re-exercised them; none carried a new claim |
| AC25 | Capture and source tests plus scans; closed |
| AC28 | Closed: `pnpm check`, `pnpm test`, `pnpm build` with both mobile gates, config test, Playwright; no forbidden path touched |
| **Not run (never turned into a pass)** | AC13 cooldown reproduction (R-012-22); AC23 backup exclusion on a device; AC26 VoiceOver and TalkBack (R8); the real signed-in offline run (AC27); US-2.5 stays open; Phase 2 journey step 9 stays unsatisfied |

No row claims device evidence. The matrix labels every row.

### B. Approver's own fresh runs (cache bypassed)

Run in a separate worktree at PR #37 `4f0141c` (product code under test) unless marked QA head. Logs show "force executing" and `0 cached`.

| Check | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | pass |
| `pnpm lint`; `pnpm exec turbo run typecheck --force`; `pnpm format:check` (the parts of `pnpm check`; typecheck forced separately because `--force` is forwarded only to Prettier) | pass |
| `pnpm test --force` | pass: domain 427, database 159, api 508 (1 skipped), web 304, mobile 32 suites / 491, config; 6 tasks |
| `pnpm build --force` | pass: "mobile build gate passed: 2 source maps, no server-only modules, native config within allow-list"; 0 cached |
| `pnpm --filter @smartpantry/config test` | pass, 11 of 11 |
| `pnpm --filter @smartpantry/web e2e` (Playwright, local Chrome) | 23 passed |
| Mobile Jest `--randomize` at the QA head on seeds the QA did not use: 101, 8675309, 424242 | 34 suites / 544 tests pass on each seed |
| `node apps/mobile/scripts/secret-scan.mjs` | clean, 134 files |
| Secret scan roots `docs packages .github .env.example` | clean, 197 files |
| `git diff --check c488326 1682b51` | clean |
| Size (task file section 9 rule, base `c488326`) | 13 files, 461 additions (sum of the per-file numstat: 1+38+4+45+36+18+16+8+58+49+155+27+6); stop 500 / 13 files not exceeded |
| Paths | nothing under `packages/api`, `packages/domain`, `packages/database`, `apps/web` or migrations; docs touched by 013b: task file, `status.md`, `security-privacy.md` (plus the README outside the measure). The QA PR adds only the record, a `status.md` row and two QA test files |
| 013a + 013b union against PR #31 (`git diff pr31 pr37 -- . ':(exclude)docs'`, PR #31 fetched read-only) | six paths: `use-resource.ts` (+6, TL-1), `ResourceView.tsx` (1 line, TL-2), `saved-launch.test.tsx` (+17), `packages/config/eslint.mjs` and `mobile-lint.test.mjs` (merged 013a QA-F1), `qa-013a-probes.test.ts` (merged 013a QA suite). Exactly QA's six; nothing else differs |

### C. Spot reruns and approver mutations (QA's probes ran as part of the 544; the mutants are the approver's own, applied one at a time at the QA head, whole mobile suite run, then reverted)

31 mutants: **30 killed, 1 survived** (AP-F1). Tree clean after each run.

| Boundary / risk row | Mutant | Result (killers) |
| --- | --- | --- |
| Critical: offline launch fails closed without a positive match | identity unreadable fails open (B1) | killed (cache-service, qa-013a, saved-launch) |
| Critical: unreadable identity must hide, not purge | hide becomes purge (B3) | killed |
| Critical: provable mismatch must purge | mismatch no longer purges (B2) | killed (incl. QA probes) |
| Critical: `SessionRejectedError` hides and purges, credentials/session unchanged | `rejected` not purging (B8); `rejected` falling through to a saved or error-line display (B7); no `rejected` effect on session, M24 by QA | killed (saved-failure-table, QA probes, derive-view) |
| AC3 table rows | `denied` shows saved (B13); server error purges (B11); offline also purges (B10); server error with a snapshot shows the plain error (B22) | all killed |
| AC9 no stale-first | saved shown while loading (B6) | killed (derive-view, saved-launch, saved-views) |
| AC14/AC21 exact 7 d, +1 ms, no grace | age `>` to `>=` (B5); wake grace +1 ms (B20); expiry term and timer mutants by QA | killed (11 tests across policy, store, service, expiry, QA suites) |
| AC22 clock safety | backward tolerance off by one (B12) | killed |
| AC21 size bound | 1 MiB `>` to `>=` (B29) | killed |
| AC2 offline launch makes no API call | API enabled in saved-only mode (B9) | killed (saved-launch, saved-expiry, QA probes) |
| READ_DENIED snapshot files only (binding and key retained) | scope `all` (B4) | killed (cache-lifecycle, qa-013a, saved-failure-table) |
| Hide before delete (AC15 hidden regardless of purge success) | purge no longer clears memory first (B27) | killed (17 tests) |
| Epoch and race guards (AC24) | save ignores session epoch (B28), `isReady` (B30) and newest sequence (B31) | all killed |
| Replacement on success, retention on failure (AC5, AC6) | no save on success (B17); `userInitiated` line never shown (B21) | killed |
| Banner wording / forbidden words | "Changes need a connection" dropped (B14); old-warning threshold `>=` to `>` (B15) | killed |
| Accessibility semantics | banner announced assertively (B16); `quiet` removed so a saved view double-announces (B18) | killed |
| TL-1 reconnect announcement | `wasEnabled` reset removed (B19) | killed only by the QA probe, as QA-F2 says |
| Foreground sweep | removed (B24) | killed only by the QA probe, as QA-M12 says |
| Request deadline | 15 s to 20 s (B25); timeout surfaced as `unknown` (B26) | killed (api-client) |
| Saved tabs gated on state | saved tabs also offered while `signed-out` (B23) | **survived** (AP-F1) |

Read-only and Suggestions exclusion were verified by the QA control inventory (three tabs, both saved states, `bootstrap` never called) and the "no Suggestions payload stored" test, both green; `SuggestionsScreen` changes by 8 lines and uses `useResource` only. Privacy and log capture: `cache-privacy` and the QA marker probe passed and both secret scans are clean.

### D. Carried and QA-disposed items

- QA-F1 to QA-F6: all Info; dispositions read and accepted. QA-F2 (the implementer's TL-1 guard cannot fail alone) is real; B19 is killed only by the QA probe, which is therefore load-bearing and stays in the suite. QA-F3 (ADR 0005 item 8 stale) and QA-F4 (490 versus 491 tests, confirmed 491) are Closure docs items. QA-F5 and QA-F6 unchanged.
- TL-1 and TL-2 (the review corrections in the 013b diff) are present and exercised. Carried TL-3 to TL-6 (late `rejected` result ignored until the next load; `quiet` can judge before the first disk read) remain accepted Low-impact items; no defect found by my rows.

### E. Release Manager completeness result: what it covered

Read from the QA PR comment (author `StSaturn`, 2026-10-20T02:41:17Z, after the QA head commit at 2026-10-19T21:35:04-05:00): COMPLETE WITH GAPS, documentary only, covering **exactly `4f0141c..1682b51`** (the two commits `745568d` and `1682b51`, HEAD verified as `1682b51`, clean tree). It does not cover `4f0141c` itself as a QA-package commit, nor any commit after `1682b51`, and the QA record's wording is unchanged after it. The QA record (section 7) claims no coverage beyond what the comment states; I checked that no section asserts a check at any other commit. **This approver commit and anything later are not covered by that check, and no coverage is claimed for them.** A Closure-time Release Manager re-check of the final head is recommended if the PM requires coverage of the approver commit.

### F. Approver findings

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| AP-F1 | Info | Mutant B23 (the saved tabs also offered when the session is `signed-out`) survives. The display gate in `RootNavigator` is defense in depth: in `signed-out` the snapshots are already gone because every session-ending path purges in the same transition and a purge hides memory synchronously before deleting (B27 is killed). No reachable state shows data. | Accepted. Optional one-line component test at Closure or a later touch; not a defect |
| AP-F2 | Info | The Release Manager coverage range appears only in the PR comment, not in the QA record; the record correctly claims nothing. | Closed by section E above. The final approver head is explicitly outside the check |
| AP-F3 | Info | The first QA commit message says 51 QA tests; the record and final head have 53 (28 + 25; 544 total minus 491 confirms). | Count drift in a commit message only; no action |
| AP-F4 | Info | Closure docs items still open: QA-F3 (ADR 0005 item 8 present tense), QA-F4 (490 versus 491), and the Closure statement that Task 013 is not Done until 013b merges. | Carried to Closure (Delivery Lead / Technical Lead) |

No finding requires a product-code change.

### G. Not run and next action

Not run (unchanged, never a pass): real signed-in simulator/emulator/device offline run; VoiceOver and TalkBack (R8); backup exclusion on a device (R-013-14); native file and AES behavior on Hermes and the merged-APK provider/queries check; the R-012-22 cooldown reproduction (AC13). US-2.5 stays open; Phase 2 journey step 9 stays unsatisfied. Hosted verification is N/A under T013-D13 (no schema, API, server or web change; verified by the path check above) and there are no Gate 6 scripts for 013b. Playwright was rerun by the approver (23 passed).

Next: Portfolio PM audit of PR #37 `4f0141c` and PR #38. Neither PR is merged by this review; PR #31 is untouched; no release or hosted migration. Then the 013b merge and Task 013 Closure (QA-F3, QA-F4, AP-F4).
