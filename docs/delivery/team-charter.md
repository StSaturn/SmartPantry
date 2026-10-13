# Delivery team charter

- Status: Proposed (pending founder approval; see `status.md`)
- Scope: how work is owned, handed off, reviewed, and escalated. This charter
  governs process only. It never overrides product scope, `CLAUDE.md`, or an
  Accepted decision record (see the authority order in `../00-index.md`).
- Companions: `phase-gates.md`, `quality-strategy.md`, `phase-2-plan.md`, `status.md`

## How the team works

The team is a set of roles, not a set of people. Each role is filled by a Claude
session or subagent working from the repository, with the founder as the only
human. One agent may hold several roles on a task, with the exceptions in
"Review independence" below. Roles are defined by what they own and what they may
approve, so the same rules hold whether one session or several are running.

The founder owns product direction and every decision listed under "Escalation".
The team owns everything else, and works autonomously inside an approved task.

## Roles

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
- Is the only role that can pass the Independent QA gate (see `phase-gates.md`).
- Must not have authored any implementation or test code being approved on the
  task, and must work from the task file and the diff, not the implementer's
  summary. May write additional tests; such tests are QA evidence.

### Release Manager

- Owns: the Hosted Verification gate: the migration apply package, executing
  hosted verification and cleanup, recording the CI run, tracking human release
  gates, and the Closure checklist.
- Must not: apply a hosted migration without the approval recorded in
  `phase-gates.md`, or mark any human release gate complete.

## Ownership summary

| Artifact | Owner | Reviewer or approver |
| --- | --- | --- |
| `status.md` | Delivery Lead | Release Manager checks at Closure |
| Task file: scope and criteria | Product/UX Designer | Technical Lead, founder if a trigger applies |
| Design note, ADR draft | Technical Lead | QA (testability), founder (ADR) |
| Schema, migrations, API contract | Domain/API Engineer | Technical Lead |
| Client code and UI tests | Client Engineer | Technical Lead |
| Traceability matrix, QA findings | Independent QA Engineer | Technical Lead concurs on residual risks |
| Hosted verification record | Release Manager | QA, founder (migration approval, signed-in pass) |
| Consolidated report | Delivery Lead | Release Manager |

## Review independence

1. The implementing agent may not be the sole QA approver. The role that wrote
   code or tests for a task cannot pass that task's Independent QA gate.
2. QA runs in a fresh session or subagent that reads the task file and the diff,
   not the implementer's conversation. The Delivery Lead records who held each
   role in the task's delivery record.
3. Code review is by a different agent session than the author. The Technical
   Lead's own code is reviewed by the QA Engineer or a separate reviewer session.
4. A role may not approve its own gate. Owner and approver in `phase-gates.md`
   are always different sessions.
5. An implementer's summary is a claim, not evidence. Evidence is a command
   output, a test name and result, a query result, or a recorded observation.
6. The founder's signed-in browser pass is independent evidence and is requested
   once per task, after QA has passed, using a script written by QA.

## Handoffs

A handoff happens only at a gate transition and is recorded in `status.md`.
The sender supplies the gate's required evidence; the receiver confirms it
before starting. Rejected handoffs go back with the missing item named.

| From | To | Handoff package |
| --- | --- | --- |
| Product/UX Designer | Technical Lead | Specification-ready task file, decision list with defaults |
| Technical Lead | Engineers, QA | Design note, reserved migration number, contract owner, test seams |
| Engineers | Technical Lead | Branch, green local checks, draft traceability |
| Technical Lead | QA | Reviewed branch at a fixed commit, review findings resolved |
| QA | Release Manager | Passed matrix, findings log, hosted verification script |
| Release Manager | Delivery Lead | Hosted and CI evidence, cleanup record, closure checklist |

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

Stop and ask the founder, with a recommended default, when work involves:

| Trigger | Examples |
| --- | --- |
| Scope | A new capability, removing an accepted one, changing the roadmap |
| Privacy | New personal data, sharing, retention, data sent to a third party |
| Safety | Allergen, dietary, or food-safety behavior; anything that mutates inventory without confirmation |
| Cost | Anything that could exceed the $0 to $50 per month budget (D9) or adds paid services |
| External provider | Any new integration, API key, or contract (barcode, AI, import, sign-in, store) |
| Destructive or production migration | Dropping data, rewriting rows, any production change |
| Production release | First deploy, release to users, public content |
| Material architecture decision | A new ADR, a change to an Accepted ADR, a change to the household boundary |

Also escalate when: two roles disagree after one revision round, a gate has
failed three times for the same cause, or evidence cannot be produced (for
example a hosted environment is unavailable). Everything else is the team's call.

### Escalation message format

One message per batch: the decision, why it needs the founder, the options (at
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
only: Designer, `../product/mvp.md` and user stories; Technical Lead and
engineers, the architecture documents the task touches; QA,
`quality-strategy.md` and `phase-gates.md`; Release Manager, `phase-gates.md`
and the migration policy in it.
