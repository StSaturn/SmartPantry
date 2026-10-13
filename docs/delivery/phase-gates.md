# Phase gates

- Status: Proposed (pending founder approval; see `status.md`)
- Roles: defined in `team-charter.md`. Evidence standards: `quality-strategy.md`.

Every task passes seven gates in order. A task is not Done until the Closure
gate passes, and the Closure gate cannot pass on an implementation summary.

```text
Intake -> Specification -> Design/Architecture -> Implementation
       -> Independent QA -> Hosted Verification -> Closure
```

## Rules that apply to every gate

1. Evidence is concrete: command output, test names and results, query results,
   commit SHAs, CI run IDs, recorded observations. A summary is not evidence.
2. The gate owner and the gate approver are different sessions (charter,
   "Review independence").
3. `status.md` is updated at every gate transition, in the same change that
   records the transition, with the gate, owner, date, and evidence links.
4. A failed gate moves the task backward as stated below. Ordinary failures are
   fixed by the team and the affected gates rerun, without asking the founder.
5. A task can be Blocked at any gate. Blocked records the blocker and what
   unblocks it. Cancelled is allowed from any gate with the Delivery Lead's note.
6. A gate that does not apply is marked "N/A" with a one-line rationale approved
   by the Technical Lead. Hosted Verification is never N/A for a task that
   touches the database or API (read-only verification suffices when there is no
   migration, as in Task 006).
7. A gate result is tied to a commit SHA. A new commit after QA passes reopens
   Independent QA for the changed area.

## Task status mapping

Task files use the statuses in `../tasks/TEMPLATE.md`.

| Gate | Task file status |
| --- | --- |
| Intake, Specification | Draft |
| Specification approved, waiting for "go" | Ready |
| Design/Architecture through Hosted Verification | In progress |
| Any gate with a recorded blocker | Blocked |
| Closure passed | Done |

## Gate 1: Intake

- Purpose: decide whether a request becomes a task and how big it is.
- Owner: Delivery Lead. Approver: Technical Lead.
- Required evidence:
  - one-sentence outcome and the roadmap item or user story it serves
  - classification: schema-spanning or not, external provider or not, founder
    triggers (charter, "Escalation") present or not
  - dependencies on other tasks and decisions
  - fits the work-in-progress limit, or is queued
- Pass: outcome is bounded (one reviewable change), serves the approved roadmap,
  and is classified. Fail: unbounded, off-roadmap, or unclassified.
- Transitions: pass to Specification. Fail to Intake (rework), or Cancelled. An
  off-roadmap request goes to the founder as a scope escalation instead of
  entering the backlog.

## Gate 2: Specification

- Purpose: make the task approvable and testable before any design.
- Owner: Product/UX Designer. Approver: Technical Lead always; the founder when
  any escalation trigger applies (decision batching below).
- Required evidence (a task file from `../tasks/TEMPLATE.md` containing):
  - user outcome, in and out of scope
  - acceptance criteria in given/when/then form, each with an ID (AC1, AC2, ...)
    including empty, loading, error, offline, and permission-denied behavior
    and accessibility expectations
  - data and API impact, privacy and safety, test plan
  - a decisions list: each founder decision with a recommended default, and each
    ordinary choice with its documented default
  - the delivery record section (format below)
- Decision batching: all founder decisions for the task are presented once, here.
  Approval of the task records them as approved defaults or amendments. New
  founder-level decisions found later go through the escalation format, once per
  batch.
- Pass: every criterion is observable and testable by someone who did not write
  it; decisions are listed with defaults; triggers are resolved. Fail: vague
  criteria, hidden scope, unresolved trigger.
- Transitions: pass to Design/Architecture once the task is Ready and the
  Delivery Lead records "go" in `status.md`. Fail to Specification. Founder
  rejection to Specification or Cancelled.

## Gate 3: Design/Architecture

- Purpose: choose the smallest coherent design and make it testable.
- Owner: Technical Lead. Approver: Independent QA Engineer for testability, and
  the founder when an ADR or material architecture decision is involved.
- Required evidence:
  - design note in the task file: data model, API shape, domain functions,
    client surfaces, failure modes, and what is reused
  - for schema-spanning tasks: the reserved migration number, the single
    contract owner, rollback approach, and the lock entry in `status.md`
  - authorization model for every new procedure and table (household boundary,
    anonymous denial)
  - test seams and the evidence types required from `quality-strategy.md`
  - Proposed ADR when a durable decision is made (`../decisions/README.md`)
  - the "Ready" check: no open founder triggers remain
- Pass: design satisfies every criterion, keeps rules in `packages/domain`, and
  QA confirms each criterion can be verified. Fail: untestable criterion, missing
  authorization model, contract or migration conflict.
- Transitions: pass to Implementation. Fail to Design/Architecture, or back to
  Specification if a criterion must change.

## Gate 4: Implementation

- Purpose: build exactly the approved scope.
- Owner: Domain/API Engineer and Client Engineer, in an isolated worktree or
  branch. Approver: Technical Lead, who did not write the code under review.
- Required evidence:
  - branch and commit SHA
  - local run of `pnpm check`, `pnpm test`, `pnpm build`, and the Playwright
    command from `CLAUDE.md`, with results
  - tests for every acceptance criterion, plus the boundary tests required by
    `quality-strategy.md` (authorization, anonymous denial, expired session)
  - for migrations: forward and down files, single transaction, local rollback
    test results. Prepared only, not applied to hosted.
  - documentation updated in the same change (task file, docs the behavior
    affects, `CLAUDE.md` commands if a new command exists and passes)
  - draft traceability matrix and a list of assumptions made
  - code review findings with dispositions
- Pass: all checks green at the commit, review findings resolved, scope matches
  the task. Fail: any red check, scope creep, unresolved review finding.
- Transitions: pass to Independent QA. Fail to Implementation. A needed design
  change goes to Design/Architecture; a needed criterion change to Specification.

## Gate 5: Independent QA

- Purpose: verify the criteria against the code, not against the summary.
- Owner: Independent QA Engineer. Approver: the QA Engineer, with Technical Lead
  concurrence on any accepted residual risk. The implementing agent may not be
  the sole QA approver and may not hold the QA role.
- Required evidence:
  - the final traceability matrix: every acceptance criterion mapped to evidence
    (test name and result, query, or recorded observation); see
    `quality-strategy.md`
  - a fresh run by QA of all checks at the commit under test
  - QA's own probes: boundary, adversarial, cross-household, anonymous,
    expired-session, offline, and error cases the implementer did not write
  - findings log with severity, resolution, and the commit that fixed each
  - the hosted verification script and cleanup plan
- Pass: every criterion has passing evidence; no open Critical or High finding;
  Medium findings fixed or accepted by the Technical Lead with a note; low
  findings logged. Fail: any criterion without evidence, any open Critical or
  High finding, any red check.
- Transitions: pass to Hosted Verification. Fail to Implementation; the fix
  commit reopens QA for the affected area and the traceability rows it touches.

## Gate 6: Hosted Verification

- Purpose: confirm behavior against the real hosted development services, with
  no residue.
- Owner: Release Manager. Approver: QA Engineer verifies the record; the founder
  approves any hosted migration apply and performs the signed-in browser pass.
- Preconditions: Independent QA passed on this exact commit. For a migration,
  the founder has approved the exact contents (migration approval policy below).
- Required evidence:
  - the CI run for the commit under test, with ID and conclusion
  - hosted migration result, when applicable: before and after state, applied in
    one transaction, confirmed not partly applied beforehand
  - hosted database checks: row-level security and policies, explicit grants,
    anonymous denial, composite and household-scoped constraints, function
    privileges
  - the full workflow through the real API code against the hosted database, on
    isolated temporary households, including cross-household denial
  - the founder's signed-in browser pass against QA's script, recorded with the
    date and outcome
  - cleanup record: what temporary data was created, what was removed, row
    counts before and after, and confirmation that the founder's data was not
    touched
- Pass: every check passes and cleanup is verified. Fail: any hosted deviation or
  residue.
- Transitions: pass to Closure. Fail to Implementation (a defect) or to
  Independent QA (a verification gap), with a regression test required before
  retry. A failed migration apply is reported to the founder before any retry.

## Gate 7: Closure

- Purpose: make the result durable and reportable.
- Owner: Delivery Lead. Approver: Release Manager (completeness); the founder
  acknowledges only residual risks that need acceptance.
- Required evidence:
  - the consolidated report (format below), complete
  - task file updated with implementation status, hosted and browser results,
    follow-ups, and the final status Done
  - documentation and decision records reflect final behavior
  - the final CI run on the merge commit is green
  - `status.md` updated: task moved to completed, locks released, next task
    named but not started
  - human release gates still shown as open if they are open
- Pass: all items present and consistent with the evidence. Fail: missing or
  contradictory evidence.
- Transitions: pass to Done. Fail to Closure. Done never starts the next task;
  the next task begins at Intake or Specification with its own approvals.
- Not allowed: marking Done from an implementation summary, from a green CI run
  alone, or while any gate lacks its evidence.

## Allowed transitions

| From | Forward | Backward or sideways |
| --- | --- | --- |
| Intake | Specification | Intake, Cancelled |
| Specification | Design/Architecture | Specification, Cancelled |
| Design/Architecture | Implementation | Design/Architecture, Specification |
| Implementation | Independent QA | Implementation, Design/Architecture, Specification |
| Independent QA | Hosted Verification | Implementation |
| Hosted Verification | Closure | Implementation, Independent QA |
| Closure | Done | Closure |

No gate may be skipped. Any gate may move to Blocked and back to the same gate.

## Migration approval policy

Applies to every migration in `packages/database`.

1. Prepare. The Domain/API Engineer writes the forward and down migrations in
   the reserved number, each in one transaction, with explicit grants and
   row-level security for every new table. Local tests prove the forward path,
   the rollback, grants, and RLS. Preparation needs no approval.
2. Review. The Technical Lead reviews the SQL. QA tests it at Independent QA.
3. Approve before hosted apply. The founder approves the exact contents of every
   migration applied to a hosted environment, including the development
   Supabase project. The request names the commit SHA, what each statement
   changes, whether any step is destructive, the rollback, and the checks that
   follow. Approval covers that commit's file only.
4. Apply. Only the Release Manager applies it, after Independent QA passed on
   that commit, after confirming the hosted state matches the expected prior
   state and is not partly applied, and in one transaction.
5. Immutable after apply. An applied migration is never edited. Corrections are
   a new forward migration with its own approval.
6. Destructive migrations (dropping data, rewriting user rows, changing
   ownership or the household boundary) need a separate explicit approval that
   names the data affected and the recovery path, even in development.
7. Production migrations need all of the above plus a recorded backup or restore
   point, a rehearsed rollback, and explicit founder approval for that release.
   No production environment exists yet, so none may be touched.
8. Locks. One migration author at a time; the number and author are in the locks
   table in `status.md` from Design/Architecture until Closure.
9. Seed data derived from typed sources (for example curated recipes) is
   regenerated with its documented command, and its drift test must pass.

## Delivery record (appended to each task file at Specification)

```text
## Delivery record
- Gate: <current gate>
- Roles held: Designer <session>, Tech Lead <session>, Engineers <sessions>,
  QA <session>, Release Manager <session>
- Locks: migration <number or none>; API contract owner <role or none>
- Decisions: <ID, default, approved date>
- Gate log: <gate, date, owner, approver, result, evidence link, commit SHA>
- Traceability: <AC id -> evidence>
- Findings: <id, severity, resolution, commit>
- Hosted verification and cleanup: <summary>
- CI: <run id, conclusion, commit SHA>
- Follow-ups and residual risks: <list>
```

## Consolidated task report

Every task ends with exactly one report, produced by the Delivery Lead and
recorded in the task file and presented to the founder. Sections, in order:

1. Gate reached
2. Work completed
3. Changed files and migrations
4. Acceptance-criterion evidence (the traceability matrix)
5. Automated and manual test results
6. Independent QA findings and resolutions
7. Hosted verification and cleanup results
8. CI run (ID, commit, conclusion)
9. Residual risks
10. Decisions requiring the founder
11. Recommended next gate or task

If a task stops early (Blocked or Cancelled), the report is still produced and
states the gate reached and why work stopped.
