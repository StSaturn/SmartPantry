# Task 013 slice 013a: Independent QA record (Gate 5, scoped)

> **Reading note (added by the Gate 5 approver, 2026-10-19).** Sections 1 to 8 are the Independent QA owner's record, written as the work progressed, and are kept as history; only the "pending" and "no product-code change" lines are marked superseded, by the approver, without altering their substance. Wherever they say "pending approver", "approver pending", "No product-code change is needed" or give an earlier verdict or commit, that wording is **historical and superseded by section 9 (Gate 5 approver review)**, which is authored by the approver, not by QA, and holds the final verdict and the final commit under test.

- Date: 2026-10-19
- Owner: Independent QA Engineer (fresh session; did not write or review the 013a code, Design or Specification).
- Approver: *(historical; superseded by section 9)* originally "not yet recorded". The approver is a separate fresh session that implemented nothing and authored none of this evidence; its review and verdict are in section 9. The owner never approves its own gate.
- **Commit under test (final): `5718df172abc9e11462f014292018397d605b444`** (PR #34, branch `task-013a-foundation`, base `main` `d6571d063ac827eac9ef442a67d77da9ec948f6f`): `fb5dede35e0eaa9cd7ffb3be2c03cde2941c136c` (PR run 39222603708: success) plus one docs-only change to the task file (the QA-F9 line break); product code, `eslint.mjs` and tests are byte-identical to `fb5dede` (section 8). Sections 1 to 6 were produced at the first commit under test `6140ea9fc3fcba35901e582c2e3fa716cc3c50f7` (PR run 39218315149: success); section 7 is the rerun after the QA-F1 correction (`fb5dede` differs from `6140ea9` only in `packages/config/eslint.mjs`, `packages/config/test/mobile-lint.test.mjs` and one task-file line).
- QA branch `task-013a-qa` (cut from the commit under test), draft PR with base `task-013a-foundation`. It adds this record, the `status.md` gate-log row and one QA-authored test file. **No product code was modified.**
- Evidence type for every row below: **unit/component/configuration evidence on fake ports and a fake clock, NOT device evidence.** A real signed-in offline run, backup exclusion on a device, native file and AES behavior (Hermes) and the merged-APK provider/queries check are **Not run**. No session injector or auth bypass was added. US-2.5 and Phase 2 journey step 9 stay open.

## Verdict (Independent QA owner's verdict; the approver's verdict is section 9)

**PASS** for slice 013a at `5718df172abc9e11462f014292018397d605b444` (code evidence carried from `fb5dede`, and earlier `6140ea9`): no Critical, High or Medium finding; the one Low (QA-F1) is closed (section 7); Info findings logged; no further product-code change required. Gate 5 was complete only with the approver's recorded review, which was pending when this paragraph was written (*historical; see section 9 for the approver's verdict*). 013a closes AC15 to AC18 and AC20 to AC23 on unit/configuration evidence; every display clause is 013b's.

## 1. Fresh run at the commit under test (cache bypassed)

All run from a clean worktree at `6140ea9`, `TURBO_FORCE=true` (logs show "cache bypass, force executing"; `0 cached`).

| Check | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | pass |
| `pnpm check` (lint, typecheck of 5 packages, format) | pass |
| `pnpm test` | pass: domain 427, database 159, api 508 (1 skipped), web 304, mobile 358; 6 tasks, 0 cached |
| `pnpm build` (web, mobile export, bundle-graph and native-configuration gates) | pass: "2 source maps, no server-only modules, native config within allow-list" |
| Mobile Jest `--randomize`, seeds 1, 7, 42, 1234, 99999 | 25 suites / 358 tests pass on each seed |
| `pnpm --filter @smartpantry/config test` | pass |
| `pnpm --filter @smartpantry/web e2e` (Playwright) | 23 passed |
| `node apps/mobile/scripts/secret-scan.mjs` | clean (123 files) |
| Secret scan, roots `docs packages .github .env.example` | clean (196 files; the implementer's 195 predates the ADR file added in the docs commit) |
| Secret scan negative control (planted JWT-shaped token and e-mail in a tracked scratch file) | exit 1, both reported (file removed) |
| Size (task file section 9 command, base `d6571d0`) | **18 files, 1,068 lines** (stop 1,175): matches |
| `git diff --check` | clean |
| Forbidden paths (`packages/api`, `packages/domain`, `packages/database`, `apps/web`, migrations) | none touched; 0011 free |
| Docs touched | only the task file, `status.md`, `security-privacy.md`, ADR 0005 (`apps/mobile/README.md` and `pnpm-lock.yaml` are the other non-code paths); no bulk reformat |
| Screens | no file under `src/features`, `src/navigation`, `src/screens` or `App.tsx` changed; no consumer of `SavedDataService` outside `src/cache`, `app-wiring.ts` and the auth controller; `saveIfCurrent` has no caller outside `src/cache`. 013a shows nothing and saves nothing |
| Task 012 mobile suites | unchanged: the only deleted test lines are two fixture lines in `guards.test.ts` (`goodConfig` gains the secure-store plugin); no assertion removed |

At the QA head (`task-013a-qa`): `pnpm check` pass; mobile Jest 26 suites / 423 tests pass on seeds 3, 2024 and unseeded.

## 2. QA-authored probes (`apps/mobile/test/qa-013a-probes.test.ts`, 66 tests)

Boundary: 7 d exactly eligible and +1 ms expired on the disk-read and peek paths with file deletion; 5 min backward eligible and "just now", +1 ms untrusted and purged with no resurrection when the clock returns; far-forward fails closed; age-label bucket edges (59,999 ms, 60,000 ms, 3,599,999 ms, 1 day); banner never uses "current/latest/up to date/live/synced"; the "more than a day old" line starts at exactly 24 h; a scheduler driven only by `nextWakeMs` first observes expiry at exactly +1 ms.
Size: an envelope of exactly 1 MiB saves, +1 byte is not saved and removes the older copy; multi-byte text is counted in UTF-8 bytes; an oversize file is discarded without being read; one file per view, no temp survivors.
Corruption: random bytes, empty, tampered, cross-view file, truncated; and 13 correctly sealed but invalid envelopes (future, older and string versions, wrong and unknown view, missing tags, foreign user and household tags, bad `savedAt`, bad payloads) with a positive control; `decodeEnvelope` never throws.
Separation: user B never reads user A (also when the purge fails); household H2 rotates the key and H1 does not come back; same user and household keeps data; tag-rewritten binding rejected; no identifier, e-mail, item name in clear in files or the binding record.
Fail closed: unreadable or throwing identity hides without purging and recovers; locked keystore hides and does not sweep; absent binding sweeps orphans; sweep keeps eligible and removes expired and temp files; bind refuses when not current or identity unreadable; a sign-out landing during bind removes the new binding.
Race and purge failure: purge during an in-flight save leaves nothing; epoch change, not-ready, older sequence and a token from a previous user write nothing; another view's load does not invalidate a token; purge failure is reported false, hidden at once and retried at the next bind; a failed write leaves no temp or snapshot.
Controller: `READ_DENIED` keeps the binding byte-identical (key and tags), does not call the credential purge, a same-household retry keeps it, a different household rotates the key, then `SESSION_ENDED` removes it; sign-out with a rejecting or failing network and with a failing cache purge or binding delete is `signed-out-incomplete` or `signed-out-offline` as applicable and the data is gone; `RESTORED` expired purges files and binding; a rejecting cache purge does not block signed-out; leftover data of a previous user is purged at the next user's bind; expired and failed bootstraps do not bind.

### Review of the QA-authored tests (separate fresh read-only subagent; recorded before the tests count)

First review: ACCEPT WITH CHANGES (one High: a test named as a purge assertion stubbed the purge to throw; Medium: a near-vacuous plaintext check, an unproven in-flight write, a misleading name, a bootstrap test that could not fail; Low: weak `not.toBe`, missing literal and positive controls). All nine were fixed in commit `4d8e9c3`; re-review result is recorded in section 6.

### Mutation experiments (each applied to product code, whole mobile suite run, then reverted; the tree was clean afterwards)

28 mutants. 27 killed, 1 equivalent (M3).

| Mutant | Killed by |
| --- | --- |
| M1 7 d exactly treated expired | cache-policy, cache-service, cache-store, QA |
| M2 backward tolerance made strict | cache-policy, cache-service, cache-store, QA |
| M3 `nextWakeMs` without the `+1` | **survived: equivalent mutant** (`Math.max(1, ...)` yields 1 ms either way; a scheduler test now pins the observable behavior) |
| M4 unreadable identity purges | cache-service, QA |
| M5 `READ_DENIED` purges scope `all` | cache-lifecycle, QA |
| M6 `RESTORED` expired no purge | cache-lifecycle, QA |
| M7 / M7b size bound off by one / older copy kept on too-large | cache-store, cache-service, QA |
| M8, M8b, M8c household in AAD and tag check / household tag check / user tag check removed | QA only |
| M9 sign-out ignores cache purge result | cache-lifecycle, QA |
| M10 purge does not bump generation | cache-service, QA |
| M11 bind ignores unfinished purge | cache-service, QA |
| M12, M12b, M12c save ignores epoch / sequence / ready | cache-service, QA |
| M13 binding not in credential purge | chunk-store |
| M14 provable user mismatch does not purge | cache-service, QA |
| M15 bind keeps files on a new household | cache-service, QA |
| M16 oversize file read | cache-store, QA |
| M17 corrupt file not deleted | cache-service, cache-store, QA |
| M18 no post-write currency check in bind | cache-service, QA |
| M19 sweep with absent binding keeps files | cache-service, cache-store, QA |
| M20 unbounded local user id | supabase-adapter |
| M21 `purge(snapshots)` drops the bound user | QA only (survived the implementer suite; killed by a QA test added in response) |
| M22 reevaluate does not delete the file | cache-service, QA |
| M23 purge retry dropped | cache-lifecycle, cache-service, cache-store, QA |

Configuration-gate mutations (real `expo config --type introspect` output through `checkNativeConfig`, as `scripts/build.mjs` does): adding the `expo-file-system` plugin, `configureAndroidBackup: false`, and `android.allowBackup: true` each produce the expected problem line; baseline clean. (`guards.test.ts` runs the checker on a fixture, so it does not by itself detect a change to `app.config.ts`; the build gate does.)

ESLint guard probes (temporary files in `src/cache`, removed): caught: `Paths.document`, `Paths.bundle` member access, `console`/`globalThis.console`, `Date.now()`, `new Date`, `@smartpantry/domain`, `expo-file-system` outside `native-bindings.ts`, `node:` and `require`. **Not caught** (QA-F1): `Paths["document"]`, `const { document } = Paths`, aliasing `const P = Paths`, `Date["now"]()`, `globalThis.Date.now()`, `performance.now()`.

## 3. Traceability matrix (013a-owned ACs)

All rows: unit/component/configuration evidence, not device evidence. "QA" = `qa-013a-probes.test.ts`.

| AC | Evidence (test file, group) | Result | Notes |
| --- | --- | --- | --- |
| AC15 sign-out and session end | `cache-lifecycle` "reducer effects", "controller purge paths, one row each" (SESSION_ENDED, sign-out reachable and not, `purged:false`, cache purge failure with one retry, expired bootstrap, `RESTORED` expired and none); QA controller group (rejecting network, failing binding delete, rejecting cache purge); mutants M5, M6, M9, M23 | pass | "Reported as incomplete" applies to sign-out only; other paths hide and retry (QA-F3) |
| AC16 denied, household change, deletion | `cache-lifecycle` ("READ_DENIED purges snapshots, keeps the session and the binding", other household at bootstrap), `cache-service` "binding"; QA READ_DENIED retention (byte-identical binding, no credential purge, key rotates only on a different household, `SESSION_ENDED` then removes it); M5 | pass | Matches ADR 0005 item 7, `security-privacy.md` and the Portfolio PM clarification; display "nothing shown" is 013b's |
| AC17 user separation | `cache-service` "binding (AC17, AC18, T013-D15)", `cache-store`; QA separation and fail-closed groups; M8c, M14 | pass | Reads return nothing for B even when the purge fails |
| AC18 household separation | same; QA household H2 and tag-rewrite tests; no identifier in files or record; M8, M8b | pass | Household is compared only at bootstrap (accepted R-013-9) |
| AC20 corruption and version | `cache-codec` "envelope", `cache-store` "corruption and tampering"; QA 5 byte-level cases and 13 sealed-but-invalid cases; M17 | pass | Never throws, deleted on discovery |
| AC21 age and size bounds | `cache-policy`, `cache-store` "age bounds", "size bounds", `cache-service` "eligibility"; QA boundary and size groups; M1, M7, M7b, M16 | pass | "Live data still shown" on oversize is 013b's |
| AC22 clock safety | `cache-policy`, `cache-store`; QA 5-minute and +1 ms probes, far-forward; M2 | pass | "just now" wording is 013b's; label function verified at 59,999 ms |
| AC23 backup exclusion, app-private | `cache-native-bindings` (cache directory only, `sp-cache-v1`, adapter shapes), `guards` native-configuration assertions, `packages/config` lint test; QA gate mutations and lint probes | pass (configuration) | Asserts: no `expo-file-system` plugin, secure-store backup flag, `allowBackup` not true, `Paths.document`/`bundle` banned. Cannot assert: runtime directory and backup attribute on a device, iOS backup class, merged-APK providers. **Device inspection Not run** |
| AC19, AC24, AC25, AC27, AC28 | Decision and guard only (`localIdentity`, tags, tri-state read, epoch/sequence guard, `cache-privacy`); QA fail-closed and race groups; secret scans; boundary checks | contribution verified, claim deferred | Not claimed by 013a. AC25/AC28 per-slice prerequisites met: secret scan and capture/source tests pass, gates green, no forbidden path |

Display clauses (AC1 to AC14, AC19, AC24, AC26, and the display halves of AC15, AC16, AC18, AC21, AC22) are explicitly deferred to 013b in the task file section 6, the 013a Implementation record, ADR 0005 item 8, `security-privacy.md` and the README; none is claimed by 013a, and there is no saved-view UI, banner, offline-launch rendering or behavior change to Task 012 screens.

Hosted verification: **N/A** (T013-D13): no schema, API, server or web change, nothing hosted is read or written.

## 4. Findings log

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| QA-F1 | Low | The `src/cache` ESLint guards in `packages/config/eslint.mjs` (`cacheSyntax.directories` matches only `MemberExpression[object.name='Paths'][property.name=/^(document\|bundle)$/]`; `cacheSyntax.clock` matches only `Date.now()` and `new Date`) are bypassable. Reproduction: save each line as a temporary `apps/mobile/src/cache/zz.ts` and run `pnpm exec eslint` on it; each reports no `no-restricted-syntax` error. Bypass forms: `Paths["document"]`; `const { document } = Paths;`; `const P = Paths; P.bundle`; `Date["now"]()`; `globalThis.Date.now()`; `performance.now()`. Caught (positive controls): `Paths.document`, `Paths.bundle`, `Date.now()`, `new Date(0)`, `console`, `globalThis.console`. Missing negative controls in `packages/config/test/mobile-lint.test.mjs`: none of the six bypass forms is asserted to fail. Not a behavior defect: the adapter test pins the cache directory and clock reads go through the injected `Clock`. A robust fix (selectors for computed `Paths` access, `Paths` aliasing and destructuring, `Date` computed or `globalThis` access, `performance.now`, plus the six negative controls) is roughly 20 to 30 lines in `eslint.mjs` and 20 test lines: it fits the 18-path list and the 1,175-line stop (1,068 now, about 107 lines of headroom) with no new file. | **Closed at `fb5dede`** (verified by QA, section 7). Portfolio PM direction (2026-10-19): the Client Engineer closes it before merge in one focused correction; QA reruns the affected probes, the config gate and the final-head CI afterwards. QA does not fix product code |
| QA-F2 | Info | Mutant M3 is equivalent (`Math.max(1, ...)`); the `+1` in `nextWakeMs` is redundant but harmless. | No action |
| QA-F3 | Info | Only sign-out reports a failed snapshot purge as `signed-out-incomplete`; `SESSION_ENDED`, expired bootstrap and `RESTORED` expired hide, retry once and stay silent, as the Task 012 credential purge does. A leftover is removed by the next launch's sweep (binding absent) or the next bind (dirty flag). | Accepted, consistent with AC15 as built and covered by tests |
| QA-F4 | Info | `RESTORED` `none`, `session`, `offline` purge nothing by design; a previous user's leftover data is purged at the next user's bind. | Accepted, tested |
| QA-F5 | Info | `guards.test.ts` changes two Task 012 fixture lines (`goodConfig` plugin list); no assertion removed. `guards.test.ts` does not detect an `app.config.ts` regression by itself; the build gate does (verified by mutation). | Accepted |
| QA-F6 | Info | ADR 0005 is Proposed; its acceptance is the founder's or Portfolio PM's act. | Not a QA gate item |
| QA-F7 | Info | The real sealed size at 1 MiB plus AES overhead (`MAX_FILE_BYTES`) is checked with a Node cipher, not the native one. | Native AES Not run |

No Critical, High or Medium finding. *(Historical, QA's position when this log was written: no product-code change is needed from QA. Superseded by sections 7 to 9: QA-F1 did need a product-tooling correction, which was made at `fb5dede`; section 9 holds the final position.)*

## 5. Not run (unchanged by 013a)

Real signed-in offline run; backup exclusion and app-private location on a device; native file system and AES (Hermes); merged-APK provider/queries check on a built APK; VoiceOver and TalkBack (013b); R-012-22 cooldown (013b). US-2.5 and journey step 9 stay open.

## 6. Reviews and completeness check

- **QA-test re-review (same fresh read-only reviewer, at `4d8e9c3`):** ACCEPT. All nine findings fixed; one new Low (a test title said "credentials" without asserting a credential purge; `RESTORED` expired leaves credentials to the auth library, so the title was corrected to "snapshot files and the binding" in the next commit). The tests count as evidence from here.
- **Release Manager completeness check (separate fresh read-only subagent, at `c0ee198`):** COMPLETE WITH GAPS. Gaps raised: (a) the re-review was not recorded (now recorded above); (b) the QA PR number, its CI run ID and the approver were pending when written (the approver is now section 9) (recorded in the QA PR comment and by the approver); (c) minor: AC27 and AC28 sit inside the "contribution" row (AC27 is labelled in the header and every row; AC28 is evidenced in section 1) and the cleanup plan is N/A with hosted verification (nothing hosted is created, so there is nothing to clean up).
- Approver (Technical Lead or second QA session): *historical, pending when written; the approver's review is section 9.*
- After the QA-F1 correction changes the commit under test, QA reruns the affected probes, the config gate, final-head CI and a **new** Release Manager completeness check; the check above was made at `c0ee198` against `6140ea9` and does not carry over.

## 7. Rerun after the QA-F1 correction (commit under test `fb5dede`)

QA branch merged with `fb5dede` (merge commit `0e10335`); the diff `6140ea9..fb5dede` is exactly `packages/config/eslint.mjs`, `packages/config/test/mobile-lint.test.mjs` and one line of the task file. Nothing under `packages/api`, `packages/domain`, `packages/database`, `apps/web` or migrations; `git diff --check` clean. Size (section 9 command, base `d6571d0`): **18 files, 1,073 lines** (stop 1,175).

**QA-F1 re-verification (own temporary files in `apps/mobile/src/cache`, removed afterwards).** Now caught (each reports `no-restricted-syntax`): `Paths["document"]`, `const { document } = Paths`, `const P = Paths; P.bundle`, `Date["now"]()`, `globalThis.Date.now()`, `performance.now()`, plus `globalThis["Date"].now()`, `globalThis["performance"].now()` and `Paths[k]`. Positive controls still caught: `Paths.document`, `Paths.bundle`, `Date.now()`, `new Date(0)`, `console`, `globalThis.console`. Allowed: `Paths.cache` (a clean import of `Paths` used as `Paths.cache` is not flagged; `native-bindings.ts`, which uses `Paths.cache` and `Date.now()`, lints clean). No false positives: `pnpm exec eslint apps/mobile` clean, `pnpm check` clean, and identifiers merely containing the words (`performanceMode`, `dated`) are not flagged.

**Mutation experiments on the new selectors** (config test run, then reverted): weakening the `Paths` member rule back to `document|bundle` killed; changing the alias selector's exclusions killed; removing the alias selector killed; dropping `performance` killed; dropping the string-key `Literal` branch **survived** (QA-F8).

**Fresh run, cache bypassed, at the QA head (product code identical to `fb5dede`):** `pnpm check` pass; `pnpm test` pass (6 tasks, 0 cached); `pnpm build` pass with both mobile gates ("2 source maps, no server-only modules, native config within allow-list"); config test 11 of 11 pass; Playwright 23 passed; mobile Jest `--randomize` seeds 1, 7, 42, 1234, 99999: 26 suites / 424 tests (358 implementer + 66 QA) pass each; secret scan clean (124 files) and widened roots clean (197 files).

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| QA-F8 | Info | The string-key branch of the new clock selector (`Literal[value=/^(Date\|performance)$/]`, which catches `globalThis["Date"].now()`) has no negative control; removing it passes the config test. The form is caught today (verified). | Accepted; optional one-line test in a later config touch |
| QA-F9 | Info | The implementer's task-file line added in the correction contains a literal backslash-n sequence (`\n- Observable ...`) instead of a line break (docs cosmetic, task file ~line 916). | **Closed at `5718df1`** (docs-only fix by the Portfolio PM; section 8) |

Hosted verification remains N/A (T013-D13). Device evidence remains Not run. The QA tests were reviewed and accepted (section 6); the eslint-only correction does not touch them and they pass unchanged.

### Approver and completeness check at `fb5dede`

- Approver's recorded review of the QA tests and the correction: *historical, pending when written; recorded in section 9.*
- Release Manager completeness check at `fb5dede` (new, separate fresh read-only subagent, QA head `0697e40`): **COMPLETE**. All ten items passed; only the allowed pending items remain (QA PR final CI run ID in the PR comment, approver). Minor notes: QA-F9 (literal `\\n`), and section 6 keeps the earlier check's result as history.

## 8. Final commit under test `5718df1` (docs-only on top of `fb5dede`)

`git diff fb5dede..5718df1 --stat`: one file, `docs/tasks/013-mobile-offline-read-cache.md`, 2 insertions and 1 deletion (the QA-F1 paragraph's literal `\n` replaced by a real line break; QA-F9 closed; `grep` finds no remaining `\n- Observable`). The QA branch merges `5718df1`.

**Carried over, because the paths are byte-identical to `fb5dede`:** all code, tooling, config and test results of section 7 (fresh cache-bypassed `pnpm check`, `pnpm test`, `pnpm build` with both mobile gates, config test, Playwright, mobile Jest on five seeds, mutation experiments, lint probes). **Rerun at the final QA head:** `pnpm check`, mobile Jest, both secret scans, size, forbidden-path and `git diff --check`, and `prettier --check` on the changed docs (results in the PR comment). The 013a-ownership matrix and findings are unchanged.

## 9. Gate 5 approver review (authored by the approver, 2026-10-19)

- **Author:** Gate 5 approver, a fresh session that did not write the 013a code, the Specification or Design, or the QA evidence above. The QA owner did not write this section; the approver wrote no product code and no test, and changed only this record and the `status.md` gate-log row.
- **Reviewed:** PR #34 final head `5718df172abc9e11462f014292018397d605b444` (base `main` `d6571d063ac827eac9ef442a67d77da9ec948f6f`; PR run 39223431060 success; `fb5dede` run 39222603708 success) and QA PR #35 head `b80a1be646c8dde5be5224caf49418d49f59efdb` (CI run 39224997292 success, draft). **The final commit under test is `5718df1`**; it supersedes `6140ea9` and `fb5dede` named in sections 1 to 7. The approver's own commit on this record is identified in the PR #35 comment.
- **Evidence type:** unit/component/configuration evidence on fake ports and a fake clock, **NOT device evidence**. A real signed-in offline run, backup exclusion and app-private location on a device, native file and AES behavior (Hermes) and the merged-APK provider/queries check are **Not run** and stay Not run. US-2.5 and Phase 2 journey step 9 stay open.

### Verdict: APPROVE

No Critical, High or Medium finding; no open Low. QA-F1 (Low) is closed at `fb5dede` and QA-F9 (Info) at `5718df1`, both re-verified by the approver. Three Info items are logged below. No product-code change is required. Gate 5 for slice 013a is signed off on the evidence above; it does not authorize merging, a release, or starting 013b (those are the Portfolio PM audit and later gates).

### 9.1 Matrix read against the task file

Read against `docs/tasks/013-mobile-offline-read-cache.md` section 6 ("one owner each") and the numbered criteria. 013a closes exactly AC15, AC16, AC17, AC18, AC20, AC21, AC22 and AC23, and the QA matrix (section 3) lists those eight with test names and results; each row maps to a test group the approver located in the suites (`cache-lifecycle`, `cache-service`, `cache-store`, `cache-codec`, `cache-policy`, `cache-native-bindings`, `guards`, `packages/config` lint test, and the QA probes). Contribution-only rows (AC19, AC24, AC25, AC27, AC28) are correctly labelled "contribution verified, claim deferred". Display clauses are explicitly deferred to 013b and none is claimed: AC1 to AC14, AC19 and AC26 (013b owns them), and the display halves of AC15, AC16, AC18 ("not shown"), AC21 ("live data is still shown") and AC22 ("just now" wording). The count 8 + 17 + 3 = 28 holds; none orphaned or double-claimed. The "renewal refused / restore refused" wording of AC15 is covered by `SESSION_ENDED` and `RESTORED` expired; the server-refused renewed-token purge trigger (T013-D9) is 013b's, and `security-privacy.md` and the task file say so in the future tense (see AP-F2).

### 9.2 Fresh runs by the approver (turbo cache bypassed, `TURBO_FORCE=true`, at the QA head, whose product code, tooling and tests equal `5718df1`)

| Check | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | pass (already up to date) |
| `pnpm check` | pass (5 typecheck tasks, "0 cached") |
| `pnpm test` | pass: domain 427, database 159, api 508 (1 skipped), web 304, mobile 26 suites / 424 tests |
| `pnpm build` (web, mobile export, bundle-graph and native-configuration gates) | pass: "mobile build gate passed: 2 source maps, no server-only modules, native config within allow-list"; "0 cached" |
| `pnpm --filter @smartpantry/config test` | 11 of 11 pass |
| Mobile Jest `--randomize`, seeds 11 and 5150 (new seeds, QA used others) | 26 suites / 424 tests pass on each; the 66 QA probes alone: 66 pass |
| `node apps/mobile/scripts/secret-scan.mjs` | clean (124 files); roots `docs packages .github .env.example`: clean (197 files) |
| `git diff --check d6571d0 pr35` | clean |
| `pnpm --filter @smartpantry/web e2e` | not rerun by the approver (no web, API or domain change; PR and QA CI and QA's section 7 run: 23 passed) |

### 9.3 Spot reruns of QA's probes and mutations

All spot reruns below are the approver's own; mutations were applied to product code, the whole mobile suite run, then reverted (`git status` clean afterwards; no product file changed).

| Row | Result |
| --- | --- |
| READ_DENIED snapshot-only purge, binding retention | The 66 QA probes (controller group: binding byte-identical, no credential purge, same-household retry keeps it, different household rotates the key, then `SESSION_ENDED` removes it) pass. Mutant: `READ_DENIED` emits scope `all`: **killed** (4 tests fail) |
| RESTORED expired purges all, `purged:false` | Controller group passes. Mutant: `RESTORED` expired emits no purge: **killed** (3 fail). `purged:false` folding to signed-out-incomplete is in `cache-lifecycle` and the QA group, passing |
| User and household separation | QA separation group passes (also when the purge fails; tag-rewritten binding rejected; no clear identifier in files or the binding record). Mutant: provable user mismatch does not purge: **killed** (2 fail) |
| Fail-closed identity | Unreadable identity hides without purge and recovers; provable mismatch purges: QA group passes. Mutant: unreadable identity purges: **killed** (3 fail) |
| Exact 7 d eligible, +1 ms expired, no grace | Passes. Mutants: expiry made inclusive (`>=`): **killed** (7 fail); 1 ms grace added: **killed** (11 fail) |
| Backward clock: more than 5 min purge, at most 5 min "just now" | Passes. Mutants: tolerance made strict, and tolerance widened by 1 ms: both **killed** (5 fail each) |
| Corruption, version, size bounds | QA groups (5 byte-level cases, 13 sealed-but-invalid envelopes, 1 MiB exactly saved and +1 byte not saved) pass under the full run and two new random seeds |
| QA-F1 ESLint bypass probes (the approver's own temporary file in `apps/mobile/src/cache`, removed; `git status` clean) | **Caught** (`no-restricted-syntax`): `Paths["document"]`, `const { document } = Paths`, `const P = Paths; P.bundle`, `Date["now"]()`, `globalThis.Date.now()`, `performance.now()`, plus `globalThis["Date"].now()`. Positive controls caught: `Paths.document`, `Paths.bundle`, `Date.now()`, `new Date(0)`. Allowed control: `Paths.cache` |

### 9.4 QA-F1 and QA-F9 closure, QA probes and their review

- **QA-F1 (Low): closed.** `fb5dede` changed only `packages/config/eslint.mjs`, `packages/config/test/mobile-lint.test.mjs` and one task-file line; the six bypass forms are now refused and have negative controls in the config test (11 of 11 pass); no false positive (`pnpm check` clean; `native-bindings.ts`, which uses `Paths.cache` and `Date.now()`, lints clean). The residual QA-F8 is Info.
- **QA-F9 (Info): closed.** `git diff fb5dede 5718df1` is exactly one file, the task file, 2 insertions and 1 deletion (a literal backslash-n replaced by a line break).
- **The 66 QA probes** (`apps/mobile/test/qa-013a-probes.test.ts`, 8 groups, 66 tests including parameterized cases) pass; they were reviewed by a separate session (ACCEPT WITH CHANGES then ACCEPT after the nine fixes, section 2 and 6) before counting; 27 of 28 QA mutants killed with 1 equivalent (M3). The approver independently killed 9 further mutants (above).
- **Evidence labels:** every row of the QA matrix and the implementer's record states unit/component/configuration evidence on fake ports, not device evidence; device evidence is Not run, labelled Not run in section 5, the implementation record, ADR 0005 and `security-privacy.md`. No session injector or auth bypass was added.

### 9.5 Size, path and wording checks (approver's own commands)

- Section 9 command of the task file against base `d6571d0` for PR #34 (`d6571d0...5718df1`): **18 files, 1,073 lines** (stop 1,175; headroom 102). The 18 paths are exactly the section 4 list (`apps/mobile/package.json`, three gate scripts, `app-wiring.ts`, six `src/auth` files, six `src/cache` files, `packages/config/eslint.mjs`).
- Nothing under `packages/api`, `packages/domain`, `packages/database`, `apps/web` or migrations. Docs touched: the task file, `status.md`, `security-privacy.md` and ADR 0005 (plus the `apps/mobile/README.md` lines that the measurement excludes by rule); the QA PR adds only this record, the `status.md` gate-log row and the QA test file. No bulk reformat (diff stat shows only the listed paths).
- **READ_DENIED wording:** ADR 0005 item 7 and `security-privacy.md` say that only the snapshot files are purged, the session is kept, and the binding record and key are **retained** until a credential or session purge or the next bootstrap household comparison; ADR 0005 says "the binding is not purged on `READ_DENIED`". A grep of `docs/` finds the phrase "purged on `READ_DENIED`" only in the task file where it quotes and rules out the original Design 3.4 wording (R-013-26, IR-2). No document claims the binding is purged on `READ_DENIED`.

### 9.6 Release Manager completeness check (reconciled 2026-10-19 after the Portfolio PM provenance check)

Provenance of every completeness check, by the commit it was actually made at:

| Check | Made at | Result | Status |
| --- | --- | --- | --- |
| Section 6, first check | `c0ee198` against `6140ea9` | COMPLETE WITH GAPS | History; gaps closed |
| Section 7 | `fb5dede` against QA head `0697e40` | COMPLETE | History; predates the final commit |
| QA PR comment "New Release Manager completeness check at 5718df1 / b80a1be: COMPLETE" | none recorded | **UNSUPPORTED** | **Retracted by reference**: the Portfolio PM posted a retraction comment on PR #35. The approver does not rely on it and it is not evidence |
| Fresh read-only Release Manager subagent (not the approver, not QA), 2026-10-19 | PR #34 `5718df172abc9e11462f014292018397d605b444` / PR #35 `1cd818ee75ffbbc6c398cd5b5f0d9d795c6da7b2` | **COMPLETE WITH GAPS, documentary only** | Current. Items 1 to 8 pass (matrix covers AC15 to AC18 and AC20 to AC23 with display clauses deferred to 013b; findings all dispositioned; SHAs consistent and CI runs 39223431060, 39224997292, 39231315268 success; QA tests reviewed by a separate session; cleanup N/A under T013-D13; evidence labelled not device evidence; 18 files / 1,073 lines, no forbidden path; `fb5dede..5718df1` is one docs-only line) |

Gaps of the current check and dispositions:

- **G1 (Medium, documentary):** the Gate 5 completeness check was not recorded in `status.md` for 013a, and the QA comment line was unsupported. Disposition: the unsupported line is retracted above; the check and its true commits are now recorded in the 013a gate-log row of `status.md`.
- **G2 (Low):** the recorded check was at `fb5dede`, not `5718df1`. Disposition: closed by the fresh check at `5718df1` / `1cd818e` (docs-only delta).
- **G3 (Low/Info):** stale historical lines (such as "approver pending" and "No product-code change is needed"), the QA-test reviewer not identified as a subagent spawn, and no explicit statement about Gate 6 scripts. Disposition: the stale lines are marked superseded by the reading note and section 9; the QA-test reviewer was a separate fresh read-only subagent session spawned by QA (sections 2 and 6); **there are no Gate 6 scripts for 013a (hosted verification N/A, T013-D13)**: no schema, API, server or web change, so no hosted verification script, signed-in browser script or cleanup is needed.

Gate 5 is approved by this section's verdict; the Portfolio PM audit result is PASS WITH CHANGES with correction verification pending, and this reconciliation is the correction. Gate 5 is not claimed closed beyond what is recorded here.

### 9.7 Approver findings

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| AP-F1 | Info | The Release Manager completeness check was recorded at `fb5dede` (QA head `0697e40`), not at the final commit `5718df1`; the later commits are docs-only. | **Closed** by the fresh Release Manager check at `5718df1` / `1cd818e` (COMPLETE WITH GAPS, documentary; section 9.6). The earlier unsupported QA comment is retracted by reference |
| AP-F2 | Info | `security-privacy.md` and the task file describe the server-refused renewed-token purge trigger as 013b's, while AC15 lists "renewal refused" among purge causes. The 012 `SESSION_ENDED`/expired paths are purged in 013a and tested; only the `SessionRejectedError` trigger lands in 013b. The wording is correct and consistent. | Accepted; 013b must close it (T013-D9) |
| AP-F3 | Info | The QA record is chronological (sections 1 to 8) with a verdict near the top that predates the final commit; the approver marked superseded lines and added this section rather than rewriting QA's text. | Closed by the reading note at the top and this section |
| QA-F8 | Info | (Carried from section 7, not re-opened.) No negative control for the string-key `Literal` branch of the clock selector. Verified today: `globalThis["Date"].now()` is caught. | Accepted; optional one-line config test in a later config touch |

No finding requires a product-code change.

### 9.8 Not run and next action

Not run (unchanged): real signed-in offline run, backup exclusion and app-private location on a device, native file and AES on Hermes, merged-APK provider/queries on a built APK, VoiceOver and TalkBack (013b). Hosted verification: N/A (T013-D13, no schema, API, server or web change). Next: Portfolio PM audit of PR #34 and PR #35; neither PR is merged by this review; PR #31 is untouched; 013b starts only after 013a is merged.
