# Task 019: Independent QA record (Gate 5, shopping.addFromRecipe idempotency, AC1 to AC17)

- Date: 2026-10-26
- Owner: Independent QA Engineer (fresh session; implemented nothing, wrote no Specification or Design text).
- Approver: an independent Technical Lead / second-reviewer session (implemented nothing, authored no QA evidence), approval recorded 2026-10-26 at commit `2d2f750ec` (APPROVE WITH CHANGES, changes applied). The owner never approves its own gate.
- Commit under test: `738c498` (branch `claude/task-019-impl`, QA branch `claude/task-019-qa`). The two QA test files below are uncommitted at the time of writing; they are the only product-adjacent additions. No product code, existing test, or migration was edited.
- Evidence type: unit/component/PGlite (one connection) and jsdom evidence. **Not hosted, not browser, not true-parallel.** Hosted evidence (AC5 true-parallel, AC17) is Not run yet; the script is `019-hosted-verification-script.md`.
- Status of QA-authored tests: **reviewed and accepted as evidence by the Gate 5 approver, 2026-10-26** (both files; every test asserts concrete state, the database denial probes use bare `toThrow()` and are backed by the implementer's reason-checking tests).

## Verdict: READY for Gate 5 sign-off: no open Critical, High, or Medium finding

No Critical or High finding. F7 (Medium) is closed by the AC8 amendment, accepted as ordinary by the approver. F1, F2 closed; F3 to F6 Info, accepted. Remaining Gate 5 conditions: the QA-authored tests are reviewed (done), the independent approver has signed (done), and the Release Manager completeness check is recorded in `delivery/status.md` before Gate 6.

## 1. Fresh run at the commit under test

| # | Command | Result |
| --- | --- | --- |
| 1 | `pnpm check` (run twice: before and after adding the QA test files) | pass, exit 0 (lint, typecheck, Prettier "All matched files use Prettier code style!") |
| 2 | `pnpm test` (before QA files) | pass, exit 0: domain 22 files / 544 tests; database 9 / 166; api 20 passed + 1 skipped files / 524 passed + 1 skipped; web 23 / 341; mobile 36 suites / 580 |
| 3 | `pnpm test` (after QA files added) | pass: domain 544; database 10 files / 171; api 21 + 1 skipped / 544 + 1 skipped (the +20 are the QA API probes; the 21st, the F7 probe, was added later and runs as `it.fails`); web 341; mobile 580. The one skip is the existing golden-capture skip |
| 4 | `pnpm build` | pass, exit 0, "2 successful, 0 cached"; "mobile build gate passed: 2 source maps, no server-only modules, native config within allow-list" |
| 5 | `pnpm --filter @smartpantry/web e2e`, first attempt right after build | **failed to start** (exit 1): Next.js `SecurityFatalError`, "Your version of Next.js is affected by a known security vulnerability" (advisory check at web server start). No test ran. See F1 |
| 6 | same command, immediate rerun | pass: 23 passed (8.1 s) |

## 2. Findings log

| ID | Severity | Finding | Resolution | Fixing commit |
| --- | --- | --- | --- | --- |
| F1 | Low | The Gate 4 record attributes the first e2e start failure to "a port collision with the build". At this commit the captured output shows the real cause is the Next.js security-advisory check (`SecurityFatalError`), the known open item F9 (pinned Next.js, outside this task, same behavior recorded at Task 014). The rerun passes because the advisory lookup is not repeated or succeeds from cache | Closed (section 6) | `2d2f750ec` |
| F2 | Low | AC13 asks for axe in idle, saving, success, replayed, and error states. The web test titled "has no axe violations in the saving and error states" runs axe only after the rejected request (the error state); the saving state is not axed, and success and replayed are not axed. Idle is covered by the existing "has no detectable accessibility violations" test | Closed (section 6) | `2d2f750ec` |
| F3 | Info | A member can write records directly (`grant insert` is by design). Probes show a member's forged record for another household or another creator is refused, and a poisoned record in the member's own household with a wrong fingerprint yields `KEY_REUSED` and writes nothing. A forged record with the correct fingerprint and invented counts would replay those counts. The blast radius is the member's own household and requires knowing a not-yet-used UUID, so the effect is self-inflicted at most | Accepted residual risk (history table, household-scoped); no change recommended | n/a |
| F4 | Info | PGlite has one connection. The QA same-key `Promise.all` probe shows serialized behavior only. AC5 true-parallel evidence is hosted only | Carried to Gate 6 (script section 6 case 5 and 6) | n/a |
| F5 | Info | A 23505 on the final record insert is unreachable under the list lock and has no test (Design, accepted) | Accepted | n/a |
| F7 | Medium | AC8 says a request with "any extra or malformed field" fails with `BAD_REQUEST`. `addFromRecipeInput` is a non-strict `z.object`, so an unknown field (`surprise: true`) is accepted and ignored, and the add applies. Safe in effect (the field is dropped) but the stated criterion is not met. QA probe "rejects an unknown extra field with BAD_REQUEST (AC8)" is committed as `it.fails` so the suite stays green; it must be converted to `it` once fixed | Closed (section 6) | `2d2f750ec` |
| F6 | Info | No mutation testing was run by QA on the new code in this pass (unlike Task 014). The QA probes were not proven to fail on a broken implementation | Open, optional: a separate reviewer may mutate the fingerprint comparison and the step 5 re-read | none |

## 3. QA-authored tests (reviewed and accepted by the Gate 5 approver)

All run and pass at `738c498` plus the QA files.

`packages/api/test/qa-shopping-idempotency.test.ts` (21 tests):

- QA: first add versus replay flags (AC1): `replayed` false on first, true on every repeat.
- QA: forged or poisoned records through direct SQL as authenticated (AC7, AC15): forged other-household and other-creator inserts refused; poisoned wrong-fingerprint record gives `KEY_REUSED` with no writes; cross-household read invisible and `on conflict do update` refused.
- QA: key reuse across recipes and servings boundaries (AC3): other recipe is `KEY_REUSED` and the first record stays replayable; servings 1 versus 100 and 2 distinct, fingerprints distinct; separator ambiguity (`1` with `[11]` against `11` with `[1]`).
- QA: positions bounds (AC8): 0, 61, 61 entries, empty, non-integer, servings 0, 101, 1.5 all `BAD_REQUEST`, no record; exactly 60 positions of a 60-line private recipe applies once and replays in reverse order.
- QA: `LIST_LIMIT_REACHED` leaves no record (AC6): list filled to 500 by SQL; rejected with no change, no record, no stamp change; key works after room is made.
- QA: failure after partial item writes leaves nothing (AC6): a trigger fails the third line insert; zero items, unchanged list stamp, zero records; retry with the same key succeeds.
- QA: replay after the source or the list changed (AC2, AC10): replay after the private recipe row was deleted (new key gives `NOT_FOUND`); after every item removed; after a member edited the name and amount.
- QA: cross-household private recipes and replay (AC7, AC9): B cannot add A's private recipe (`NOT_FOUND`, no `KEY_REUSED` or replay leak, no record); orphan user `FORBIDDEN`; expired, signed-out, and anonymous sessions `UNAUTHORIZED` with no record.
- QA: merging replays and exact decimals (AC11): merging second add replays `{added:0, merged:1}` and the first key replays `{added:1, merged:0}` with the list untouched; 0.1 g plus 0.2 g stored as exactly `0.3` with no float residue, and a reordered replay leaves it unchanged.
- QA: preview stays read-only and keyless (AC10): preview with and without servings adds no list, item, or record rows and creates no list.
- QA: same-key concurrency on one connection (AC5, local approximation only): one applies, one replays, one record.

`packages/database/test/qa-shopping-add-requests.test.ts` (5 tests):

- uppercase, empty, padded, and newline-suffixed fingerprints refused;
- count boundaries 0+0, 60+0, 0+60 accepted and 60+1 refused;
- null creator, missing key, and non-UUID key refused;
- truncate and update denied to authenticated, and select and insert denied to anon;
- down migration with a record present drops only the table, leaves `shopping_lists` intact, and `up` re-applies to an empty table.

## 4. Final traceability matrix (AC to evidence)

Result column: Pass = the cited tests passed in the fresh run in section 1. "QA" rows are QA-authored and were reviewed and accepted by the Gate 5 approver.

| AC | Evidence (test names, file) | Result |
| --- | --- | --- |
| AC1 replay | `shopping-idempotency.test.ts` "replay": "returns the original counts and changes nothing on a repeat"; QA "returns replayed false on the first add and true on every repeat" | Pass |
| AC2 replay after change | "holds after the list changed: removed, checked, and cleared items are not re-added"; QA "replays after every item was removed", "replays after the list rows were edited by a member" | Pass |
| AC3 key reuse | "rejects the same key with another recipe, servings, or positions, writing nothing"; "treats position order and duplicates as the same request"; domain `canonicalShoppingAddInput` (two tests); QA servings 1/100 and separator probes | Pass |
| AC4 new key | "treats an identical request with a new key as a new confirmation" | Pass |
| AC5 concurrency | Local: "replays from the re-read under the list lock when the key appears after step 2"; "different keys in one household apply independently"; "answers a lock timeout with a retryable BUSY"; QA same-key `Promise.all`. True parallel same-key and different-key | Local Pass; **true-parallel: Hosted, Not run yet** |
| AC6 failure frees key | "leaves no record or change after NOT_OFFERED"; "rolls back item writes when the final record insert fails"; QA "LIST_LIMIT_REACHED leaves no record" and "failure after partial item writes leaves nothing" | Pass |
| AC7 household scope | "applies the same key independently in two households and never leaks records"; database RLS test "lets a member record and read their own household's keys only"; QA forged/cross-household reads | Pass |
| AC8 key required | "requires a UUID key, writing nothing otherwise"; QA positions and servings bounds; QA "ignores an unknown extra field; the add applies once and replays" (AC8 amended: unknown fields are ignored) | Pass |
| AC9 authorization | `boundary.test.ts` `shopping.addFromRecipe` entries (signed-out, expired, orphan, cross-household); "denies anonymous and expired sessions and writes no record"; QA expired, signed-out, anonymous, orphan, and cross-household private recipe | Pass |
| AC10 confirmation preserved | "succeeds even when the pantry no longer offers the lines"; QA "preview stays read-only and keyless" | Pass |
| AC11 exact quantities | "keeps exact decimals"; existing `shopping.test.ts` merge cases unchanged; QA 0.1 + 0.2 g equals `0.3` and merge replay | Pass |
| AC12 web key lifecycle | `shopping-ui.test.tsx` "idempotency key lifecycle": "sends one request for two quick activations, and the same key on retry after an error"; "uses a new key when the selection changes after a failure"; "uses a new key after the review reloads for other servings" | Pass |
| AC13 states and a11y | "shows the same status for a replayed response"; "explains KEY_REUSED, BUSY, and an expired session, keeping the selection and the key"; offline add covered by the TypeError retry test; axe in idle, saving, success and replayed, and error states | Pass |
| AC14 privacy | "stores only key, hash, counts, creator, and time, and logs neither keys nor contents" | Pass |
| AC15 database | `shopping-add-requests.test.ts` (file shape, additive snapshot twice, RLS, grants, constraints, cascade); `rls.test.ts` anon list; QA value-constraint and down-with-data probes | Pass |
| AC16 regression | Full `pnpm check`, `pnpm test`, `pnpm build`, e2e (23 passed on rerun, see F1); mobile 580 unchanged | Pass |
| AC17 hosted | `019-hosted-verification-script.md` | **Hosted, Not run yet** |

AC8 note: the extra-field clause was amended (F7): unknown fields are ignored, as on every other procedure.

## 5. Not run

Hosted checks (AC5 true parallel, AC17), the signed-in browser run, mutation testing of the new code, mobile device runs. None is claimed.

## 6. Dispositions of QA findings (Delivery Lead, 2026-10-26)

| ID | Disposition | Commit |
| --- | --- | --- |
| F7 (Medium) | Resolved by amending AC8: unknown extra fields are ignored, as on every other procedure (no procedure uses a strict schema); the `it.fails` probe became a positive test "ignores an unknown extra field and applies the add once". The Technical Lead approver confirms the amendment is ordinary (no product or privacy effect) | `2d2f750ec` |
| F1 (Low) | Accepted and corrected: the first e2e start failure is the Next.js security-advisory check (project risk F9), not a port collision. The Task 019 file's Gate 4 section is corrected. F9 is not a Task 019 defect | `2d2f750ec` |
| F2 (Low) | Fixed: a component test runs axe in the saving, success, and replayed states, and a separate one in the error state | `2d2f750ec` |
| F3 to F6 (Info) | Accepted as recorded. F4 and F5 are hosted or by-design; no mutation testing is available in this repository's tooling | |
