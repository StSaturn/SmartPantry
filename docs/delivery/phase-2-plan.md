# Phase 2 operating plan

- Status: Accepted 2026-10-13 (Q-PLAN approved by the founder's instruction after a Portfolio PM audit; see `status.md`)
- Basis: `../product/roadmap.md` (Phase 2 and accepted roadmap decisions D1-D13),
  the task-local decisions D14-D18 (Task 006) and D19-D23 (Task 007) recorded in
  those task files and not promoted to roadmap decisions, `../product/mvp.md`,
  `../product/user-stories.md` (US-2.1 to US-2.9), `../product/open-questions.md`,
  completed Tasks 001-007
- Process: `team-charter.md`, `phase-gates.md`, `quality-strategy.md`
- Detailed task files are not created yet. Each is drafted at its own
  Specification gate, using the next available number below.

## Goal

Make the Phase 1 loop trustworthy and less laborious (roadmap, Phase 2):
pantry quantities stay honest after cooking, uncertainty is calculated and shown,
suggestions respect the user's equipment, entry is faster, and the app works on a
phone with poor connectivity. Exit: the private-beta checklist in
`open-questions.md` is answered.

## Starting point

Phase 1 is complete (Tasks 001-007, all Done, CI green at `89f1fff`). In place:
domain quantity, scaling, matching, and shortfall logic; identity and household
boundary with RLS; pantry with an append-only event trail; recipes with immutable
versions and 12 curated recipes; read-only suggestions; shopping list with merge
rules. Migrations 0001 to 0006 are applied to the development Supabase project.

Carried over from Phase 1:

- Founder review of the 12 curated recipes is a separate human release gate and
  remains open. Nothing in Phase 2 marks it complete.
- Task 007 follow-ups: no idempotency key on "add to shopping list" (tracked as
  separate Task 019; Task 008 does not resolve it); moving bought items into the
  pantry is a separate confirmed action (backlog candidate Task 017, deferred); an
  unexplained, single `recipes.list` internal error on a cold first load
  (investigate if it recurs).
- No manual screen-reader session has been run in any task. It becomes required
  on mobile (see `quality-strategy.md`).
- The production density table is empty (D7); mass-to-volume stays uncertain.

## Proposed tasks

Numbers continue from Task 007. Task 017 is a backlog candidate outside Phase 2
(see "Backlog candidates"). "Schema" means the task adds a migration and
changes an API contract or client, so the work-in-progress limit applies.

| No. | Task                                                      | Stories                              | Schema | Founder triggers                                                                                        |
| --- | --------------------------------------------------------- | ------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------- |
| 008 | Confirmed post-cooking pantry deductions                  | US-2.1                               | Yes    | Safety (inventory mutation)                                                                             |
| 009 | Fullness bands in calculations, and pantry reconciliation | US-2.2, US-2.9                       | Yes    | Safety (uncertainty), open question 1                                                                   |
| 010 | Equipment inventory and recipe equipment filtering        | US-2.3                               | Yes    | Content (curated recipes unreviewed)                                                                    |
| 011 | Barcode-assisted entry                                    | US-2.4                               | Yes    | External provider, cost, privacy                                                                        |
| 012 | Mobile client foundation (Expo, Apple and Google sign-in) | US-2.5 (partly; offline half is 013) | No     | External provider, cost, privacy (identity linking), material architecture (mobile token path ADR), D12 |
| 013 | Mobile offline read cache for pantry and shopping list    | US-2.5                               | No     | Scope of offline writes (default read-only taken; none present at Intake)                               |
| 014 | Generic shopping-list export                              | US-2.8                               | No     | Privacy (user-initiated share)                                                                          |
| 015 | AI-guided suggestions                                     | US-2.6                               | Decide | External provider, cost, privacy, safety                                                                |
| 016 | Permitted recipe import                                   | US-2.7                               | Decide | External source, legal, attribution                                                                     |
| 018 | Phase 2 closure and beta-readiness review                 | Exit                                 | No     | Open questions 1, 3-7                                                                                   |
| 019 | Shopping-list add idempotency (follow-up)                 | Task 007 follow-up                   | Decide | None expected                                                                                           |

### 008 Confirmed post-cooking pantry deductions

- Outcome: after cooking, the user reviews proposed deductions per ingredient and
  approves them; nothing changes until they do.
- Core: pure deduction proposal in `packages/domain` built on matching and
  shortfall; one grouped confirmation (security baseline requires explicit
  confirmation before decrementing multiple quantities); inventory events of
  type consume linked to a cooking record; undo of the whole cook; an
  idempotency key so a repeated deduction request never deducts twice.
- Idempotency scope: this task covers the deduction endpoint only. Its own
  acceptance criterion and regression test prove a repeated request changes
  nothing. It does not touch the shopping-list endpoint.
- Schema: a cooking record table, idempotency storage, event linkage. Reuses the
  Task 004 append-only event trail.
- Defaults to propose: deduct the scaled recipe amount; for several matching
  items, take the earliest expiry first; uncertain or incomparable lines are not
  pre-selected and are never silently deducted; every proposed number is editable.
- Depends on: 004, 005, 006, 007.

### 009 Fullness bands and reconciliation

- Outcome: calculations use fullness (D5) when package size is known, always show
  their uncertainty, and a quick review mode lets the user correct the pantry.
- Core: package size on pantry items; fullness-to-amount in the domain
  (unopened 100%, mostly full 75%, half 50%, low 20%, empty 0%), applied only when
  package size is known, with confidence `estimated`; matching and shortfall show
  the uncertainty instead of hiding it; reconciliation review (confirm, adjust,
  mark empty, skip) writing correction events.
- Schema: package size fields and a reconciliation record if needed.
- Depends on: 008 (deductions create the uncertainty reconciliation resolves).

### 010 Equipment inventory and recipe filtering

- Outcome: the user lists equipment, marks items unavailable or preferred, and
  suggestions exclude recipes needing equipment they lack.
- Core: seeded equipment types (project-authored, no claims), household
  equipment, recipe equipment requirements, a filter in `packages/domain`.
- Default for recipes without equipment data: shown with an "equipment not
  given" label, never silently dropped (same rule as time in Task 006).
- Founder note: tagging the 12 curated recipes with equipment changes curated
  content. It is flagged as unreviewed and does not touch the D6 review gate.
- Depends on: 005, 006.

### 011 Barcode-assisted entry

- Outcome: the user enters or scans a barcode to prefill an item, and a miss or
  wrong result never blocks entry (D11).
- Gate first: the provider decision. The Specification gate produces a Proposed
  ADR 0002 (provider, coverage, licence and attribution, rate limits, cost within
  D9, what leaves the device) from the provider's own documents. No capability is
  assumed. Candidates to evaluate, not pre-selected: Open Food Facts (licence and
  attribution terms to verify) and commercial UPC providers (terms and cost to
  verify).
- Core: provider adapter behind one module, normalized result with source and
  observed time, user-correctable prefill, manual fallback. Web uses typed
  entry (camera scanning only where the browser supports it). Camera scanning on
  phones is delivered after 012.
- Schema: catalog product cache. Only a barcode number is sent to the provider.
- Depends on: 004; ADR 0002 Accepted.

### 012 Mobile client foundation

- Outcome: the same typed application API is usable from an Expo app with
  Apple and Google sign-in (D10); web behavior is unchanged.
- Core: `apps/mobile` consuming the shared API types, secure credential storage,
  navigation shell, pantry, suggestions, and shopping list views reusing domain
  rules from `packages/domain`. The API reads cookie sessions today, so a mobile
  token path in `apps/web` context construction is the central risk and needs a
  Proposed ADR at Design (Intake: `../tasks/012-mobile-client-foundation.md`).
- Gate first: provider and cost decisions (developer program fees against D9,
  store and clearance implications of the working name under D12), sign-in
  provider setup. No secrets in source.
- Depends on: 003; the API contract stable after 008-010 for the shared surface.

### 013 Mobile offline read cache

- Outcome: the user can view the pantry and shopping list with poor connectivity,
  with clear staleness and offline messages.
- Default: read cache only. Writes while offline are disabled with a clear
  message in this task. Queued offline writes (client IDs, idempotency keys,
  conflict review per `../architecture/overview.md`) are a separate decision
  and a candidate follow-up task.
- Intake: `../tasks/013-mobile-offline-read-cache.md` (Gate 1, 2026-10-18; pantry and shopping list only, Suggestions excluded, read-only).
- Specification: same file (Gate 2, drafted 2026-10-18; AC1 to AC28). Founder-approved T013-D1 (show saved data at offline launch for a matched user and household, no auth rejection) and T013-D2 (7-day maximum retention, labelled saved with age, read-only). Journey step 9 stays unsatisfied until a real signed-in session exists.
- Depends on: 012. Queued writes would also need the idempotency pattern (a later decision).

### 014 Generic shopping-list export

- Outcome: the user exports the list as plain text, copy, or the share sheet; no
  retailer integration.
- Core: a pure formatting function in `packages/domain` (no API change), a
  preview, and a user-initiated action. Mobile share sheet follows 012.
- Parallel-safe with a schema task because it adds no migration and no API
  contract change.
- Depends on: 007.

### 015 AI-guided suggestions

- Outcome: the user can ask for suggested recipe ideas, clearly labeled
  proposals, validated by domain code against exclusions, pantry, and equipment.
- Gate first: the largest decision batch in the phase. Provider and model
  routing, cost cap against D9 (no AI calls existed in Phase 1), what data may
  leave the household (minimum structured packet per `../ai/prompting.md`,
  no names or emails), retention and training settings (open question 6),
  evaluation plan. Produces Proposed ADR 0003.
- Core: versioned prompt and schema, validation pipeline, proposals never mutate
  inventory, no safety or allergen claims, evaluation metadata without prompt
  contents, rate limits.
- Depends on: 008-010 (validation needs deductions, uncertainty, and equipment
  checks); ADR 0003 Accepted.

### 016 Permitted recipe import

- Outcome: the user imports a recipe from permitted structured data with source
  attributed.
- Gate first: a source and legal decision. Which sources are permitted, terms,
  copyright and attribution, and the safety posture. Until decided, D6 stands:
  no third-party recipe text. Produces a Proposed ADR or decision record.
- Core: import adapter, validation into the recipe model, review step before
  saving, source and attribution fields already in the schema.
- Depends on: 005; decision accepted.

### 019 Shopping-list add idempotency

- Outcome: repeating a confirmed "add to shopping list" request never adds
  amounts twice (Task 007 follow-up 2).
- Core: an idempotency key on `shopping.addFromRecipe` and the web client, with its
  own acceptance criteria and regression tests, independent of Task 008's
  deduction evidence. It may reuse the storage pattern from Task 008; whether it
  needs a migration is decided at Design/Architecture, and it counts as
  schema-spanning if it does.
- The Task 007 gap is marked resolved only when this task closes.
- Depends on: 007, 008 (the reusable pattern).

### 018 Phase 2 closure and beta-readiness review

- Outcome: the private-beta checklist from `open-questions.md` answered
  (questions 1 and 3-7), Phase 2 acceptance journey passed end to end, roadmap
  and stories updated, residual risks listed.
- Docs and verification only. Does not mark the curated recipe review complete.

## Required hardening before production (not a Phase 2 task)

`H-R1-3`: reconsider the accepted residual risks R1 to R3 from Task 008 (forcing the commit-time check early, direct pantry and event edits after commit, caller-written events) before any production release or broader multi-member-household release. The review decides between invariant-preserving database functions for pantry and event writes, a founder-approved Class B migration that protects the existing tables, or an explicit production risk acceptance. It is not started inside Task 008 and is recorded in `status.md`.

## Backlog candidates (outside approved Phase 2 scope)

### 017 Bought items to pantry

- Outcome: checked shopping-list items can be moved into the pantry through a
  confirmed action (Task 007 follow-up 3, task-local decision D23).
- It is not in the approved roadmap. Recommended default: defer pending beta
  evidence. It does not enter Phase 2 sequencing, work in progress, or
  implementation without a later explicit scope decision by the founder.
- If later approved, it depends on 007 and 009.

## Sequencing

```text
Wave A  008 -> 009
        014 (parallel: no schema)
        019 after 008 (parallel only if it needs no migration)
Wave B  010 -> 011
        decision work for 011, 012, 015, 016 runs as docs-only in parallel
Wave C  012 -> 013 -> mobile slices (barcode scan, share sheet)
Wave D  015, 016 after their decision gates
Close   018
```

Rationale: deductions come first because they are the highest-trust change to
inventory and need the event trail and an idempotency pattern that later endpoints can adopt
through their own tasks. Fullness follows because deductions create the uncertainty it resolves.
Equipment has no external provider, so it precedes barcode. Mobile comes after
the API surface settles. AI and import come last because they need external
decisions and validated domain checks.

## Work-in-progress limit

- One schema-spanning implementation task at a time: 008, 009, 010, 011, and
  015, 016, or 019 if they add a migration.
- At most one additional non-schema implementation task may run in parallel,
  only if it changes no API contract the schema task holds and no migration, in a
  separate worktree. Candidates: 014, 019 if it needs no migration, and 012 foundation work
  that does not alter shared contracts.
- Specification, decision, and ADR work for later tasks is docs-only and may run
  in parallel without limit, but each task stays a distinct file and branch.
- A task completing does not start the next. The next needs its Specification
  gate passed and a "go" entry in `status.md`.

## Dependencies

| Task | Needs                      | Unblocks           |
| ---- | -------------------------- | ------------------ |
| 008  | 004-007                    | 009, 013, 015, 019 |
| 009  | 008                        | 015                |
| 010  | 005, 006                   | 015                |
| 011  | 004, ADR 0002              | mobile scan slice  |
| 012  | 003, stable API            | 013, mobile slices |
| 013  | 012                        | beta               |
| 014  | 007                        | mobile share slice |
| 015  | 008-010, ADR 0003          | none               |
| 016  | 005, decision              | none               |
| 018  | all approved Phase 2 tasks | Phase 3 planning   |
| 019  | 007, 008                   | none               |

## Risks

| Risk                                                                                                      | Impact   | Mitigation                                                                                                                           |
| --------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Wrong or double deduction erodes trust                                                                    | High     | Confirmation, grouped review, idempotency key, whole-cook undo, event-trail replay test                                              |
| Fullness presented as precise                                                                             | High     | Confidence label `estimated`, uncertainty always shown, only with known package size                                                 |
| Cross-household leak in new tables                                                                        | Critical | Boundary, RLS, and anonymous-denial tests for every procedure (quality strategy)                                                     |
| Provider terms, coverage, or cost differ from assumptions                                                 | High     | Verify from the provider's documents at Specification, adapter isolation, manual fallback, budget cap                                |
| AI proposals violate exclusions or invent availability                                                    | Critical | Domain validation before display, proposals labeled, no autonomous mutation, evaluation set                                          |
| AI or barcode data leaks private data                                                                     | High     | Minimum packets, no personal data, escalation before any external call                                                               |
| Imported recipes infringe copyright                                                                       | High     | Decision before work; D6 stays in force until then                                                                                   |
| Curated content changes slip past founder review                                                          | Medium   | Flag unreviewed, review gate stays open and visible in `status.md`                                                                   |
| Mobile and web diverge in behavior                                                                        | Medium   | Rules only in `packages/domain`, one typed API                                                                                       |
| Offline conflicts corrupt quantities                                                                      | High     | Read-only cache first; conflict review before any queued writes                                                                      |
| Parallel work collides on migrations or contracts                                                         | Medium   | Locks table, one schema task, worktrees                                                                                              |
| Autonomous verification depends on an ephemeral test identity that supported authentication may not allow | Medium   | Q-TESTACCT decided; verify feasibility at Task 008 Design/Architecture; one concise escalation if not possible; never an auth bypass |
| Portfolio PM seat not independent of the work audited                                                     | Medium   | Seat held by a separate project thread that implements no product code and holds no QA seat; recorded in `status.md`                 |
| Accessibility on mobile unverified                                                                        | Medium   | Required VoiceOver and TalkBack pass before mobile closure                                                                           |
| Scope creep from the "small extras"                                                                       | Medium   | Out-of-scope lists enforced at QA, new ideas return to Intake                                                                        |

## Decision gates

Founder decisions are batched at each task's Specification gate. The labels in the
table below (Q-...) are plan-level labels. When a task is specified, its decisions
are recorded in its task file with task-scoped IDs. Decision IDs are task-scoped: `T<task number>-D<n>` (for example `T008-D1`, `T009-D1`). Roadmap decisions D1-D13 and the historical Task 006 and 007 decisions D14-D23 keep their identifiers unchanged. Task-scoped IDs are never renumbered or promoted to roadmap decisions unless the founder explicitly decides to.

| Label      | Decision                                                                                                                                                                                                                                                  | Task | Needed by                    | Recommended default                                    |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ---------------------------- | ------------------------------------------------------ |
| Q-PLAN     | Approve this plan, the charter, and the gates                                                                                                                                                                                                             | all  | before 008 Specification     | Approve                                                |
| Q-PM       | Decided 2026-10-13: seat held by "Codex Portfolio PM - Smart Pantry project thread"                                                                                                                                                                       | all  | before 008 Specification     | Decided                                                |
| Q-TESTACCT | Decided 2026-10-13: ephemeral non-personal hosted-development test identity for autonomous signed-in verification (see `quality-strategy.md`). If it cannot be done with supported authentication, stop at Task 008 Design/Architecture and escalate once | all  | Task 008 Design/Architecture | Decided: ephemeral identity, no persistent mailbox     |
| Q-DEDUCT   | Deduction defaults: scaled amounts, earliest expiry first, uncertain lines unselected                                                                                                                                                                     | 008  | 008 Specification            | As stated above                                        |
| Q-FULL     | Confidence labeling and package-size entry for fullness                                                                                                                                                                                                   | 009  | 009 Specification            | `estimated`, size optional                             |
| Q-RECON    | How often to prompt reconciliation                                                                                                                                                                                                                        | 009  | 009 Specification            | Never prompt unprompted; user-opened                   |
| Q-EQUIP    | Equipment filter is hard or soft; unlabeled recipes shown                                                                                                                                                                                                 | 010  | 010 Specification            | Hard for required, soft for preferred, unlabeled shown |
| Q-BARCODE  | Barcode provider, cost, data sent (ADR 0002)                                                                                                                                                                                                              | 011  | 011 Specification            | Choose after verified comparison                       |
| Q-MOBILE   | Developer program costs, sign-in providers, working-name clearance impact                                                                                                                                                                                 | 012  | 012 Specification            | Defer store publishing, internal builds only           |
| Q-OFFLINE  | Offline writes in Phase 2 or later                                                                                                                                                                                                                        | 013  | 013 Specification            | Read-only in Phase 2                                   |
| Q-EXPORT   | Export formats and what is included                                                                                                                                                                                                                       | 014  | 014 Specification            | Plain text, copy and share                             |
| Q-AI       | Provider, cost cap, data allowed, retention (ADR 0003)                                                                                                                                                                                                    | 015  | 015 Specification            | No go until all four answered                          |
| Q-IMPORT   | Permitted sources, attribution, legal posture                                                                                                                                                                                                             | 016  | 016 Specification            | No import until decided                                |
| Q-BOUGHT   | Add Task 017 (backlog) to a phase                                                                                                                                                                                                                         | 017  | after beta evidence          | Defer pending beta evidence                            |
| Q-BETA     | Answers to open questions 1 and 3-7                                                                                                                                                                                                                       | 018  | 018 Specification            | Gather from beta use                                   |

Not decision gates, and not on any task's critical path: founder review of the
12 curated recipes (D6) is required before public release.

## Phase 2 acceptance journey

An extension of the MVP journey in `../product/mvp.md`. It runs as an automated
Playwright journey on a seeded local household, then once signed in by the
Release Manager against hosted development using an ephemeral test identity (QA
reviews the record), and is the Task 018 exit evidence.

1. A user signs in on the web and has six pantry items, one hard exclusion
   (peanuts), and equipment that does not include an oven.
2. One item is marked "mostly full" with a known package size; another is
   "half a bag" with no size. The first yields an `estimated` amount, the second
   stays uncertain.
3. The user adds an item by barcode. A second barcode is not found, and the user
   completes entry manually. A wrong result can be edited.
4. "What can I cook tonight?" excludes the peanut recipe and any recipe needing
   an oven (or labels it "equipment not given"), and every match shows its reason
   and uncertainty.
5. The user picks a four-serving recipe, changes it to six, and sees exact and
   approximate shortfalls, then adds them to the list.
6. The user exports the list as text and sees a preview first.
7. The user marks the recipe cooked, reviews proposed deductions, edits one,
   leaves an uncertain line unselected, and confirms. Pantry amounts change only
   for approved lines. Repeating the same request deducts nothing more. Undo
   restores the previous amounts.
8. The user opens reconciliation, corrects two quantities, and sees the changes
   reflected in the next suggestion.
9. On the phone, the user signs in, sees the pantry and list with the network
   off, with a stale/offline message and writes disabled.
10. If approved: the user requests AI suggestions and sees proposals labeled as
    such, filtered by exclusions and equipment, none altering the pantry. If
    approved: the user imports a recipe from a permitted source and sees its
    attribution.
11. Throughout: another household sees none of this, a signed-out caller is
    denied, and an expired session gives a clear message.

Pass requires every step to have traceable evidence from `quality-strategy.md`.
Steps 3, 9, and 10 depend on tasks that may be deferred. A deferred task removes
its step from the journey by a recorded founder decision, never silently.
