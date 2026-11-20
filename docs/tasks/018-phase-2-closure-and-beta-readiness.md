# Task 018: Phase 2 closure and private-beta readiness review

- Status: Draft (Gate 1 Intake PASSED on merge of PR #99 `28c737a2c6078fc506cd57d35721beaf544eee6b`; Gate 2 Specification drafted 2026-11-20, awaiting the founder's decision batch)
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

## Specification (Gate 2, drafted 2026-11-20; PROPOSED, NOT PASSED)

Status: draft for the founder. Nothing in the decision batch is committed. Every "recommended default" below is a proposal only and takes effect only when the founder approves it or amends it. Docs only at this gate.

### Behavior (what the task delivers)

A beta-readiness report (`018-closure-package.md`, written at Closure) containing: the journey result per step, the evidence behind each result, the updated roadmap, stories, and status, the residual-risk and Not-run register, and the recorded founder answers to Q-BETA. The task changes no product behavior.

### Acceptance criteria (draft)

- AC1: Given the Phase 2 journey (steps 1 to 11), when the task closes, then each step has exactly one recorded result (Pass, Pass with limit, Not run, or Removed by a founder decision) and each result cites traceable evidence per `quality-strategy.md` (test name, run record, commit, who and when). A step with only a summary has no evidence and is Not run.
- AC2: Given steps 6 and 9, when no signed-in browser or device run exists, then they are recorded Not run or Pass with limit as the founder decides (T018-D9), never Pass.
- AC3: Given step 10, then the AI half is recorded Removed only by a founder decision (T018-D8); the import half is judged on its own evidence.
- AC4: Given a hosted or signed-in step, when it is run, then it uses the Q-TESTACCT ephemeral identity, a run label, before and after counts that match exactly, and no secret, token, or personal data in any artifact; the founder's household and the 12 curated recipes are untouched. Without the founder's confirmation (T018-D10) these steps stay Not run.
- AC5: Given accessibility, then automated keyboard, label, and contrast results are cited where they exist; VoiceOver and TalkBack stay Not run (R5, R6, R8) and are never counted as a pass.
- AC6: Given questions 1 and 3 to 7, then each is answered by the founder in the batch or recorded as "learn from beta" with the stated observation method; no agent answers one by default.
- AC7: Given `roadmap.md`, `user-stories.md`, `phase-2-plan.md`, and `status.md`, then each is updated to match AC1 to AC6 and a story is marked complete only if its evidence supports it. US-2.5 and US-2.8 stay open unless T018-D9 records an accepted limit.
- AC8: Given residual risks, then the register lists every accepted risk and Not-run item from the preserved-facts list, including R4's "hardening required before beta or any multi-instance deployment" and `H-R1-3`, with the founder's disposition (T018-D7).
- AC9: Given the human release gates (D6 curated review, D12 name clearance, "Needed before public launch"), then they remain OPEN and are not marked complete.
- AC10: Given the task diff, then it contains no product code, schema, dependency, configuration, retailer or provider choice, account, credential, or cost, and PR #31 is untouched.

### Journey evidence matrix (plan; no result is claimed)

Layers: L local automated (existing suites at the commit under test), H hosted-development API or database, B signed-in browser (Chrome), A accessibility (automated), D device or simulator. "Planned" means a run to be scheduled only after T018-D10; "Existing" cites a recorded task-level result that does not by itself pass the journey step.

| Step | L | H | B | A | D | Expected outcome class if run as planned |
| --- | --- | --- | --- | --- | --- | --- |
| 1 Sign in, six items, exclusion, no oven | Existing (domain, API, web suites) | Planned | Planned | Existing (axe in 009 to 011, 016) | Not applicable (web step) | Pass if B and H pass |
| 2 Fullness estimate vs uncertain | Existing | Planned | Planned | Existing | n/a | Pass if B passes |
| 3 Barcode hit, miss, manual, edit | Existing (recorded fixtures) | Planned (provider path under existing $0 terms, or fixtures only) | Planned | Existing | n/a | Pass, or Pass with limit if the live provider is not exercised |
| 4 Cook tonight, exclusion and equipment | Existing | Planned | Planned | Existing | n/a | Pass if B passes |
| 5 Scale 4 to 6, shortfall, add to list | Existing (incl. 019 idempotency) | Existing (019 Gate 6) plus Planned | Planned | Existing | n/a | Pass if B passes |
| 6 Export with preview | Existing (component only) | n/a (no server call) | Planned (the missing signed-in run) | Existing | Not run (clipboard, share sheet) | Pass with limit at best unless D passes |
| 7 Cook, deductions, undo, repeat | Existing | Planned | Planned | Existing; R5 VoiceOver gap stays | n/a | Pass with limit (R5 accepted) |
| 8 Reconciliation | Existing | Planned | Planned | Existing; R6 stays | n/a | Pass with limit (R6 accepted) |
| 9 Phone offline | Existing (jest, 580 tests) | n/a | n/a | Existing (R8 stays) | Existing: signed-out simulator or emulator only; signed-in Not run | Not run or Pass with limit; Pass only with a signed-in device run, which needs founder acts (provider setup, enrollment) not authorized here |
| 10 AI half | n/a (no feature) | n/a | n/a | n/a | n/a | Removed (T018-D8) |
| 10 Import half | Existing | Existing (016 Gate 6) plus Planned | Planned | Existing | Not run (mobile import deferred) | Pass with limit (web only) |
| 11 Isolation, signed-out denial, expired session | Existing boundary tests | Planned (second temporary household) | Planned | n/a | Existing bearer expiry 16 of 16 | Pass if H and B pass |

### Decision batch (one consolidated founder request)

IDs are task-scoped. "Beta-only" marks what no amount of pre-beta work can answer; the recommended default is how to start learning it, not an answer.

| ID | Question | Recommended default (proposal, not committed) | Only beta can tell |
| --- | --- | --- | --- |
| T018-D1 (Q1) | How accurate must inventory be, and how often will users reconcile? | Commit no numeric accuracy target now. Keep the shipped posture: approximate amounts allowed and labelled, `estimated` for fullness, reconciliation only when the user opens it (T009-D1, D2). Observe by founder-run check-ins with beta users, no product telemetry (see D5) | Yes: real reconcile frequency and tolerated error |
| T018-D2 (Q3) | Which retailer or list-export is the first pilot? | Choose none in Phase 2. Treat the generic plain-text export (Task 014) as the beta export. Revisit a single retailer or export in Phase 4 using beta answers; no retailer, coupon, or API capability is assumed | Yes: which retailers and export formats beta users actually use |
| T018-D3 (Q4) | Which social action matters first? | Household sharing (Phase 3 invitations, confirmation required) is the first candidate; no link sharing, following, posting, or commenting. Not scheduled; ranking confirmed by beta | Yes: demand ordering across sharing, saving, following |
| T018-D4 (Q5) | What content and moderation work can the founder sustain? | Founder states sustainable hours. Without that, default to a private beta with no public user content (so no moderation duty) and the D6 curated-recipe review as the only content task. Public content stays a Phase 5 gate | Partly: actual workload |
| T018-D5 (Q6) | What data may be used for personalization or model improvement? | None. No training, fine-tuning, retention for model use, product analytics, or advertising data. Any future use is a new founder decision | No (policy choice), but beta shows whether users ask for it |
| T018-D6 (Q7) | What budget limits apply? | Keep D9: $0 to $50 per month overall; model calls $0 (none exist); product data $0 (USDA FoodData Central free tier); hosting and storage stay on the current plan with the founder confirming the actual figure; any cost above $0 stops for the founder. Optional cap on beta size to stay in the free tier | Partly: real usage vs free-tier limits |
| T018-D7 | Beta preconditions: R4 and `H-R1-3` (hardening before beta or multi-instance use) and the fact that all hosted evidence is on a development project | Do not start any beta with real users until the founder chooses one: (a) a hardening task first, (b) an explicit written risk acceptance for a single-instance, small private beta, or (c) beta on the single-instance deployment only. Recommend (b) for a founder-plus-few-trusted-users beta, (a) before anything wider. Task 018 does not release or create a production environment | No |
| T018-D8 | Journey step 10, AI half | Record as Removed, citing the founder's 2026-11-16 closure of Task 015 as evaluated-unsuitable | No |
| T018-D9 | Steps 6 and 9 and stories US-2.5, US-2.8 | Record step 6 Pass with limit (component evidence plus a signed-in browser run if D10 allows) and step 9 Not run with the limit accepted for a web-first beta; keep US-2.5 open. A signed-in device run (needs provider setup and enrollment, founder acts) is required only before a mobile beta | No |
| T018-D10 | Hosted and signed-in browser journey run | Confirm Q-TESTACCT applies to Task 018 and that the hosted-development endpoints are valid (as for Task 016), $0, run by a Release Manager session with exact cleanup. Without this the planned B and H cells stay Not run and the report is "Phase 2 conditionally complete" | No |

Ordinary choice (Technical Lead and Portfolio PM, not founder-only): T018-O1 build no new Playwright journey spec; assemble the journey from existing suites plus one scripted hosted Chrome run recorded in a verification record. If the Technical Lead prefers an automated spec it is a separate test-only slice in the non-schema slot under the 500-line stop, and still needs its own review.

### What happens next

The founder answers T018-D1 to D10 once (approve, amend, or "learn from beta"). Gate 2 then passes by review and merge; Design/Architecture for a docs-and-verification task is limited to the verification script and cleanup plan. No verification run, report, or doc update outside this file starts before that.

## Delivery record

```text
- Gate: 2 Specification (drafted 2026-11-20, not passed; founder batch T018-D1 to D10 pending). Gate 1 Intake passed: PR #99 `28c737a2c6078fc506cd57d35721beaf544eee6b`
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
