# Task 013 slice 013b: Portfolio PM-seat audit

- Date: 2026-10-19 (audit session; UTC 2026-10-20).
- **Provenance:** Portfolio PM-seat audit performed by a fresh session under the standing delegation, for the Portfolio PM to confirm. The Portfolio PM seat is formally held by the Codex Portfolio PM thread; this record is not the PM's own act and does not itself grant merge authority.
- Auditor: fresh session. It implemented, reviewed, QA'd and approved none of 013a or 013b. Docs only; no product code, QA test or earlier record text was changed.
- Audited: PR #37 head `4f0141c46a92db5086e34d06497927d64c5840a9` (branch `task-013b-saved-views`, base `main` `c48832678ffd9c8179c48c50072e94fcf4f805bf`, PR run 39240680655 success) and QA PR #38 head `950cd2f1d5d6a69476592e994690293ebffc162d` (branch `task-013b-qa`, base `task-013b-saved-views`, draft, run 39361192002 success). Reference PR #31 (`0b1325d77156eed0df664e23ba8596b4b43a6f6d`) was fetched read-only and not touched. The exact IDs of this audit's own PR and run are in its PR comment (a record cannot contain its own commit id).
- Evidence type for everything here: **unit/component/configuration evidence on fake storage, a fake clock and fake session/auth ports, NOT device evidence.** Real signed-in device behavior, VoiceOver and TalkBack (R8), backup exclusion on a device (R-013-14), native file and AES behavior on Hermes, the merged-APK check and the R-012-22 cooldown reproduction stay **Not run**. US-2.5 and Phase 2 journey step 9 stay **open**. Nothing below turns a Not-run item into a pass.

## Verdict: **PASS WITH CHANGES**

Slice 013b is acceptable to merge on the recorded evidence once the conditions in section 5 are met. No Critical, High or product-code defect was found; no product-code change is requested. The "changes" are documentation and process only (PM-1, PM-2). Task 013 is **not Done** and this audit does not authorize a merge.

## 1. Independent verification (my own commands, not summaries)

| Check | Result |
| --- | --- |
| Heads (`git fetch origin pull/N/head`) | pr37 `4f0141c46a92…`, pr38 `950cd2f1d5d6…`, pr31 `0b1325d77156…`, `origin/main` `c48832678ffd…`: all as stated |
| `gh pr view` | #37 draft, base `main`, `verify` SUCCESS at `4f0141c`; #38 draft, base `task-013b-saved-views`, `verify` SUCCESS at `950cd2f` |
| `gh run view` | 39240680655 success on `4f0141c`; 39361192002 success on `950cd2f` (both `pull_request` events) |
| PR #37 commits over `main` | `92c977c`, `f4a15d3`, `41cc411`, `4f0141c` (4); PR #38 adds `745568d`, `1682b51`, `950cd2f` (3) |
| Production/tooling size, task-file section 9 rule (`git diff --numstat origin/main...HEAD -- . ':(exclude)docs' ':(exclude)apps/mobile/test' ':(exclude)packages/config/test' ':(exclude)apps/mobile/README.md' ':(exclude)pnpm-lock.yaml'`) | **13 files, 461 added lines** (stop 500). Deletions are 63 (524 added + deleted); the rule and the 013a measure count added lines only, so this is within the stop, but see PM-2 |
| The 13 paths | `App.tsx`, `api/client.ts`, `api/errors.ts`, `features/{ResourceView,SavedBanner,use-resource,use-saved-clock,use-saved-resource}`, the three screens (`PantryScreen`, `ShoppingScreen`, `SuggestionsScreen`), `navigation/{RootNavigator,session-context}`: exactly the planned list |
| 013a + 013b union against PR #31 | Production/tooling path lists from the original base `779838c` for PR #31 and PR #37 are identical (31 paths, `diff` empty). `git diff pr31 pr37` differs in 11 files: `use-resource.ts` (+6, TL-1), `ResourceView.tsx` (1 line, TL-2), `saved-launch.test.tsx` (+17), `packages/config/eslint.mjs` and `mobile-lint.test.mjs` (merged 013a QA-F1), `qa-013a-probes.test.ts` (merged 013a QA), and five docs. Matches QA's six non-doc paths exactly; nothing unexplained |
| Forbidden paths | `git diff --name-only origin/main pr38` has nothing under `packages/api`, `packages/domain`, `packages/database`, `apps/web` or any `migrations`. Migration 0011 stays free |
| Docs touched by PR #37 | `docs/tasks/013-mobile-offline-read-cache.md` (+56, additions only), `docs/delivery/status.md` (+2/−1), `docs/architecture/security-privacy.md` (1 line), `apps/mobile/README.md`. PR #38 adds `docs/tasks/013b-independent-qa-record.md` and 2 `status.md` rows. No bulk reformat (no deletions in the task file; small line counts) |
| `git diff --check origin/main pr38` | clean |

### Semantics read in the code against the task and ADR 0005

- **`SessionRejectedError` (T013-D9, AC3, ADR item 6).** `mapApiError` yields kind `rejected` (`api/errors.ts`). `useSavedResource.onFailure` calls `saved.purge("snapshots")` for `rejected`; `deriveView` returns `error` (never a saved view; Retry, not the offline line); `use-resource.ts` dispatches no session event for it, so credentials and session are unchanged, and no announcement of the saved line. The purge is "hide before delete" (memory cleared synchronously). Matches the task's "purged by the load handler, not by a session-machine transition". The binding/key are not touched by this path (scope `snapshots`).
- **`READ_DENIED` (ADR item 7, T013-D21).** `session-machine.ts`: `READ_DENIED` from `ready` goes to `needs-setup` with the single effect `purgeSnapshots` scope `snapshots`; no `purge` effect, so the secure-store binding and cache key are retained until a credential purge or the next `account.bootstrap` household comparison. Matches the Portfolio PM superseding clarification and its not-a-privacy-expansion ruling.
- **7-day bound.** `cache/policy.ts`: `MAX_AGE_MS = 604_800_000`; `classifyAge` is `expired` only when `age > MAX_AGE_MS` (7 d exactly eligible, +1 ms expired); `nextWakeMs` wakes at `savedAt + MAX_AGE_MS + 1` (never early, never late; capped at 5 min and floored at 1 ms); backwards beyond 5 minutes is `untrusted`; 1 MiB per snapshot. QA and the approver killed the age, wake, tolerance and size mutants (M1, M3, M18, B5, B12, B20, B29).
- **Secrets and personal data.** I re-ran the repeatable scan (below) and read the diff list: no fixtures with real data, no logging in `cache/` (the lint guard and the `cache-privacy` capture test remain). The persisted record is one-way tags plus the key (ADR items 2 and 3) as the Portfolio PM ruled.

## 2. Light fresh runs by this audit (at the QA head `950cd2f`, my branch has docs only on top)

| Run | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | pass |
| `pnpm check` (lint, typecheck, `prettier --check .`) | pass. **Typecheck and lint were Turborepo cache hits ("FULL TURBO")**; I did not force them. `prettier --check .` ran fresh: all files conform |
| `pnpm --filter @smartpantry/mobile test` (Jest, unseeded) | 34 suites / 544 tests pass |
| `pnpm --filter @smartpantry/config test` | 11 of 11 pass |
| `node apps/mobile/scripts/secret-scan.mjs` | clean, 136 files |
| `node apps/mobile/scripts/secret-scan.mjs docs packages .github .env.example` | clean, 198 files |

**Not rerun by this audit:** `pnpm test` across all workspaces (domain, database, api, web), `pnpm build` and its two mobile gates (bundle graph, native configuration), Playwright e2e, forced (cache-bypassed) typecheck, randomized or multi-seed Jest, any mutation experiment, any device, simulator or screen-reader run. For those I rely on the QA and approver records (cache-bypassed runs at `4f0141c`, seeds 11, 4242, 987654, 5, 31337, 777777, 20261019, 101, 8675309, 424242; Playwright 23; 57 mutants across QA and approver) and on the green PR CI runs, which I confirmed from GitHub. Those are their evidence, not mine.

## 3. AC1 to AC28 ownership and evidence

I checked that every test file named in the QA matrix exists (19 of 19 under `apps/mobile/test/`) and that the AC-named `describe` blocks (AC2, AC8, AC12, AC13, AC19, AC24 and others) are present; I read ownership against the split record. I did not re-derive each assertion.

| Group | Closure owner | Evidence | Device/manual part |
| --- | --- | --- | --- |
| AC1 to AC14, AC19, AC24, AC26 (display, offline launch, expiry, identity at the screen, a11y automated) | 013b | `saved-views`, `saved-launch`, `saved-expiry`, `saved-failure-table`, `saved-accessibility`, `derive-view`, `api-client`, QA probes | AC13 R-012-22 cooldown **Not run**; AC26 VoiceOver/TalkBack **Not run** (R8) |
| AC15 to AC18, AC20 to AC23 (store, binding, purge, bounds, config) | 013a (carried, re-exercised by 013b QA and approver) | `cache-*`, `session-machine`, `qa-013a-probes`, native-config gate | AC23 backup exclusion on a device **Not run** |
| AC25, AC27, AC28 (privacy, honesty of evidence, no regression) | both slices on their own paths; closed at 013b | `cache-privacy`, scans, the matrix labels, `pnpm check/test/build` | AC27 real signed-in run **Not run** |

All 28 have an owner and at least one named automated artifact; the Not-run parts are labelled in the QA matrix and in the approver section and none is claimed as passing.

## 4. Release Manager coverage claim

The comment on PR #38 (2026-10-20T02:41:17Z) says the check covered exactly `4f0141c..1682b51` (`745568d`, `1682b51`; HEAD `1682b51`, clean tree), result COMPLETE WITH GAPS, documentary only. That matches what it covered. It **does not cover** `4f0141c` as a QA-package commit, the approver commit `950cd2f` (which is the commit that records the approver, a Gate 5 completeness item), or anything after (including this audit). The approver's section and the QA record claim no coverage beyond that range; I found no section asserting otherwise.

**Decision:** a Closure-time Release Manager re-check of the **final head to be merged** is required (PM-1 below). It is documentary and cheap, and Gate 5's completeness check needs the approver and commit SHA recorded, which only exist after the checked range.

## 5. Findings

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| PM-1 | Medium (process) | The Release Manager completeness check predates the approver commit `950cd2f` (and this audit), so the package as it will be merged has no completeness check | **Change required before the QA PR merges:** Release Manager re-check (fresh, read-only) of the final QA PR head, recorded in `status.md` and the PR comment. Not a code re-check |
| PM-2 | Low (docs) | `status.md` dashboard row for 013b still reads "Implementation package built…, code review, QA, approver and PM audit pending"; the QA record header still says "Approver: not yet recorded" (the approver section already supersedes it and says so) | This audit updates the dashboard row and adds a gate-log row. The QA owner's text is left as written. The size line should say "461 added lines (524 added plus deleted; the rule counts added)" at Closure |
| PM-3 | Info | QA-F3: ADR 0005 item 8 is stale after 013b (it says nothing saves a snapshot and no screen shows saved data) | Closure disposition below (C2) |
| PM-4 | Info | QA-F4: record says mobile 490 tests; actual 491 at `4f0141c` (544 at the QA head, with 53 QA tests); AP-F3 commit-message drift (51 vs 53) | Closure (C3); commit message not rewritten |
| PM-5 | Info | AP-F1: saved tabs while `signed-out` survive one mutant (defense in depth; the snapshots are already purged) | Accepted. Optional one-line test at Closure or later; not required |
| PM-6 | Info | QA-F1, QA-F2, QA-F5, QA-F6 and carried TL-3 to TL-6 (late `rejected` result ignored until next load; `quiet` can judge before the first disk read) | Accepted, unchanged, low impact; retained as residual items |
| PM-7 | Info | The QA/approver packages used a smaller seed set for the full-workspace tests than this audit could afford; this audit did not rerun the full workspace | Not a finding against the code; recorded so the gap is not mistaken for coverage |

No finding requires a product-code change. The exact reproduction step for a code defect is therefore not applicable.

## 6. Closure dispositions

- QA-F3, AP-F4: C2 below. QA-F4: C3. AP-F2: closed by section 4. AP-F1, QA-F1, QA-F2, QA-F5, QA-F6, TL-3 to TL-6: accepted, carried as residual items, no action.
- IR-1 (Intake re-entry exception) was already confirmed by the PR #32 audit; not reopened here.

## 7. Proposed Task 013 Closure-docs checklist (for the Delivery Lead / Technical Lead; Done only after all of it)

1. **C1.** PR #37 merged to `main`; QA PR #38 retargeted to `main` and merged; `main` CI green on **each** merge commit (record the commit and run IDs).
2. **C2.** ADR 0005 item 8 reworded to past tense: 013a built the store, binding and lifecycle; 013b (merged as `<sha>`) saves a snapshot after each displayable success and shows saved views read-only. Keep Status Accepted, no semantic change.
3. **C3.** Correct counts: mobile 491 tests / 32 suites at `4f0141c` (544 / 34 with the QA files); QA files 53 (28 + 25); 13 files / 461 added lines (524 added plus deleted).
4. **C4.** Task 013 file: status Done only after C1 to C9, final implementation status, the 013a+013b union result, follow-ups, residual risks; `status.md`: dashboard rows for 013 and 013b, locks released (the non-schema slot freed), next task named but not started.
5. **C5.** Retain, never close, these residual risks: R-012-22 (cooldown), R8 (VoiceOver/TalkBack), R-013-14 (backup exclusion on a device), R-013-16 (no binding until next sign-in after upgrade), R-013-17 (rooted/jailbroken or unlocked app), native file/AES on Hermes, merged-APK provider/queries check, transaction-mode pooling, the Deferred items.
6. **C6.** US-2.5 and Phase 2 journey step 9 stay **open / Not run** unless genuine device evidence exists. Real provider sign-in is deferred. Do not mark them closed from component evidence.
7. **C7.** Consolidated report in the `phase-gates.md` format, human release gates shown open, Hosted Verification N/A under T013-D13 (no schema/API/server/web change), Portfolio PM audit recorded (this record, as confirmed by the PM seat).
8. **C8.** Release Manager completeness re-check of the final head (PM-1) recorded; Closure approver is the Release Manager, the Portfolio PM audits readiness (Gate 7).
9. **C9.** `PROJECT_PM.md` checkpoint updated by the PM seat (block proposed in the audit report; the file lives outside the repo).
10. **C10.** PR #31 stays untouched; at Closure the PM decides whether to close it unmerged (not done here). No release; migration 0011 stays free.

## 8. Merge order and authority needed

1. **Order (as for 013a):** (a) PR #37 (`task-013b-saved-views` to `main`) merges first; confirm `main` CI. (b) QA PR #38 is retargeted to `main` (its diff is then only the QA record, two QA tests and `status.md` rows), PR CI re-run green on the `main` base, then merged; confirm `main` CI. (c) Then the Closure docs PR (section 7).
2. **Authority:** merging a delivery PR requires the Portfolio PM's **recorded merge authority** (PROJECT_INSTRUCTIONS: do not merge a delivery PR unless the required authority and green gates are recorded). This audit is a fresh-session audit under the standing delegation for the PM to confirm; it does not itself authorize any merge, release, hosted migration, provider/account work or new task. Both PRs are drafts and must be marked ready by whoever holds that authority.
3. Conditions before the merge of PR #38: PM-1 re-check recorded; the PM seat confirms this audit.
4. Changes after `4f0141c` to PR #37 invalidate this audit for the changed paths; none are expected.

## 9. Not run (unchanged)

Real signed-in simulator/emulator/device offline run; VoiceOver and TalkBack (R8); backup exclusion on a device (R-013-14); native file and AES behavior on Hermes and the merged-APK check; the R-012-22 cooldown reproduction (AC13). US-2.5 and journey step 9 stay open.
