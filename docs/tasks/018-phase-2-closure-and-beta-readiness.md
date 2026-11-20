# Task 018: Phase 2 closure and private-beta readiness review

- Status: Draft (Gate 1 Intake, 2026-11-20)
- Owner: Delivery Lead (Intake). Specification by the Product/UX Designer role. Reviewers are separate fresh sessions
- Related decision/docs: `delivery/phase-2-plan.md` (Task 018, Q-BETA, "Phase 2 acceptance journey"), `delivery/phase-gates.md`, `delivery/quality-strategy.md`, `delivery/status.md`, `product/open-questions.md` (questions 1 and 3 to 7), `product/mvp.md`, `product/user-stories.md`, `product/roadmap.md`, `tasks/016-closure-package.md`, `tasks/015-ai-guided-suggestions.md`

This is the one authoritative Task 018 file. Where a later section differs from an earlier one, the later one binds.

## Intake record (Gate 1, 2026-11-20)

- Outcome (one sentence): the founder and the team can see, with traceable evidence, whether Phase 2 is complete and the product is ready for a private beta: the Phase 2 acceptance journey is run step by step with every result recorded as Pass, Pass with limit, Not run, or Removed (never silently), the roadmap, stories, and status are brought in line with that evidence, residual risks are listed, and the private-beta questions are put to the founder in one batch.
- Roadmap item: Phase 2 plan Task 018; `roadmap.md` Phase 2 exit ("private-beta readiness checklist from `open-questions.md` answered"). Serves no user story directly; it closes US-2.1 to US-2.9 as far as evidence allows.
- Authority: the founder's explicit instruction of 2026-11-20 to select and start the next eligible task, plus the standing PM delegation for routine and reversible work (2026-10-18, 2026-10-25). It covers Gate 1 Intake, and drafting the Gate 2 decision batch and evidence matrix. It does not authorize any decision named below as founder-only, hosted verification, a provider, a release, a migration, an account, a credential, a term, or cost.
- Predecessor check (2026-11-20): `status.md` on `main` (`f400616`) says Task 016 Done and active task None; the Task 016 Done record merge is PR #98, and the Closure merge commit `main` run 44757447240 concluded success. No Task 018 file, branch, or PR existed. Draft PR #31 is open and untouched by this task.
- Repository note: `PROJECT_INSTRUCTIONS.md` and `PROJECT_PM.md` do not exist in the repository; repository records and test evidence are authoritative, and none is created.

### Scope of the task (bounded)

Docs and verification only. No product code, schema, API, dependency, or configuration change.

In scope:

- A beta-readiness assessment: what the product does today, what evidence stands behind it, and what is missing.
- The full Phase 2 acceptance journey (`phase-2-plan.md`, steps 1 to 11), run or assessed step by step, with traceable evidence per `quality-strategy.md` at each applicable layer: local, hosted development, signed-in browser, accessibility, device or simulator. Each layer is recorded as run, Not run, or Not applicable, with the reason.
- Updating `roadmap.md`, `user-stories.md`, `phase-2-plan.md`, and `status.md` to match the recorded evidence.
- A residual-risk and Not-run register for beta (consolidated from the accepted risks, not re-derived).
- The Q-BETA batch (open questions 1 and 3 to 7) put to the founder once, at Specification, each with a recommended default, and a clear statement of what only beta use can answer.

Out of scope (each is a stop, not a silent choice):

- New product scope, a Phase 3 start, or a bought-items-to-pantry (Task 017) decision.
- Choosing a retailer, provider, or export integration.
- A release, deployment, store step, or any migration (apply or write).
- Creating accounts, credentials, or keys; accepting terms; any cost.
- Touching draft PR #31.
- Marking the founder review of the 12 curated recipes (D6) complete, or any "Needed before public launch" item.
- Reclassifying Task 015 (closed as evaluated-unsuitable) or Task 016 (Done).
- Claiming a Not-run or deferred item as passed.

### Classification

| Question | Answer | Basis |
| --- | --- | --- |
| Schema-spanning | NO | No migration. 0012 is free and is not reserved |
| API contract owner | None | No API change; no lock is claimed |
| External provider | NO | No provider is chosen or called. Existing providers (USDA FoodData Central, Task 011) are exercised only where the journey step already uses them, under its existing terms and $0 budget, with recorded fixtures first |
| Founder triggers | PRESENT, none honoured yet | Questions 1 and 3 to 7 are product, privacy, budget, content or moderation, social, and retailer decisions. They go in one batch at Specification. No default is committed without the founder |
| Hosted Verification | Likely needed for journey steps that touch the API or database; not a gate Task 018 can self-start | `phase-gates.md` rule 6. A hosted run needs the Q-TESTACCT identity and verified endpoints. Task 016 needed a fresh founder confirmation of both; assume the same here. Until given, hosted and signed-in browser steps are recorded Not run |
| Work-in-progress slot | Docs-only slot (no limit). The non-schema slot is free | If a journey automation harness (test code only) is chosen at Specification it would take the non-schema slot, change no contract, and be a separate slice |
| Dependencies | Tasks 008 to 014 and 016, 019 are Done. Task 015 is closed, counted as resolved per the founder's closure decision of 2026-11-16, so step 10 (first half) has no feature and cannot pass. Tasks 020 to 023 (tooling and dependency work) are Done; F9 advisories remain a project-level risk. Task 017 is backlog | `phase-2-plan.md` dependency table: 018 needs "all approved Phase 2 tasks" |

### Facts preserved at Intake (not reopened)

- Task 015 stays closed as evaluated-unsuitable (2026-11-16). Journey step 10, first half (AI suggestions), has no feature behind it.
- Task 016 stays Done (2026-11-20). It is web only; mobile import is follow-up F-016-2.
- The founder review of the 12 curated recipes (D6) stays OPEN. Final name, trademark, domain, and store clearance (D12) stay OPEN. "Needed before public launch" items stay OPEN.
- Accepted residual risks R1 to R8, L-010-1, L-011-1 to L-011-4, R-012-22, R-012-24, R-013-9, R-013-14, R-013-16 to R-013-21, R-016-1 to R-016-9, Deferred-1 to Deferred-3, and `H-R1-3` stand as recorded in `status.md` and the task and closure files. R4 says hardening is required before beta or any multi-instance deployment; Task 018 must put that sentence in front of the founder, not resolve it.
- Not run and never a pass: a screen-reader session (VoiceOver, TalkBack; R5, R6, R8), real-device signed-in behavior, device clipboard and share, the signed-in browser run for journey step 6, transaction-mode pooling (R7), `pnpm audit --prod` residuals (F9), and the legal review of recipe import.
- US-2.5 and US-2.8 are implemented with limited evidence (see `status.md` Decisions needed). They are not marked complete here without a signed-in run or a founder-recorded accepted limit.

### Preliminary evidence picture (Intake level; the matrix is drafted at Specification)

Journey results are not claimed here. This table only states what already exists, so the Specification can plan the missing runs. "Journey-level run" means one pass of the step inside the Phase 2 journey, not the task's own test.

| Step | Source task | Existing task-level evidence (per records) | Journey-level run |
| --- | --- | --- | --- |
| 1 Sign in, six items, exclusion, no oven | 003, 004, 010 | Hosted verification records exist for Tasks 008, 009, 010, 011, and 016 (`008-hosted-verification-record*.md`, `009-`, `010-`, `011-`, `016-hosted-verification-record.md`); signed-in Chrome passes are recorded for 009, 010, 011, and 016; the 008 record's signed-in coverage and its H4 VoiceOver gap (R5) are to be confirmed at Specification | Not run |
| 2 Fullness estimate vs uncertain | 009 | Task 009 hosted Chrome pass | Not run |
| 3 Barcode hit, miss, edit | 011 | Hosted Chrome 27 of 27, provider path 13 of 13 | Not run |
| 4 Cook tonight with exclusion and equipment | 006, 010 | Task 010 hosted Chrome 29 of 29 | Not run |
| 5 Scale 4 to 6, shortfall, add to list | 005, 007, 019 | Task 019 hosted verification PASSED 2026-11-02 after the environment refresh (sections 4 to 10 and the Chrome step; `019-closure-package.md` section 7; PRs #62 and #63) | Not run |
| 6 Export with preview | 014 | Component evidence only (AC18 amendment) | Not run; step is NOT satisfied end to end |
| 7 Cook, deductions, undo | 008 | Hosted Chrome pass; R5 (no database-verified screen-reader evidence) accepted | Not run |
| 8 Reconciliation | 009 | Hosted pass; R6 (no VoiceOver) accepted | Not run |
| 9 Phone offline | 012, 013 | Simulator and emulator, signed-out journey; signed-in device Not run | Not run; step NOT satisfied |
| 10 AI suggestions / import | 015, 016 | 015: closed, no feature. 016: hosted and Chrome pass | AI half: removal needs a recorded founder decision (see decision batch). Import half: not run at journey level |
| 11 Isolation, signed-out denial, expired session | 003, 012 | Boundary and anonymous-denial tests per task; bearer expiry 16 of 16 | Not run |

Finding to resolve at Specification: `apps/web/e2e` contains only `signed-out.spec.ts`. The plan describes the journey as an automated Playwright run on a seeded local household, "automated incrementally". No journey spec exists. Whether to write one (test code only, own slice) or to assemble the journey from step-level evidence plus hosted and Chrome runs is a scope decision for the Technical Lead and, if it adds code, the founder-delegated PM.

### Stop conditions

Failed gate or CI; head drift; unbounded defect; secret or privacy issue; any cost; provider, retailer, account, credential, or terms; a founder-only product, privacy, budget, content or moderation, or social decision not yet decided; a hosted step without the founder's Q-TESTACCT and endpoint confirmation; any migration; release risk; new product scope or Phase 3 start; any change to PR #31. A Not-run item being treated as a pass is itself a stop.

### Intake verdict

Bounded: one assessment and verification task with docs outputs only, serving the approved roadmap exit, classified (non-schema, no provider, founder triggers present and deferred to the Specification batch). Gate 1 passes on merge of the review-corrected record. Specification (decision batch and evidence matrix) may then be drafted; Specification pass, any founder-only default, Design, and any verification run are not authorized by this record.

## Delivery record

```text
- Gate: 1 Intake (drafted 2026-11-20)
- Roles held: Delivery Lead (owner). Technical Lead review by a separate fresh session
- Locks (migration number, API contract owner): none. Migration 0012 free and not reserved
- Migration class (A or B) and delegation: not applicable; no migration. Development migration approval not delegated and not needed
- Decisions: none yet. The Q-BETA batch (open questions 1 and 3 to 7) is drafted at Specification and goes to the founder once
- Gate log: see `delivery/status.md` Gate transition log
- Traceability (AC -> evidence): drafted at Specification (acceptance criteria are not written at Intake)
- Findings: Technical Lead review (fresh session, 2026-11-20): APPROVE WITH CHANGES. Two Medium (stale Task 019 hosted-evidence claim; unsupported "signed-in" wording for Task 008 hosted runs) and five Low (dependency wording; status.md Decisions, Current phase, Gate, and Next task rows silent or stale for Task 018). All applied in one correction pass; the corrected head is not re-reviewed
- Hosted verification, browser record, and cleanup: none run. Not authorized until the founder confirms Q-TESTACCT and endpoints for this task
- Portfolio PM audit: not requested at Intake
- CI: see the Gate 1 PR
- Follow-ups and residual risks: inherited register above; no new risk. Open point: absence of a journey automation spec (Specification)
```
