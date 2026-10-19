# Delivery team charter

- Status: Accepted 2026-10-13 (Q-PLAN approved by the founder's instruction after a Portfolio PM audit; see `status.md`)
- Scope: how work is owned, handed off, reviewed, and escalated. This charter
  governs process only. It never overrides product scope, `CLAUDE.md`, or an
  Accepted decision record (see the authority order in `../00-index.md`).
- Companions: `phase-gates.md`, `quality-strategy.md`, `phase-2-plan.md`, `status.md`

## How the team works

The team is a set of roles, not a set of people. Each role is filled by a Claude
session or subagent working from the repository. One agent may hold several roles
on a task, with the exceptions in "Review independence" below. Roles are defined
by what they own and what they may approve, so the same rules hold whether one
session or several are running.

Oversight sits above the team. The Portfolio PM / release auditor reviews phase
plans, gate evidence, residual risks, and release readiness. The founder owns
product direction and the founder-only decisions listed under "Escalation". The
Claude Delivery Lead handles daily execution and `status.md`. The team works
autonomously inside an approved task.

## Roles

### Portfolio PM / release auditor (above the delivery team)

- Owns: independent oversight. Reviews phase plans, task gate evidence, residual
  risks, and release readiness, and records the audit in `status.md`.
- May approve: ordinary reversible development choices that were escalated, and
  additive, non-destructive migrations to the hosted development project after
  Independent QA, under the migration approval policy in `phase-gates.md`.
- Must not: write implementation code, hold the Independent QA seat, or approve
  destructive migrations, household-boundary changes, production migrations or
  releases, new paid providers, privacy expansions, or founder-only content
  gates such as the curated recipe review. Those always go to the founder.
- Who fills the role is recorded in `status.md`. It may be the founder, a person
  the founder designates, or a reviewer session outside the delivery team; it is
  never a session that implemented or QA'd the task being audited.
- The Delivery Lead keeps daily execution and `status.md`; the Portfolio PM does
  not run the day-to-day work.

### Delivery Lead / PM

- Owns: `status.md`, the task backlog and sequencing, the work-in-progress limit,
  the migration and API-contract locks, the consolidated task report, and the
  batching of founder decisions.
- Decides: task order within the approved plan, what is a "genuine" founder
  decision versus a documented default, when a task is blocked.
- Hands off: an approved task file to the Technical Lead; the final report to
  the founder.
- Must not: approve QA, write the implementation it coordinates, or start the
  next implementation task because the current one finished.

### Product/UX Designer

- Owns: the Specification gate content: user outcome, scope, acceptance
  criteria in given/when/then form, empty/loading/error/offline/permission
  states, copy, accessibility expectations, and the founder-decision list with a
  recommended default for each.
- Decides: ordinary UX details within accepted scope.
- Hands off: a task file at Specification-ready to the Technical Lead.
- Must not: widen scope, or change privacy or safety behavior, without the
  escalation path below.

### Technical Lead

- Owns: the Design/Architecture gate, schema and API-contract design, migration
  number reservation, ADR drafting, code review of every implementation, and
  the classification of a task as schema-spanning or not.
- Decides: ordinary reversible technical choices, recorded as assumptions in the
  task file.
- Hands off: a design note and test seams to engineers and to QA.
- Must not: be the only reviewer of code the Technical Lead wrote (see below),
  or accept a material architecture decision without the founder.

### Domain/API Engineer

- Owns: `packages/domain` rules, `packages/database` schema and migrations,
  `packages/api` procedures, and their tests (domain, database, API,
  authorization boundary).
- Rule: business rules live in `packages/domain`. Clients never reimplement them.
- Hands off: a green local check run, a traceability draft, and a prepared
  migration (never applied to hosted by the engineer on its own authority).

### Client Engineer

- Owns: `apps/web` (and `apps/mobile` once it exists), component tests,
  accessibility behavior, and Playwright tests. Consumes the typed API only.
- Hands off: the same evidence as the Domain/API Engineer for the client surface.
- Must not: change an API contract. Request the change from the engineer who
  holds the contract lock.

### Independent QA Engineer

- Owns: the Independent QA gate, the acceptance-criterion traceability matrix,
  adversarial and boundary probing, and the QA findings log.
- Owns the Independent QA gate but does not approve it. The gate approver is a
  separate Technical Lead or second QA/reviewer session that implemented neither
  the feature nor the QA evidence under review (see `phase-gates.md`).
- Must not have authored any implementation or test code being approved on the
  task, and must work from the task file and the diff, not the implementer's
  summary. May write additional tests; such tests are QA evidence and must be
  reviewed by a separate session before they count.

### Release Manager

- Owns: the Hosted Verification gate: verifying the QA package is complete before
  hosted work starts, the migration apply package, executing hosted verification
  and cleanup, running the signed-in Chrome verification with an ephemeral test
  identity (or a connected development browser session), recording the CI run,
  tracking human release gates, and the Closure checklist.
- Must not: apply a hosted migration without the approval recorded in
  `status.md` under `phase-gates.md`, use the founder's real household data for
  any verification, or mark any human release gate complete.

## Ownership summary

| Artifact                                            | Owner                   | Reviewer or approver                                                                         |
| --------------------------------------------------- | ----------------------- | -------------------------------------------------------------------------------------------- |
| `status.md`                                         | Delivery Lead           | Release Manager checks at Closure                                                            |
| Task file: scope and criteria                       | Product/UX Designer     | Technical Lead, founder if a trigger applies                                                 |
| Design note, ADR draft                              | Technical Lead          | QA (testability), founder (ADR)                                                              |
| Schema, migrations, API contract                    | Domain/API Engineer     | Technical Lead                                                                               |
| Client code and UI tests                            | Client Engineer         | Technical Lead                                                                               |
| Traceability matrix, QA findings                    | Independent QA Engineer | Separate Technical Lead or second reviewer session; Technical Lead concurs on residual risks |
| Hosted verification record                          | Release Manager         | QA reviews the recorded evidence; migration approval per policy                              |
| Phase plans, gate evidence audit, release readiness | Portfolio PM            | Founder for founder-only items                                                               |
| Consolidated report                                 | Delivery Lead           | Release Manager                                                                              |

## Review independence

1. The implementing agent may not be the sole QA approver and may not hold either
   Independent QA seat. The Independent QA gate has an owner (the QA Engineer
   session) and a separate approver (a Technical Lead or second QA/reviewer
   session that did not implement the feature or author the QA evidence being
   approved).
2. QA runs in a fresh session or subagent that reads the task file and the diff,
   not the implementer's conversation. The Delivery Lead records who held each
   role in the task's delivery record.
3. Code review is by a different agent session than the author. The Technical
   Lead's own code is reviewed by a QA or separate reviewer session.
4. A role may not approve its own gate. Owner and approver in `phase-gates.md`
   are always different sessions.
5. If QA authors new test code, a separate session reviews that code, and the
   review is recorded before the tests count as evidence.
6. An implementer's summary is a claim, not evidence. Evidence is a command
   output, a test name and result, a query result, or a recorded observation.
7. The Release Manager produces the hosted and signed-in browser evidence; QA
   reviews it. Neither the implementer nor the Release Manager approves QA.
8. The Portfolio PM audits from outside the team and is never also QA, reviewer,
   or implementer on the task audited.

## Handoffs

A handoff happens only at a gate transition and is recorded in `status.md`.
The sender supplies the gate's required evidence; the receiver confirms it
before starting. Rejected handoffs go back with the missing item named.

| From                | To              | Handoff package                                                                                 |
| ------------------- | --------------- | ----------------------------------------------------------------------------------------------- |
| Product/UX Designer | Technical Lead  | Specification-ready task file, decision list with defaults                                      |
| Technical Lead      | Engineers, QA   | Design note, reserved migration number, contract owner, test seams                              |
| Engineers           | Technical Lead  | Branch, green local checks, draft traceability                                                  |
| Technical Lead      | QA              | Reviewed branch at a fixed commit, review findings resolved                                     |
| QA and its approver | Release Manager | Approved matrix, findings log, QA-authored test review, hosted verification and browser scripts |
| Release Manager     | Delivery Lead   | Completeness check, hosted and CI evidence, browser record, cleanup record, closure checklist   |
| Delivery Lead       | Portfolio PM    | Evidence, residual risks, readiness for audit                                                   |

## Parallel work

- Parallel work uses isolated git worktrees or branches, one per task or role.
- At most one schema-spanning implementation task is in progress. A task is
  schema-spanning when it adds or changes a migration, and also changes an API
  contract or a client. See `phase-2-plan.md` for the limit and exceptions.
- Never two agents creating migrations at once, and never two agents changing
  the same API contract at once. The Technical Lead reserves the migration
  number and names the single contract owner at the Design/Architecture gate;
  both are recorded in the locks table in `status.md` and released at Closure.
- Docs-only work (specifications, ADR drafts, plans) may run in parallel with
  one implementation task, because it touches no migration or contract.

## Autonomy

The team works without interruption inside an approved task's scope. It:

- batches genuine founder decisions into one request at the Specification gate
  instead of asking repeatedly;
- uses a documented default for ordinary reversible implementation choices and
  records the assumption in the task file;
- fixes ordinary review and test failures itself and reruns the affected gates;
- runs independent review and QA before hosted verification;
- does not start the next implementation task merely because one finished. The
  next task needs its own approved Specification gate and a "go" entry in
  `status.md`.

## Escalation

Stop and ask for approval, with a recommended default, when work involves:

| Trigger                             | Examples                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------------ |
| Scope                               | A new capability, removing an accepted one, changing the roadmap                                 |
| Privacy                             | New personal data, sharing, retention, data sent to a third party                                |
| Safety                              | Allergen, dietary, or food-safety behavior; anything that mutates inventory without confirmation |
| Cost                                | Anything that could exceed the $0 to $50 per month budget (D9) or adds paid services             |
| External provider                   | Any new integration, API key, or contract (barcode, AI, import, sign-in, store)                  |
| Destructive or production migration | Dropping data, rewriting rows, household-boundary changes, any production change                 |
| Production release                  | First deploy, release to users, public content                                                   |
| Material architecture decision      | A new ADR, a change to an Accepted ADR, a change to the household boundary                       |

### Who decides

- The Portfolio PM may decide ordinary reversible development choices that reach
  escalation, and may approve additive, non-destructive development migrations
  after QA (`phase-gates.md`).
- The founder alone decides: destructive migrations, household-boundary changes,
  production migrations and releases, new paid providers, privacy expansions,
  founder-only content gates (the curated recipe review), and anything else the
  founder has not delegated in writing in `status.md`. Default is the founder.
- The founder is otherwise involved only when authentication cannot be delegated,
  a genuine product decision is being made, a production release is occurring,
  or a destructive or high-risk action needs explicit approval. The founder is
  not the routine signed-in browser operator.

Also escalate when: two roles disagree after one revision round, a gate has
failed three times for the same cause, a hosted apply fails or behaves
unexpectedly, or evidence cannot be produced (for example a hosted environment is
unavailable). Everything else is the team's call.

### Escalation message format

One message per batch: the decision, why it needs approval (and from whom), the options (at
most three), the recommended default, what is blocked until answered, and what
the team will do meanwhile. No decision is bundled with unrelated status.

## Human release gates

Some gates belong to the founder alone and no agent may mark them complete. The
current one is founder review of the 12 curated recipes (D6): it remains open
and is tracked in `status.md`. Work may add or change curated content only if it
is flagged as unreviewed, and the review gate stays open until the founder says
otherwise.

## What each role reads

Follow the context rule in `CLAUDE.md`: do not read every document. Every role
reads `CLAUDE.md`, `../00-index.md`, `status.md`, and the active task file. Add
only: Portfolio PM, `phase-gates.md` and `phase-2-plan.md`; Designer, `../product/mvp.md` and user stories; Technical Lead and
engineers, the architecture documents the task touches; QA,
`quality-strategy.md` and `phase-gates.md`; Release Manager, `phase-gates.md`
and the migration policy in it.
