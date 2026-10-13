# Task: short outcome

- Status: Draft | Ready | In progress | Blocked | Done
- Owner:
- Related decision/docs:

## User outcome

One sentence describing what becomes possible for the user.

## In scope

- Concrete behavior

## Out of scope

- Nearby behavior intentionally excluded

## Acceptance criteria

- Given/when/then observable result
- Error, empty, loading, offline, and permission behavior where relevant
- Accessibility expectation

## Data and API impact

New or changed fields, endpoints, events, migrations, and compatibility concerns.

## Privacy and safety

Data collected, authorization boundary, confirmations, retention, and risks.

## Decisions

Founder decisions, each with a recommended default, and ordinary choices with
their documented defaults. Number them with task-scoped IDs, `T<task number>-D<n>`
(for example `T008-D1`). Roadmap decisions D1-D13 and the historical Task 006 and
007 decisions D14-D23 keep their identifiers; task-scoped IDs are never promoted
to roadmap decisions unless the founder explicitly decides to.

## Test plan

- Unit:
- Integration:
- End-to-end:

## Delivery record

Required for Phase 2 tasks and later. Add this section at the Specification gate
and keep it current at every gate transition. The format, gate rules, and
evidence requirements are in `docs/delivery/phase-gates.md` ("Delivery record"
and "Consolidated task report"). Number acceptance criteria AC1, AC2, ... so QA
can trace each to evidence, and state the development migration delegation line.

```text
- Gate:
- Roles held:
- Locks (migration number, API contract owner):
- Migration class (A or B) and delegation:
- Decisions:
- Gate log:
- Traceability (AC -> evidence):
- Findings:
- Hosted verification, browser record, and cleanup:
- Portfolio PM audit:
- CI:
- Follow-ups and residual risks:
```

## Claude implementation prompt

```text
Implement only this task. First read CLAUDE.md, docs/00-index.md,
docs/delivery/status.md, this file, and the related documents listed above. Summarize assumptions and affected files.
Make the smallest coherent change that satisfies every acceptance criterion.
Run relevant checks and report changed files, verification results, remaining
risks, and any decision that still needs human approval.
```

