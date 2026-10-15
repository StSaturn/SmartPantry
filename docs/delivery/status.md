# Delivery status

Canonical status surface. The Claude Delivery Lead updates it at every gate
transition, in the same change that records the transition. If this page and any
other document disagree about delivery state, this page wins and the other is a
bug.

Last updated: 2026-10-15 (Task 012 Specification drafted by the Product/UX Designer, docs-only draft PR; awaiting independent Technical Lead review and the founder's answers on T012-D1 to T012-D5; Intake merged as `f97274a`, Intake record merged as `7694a62`)

## Dashboard

| Field | Value |
| --- | --- |
| Current phase | Phase 2: loop quality and assistance (governance accepted; Tasks 008, 009, 010, and 011 Done; Task 012 at Specification, Gate 2 drafted, awaiting independent Technical Lead review and the founder's decisions) |
| Active task | None implementing. Task 012 (mobile client foundation) Specification drafted (`../tasks/012-mobile-client-foundation.md`, `../tasks/012-test-and-verification-plan.md`), docs-only; no work-in-progress slot taken. Task 011 is Done |
| Gate | Task 012: Specification (Gate 2) drafted 2026-10-15 (founder "go" received); AC1 to AC30, screens and states, identity handling, and the T012-D1 to T012-D5 package are complete; the Designer's Gate 2 self-check is in the task file; the independent Technical Lead review has NOT run; Design/Architecture not started. Intake (Gate 1) passed earlier: Technical Lead PASS WITH CHANGES, Portfolio PM audit PASS WITH ONE DOCUMENTATION CORRECTION, merged as `f97274a` |
| Owner | Delivery Lead |
| Blockers | None |
| Decisions needed | One batch, presented once, in `../tasks/012-mobile-client-foundation.md` "Founder decision package": T012-D1 paid programs and distribution (recommended: approve in principle the Apple Developer Program, US$99 per year cap, enrollment act later by the founder; nothing else paid), T012-D2 sign-in providers and setup (Apple and Google, founder-owned consoles), T012-D3 identity linking and mobile-first account creation (link on verified matching email), T012-D4 internal identifiers (`io.github.stsaturn.pantry.internal`, `Pantry (internal)`), T012-D5 who runs VoiceOver and TalkBack (a designated person; fallback founder-accepted risk). None is decided. The founder's answers are needed after the Technical Lead review passes. Optional founder decision: rotate the data.gov key that was pasted into a working session during Task 011 verification (no key is stored anywhere) |
| Latest CI | `main` at the Task 012 Intake-record merge commit `7694a62` (PR #18, head `c59ec78`): PR run 38802591749 passed. CI-trigger anomaly (narrowly scoped): GitHub created no push run for `7694a62`; the Portfolio PM verified, and this session re-verified with git, that `7694a62` and `c59ec78` have the identical tree `f854c0fc19a56d42d76cab415a019df136751c55`, so the green PR run covers that exact tree. This is not a failed product test and carries no other implication. Earlier: `main` at the Task 012 Intake merge commit `f97274a` (PR #17, final head `c15752c`, run 38799326298): merge-commit run 38801598933 passed (2026-10-15); the documentation commit that records the merge is checked by its own pull request. Before the merge, on PR #17: `111a410` run 38797426173 passed. Earlier: `main` at the Task 011 merge commit `7437dd6` (PR #15, final head `5b77775`, run 38788797012): merge-commit run 38791739682 passed (2026-10-15); the documentation commit that records Task 011 Done is checked by its own pull request. Before the merge, on PR #15: product head with the adapter fix `e03c537` run 38780022272 passed; `0674380` run 38781755265 passed; `62c0310` run 38783489404 passed; the corrected Closure-package commit is checked by its own run. Earlier: `main` at the Task 011 record merge commit `35a80bf` (PR #14): merge-commit run 38744346730 passed (2026-10-15). Earlier: `main` at Task 011 QA-review merge commit `cc774b7` (PR #13, final head `32b2e7e`, run 38739645613): merge-commit run 38741118460 passed (2026-10-15). Earlier: Design/Architecture merge commit `1b832f3` (PR #12, final head `8a7c890`, run 38734746843): merge-commit run 38738494822 passed (2026-10-15). Earlier: Specification merge commit `83611e5` (PR #10): run 38731131596 passed; docs record merge `59a65c6`: run 38732583708 passed. PR #10 final head `bc8c521`: run 38730361521 passed. Earlier: Task 011 Intake merge commit `35351e9` (PR #9): run 38639700348 passed; Task 010 Done merge commit `f72b103` (PR #8): run 38632447058 passed; Task 010 merge commit `8533040` (PR #7): run 38630838148 passed. The documentation commit that records these runs is checked by its own pull request |
| Hosted verification | Task 011 (2026-10-15): migration 0010 applied once to the development Supabase project (17:24 UTC, Session pooler, one transaction, approved blobs `44e5b8e9…` and `24ab9877…`); Gate 6 PASSED on product commit `ba989eb` plus the adapter fix `e03c537`: exact post-apply delta (nothing removed or altered, all 21 pre-existing tables row-identical, 3 tables and 3 functions added, grants as designed, own-connection owner can execute), 30 in-transaction behavior checks, true-parallel counter probe 8 of 8, hosted API checks 34 of 34, signed-in Chrome pass 27 of 27 (axe with contrast clean in light, dark, and mobile), and the real provider (USDA FoodData Central) through the hosted application path 13 of 13 on BOTH the Session pooler and the DIRECT connection, each with exact cleanup (final snapshot identical to the post-apply snapshot, only the founder's auth user). Transaction-mode pooling untested and unused (R7). Record: `../tasks/011-hosted-verification-record.md`. Earlier: Task 010 (2026-10-14): migration 0009 applied once to the development Supabase project (15:52 UTC, direct connection, one transaction, approved blobs); Gate 6 PASSED on product commit `fdc95af`: preflight and post-checks clean (nothing removed or altered, all 18 pre-existing tables row-identical, 24 types and 32 curated tag rows), API and row-security phase 57 of 57 on the direct connection and on the confirmed Session pooler, signed-in Chrome pass 29 of 29 (keyboard, visible focus, axe with colour contrast), dark and mobile pass 18 of 18, exact cleanup counts. Record: `../tasks/010-hosted-verification-record.md`. Earlier: Task 009 (2026-10-14): migration 0008 applied once; Gate 6 passed on `ff88105` |
| Next task | Task 012 (mobile client foundation): Specification drafted; the next step is a fresh Technical Lead review of the Specification, then the Portfolio PM audit and the founder's answers on T012-D1 to T012-D5; Design/Architecture needs the task Ready and a recorded "go". Camera scanning for barcodes stays deferred until after Task 012 |

## Oversight

| Seat | Holder |
| --- | --- |
| Portfolio PM / release auditor | "Codex Portfolio PM - Smart Pantry project thread" (Q-PM, 2026-10-13). Performs independent plan, gate-evidence, residual-risk, development-migration, and release-readiness audits. Implements no product code and holds neither QA seat |
| Claude Delivery Lead | Claude session running daily execution |
| Delegations from the founder | None recorded beyond the Portfolio PM limits in `team-charter.md` |
| Q-TESTACCT (2026-10-13) | Ephemeral non-personal hosted-development test identity for autonomous signed-in verification; see `quality-strategy.md`. Feasibility is checked at Task 008 Design/Architecture; if not possible with supported authentication, one concise escalation. No persistent mailbox is created automatically |

## Work in progress

| Slot | Task | Gate | Owner |
| --- | --- | --- | --- |
| Schema-spanning (limit 1) | None | | |
| Non-schema (limit 1) | None | | |
| Docs-only (no limit) | 012 (Specification draft, docs-only PR) | Specification | Product/UX Designer |

## Locks

| Lock | Holder | Since |
| --- | --- | --- |
| Migration 0007 | RELEASED at Closure (2026-10-13) | |
| Migration 0008 | RELEASED at Closure (2026-10-14) | |
| Migration 0009 | RELEASED at Closure (2026-10-14) | |
| Migration 0010 | RELEASED at Closure (2026-10-15); applied once to hosted development 2026-10-15 17:24 UTC | |
| API contract owner | RELEASED at Closure (2026-10-15; Task 011, `catalog.lookup`); none held. Next free migration number: 0011 (not reserved) | |

The Technical Lead reserves a migration number and names the contract owner at
Design/Architecture. Released at Closure.

## Task 011 decisions (2026-10-15)

| ID | Decision |
| --- | --- |
| T011-D1 (Q-BARCODE) | Founder APPROVED: USDA FoodData Central is the initial provider (Proposed ADR 0002, Accepted at Design/Architecture). A free data.gov key may be obtained later, at Implementation, and must remain server-only. No account or key exists |
| T011-D2 | Founder APPROVED: $0 per month provider budget. Low-cost mass adoption is the product posture; monetization ideas are future research only and authorize no ads, tracking, paid services, or new scope. No paid terms accepted |
| T011-D3 | Portfolio PM ruling under delegation: one shared product-data cache with no household linkage, writable only through a narrow server-side path. The Technical Lead must classify the writer at Design/Architecture and STOP if it is Class B |
| T011-D4 | Portfolio PM ruling under delegation: development migration approval delegated to the Portfolio PM for additive, non-destructive migrations, limited to hosted development; `UPDATE`, `CHECK` on an existing table, destructive statements, or changes to existing policies, grants, or constraints are Class B and stop for the founder |

Go: recorded by the Delivery Lead 2026-10-15 after the founder's rulings; the Specification is Ready. Design/Architecture starts in a fresh session; nothing is reserved yet.

## Task 010 approved decisions (Portfolio PM, 2026-10-14)

| ID | Decision (approved as recommended, with the clarifications) |
| --- | --- |
| T010-D1 (Q-EQUIP) | Hide only when a required equipment type is explicitly marked "Don't have". Unknown required equipment is shown with a label. Optional and preferred equipment add explanatory notes only and never hide or re-rank. An empty equipment list hides nothing. D17 ranking is preserved exactly |
| T010-D2 | Seed the provisional tags for the 12 curated recipes as new rows, labelled project-authored and unreviewed. This does not satisfy or replace the founder's curated-recipe content review gate (D6); no UI or evidence may imply the tags were founder-reviewed |
| T010-D3 | Optional Equipment field for household-authored recipes, with an objective binding split trigger in the design (slice A household equipment and filter first; slice B authoring only if it stays within triggers S1 to S6): if authoring materially expands the critical path or prevents independent shippability, it splits into 010b before implementation grows further |
| T010-D4 | Standard hosted-development delegation for additive, non-destructive migrations. Any `UPDATE`, `CHECK`, destructive statement, or change to existing policies, grants, or constraints is Class B and stops for the founder. Hosted apply still needs the Portfolio PM's approval of the exact prepared package |

## Task 009 approved decisions (founder, 2026-10-13)

| ID | Decision (approved exactly as recommended) |
| --- | --- |
| T009-D1 (Q-FULL) | Fullness-derived amounts are labelled `estimated`; package size is OPTIONAL everywhere and never required to save an item |
| T009-D2 (Q-RECON) | Never prompt for reconciliation. The Review pantry page is reachable only from a normal link the user chooses; no banner, badge, count, notification, or schedule |
| T009-D3 | One task, with the binding split trigger enforced exactly as written (new table, new event type, or a Class B change stops work and splits into 009a and 009b for the founder) |
| T009-D4 | An explicit fullness band on an item with an exact amount and a known package size replaces the amount with the estimate, after the form says so plainly, recorded and undoable |
| T009-D5 | Development migration approval delegated to the Portfolio PM for additive, non-destructive migrations, LIMITED to hosted development: it does not authorize production migration or release, destructive changes, backfills, or changes to existing policies, grants, constraints, or household boundaries. Any such change is Class B and must stop for the founder |

Go decision: recorded by the Delivery Lead 2026-10-13; Task 009 proceeds to Design/Architecture. Stop and escalate if the split trigger fires, the migration becomes Class B, or a new founder-level decision appears.

## Recorded approvals

Hosted development migration approvals by the Portfolio PM (Class A only, and only
where the task specification delegates it) are recorded here before the Release
Manager applies. Class B approvals by the founder are recorded here too.

| Date | Task | Migration | Commit SHA | Class | Approved by | Rollback tested |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-10-13 | 008 | 0007 | `eca74cb` | A (claimed, superseded: migration rewritten) | Portfolio PM: WITHHELD. Reason: QA-2 integrity gap (direct authenticated writes could forge a cook or an undo); QA reopened after a production-code change | Yes (local) |
| 2026-10-13 | 008 | 0007 | `429f651` (tested lineage through `17cb3db`; head `d2cdfea` is tests and docs only) | A | Codex Portfolio PM - Smart Pantry project thread | Yes, locally |
| 2026-10-13 | 009 | 0008 | `0c4f41d`; forward blob `e6ced601f079857ca49459b02a05290108f9e100`, rollback blob `924489d05d0e4b828e79fbc3099a33ee60c68b47`, migrations tree `d0b640109f5e978ed168bedce6aaa6d14917d81a` | A | Portfolio PM: APPROVED for hosted development only (details below) | Yes, locally (14 tests: additive scan, catalog and row diff over a database holding Task 008 cooks, down then up, double apply and double rollback, injected failures at three points, authorization on the new columns, Task 008 integrity triggers still hold) |
| 2026-10-14 | 010 | 0009 | Product commit `fdc95af` (CI run 38591763050 passed; docs-only commits follow); forward blob `3e5dfc3671709ac5e43b632516612d9582803991` (SHA-256 `05ddc3cf34be6827ec87754b4ce64892e7c27d7adf4bd7f72eb52efdef774132`), rollback blob `3b31979e8d1edfc39e83f5e1db6a3d5ad2590ad0` (SHA-256 `e7c3a11a012f5c8f44e7c2eac2e5775ccf204af44a80df3bafea3dbfba6a053b`) | A | Portfolio PM: APPROVED, Class A, hosted-development only. One-time application of exactly these blobs through the direct connection in one transaction after the read-only preflight; stop without retry or repair on any unexpected result; the rollback is NOT run on hosted unless the Portfolio PM directs it. The PM independently reviewed the package and SQL (three new tables with their own constraints, policies, grants, and seed rows; no existing row or object mutation; no Class B statement). Gate 6 follows on the direct connection and a confirmed Session pooler; transaction-mode pooling is NOT tested or used (R7); no VoiceOver (R6); the founder's D6 curated-tag review stays open | Yes, locally |
| 2026-10-15 | 011 | 0010 | `ba989eb` (migration files unchanged since the first Implementation commit; blobs `0010_catalog.sql` `44e5b8e98808f82d0d7aa1e79f65efc82f061aca` (SHA-256 `ad96cb08…`), `0010_catalog.down.sql` `24ab98770760ee58f6367b38534f03f5c2b447fc` (SHA-256 `c2f318cd…`)) | A (three new tables, three new `private` functions with an empty EXECUTE grant list, one foreign key to `households`; independent Technical Lead review: Class A) | Portfolio PM, hosted development only, under T011-D4; approved BEFORE the apply | Yes (local: down, up, twice; three injected failures) |

## Migration 0008 approval scope (2026-10-13)

Approved by the Portfolio PM as Class A for the hosted development project only, under the founder's T009-D5 delegation (additive, non-destructive migrations on hosted development; not production migration or release, destructive changes, backfills, or changes to existing policies, grants, constraints, or household boundaries). It does not authorize production or multi-household hardening, and it is void if migration 0008, product, API, domain, or client code, authorization behavior, or the database design changes.

- Grant interpretation (design A13): the one new column-level `UPDATE` grant is accepted as a Class A addition because it applies only to the four newly added columns and changes no existing table or column privilege. It must not become a table-level grant.
- Accepted residual risk, for Phase 2 hosted development only: an authenticated member using direct SQL can store an invalid package size for their own household (the database does not constrain the values; every supported write path validates). Low. Not approval for production or multi-household hardening.
- Rollback: `0008_package_size.down.sql` is tested locally only; it is not run on hosted without a further Portfolio PM approval.

Audited lineage (void if any change; check before apply with `git rev-parse <candidate>:<path>`):

| Item | Git object at `0c4f41d` |
| --- | --- |
| `0008_package_size.sql` | blob `e6ced601f079857ca49459b02a05290108f9e100` |
| `0008_package_size.down.sql` | blob `924489d05d0e4b828e79fbc3099a33ee60c68b47` |
| `packages/database/migrations/` | tree `d0b640109f5e978ed168bedce6aaa6d14917d81a` |
| `packages/domain/src` | tree `b4260759f7c83edb8df3cd7758af7eedabcac7a8` |
| `packages/api/src` | tree `23ee064c08d0b8219dae6abb429d16e1b3cb6b2d` |
| `packages/database/src` | tree `2a30286c496ff8575b6e84e2f2dc77677e441129` |
| `apps/web/app` | tree `550649b9fcbf09a21bd8be12e2704a03f4a72dbf` |
| `apps/web/components` | tree `7b2596b4dcad1a42c296b6bf1e4e970686c61da9` |
| `apps/web/lib` | tree `e598cb79b9b4873e1a1d0c48a714e71270ff99e0` |

## Task 009 focused delta audit (Portfolio PM, 2026-10-14)

APPROVED WITH DOCUMENTATION CORRECTIONS. The product lineage is RENEWED at product commit `ff88105` with these trees (void if any change):

| Item | Git object at `ff88105` |
| --- | --- |
| `packages/api/src` | tree `3c6bcf1b75b5dc3c5456c04d8ec9be0afa7a45f1` |
| `packages/domain/src` | tree `a214c172fa1c4e624eb8d3b9b24580e3c882478b` |
| `apps/web/components` | tree `16d9342a795686d82b12ec25d62383bb6bf9d72a` |

The migration approval remains valid because these are unchanged: forward blob `e6ced601f079857ca49459b02a05290108f9e100`, rollback blob `924489d05d0e4b828e79fbc3099a33ee60c68b47`, migrations tree `d0b640109f5e978ed168bedce6aaa6d14917d81a`. Defect 7.6 is CLOSED: the final hosted evidence shows all covered pantry mutations return `CONFLICT BUSY` after about five seconds, write nothing, leave the row unchanged, and succeed after release, on the direct connection and a confirmed Session pooler. Carried: R6 (founder-accepted missing manual VoiceOver evidence, not a pass; no further VoiceOver session to be requested), the accepted Low direct-SQL package-size risk, R1 to R5, R4 hardening before beta or multi-instance deployment, `H-R1-3`, and the Technical Lead's Low note that `lock_timeout` stays active for the rest of the transaction (accepted for hosted development because the covered transactions have no later expected blocking row lock; reconsider if another lock is added). Do not merge PR 4, release the locks, mark Task 009 Done, or start Task 010 before the final Portfolio PM Closure audit.

## Migration 0007 approval scope (2026-10-13)

Approved by the Portfolio PM as Class A for the hosted development project only. It does not authorize a production migration, a production release, a destructive change, or closure of any founder-only gate.

Audited lineage (the approval is void if any of these change):

| Item | Git object at `429f651` and at head `d2cdfea` (identical) |
| --- | --- |
| `packages/database/migrations/` | tree `7e56c74453623a04513b9e093192bfd24bc1b39c` |
| `0007_cooking.sql` | blob `273b7b7547d42d9d815d4293d8ee57a1472ecd9b` |
| `0007_cooking.down.sql` | blob `ebe0a5cccc67d41c52ed3c5a78507d1bf1a820ee` |
| `packages/domain/src` | tree `c4bf90d37cf6ae522f397dfbe4c6e4dd93d425aa` |
| `packages/api/src` | tree `fd4f67735210f59c6847477538118317e024dfad` |
| `packages/database/src` | tree `65400d17ae7861dcf9e2b23dda5a5e041810ecef` |
| `apps/web/app` | tree `fa057f9e489d89f8ca4c821259f85e3bfc1e42b5` |
| `apps/web/components` | tree `02fa64d509fcc1bc400598abcf0adee4e62dfb60` |
| `apps/web/lib` | tree `d377a0f839660db47a8d988b12b6fb67f776aec9` |

Check before Hosted Verification: for each path, `git rev-parse <candidate commit>:<path>` must equal the value above. The approval is void if migration 0007, product code, API code, domain code, client code, authorization behavior, or the database design changes. Documentation-only approval recording and an ordinary merge commit do not void it while those hashes stay identical.

## Accepted residual risks (hosted development, Phase 2)

Accepted by the Portfolio PM on 2026-10-13 as accepted residual risks, not as resolved defects. Details and reproductions are in the task file, "Design reopened: database-enforced cook integrity".

| ID | Risk | Disposition |
| --- | --- | --- |
| R1 | A caller who controls a raw SQL transaction can force the deferred commit-time check early (`SET CONSTRAINTS ... IMMEDIATE`) and re-edit the pantry afterward | ACCEPTED for Phase 2 hosted development. Outside the supported product path; crosses no household boundary |
| R2 | After commit, a member can still edit their own household's pantry rows and insert events directly; a raw-SQL undo does not enforce "latest event" | ACCEPTED. Pre-existing Task 004 architecture, not introduced by 0007 |
| R3 | Events are caller-written, so cook events can be fabricated, two cooks can claim one transition, and a cook can claim an old consume event | ACCEPTED. Pre-existing own-household limitation; crosses no household boundary |
| R4 | Pantry and cook events are ordered by the application clock (millisecond resolution) with `created_at` then random `id` as tiebreaks: two events of one item in the same millisecond, or clock skew between several application instances, can order events differently from the real serialization | ACCEPTED as a Low, development-only residual risk (Portfolio PM, 2026-10-13). Hardening REQUIRED before beta or any multi-instance deployment: database-assigned monotonic per-item ordering (a sequence or equivalent). A consistent final `id` tiebreak in the pantry orderings is a stop-gap only, because a random `id` is not a real ordering. Not started inside Task 008 |
| R5 | H4 steps 11 to 13 (confirm, change-and-undo link, undo) have no database-verified screen-reader evidence; two prepared sessions left no cooking record | ACCEPTED by the founder, 2026-10-13, and preserved by the Portfolio PM final audit as an accepted residual risk, NOT a test pass; no further H4 run is requested. Compensating evidence is automated only (hosted Chrome pass, API tests). A database-verified VoiceOver repeat would close it |
| R6 | Task 009 manual VoiceOver pass of the Review pantry page was NOT run | ACCEPTED by the founder, 2026-10-14, as missing manual accessibility evidence, NOT a pass. Automated keyboard, axe, labeling, focus, and alert evidence stands. The founder will not be asked for another VoiceOver check. Does not cover hosted defect 7.6 |
| R7 | The Task 009 hosted concurrency checks ran through the direct connection and the Session pooler (port 5432) only; the transaction-mode pooler (port 6543) was NOT tested | ACCEPTED by the Portfolio PM for the current scope (final Closure audit, 2026-10-14): direct and Session-pooler verification is sufficient for Task 009. Transaction-mode pooling is untested and MUST be tested before any deployment that uses it (the app's own connection uses `prepare: false` for that reason) |
| L-010-1 | Task 010: the database does not cap a recipe version at 20 equipment requirements and does not stop a household member from adding a requirement row to an OLDER version of their own recipe by direct SQL (insert-only pattern, same as `recipe_ingredients`/`recipe_steps`; `recipe_equipment` has no UPDATE or DELETE grant) | ACCEPTED by the Portfolio PM at the Task 010 Closure audit (PASS, 2026-10-14) as a Low residual risk (own household only; the API and domain validate every supported write path); related to `H-R1-3`; a database limit is a later, separately approved hardening |
| L-011-1 | Task 011: cache hits cost no provider budget, so a signed-in member can issue unlimited cache-only lookups (one indexed read each); general request throttling for the app is not part of Task 011 | Low; carried, not accepted as closed; revisit with app-wide throttling | Portfolio PM acknowledged 2026-10-15 |
| L-011-2 | Task 011: the per-household cap (30 per hour) and the global budget (500 per hour) count provider calls, not outcomes, so a household can spend its cap on misses; the manual fallback covers it | Low; carried | Portfolio PM acknowledged 2026-10-15 |
| L-011-3 | Task 011: true parallel counter behavior cannot be proven in CI (the test database serializes queries). It WAS proven on hosted development (12 connections on 12 backends, 3 rounds, no overshoot); CI remains a single-connection proof | Low; closed for the hosted environment tested, CI limitation remains | Portfolio PM acknowledged 2026-10-15 |
| L-011-4 | Task 011: catalog rows are readable by every signed-in user, so row presence and the hour-truncated observed time reveal that some household looked a barcode up in that hour (never which one); counter rows are not readable by any API role | Low; carried | Portfolio PM acknowledged 2026-10-15 |

## HARDENING FOLLOW-UP (required before production or broader release)

R1 to R3 MUST be reconsidered before any production release or any broader multi-member-household release. That review must decide one of: route pantry and event writes through invariant-preserving database functions; add protections to existing tables through a founder-approved Class B migration; or explicitly accept the production risk. This work is NOT part of Task 008 and must not be started inside it. Tracked as `H-R1-3` in `phase-2-plan.md`.

## Human release gates

| Gate | State | Owner |
| --- | --- | --- |
| Founder review of the 12 curated recipes (D6) | OPEN. Not performed. No agent may mark it complete | Founder |
| Final product name, trademark, domain, app-store clearance (D12) | OPEN | Founder |
| Items under "Needed before public launch" in `../product/open-questions.md` | OPEN | Founder |

## Task board

| No. | Task | Gate | State |
| --- | --- | --- | --- |
| 001 to 007 | Phase 0 and Phase 1 | Closure | Done |
| 008 | Confirmed post-cooking pantry deductions | Closure | Done (2026-10-13, merged as `f870a5a`) |
| 009 | Fullness bands and reconciliation | Closure | Done (2026-10-14, merged as `6b47ec2`) |
| 010 | Equipment inventory and recipe filtering | Closure | Done (2026-10-14, merged as `8533040`) |
| 011 | Barcode-assisted entry | Closure | Done (2026-10-15, merged as `7437dd6`) |
| 012 | Mobile client foundation | Specification | Draft (2026-10-15, Specification drafted, awaiting independent Technical Lead review and founder decisions T012-D1 to T012-D5; `../tasks/012-mobile-client-foundation.md`) |
| 013 | Mobile offline read cache | | Proposed |
| 014 | Generic shopping-list export | | Proposed |
| 015 | AI-guided suggestions | | Proposed |
| 016 | Permitted recipe import | | Proposed |
| 018 | Phase 2 closure and beta-readiness review | | Proposed |
| 019 | Shopping-list add idempotency (follow-up) | | Proposed |
| 017 | Bought items to pantry | | Backlog candidate, outside Phase 2. Default: defer pending beta evidence |

Details, dependencies, and sequencing: `phase-2-plan.md`.

## Open follow-ups from Phase 1

- Single unexplained `recipes.list` error on a cold first load (Task 007); check
  the server log for `trpc error path=recipes.list` if it recurs.
- No idempotency key on "add to shopping list". Open until Task 019 closes with its
  own evidence; Task 008 covers the deduction endpoint only.
- Manual screen-reader pass never run (required on mobile).
- Bought items to pantry: backlog Task 017, deferred.
- HARDENING `H-R1-3`: reconsider R1 to R3 before production or multi-member release (see "HARDENING FOLLOW-UP" above). Not part of Task 008.
- From Task 008: pantry amounts typed without a unit (for example "6") show as "has no amount" in cooking and matching messages (Task 006 behavior, QA-4). QA-2 (a member forging a cook or an undo by direct writes) was reclassified Medium by the Portfolio PM audit and is resolved for the named cases by database integrity triggers; residual risks R1 to R3 (forcing the commit-time check early with `SET CONSTRAINTS`, direct pantry and event edits after commit, caller-written events) are recorded in the task file for the Portfolio PM to accept or to escalate to a Class B change. True-parallel concurrency, lock timeouts, clock-skew ordering, and the Postgres version needed for `xid8` are Hosted Verification items.
- Latent defect fixed in Task 008 (T008-IA1): a failed procedure used to commit its partial writes; it now rolls back. No other procedure was found to depend on the old behavior.

## Gate transition log

| Date | Task | From | To | Owner | Approver | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-10-13 | Governance | n/a | Drafted | Delivery Lead | Founder (pending) | `docs/delivery/` files, commit `42877e0` |
| 2026-10-13 | Governance | Drafted | Corrected | Delivery Lead | Portfolio PM audit passed | Commit `117fdf1`, CI run 38407848670 |
| 2026-10-13 | Governance | Corrected | Scoped decision IDs added | Delivery Lead | Founder (instruction) | Commit `4604242`, CI run 38414429822 |
| 2026-10-13 | Governance | Corrected | Accepted and merged | Delivery Lead | Founder (Q-PLAN approved by instruction), Portfolio PM audit | PR 1 merged as `80fe5ba`, CI run 38414910283 |
| 2026-10-13 | 008 | n/a | Intake | Delivery Lead | Technical Lead seat (reviewer subagent) | Classified schema-spanning, no external provider; founder triggers: privacy, inventory mutation |
| 2026-10-13 | 008 | Intake | Specification (drafted) | Product/UX Designer (author session) | Technical Lead seat (independent reviewer subagent): Pass with changes, all 12 findings resolved | `../tasks/008-confirmed-cooking-deductions.md`, "Specification review" |
| 2026-10-13 | 008 | Specification | Design/Architecture | Product/UX Designer; Delivery Lead records go | Technical Lead seat (review resolved), founder (T008-D1 to T008-D3 approved), Portfolio PM (T008-A11 and T008-A13 corrections incorporated) | Task file, status Ready |
| 2026-10-13 | 008 | Design/Architecture | Implementation | Technical Lead seat (design note) | Independent QA reviewer (testability): Pass with changes, 10 findings resolved | Task file "Design note" and "Design review"; Q-TESTACCT feasible; migration 0007 and contract owner locked |
| 2026-10-13 | 008 | Implementation | Implementation (review fixes) | Domain/API Engineer, Client Engineer (author session) | Technical Lead reviewer session (did not write the code): Approve with changes, 8 findings, required ones fixed in commit after `dd6fad4` | Task file "Implementation status"; local `pnpm check`, `pnpm test`, `pnpm build`, Playwright green |
| 2026-10-13 | 008 | Implementation | Independent QA | Domain/API Engineer, Client Engineer | Technical Lead reviewer session: Approve (re-verified after fixes) | Fresh local run: `pnpm check`, `pnpm test` (303, 37, 181, 104), `pnpm build`, Playwright 17 passed |
| 2026-10-13 | 008 | Independent QA | Hosted Verification (blocked) | Independent QA owner session | Separate Technical Lead reviewer session: Approve with changes (made); Release Manager completeness check passed | Task file "Independent QA" and "Gate 5 sign-off"; QA found no Critical, High, or Medium findings; hosted items H1 to H7 open |
| 2026-10-13 | 008 | Hosted Verification (blocked) | Design/Architecture (reopened) | Portfolio PM audit | Portfolio PM: approval of migration 0007 WITHHELD; QA-2 reclassified Medium; QA reopened at the final product commit | Task file "Design reopened: database-enforced cook integrity"; migration 0007 rewritten (additive, never applied) |
| 2026-10-13 | 008 | Design/Architecture (reopened) | Implementation (reopened) | Technical Lead seat (design amendment) | Independent Technical Lead reviewer (fresh session): Design Approve after wording fixes, Implementation Approve; Class A confirmed | Task file "Design reopened" and "Design review 2"; commit `1b9841c` plus doc fixes |
| 2026-10-13 | 008 | Implementation (reopened) | Independent QA (reopened), passed | Independent QA owner session (reran everything at `429f651`; QA tests at `17cb3db`) | Separate Technical Lead reviewer session: Approve with changes (made); Release Manager completeness check passed (second pass) | Task file "Independent QA" and "Gate 5 sign-off (reopened QA)"; forced rerun: check, test (324, 96, 223, 113), build, Playwright 17 |
| 2026-10-13 | 008 | Independent QA (reopened), passed | Awaiting Portfolio PM approval | Release Manager seat | Portfolio PM (requested, not yet given) | Request: approve or refuse 0007 as Class A and accept or reject R1 to R3 |
| 2026-10-13 | 008 | Awaiting Portfolio PM approval | Hosted Verification preparation | Release Manager seat | Portfolio PM: migration 0007 APPROVED as Class A (hosted development only); R1 to R3 accepted for Phase 2 hosted development | "Migration 0007 approval scope" and "Accepted residual risks" above |
| 2026-10-13 | 008 | Hosted Verification preparation | Hosted Verification (waiting, not started) | Release Manager seat | Not applicable yet | Pull request 2 opened as a draft; CI run 38438044004 green at `39fb9f5`; lineage hashes identical to `429f651`; credentials absent from the environment, so the founder is asked for one setup step |
| 2026-10-13 | 008 | Hosted Verification preparation | Hosted Verification, FAILED, back to Implementation | Release Manager seat | Independent reviewer session agreed with the failure (Done not supported) | Migration 0007 applied; sections 4, 6, 7, 8 run; HV-1 High, HV-2 Low; cleanup exact; `../tasks/008-hosted-verification-record.md` |
| 2026-10-13 | 008 | Hosted Verification, FAILED, back to Implementation | Implementation, Independent QA, Hosted Verification rerun (conditional) | Domain/API Engineer; Release Manager seat | Portfolio PM decision; Technical Lead reviewer: Approve; Independent QA reviewer: conditional | HV-1 fixed in `f6f1067`; `../tasks/008-hosted-verification-record-rerun.md`; pooler check and screen reader outstanding |
| 2026-10-13 | 008 | Hosted Verification rerun (conditional) | Closure (evidence prepared) [SUPERSEDED by the next row: Closure was not legitimately reached] | Release Manager seat; Delivery Lead | Portfolio PM: pooler credential handling acceptable, H4 supplied; Independent QA review of the closure evidence | Pooler comparison identical on both connections; H4 13 of 13; cleanup exact; `../tasks/008-hosted-verification-record-rerun.md`, `../tasks/008-h4-voiceover-checklist.md` |
| 2026-10-13 | 008 | Closure (evidence prepared) | Hosted Verification, incomplete | Release Manager seat | Independent QA review of the H4 rerun done: valid finding, no harness artifact; Gate 6 does not pass | The dedicated rerun of H4 steps 11 to 13 found 0 cooking records after the observer's action, twice; steps 11 to 13 not certified; `../tasks/008-hosted-verification-record-rerun.md` |
| 2026-10-13 | 008 | Hosted Verification, incomplete | Closure (evidence complete), H4 steps 11 to 13 risk accepted | Delivery Lead | User: "I accept the risk" | Records `../tasks/008-hosted-verification-record-rerun.md`, `../tasks/008-h4-voiceover-checklist.md`; not Done until audit, merge, CI on the merge commit |
| 2026-10-13 | 008 | Closure (evidence complete) | Closure (audit recorded; merge pending) | Delivery Lead | Portfolio PM final audit: APPROVED for merge readiness; founder accepted R5 | Evidence `../tasks/008-hosted-verification-record-rerun.md`; CI green on `d0bf248` (run 38480834744) |
| 2026-10-13 | 008 | Closure (audit recorded; merge pending) | Done | Delivery Lead | Release Manager completeness; Portfolio PM final audit approved | Pull request 2 merged as `f870a5a`; CI run 38483085151 green on the merge commit; locks released; Task 009 not started |
| 2026-10-13 | 009 | n/a | Intake | Delivery Lead | Technical Lead seat (independent review pending) | Classified schema-spanning, no external provider; founder triggers: uncertainty and safety, private-beta inventory accuracy; depends on Task 008 (Done); no migration reserved; `../tasks/009-fullness-bands-and-reconciliation.md` |
| 2026-10-13 | 009 | Intake | Specification (drafted) | Delivery Lead | Technical Lead seat: Pass with changes (independent review), four changes made | Binding split trigger added; Class A/B and revertibility notes; D7 and no-provider guards; Q-FULL and Q-RECON defaults restated; `../tasks/009-fullness-bands-and-reconciliation.md` |
| 2026-10-13 | 009 | Specification (drafted) | Design/Architecture | Delivery Lead (records go) | Founder: T009-D1 to T009-D5 approved exactly as recommended | Decisions below; delegation limited as stated; split trigger enforced as written |
| 2026-10-13 | 009 | Design/Architecture | Design/Architecture (design note written; reviews pending) | Technical Lead seat (design note author session) | Pending: independent Technical Lead design review; Independent QA testability review | Split trigger does not fire; migration 0008 and the contract owner reserved; Class A expected |
| 2026-10-13 | 009 | Design/Architecture | Implementation | Technical Lead seat (design note); Domain/API Engineer, Client Engineer | Independent Technical Lead and Independent QA testability reviewers: Approve with changes (all made), then confirmed | Design note section 11 (A1 to A15); migration 0008 and the contract owner reserved |
| 2026-10-13 | 009 | Implementation | Independent QA, passed; awaiting Portfolio PM approval | Domain/API Engineer, Client Engineer; Independent QA | Separate Technical Lead reviewer: code review Approve with changes (made); Gate 5 Approve with changes (made) | Task file 'Independent QA' and 'Gate 5 sign-off'; QA-1 to QA-6 dispositions; product code `0c4f41d` |
| 2026-10-13 | 009 | Awaiting Portfolio PM approval | Hosted Verification (starting) | Release Manager seat | Portfolio PM: migration 0008 APPROVED as Class A, hosted development only | Approval package `../tasks/009-migration-0008-approval-package.md`; blobs, grant interpretation, accepted Low residual risk, and rollback evidence in "Migration 0008 approval scope" above; CI green on PR 4 head `2aa5f95` (run 38490936720) |
| 2026-10-14 | 009 | Hosted Verification | Implementation (reopened) | Release Manager seat; Domain/API Engineer | Portfolio PM: lock timeout is a blocking product defect; founder: VoiceOver pass not required (risk accepted, not a pass) | Defect 7.6 on direct and Session pooler (BUSY 0 of 3, applied after ~8.2 s); fix `ff88105`; migration blobs unchanged |
| 2026-10-14 | 009 | Implementation (reopened) | Awaiting Portfolio PM delta audit | Domain/API Engineer, Client Engineer; Independent QA; Release Manager seat | Technical Lead: Approve; Independent QA: no findings above Info; Gate 5 approver: Approve with changes (made) | Final serial hosted rerun on direct and Session pooler passes; lock timeout verified (BUSY at ~5.5 s, nothing written, retry succeeds); `../tasks/009-hosted-verification-record.md`, `../tasks/009-delta-audit-package.md` |
| 2026-10-14 | 009 | Awaiting Portfolio PM delta audit | Closure review (next) | Delivery Lead | Portfolio PM: focused delta audit APPROVED with documentation corrections; product lineage renewed at `ff88105` (trees above); defect 7.6 CLOSED; R6, accepted Lows, and the `lock_timeout` Low note carried | `../tasks/009-delta-audit-package.md`, `../tasks/009-hosted-verification-record.md`; CI green on PR 4 head `c3492bd` (run 38508523049); the Task 008 section 7 pooler rows were found stale (a leftover hard-coded line, and rows that did not record the connection); section 7 was rerun on both modes with self-evidencing rows, both pass with identical outcomes, and the hosted record is reconciled |
| 2026-10-14 | 009 | Closure review (next) | Closure package prepared (not Done) | Delivery Lead | Release Manager completeness check: complete with corrections (made); final Portfolio PM Closure audit pending | Task file last section "Closure package (2026-10-14)"; CI green on PR 4 heads `c3492bd` (run 38508523049) and `d8d07fa` (run 38575549170); locks held, PR 4 unmerged, Task 010 not started |
| 2026-10-14 | 009 | Closure package prepared (not Done) | Final Portfolio PM Closure audit PASSED; merge sequence | Delivery Lead | Portfolio PM: Closure audit PASS; R1 to R7 and `H-R1-3` retained exactly as documented; R6 remains founder-accepted missing VoiceOver evidence (no further VoiceOver run); R7 accepted for the current scope | Task file "Closure package (2026-10-14)"; PR 4 head `06ceda7` run 38576650762 passed; product trees and migration blobs re-checked identical to the renewed lineage |
| 2026-10-14 | 009 | Closure review (final audit passed; merged) | Done | Delivery Lead | Portfolio PM final Closure audit: PASS (R1 to R7 and `H-R1-3` retained; R6 founder-accepted missing VoiceOver evidence; R7 accepted for the current scope) | PR 4 merged as `6b47ec2`; CI run 38580466377 green on the merge commit; migration 0008 and the API-contract-owner locks released; Task 010 named next, not started |
| 2026-10-14 | 010 | n/a | Intake | Delivery Lead | Technical Lead seat (independent review pending) | Classified schema-spanning, no external provider; founder triggers: content (curated recipes unreviewed) and product scope; depends on 005 and 006 (Done); no migration reserved; `../tasks/010-equipment-inventory-and-recipe-filtering.md` |
| 2026-10-14 | 010 | Intake | Specification (drafted) | Delivery Lead | Technical Lead seat: Pass with changes (independent review), six changes made | Stop conditions for recipe_versions and curated rows, curated tag provenance, any-of question answered, unset distinct from lacking, pre-ranking exclusion leaving D17 unchanged, not a safety claim; `../tasks/010-equipment-inventory-and-recipe-filtering.md` |
| 2026-10-14 | 010 | Specification (drafted) | Specification (reviewed; awaiting founder decisions) | Delivery Lead | Technical Lead seat: Pass with changes (independent Specification review), six changes made | Tags corrected for X-or-Y notes, measurable criteria, independent filters with new response fields, copy provenance, policy and grant sketch, D4 reframed as the standard delegation line |
| 2026-10-14 | 010 | Specification (reviewed) | Design/Architecture (design note written; reviews pending) | Technical Lead seat (design note author session) | Portfolio PM: T010-D1 to T010-D4 approved with clarifications. Pending: independent Technical Lead design review; Independent QA testability review | Split trigger does not fire; objective authoring trigger S1 to S6 defined; migration 0009 and the contract owner reserved; Class A expected |
| 2026-10-14 | 010 | Design/Architecture (design note written; reviews pending) | Implementation | Technical Lead seat (design note); Domain/API Engineer, Client Engineer | Independent Technical Lead design review: Approve with changes (no Critical or High); Independent QA testability review: Approve with changes (no Critical); all changes made as amendments A1 to A15 | Split trigger does not fire; Class A boundary confirmed; objective authoring trigger S1 to S6 tightened; no founder decision reopened |
| 2026-10-14 | 010 | Implementation | Implementation complete; Independent QA and Technical Lead code review done (changes made); awaiting Portfolio PM decision on the migration package | Domain/API Engineer, Client Engineer | Technical Lead code review (independent): Approve with changes (no Critical or High); Independent QA (Gate 5): Pass with changes (no Critical or High); all changes made, including a keyboard-focus fix in the Preferences equipment section | Split trigger S1 to S6 did not fire; AC20 hosted Chrome pass (keyboard, focus ring, contrast) still pending Gate 6; migration 0009 NOT applied |
| 2026-10-14 | 010 | Implementation (complete; Gate 5 passed with changes) | Hosted Verification (passed; historical row: at that time the Closure audit had not been done) | Release Manager (apply and verification), Independent QA (evidence review) | Portfolio PM: migration 0009 approved (Class A, hosted development); Independent QA review of the hosted evidence: Pass with changes (no Critical or High; two Mediums fixed with extra evidence) | Applied once; Gate 6 on direct and Session pooler; signed-in Chrome pass incl. keyboard, focus, contrast in light, dark, and mobile; no transaction-mode pooling (R7); no VoiceOver (R6); curated tags still unreviewed (D6 open) |
| 2026-10-14 | 010 | Hosted Verification (passed) | Closure (audit PASS; merge pending) | Delivery Lead; Portfolio PM audit | Portfolio PM Closure audit (Gate 7): PASS after one consolidated correction pass (Closure package rewritten to the 11-section format; stale statements corrected; PR #7 title and description corrected; hosted-record appendix added; residual L-010-1 recorded) and an independent Release Manager completeness check (Complete with corrections; two Medium contradictions and four Low items, all fixed). R1 to R7 and `H-R1-3` retained exactly (R6 founder-accepted missing VoiceOver evidence, not a pass; R7 blocks only transaction-mode deployment); D6, D12 and the pre-launch items remain OPEN; no text implies the curated tags were reviewed | Not Done: PR #7 is a draft and unmerged; locks held; Task 011 not started. Pass requires the merge sequence, green CI on the merge commit, and the Done recording to be completed under a recorded merge authority |
| 2026-10-14 | 010 | Closure (audit PASS; merge pending) | Done | Delivery Lead | Release Manager completeness check (Complete with corrections, made); Portfolio PM Closure audit PASS; founder authorization to complete the closure chain | PR #7 (final head `947dd3c`, run 38625462248 passed) merged with merge commit `8533040`; CI on the merge commit passed (run 38630838148); the migration 0009 and API-contract-owner locks released (next free migration number 0010); R1 to R7, `H-R1-3`, and L-010-1 retained unchanged; D6, D12 and the pre-launch items remain OPEN; migration 0009 was applied once earlier (not reapplied, not rolled back); Task 011 named next, not started |
| 2026-10-14 | 011 | n/a | Intake | Delivery Lead | Technical Lead seat: independent Intake review Pass with changes (all made) | Classified schema-spanning (expected Class A, new cache table), external provider YES (none selected, no capability assumed), founder triggers: provider/contract, cost (D9), privacy; binding split trigger proposed; no lock reserved; no code, migration, provider account, or hosted data touched |
| 2026-10-14 | 011 | Intake | Specification (drafted) | Delivery Lead (Product/UX Designer role) | Founder authorized the Intake merge (PR #9, merged as `35351e9`) and Specification research and drafting only; independent Technical Lead Specification review: Pass with changes (no Critical or High; four Medium, five Low, all made: privileged write path named as a Technical Lead architecture decision and possible Class B, split trigger extended, rate-limit atomicity and 429 circuit breaker, OFF attribution, sample caveats, stale WIP row, AC wording) | Provider comparison (USDA FoodData Central, Open Food Facts, UPCitemdb, Go-UPC, Barcode Lookup unverified) from the providers' own pages; Proposed ADR 0002; AC1 to AC17; decision package T011-D1 to T011-D4 with defaults and alternatives; no account, key, lock, schema change, or code |
| 2026-10-15 | 011 | Specification (drafted; reviewed) | Specification (approved; Ready) | Delivery Lead (records go) | Independent Technical Lead Specification review (Pass with changes, made); founder: T011-D1 and T011-D2 approved; Portfolio PM under delegation: T011-D3 and T011-D4 | Rulings recorded above; ADR 0002 stays Proposed until Design/Architecture; Design/Architecture, locks, key, and migration NOT started |
| 2026-10-15 | 011 | Specification (approved; Ready) | Specification merged to main (Ready; Design/Architecture not started) | Delivery Lead | Founder authorized merging PR #10 after green CI | PR #10 (final head `bc8c521`, run 38730361521 passed) marked ready and merged with merge commit `83611e5`; CI on the merge commit passed (run 38731131596); no provider account or key, no lock, no migration, no code; Design/Architecture starts in a fresh session |
| 2026-10-15 | 011 | Specification (merged; Ready) | Design/Architecture (design note written and independently reviewed; Independent QA testability review pending) | Technical Lead seat (design note author session) | Independent Technical Lead reviewer (fresh session): CLASS A, Pass with changes (no Critical or High; six Medium, five Low, one informational, all made) | Shared-cache writer: three `private` SECURITY DEFINER functions with an empty EXECUTE grant list on the existing privileged connection; split trigger does not fire; migration 0010 and the contract owner reserved after the verdict; ADR 0002 stays Proposed until the gate is approved; no provider account or key, no code, nothing applied to hosted |
| 2026-10-15 | 011 | Design/Architecture (design note merged; QA review pending) | Design/Architecture (QA testability review done; awaiting gate approval) | Technical Lead seat; Independent QA owner session | Independent QA (fresh session): Pass with changes (no Critical; 2 High, 10 Medium, 11 Low, all made); AC wording amendments M5 and M6 (no scope, privacy, or cost change) recorded for Portfolio PM acknowledgment | PR #12 merged as `1b832f3`, CI run 38738494822 passed; PR #13 (QA amendments) merged as `cc774b7`, CI run 38741118460 passed; design note section 13; implementation and key NOT authorized; ADR 0002 stays Proposed until the gate approval |
| 2026-10-15 | 011 | Design/Architecture (QA review done; awaiting gate approval) | Implementation (code complete; reviews done and corrected; CI green) | Domain/API Engineer seat (implementation session) | Portfolio PM approved the gate, accepted ADR 0002, acknowledged L-011-1 to L-011-4, the 500 per hour global budget, the AC wording amendments, and the Gate 6 cleanup method; PR #14 merged as `35a80bf`, CI run 38744346730 passed. Independent Technical Lead and QA reviews of the Implementation: Pass with changes (made) | FDC `X-Api-Key` preflight passed with the public demo key; migration 0010, adapter, lookup, API, web flow and tests built; draft PR #15; task file section 14 |
| 2026-10-15 | 011 | Implementation (code complete; reviews done and corrected; CI green) | Hosted Verification (passed on the Session pooler; direct-connection variant not yet run) | Release Manager seat | Portfolio PM approved the exact Class A migration 0010 package for hosted development BEFORE the apply (recorded above); Technical Lead and QA recheck of the adapter fix found by the real-key run: Pass and Pass with changes (made) | Migration 0010 applied once 17:24 UTC (Session pooler); exact delta; 30 behavior checks; true-parallel probe 8 of 8; hosted API 34 of 34; Chrome pass 27 of 27; real-provider hosted-path lookup 13 of 13; exact cleanup; credentials removed; secret scans clean; record `../tasks/011-hosted-verification-record.md` |
| 2026-10-15 | 011 | Hosted Verification (passed on the Session pooler; direct variant not run) | Hosted Verification (passed; decision-ready for the Closure audit) | Release Manager seat | Closure audit finding: the design checklist (task file section 10) requires real lookups on both a direct connection and a Session pooler, so the earlier record that called the direct variant unnecessary was wrong and is corrected; stale task header and status wording reconciled | The real-provider hosted-path lookup was run on the direct connection (13 of 13, exact cleanup, secret scans clean, credentials removed); the corrected package awaits a fresh Portfolio PM Closure audit; PR #15 unmerged |
| 2026-10-15 | 011 | Hosted Verification (passed; decision-ready for the Closure audit) | Done | Delivery Lead | Portfolio PM Closure audit: PASS; founder explicitly approved merging PR #15 | PR #15 (final head `5b77775`, run 38788797012 passed) marked ready and merged with merge commit `7437dd6`; CI on the merge commit passed (run 38791739682); migration 0010 and API-contract-owner locks released (next free migration number 0011); R1 to R7, `H-R1-3`, L-010-1, and L-011-1 to L-011-4 retained (R6: no VoiceOver, founder-accepted; R7: transaction-mode pooling untested and unused; not reinterpreted); D6, D12 and the pre-launch items remain OPEN; Task 012 named next, not started; no hosted rollback; no credential stored |
| 2026-10-15 | 012 | (none) | Intake (drafted; awaiting review) | Delivery Lead | Technical Lead approval and Portfolio PM review pending | `../tasks/012-mobile-client-foundation.md` (docs-only draft PR); no product code, provider account, credential, migration reservation (0011 not reserved), or shared-contract change; non-schema slot not taken |
| 2026-10-15 | 012 | Intake (drafted) | Intake passed (Gate 1); Specification not started | Delivery Lead | Technical Lead (independent approver session): PASS WITH CHANGES, findings G1-1 to G1-11 (5 Medium, 6 Low) all corrected in one pass; Portfolio PM audit pending; Specification needs the founder's explicit go | `../tasks/012-mobile-client-foundation.md` "Gate 1 review"; docs-only PR #17; no product code, account, credential, migration reservation (0011 not reserved), or shared-contract change |
| 2026-10-15 | 012 | Intake passed (Gate 1); Specification not started | Intake passed (Gate 1), Portfolio PM audit PASS; Specification not started | Delivery Lead | Portfolio PM audit: PASS WITH ONE DOCUMENTATION CORRECTION (the "Decisions needed" row now states the immediate founder decision: approve merging PR #17 and the go to start Specification); T012-D1 to T012-D5 deferred as one batch | PR #17 still draft and unmerged; CI run 38797426173 passed on `111a410`; no product code, account, credential, migration reservation (0011 not reserved), or contract change |
| 2026-10-15 | 012 | Intake passed (Gate 1), Portfolio PM audit PASS; Specification not started | Intake merged to main; Specification not started | Delivery Lead | Founder explicitly approved merging PR #17 | PR #17 (final head `c15752c`, run 38799326298 passed) marked ready and merged with merge commit `f97274a`; CI on the merge commit passed (run 38801598933); no product code, account, credential, migration reservation (0011 not reserved), contract change, or Specification started; T012-D1 to T012-D5 still undecided and deferred to Specification |
| 2026-10-15 | 012 | Intake merged to main; Specification not started | Specification drafted (Gate 2 owner self-check done; awaiting independent Technical Lead review) | Product/UX Designer | Founder explicitly said "Start task 012"; Technical Lead Gate 2 approval pending | Docs-only draft PR on branch `task-012-specification` from `7694a62`; `../tasks/012-mobile-client-foundation.md` (AC1 to AC30, decision package) and `../tasks/012-test-and-verification-plan.md`; vendor facts from official Apple, Google, Expo, and Supabase pages accessed 2026-10-15; no product code, provider account, credential, accepted term, enrollment, migration 0011 reservation, Design work, or shared-contract change |

## Latest consolidated report

Task 008 (Done): `../tasks/008-confirmed-cooking-deductions.md`, "Closure package" and the sections after it. Task 009 (Done): `../tasks/009-fullness-bands-and-reconciliation.md`, section "Closure package (2026-10-14)" and the sections after it. Task 010 (Closure audit PASS, not yet Done): `../tasks/010-equipment-inventory-and-recipe-filtering.md`, section "Closure package (2026-10-14)", with `../tasks/010-hosted-verification-record.md`. Task reports follow `phase-gates.md`. Task 011 (Done 2026-10-15): `../tasks/011-barcode-assisted-entry.md`, section 14 (Implementation record) and `../tasks/011-hosted-verification-record.md`.
