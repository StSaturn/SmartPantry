# Quality strategy

- Status: Accepted 2026-10-13 (Q-PLAN approved by the founder's instruction after a Portfolio PM audit; see `status.md`)
- Applies to: every task at the Implementation, Independent QA, and Hosted
  Verification gates in `phase-gates.md`. Extends the definition of done in
  `CLAUDE.md`; it does not replace it.

## Principles

1. A claim is not evidence. Pass or fail is decided by runnable checks, recorded
   queries, and recorded observations tied to a commit SHA.
2. QA traces every acceptance criterion to evidence. A criterion without
   evidence fails the gate, even if the code looks right.
3. Money-and-trust rules (quantities, scaling, matching, shortfall, deduction,
   authorization) are tested at the lowest layer first, then through the API,
   then in the browser.
4. Never skip, disable, or quarantine a test to get green. A flaky test is a
   defect to root-cause.
5. Every defect found gets a regression test before it is closed.
6. Authors do not approve their own evidence. Test code QA writes is reviewed by a
   separate session, and the Independent QA gate is approved by a session that
   authored neither the feature nor the QA evidence.

## Evidence required by layer

A task includes a layer when it changes behavior at that layer. QA records
"N/A with reason" for layers a task does not touch.

| Layer             | Required evidence                                                                                                                                                                                      | Existing tooling                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Domain            | Table-driven unit tests for each rule, edge, and error; property tests for round trips and scaling; decimal arithmetic only; both measurement systems; no float error                                  | Vitest in `packages/domain` (`pnpm test`, coverage with the domain `coverage` command) |
| Database          | Constraints, composite household foreign keys, RLS, explicit grants, append-only and immutability rules, seed-versus-source drift tests                                                                | Local Postgres (PGlite) tests in `packages/database`                                   |
| Migration         | Forward applies to a database at the previous version, data preserved, grants and RLS present, single-transaction failure leaves nothing behind                                                        | Migration tests                                                                        |
| Rollback          | The down migration runs on the migrated database and returns the prior schema; documented data loss if any                                                                                             | Down-migration tests                                                                   |
| API               | Each procedure: success, validation failure, not found, forbidden, rate limit where relevant; read-only procedures prove they write nothing                                                            | API integration tests                                                                  |
| Authorization     | See "Required boundary tests" below                                                                                                                                                                    | Boundary suite                                                                         |
| Component         | States (empty, loading, error with retry, success, permission denied), input kept on failure, announcements                                                                                            | Component tests                                                                        |
| Accessibility     | Labels, roles, real lists, text not color for state, keyboard operation, polite announcements, axe scan without violations                                                                             | Component tests with axe; Playwright                                                   |
| Playwright        | Signed-out behavior, error and expired-session paths, keyboard path, the task's primary journey on a seeded local household                                                                            | `pnpm --filter @smartpantry/web e2e`                                                   |
| Hosted database   | Schema, RLS, grants, anonymous denial, constraints, and the real workflow through the real API code on isolated temporary households                                                                   | Release Manager script run against development Supabase                                |
| Signed-in browser | Release Manager runs QA's script in Chrome against hosted development with an ephemeral test identity or connected development browser session; recorded step log and artifacts; QA reviews the record | Chrome, once per schema-spanning or user-facing task                                   |
| Regression        | All prior suites pass unchanged; new defects add a test; prior hosted checks re-run when shared tables change                                                                                          | CI plus Release Manager                                                                |
| Static checks     | Lint, typecheck, format, build                                                                                                                                                                         | `pnpm check`, `pnpm build`                                                             |

New commands are added to `CLAUDE.md` only after they exist and pass.

## Required boundary tests

These apply to every new or changed procedure, table, and route.

1. Cross-household isolation. Two households exist. Household A requests,
   modifies, and deletes B's record by id, through every procedure, and gets
   not-found or forbidden with no data. Direct database queries as A return none
   of B's rows under RLS. Composite household foreign keys reject cross-household
   references. Aggregates, search, suggestions, and exports use only the
   caller's household.
2. Anonymous denial. A signed-out caller is rejected by every protected
   procedure and route. The `anon` database role is denied on every new table
   and function. No new object grants execute to `PUBLIC`.
3. Expired session. An expired or invalid session produces a clear message and a
   path to sign in again, loses no unsaved input where feasible, and exposes no
   data.
4. Unprovisioned user. A signed-in user with no household gets forbidden and sees
   zero rows.
5. Write confirmation. Any operation requiring user confirmation (purchase,
   substitution, deduction, invitation, sharing) writes nothing until confirmed,
   and a repeated request is idempotent.
6. Privacy in logs. Logs, errors, and analytics contain no emails, tokens, pantry
   contents, dietary data, list contents, or prompts. A test or log review covers
   the new paths.

## State and failure requirements

- Offline. Offline and lost-connectivity behavior is specified and tested for
  every user-facing action: clear message, no silent loss, input kept. Before
  mobile caching exists, "offline" means a failed request while saving. Mobile
  tasks test cache staleness, writes disabled or queued per the task, and
  recovery on reconnect.
- Error. Each external or database failure shows an error with a retry path and
  keeps user input. Provider failures never block manual entry and never lose
  the pantry, recipe, or list (`../architecture/integrations.md`).
- Loading and empty. Every view has a loading and an empty state.
- Concurrency. Where two actors can change the same record, the outcome is
  defined and tested; quantity conflicts never use silent last-write-wins on
  mobile or shared households.
- Determinism. Quantity math is exact, never negative where defined, and
  independent of display rounding.

## Traceability

QA owns a matrix in the task's delivery record. Every acceptance criterion ID
maps to one or more evidence rows. A criterion with only an implementer summary
has no evidence.

| AC  | Statement | Evidence type | Evidence (test name, query, observation) | Commit    | Result | QA run by  |
| --- | --------- | ------------- | ---------------------------------------- | --------- | ------ | ---------- |
| AC1 | ...       | Domain        | `deduction proposes scaled amount`       | `abc1234` | Pass   | QA session |

Rules: each row names the exact test or query; QA reruns the evidence rather than
copying the implementer's output; a criterion is Pass only if QA's own run
passed; every row is tied to the commit under test; criteria verified only by
manual observation record who observed, when, and how to repeat it. Test code that QA
authored is reviewed by a separate session before its rows count. Out-of-scope
behavior listed in the task is checked as "not present".

## Findings

| Severity | Meaning                                                                                                               | Gate effect                                |
| -------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Critical | Data leak across households, unauthorized write, unconfirmed inventory mutation, wrong quantity math, secret exposure | Blocks; fix and full rerun                 |
| High     | A criterion fails, a boundary is untested, hosted deviation, data loss                                                | Blocks                                     |
| Medium   | Defect with a workaround, missing state, accessibility gap                                                            | Fix, or Technical Lead accepts with a note |
| Low      | Polish, small copy, logged follow-up                                                                                  | Logged                                     |

Each finding records ID, severity, steps to reproduce, the fixing commit, and the
regression test.

## Migration and hosted verification

1. Migrations follow the approval policy in `phase-gates.md`.
2. Before hosted apply, QA has run the forward and down migrations locally and
   verified the pre-apply hosted state matches the expected prior state.
3. After apply, the hosted checks in the layer table above run, including
   anonymous denial and cross-household denial on the new objects.
4. Hosted tests use isolated temporary households created for the run, on the
   reserved test email domain. They never use the founder's household, real
   user data, or real addresses.

### Signed-in browser verification

1. The Release Manager runs it, not the founder (decision Q-TESTACCT, 2026-10-13).
   Whenever technically possible it uses an ephemeral non-personal
   hosted-development test identity: a uniquely labeled temporary auth user and
   household, created with supported Supabase administrative test tooling.
2. The Release Manager obtains a legitimate one-time authenticated development
   session without needing the founder's mailbox, then drives Chrome through the
   normal application. It never adds an authentication bypass or a production
   backdoor, never changes production authentication behavior, and never creates
   a persistent mailbox automatically. It never prints or persists action links,
   tokens, passwords, service-role credentials, or session material (including in
   logs, prompts, screenshots, fixtures, analytics, or the step log); privileged
   credentials stay in the environment's secret store. After verification it
   deletes the temporary household data and the auth user and records exact
   before-and-after counts.
   If this cannot be done with supported authentication mechanisms without
   exposing secrets or changing production authentication behavior, the work stops
   at the Design/Architecture gate of the first task that needs it (Task 008) and
   presents one concise Q-TESTACCT escalation to the founder. An explicitly
   connected development browser session is the fallback only if the founder
   provides it. The founder is otherwise involved only for genuine product
   decisions, production releases, and destructive or high-risk approvals.
3. Everything created carries a unique run label (for example
   `qa-<task>-<date>-<random>`) in names and notes so it can be found and removed
   exactly.
4. QA writes the script (steps, expected results, states to force: empty,
   loading, error, signed-out, expired session, offline where relevant). The
   Release Manager records a step log with timestamps, results, console errors,
   and evidence artifacts with no personal data. QA reviews the record and may
   require reruns.
5. The founder's real household and data are never used for verification.

### Cleanup

Cleanup is part of the evidence, not an afterthought.

- Before: record counts of the tables to be touched, for the test household and
  overall, plus the unique run label.
- Create temporary data under the run label.
- After: remove everything created, including events, items, lists, and
  households created for the test, and temporary auth users where applicable.
  Delete the ephemeral auth user and its household. A persistent test account is
  not kept unless the founder explicitly provides one.
- Verify: counts match the "before" record exactly. Record the ids or label-based
  query used, what was removed, and that the founder's household, real user data,
  and the 12 curated recipes were untouched.
- If cleanup fails, the task cannot close. Report what remains to the Portfolio
  PM and the founder.

## Task-type minimums

| Task type           | Minimum evidence                                                                                                                                                                          |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domain only         | Domain, regression, static, plus API or UI confirming consumers still pass                                                                                                                |
| Schema-spanning     | All layers; migration and rollback; hosted verification; signed-in pass                                                                                                                   |
| Client only         | Component, accessibility, Playwright, regression; hosted read-through if it calls new API                                                                                                 |
| External provider   | Adapter contract tests with recorded fixtures (no live secrets), failure and timeout paths, manual-fallback test, confirmation that only permitted data leaves, cost and rate-limit check |
| AI                  | Schema validation of model output, deterministic validators proven to reject bad output, evaluation set with exclusion and availability traps, no private data in prompts or logs         |
| Mobile              | Same API contract tests, on-device or simulator run, VoiceOver and TalkBack manual pass, offline and reconnect behavior                                                                   |
| Docs and governance | Link check, consistency check against `CLAUDE.md`, no secrets, index routing verified                                                                                                     |

## Known gaps carried from Phase 1

- No manual screen-reader session has been run. It is required for the first
  mobile task and recorded as a Phase 2 closure item for web.
- The single unexplained `recipes.list` error on a cold first load is
  uninvestigated. If it recurs, capture the server log for the failing
  procedure before retrying.
- No idempotency key on "add to shopping list". Not resolved by Task 008. It is
  tracked as separate Task 019 and is resolved only when that endpoint has its own
  idempotency behavior and regression evidence. The deduction endpoint likewise
  needs its own evidence under Task 008.

## Regression policy

- All suites from prior tasks run on every change. CI is the baseline; QA reruns
  locally at the commit under test.
- When a task changes shared tables, the Release Manager re-runs the relevant
  prior hosted checks, not only the new ones.
- The Phase 2 acceptance journey (`phase-2-plan.md`) is automated incrementally
  and is the cross-task regression for Phase 2.
