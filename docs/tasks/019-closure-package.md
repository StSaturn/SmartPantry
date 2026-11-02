# Task 019 Closure package (Gate 7)

- Status: **Closure PASSED 2026-11-02; Task 019 is Done** (PR #64 merged as `2352115d6198d0684fd44bc8d49582d8c637bb76` at reviewed head with PR run 41489079740 success; merge-commit `main` run 41490795976 success). Closure used the founder's standing routine authority for reviewed-green docs, evidence, and closure PRs.
- Authoritative task file: `019-shopping-add-idempotency.md`. Evidence: `019-independent-qa-record.md`, `019-hosted-verification-script.md` (Delivery record).

## 1. Gate reached

Gates 1 to 6 passed: Intake (PR #57), Specification (PR #58), Design/Architecture (PR #59), Implementation (PR #60), Independent QA (PR #61), Hosted Verification (PRs #62, #63). Gate 7 Closure is this package.

## 2. Work completed

`shopping.addFromRecipe` now requires a client-generated `idempotencyKey`. A repeated request with the same key and payload returns the original counts with `replayed:true` and changes nothing; the same key with a different payload is `CONFLICT` `KEY_REUSED`. Records live in one new table, `shopping_add_requests` (migration 0011, Class A, additive). The record and the list change commit in one transaction under the list row lock, so concurrent duplicates serialize without deadlock, and a lock wait over about 5 seconds returns `CONFLICT` `BUSY`. Failed requests free the key. The web shortfall review keeps one key per confirmation, reuses it on a retry after a lost response, and creates a new key when the selection or servings change. Decisions: T019-D1 to D7 as in the task file.

## 3. Changed files and migrations

Migration `0011_shopping_add_requests.sql` and its `.down.sql` (one new table, RLS on, two policies, `authenticated` holds SELECT and INSERT only). Product changes: `packages/api/src/shopping.ts`, `validation.ts`, `cooking.ts`; `packages/database/src/schema.ts`; `packages/domain/src/shopping.ts`, `index.ts`; `apps/web/components/shortfall-review.tsx`, `error-message.tsx`, `lib/trpc-client.ts`; tests in api, database, domain, and web, plus the QA-authored files `qa-shopping-idempotency.test.ts` and `qa-shopping-add-requests.test.ts`. Gate 4 production size 234 added lines (stop 500). Draft PR #31 is untouched.

## 4. Acceptance-criterion evidence

AC1 to AC16 are traced in the task file and `019-independent-qa-record.md` (local PGlite evidence; 26 QA-authored probes). AC5 and AC17 (true-parallel behavior and hosted verification) passed on hosted development on 2026-11-02: role denial, the full API workflow, 20 of 20 parallel iterations for each of five cases with 0 deadlocks and 0 `INTERNAL_SERVER_ERROR`, and the signed-in Chrome steps 9.1 to 9.7.

## 5. Automated and manual test results

Gate 5 fresh run: `pnpm check`, `pnpm test` (domain 544; database 171; api 544 + 1 skipped; web 341; mobile 580), `pnpm build`, and web e2e 23 passed (one first-start failure from the Next.js advisory check, F9, passed on immediate rerun). Hosted results: see the Delivery record in the task file. Not run: VoiceOver, TalkBack, and the manual screen-reader check.

## 6. Independent QA findings

Gate 5 PASS, no Critical or High finding; F7 (extra-field `BAD_REQUEST`) closed by the AC8 amendment; F1 and F2 closed; F3 to F6 Info, accepted (`019-independent-qa-record.md`).

## 7. Hosted verification and cleanup

Migration 0011 applied once to hosted development on 2026-11-02 under the recorded Portfolio PM Class A approval (T019-D6); preflight and post-apply delta passed. After the environment refresh, sections 4 to 10 and the Chrome step passed. Cleanup: every BEFORE-record count and the curated checksum equal their BEFORE values and `shopping_add_requests` is 0. Migration 0011 stays applied. Nothing was applied to production (none exists). Harness lived outside the repository and is not committed.

## 8. CI runs

| Item | Head or commit | Run |
| --- | --- | --- |
| PR #57 Intake | merged `d962c38ae9aa66fd4f112e77a8fe04bab1a0b87b` | recorded in the task file |
| PR #58 Specification | merged `3869ce7c223caf25de5ab9dc705d2362ee3a06f3` | `main` 40303453496 success |
| PR #59 Design | head `47ef232b63`; merged `941aabece3bd77fca50862d3e213081116a99c40` | PR 40303681374 success |
| PR #60 Implementation | head `738c498d30`; merged `c89b55e55cfd308887c5502bc3a7e4eaf942500c` | PR 40304975789 success on rerun; `main` 40308387999 success |
| PR #61 Gate 5 QA | head `fb2c0598f6`; merged `d35a15e99d2fb656bebdb154e155bc6c630e478d` | PR 40308432608 success; `main` 40309328125 success |
| PR #62 Gate 6 blocker | head `22ed927251`; merged `782101ee5fda25bf262f78718e6473311bc9750c` | `main` 40312854582 success |
| PR #63 Gate 6 passed | head `803bf5a977`; merged `5b75c6625fdf01dddcf7366579d86fb35093df14` | PR 41486151628 success; `main` 41487355507 success |

## 9. Residual risks

- Not run: manual screen-reader check; device run of any client.
- F9 (Next.js advisories on `main`, project-level, owner Technical Lead and Delivery Lead): triage before any release or hosted exposure. Not a Task 019 change.
- Idempotency records grow with each add and are never pruned; the table is small and a retention rule is a later decision.
- Mobile does not call `addFromRecipe` in this task; the web client is the only consumer.
- Earlier tasks' residuals unchanged.

## 10. Decisions requiring the founder

None. No release, provider, credential, term, fee, or scope change is requested.

## 11. Recommended next gate or task

Task 019 is Done and migration 0011 is released from reservation. `phase-2-plan.md` does not name a single successor; this package starts none.

## 12. Documentation updated by this closure

`status.md`, the task file, `quality-strategy.md` (the Task 007 idempotency gap marked resolved), and `phase-2-plan.md` (Task 019 row).
