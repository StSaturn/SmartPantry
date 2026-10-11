# Claude workflow and prompt kit

The root `CLAUDE.md` supplies standing instructions. Each session should add one
bounded task, not repeat the product history.

## 1. Turn an idea into a task

```text
Read CLAUDE.md, docs/00-index.md, docs/product/mvp.md, and
docs/tasks/TEMPLATE.md. Convert the following idea into one implementation task:

<IDEA>

Do not write code. Identify user outcome, in/out of scope, acceptance criteria,
edge cases, data/API impact, privacy and safety concerns, test plan, and any
decision I must make. Flag anything outside MVP. Save the result under
docs/tasks/ using the next available number and a short kebab-case name.
```

## 2. Implement an approved task

```text
Read CLAUDE.md, docs/00-index.md, and <TASK_FILE>. Read only the additional docs
linked by those files. Inspect existing code before proposing changes.

Implement only the task's accepted scope. Keep domain calculations independent
of UI and external providers. Do not invent unresolved API behavior. Add or
update tests for every acceptance criterion, run the relevant checks, and update
docs if behavior changed. Finish with: changed files, checks run and results,
assumptions, unresolved risks, and the next smallest task. Do not begin that next
task.
```

## 3. Diagnose a bug without changing code

```text
Read CLAUDE.md and the smallest relevant docs selected through docs/00-index.md.
Investigate this report without editing files:

<BUG_REPORT>

Reproduce when possible. Return the most likely root cause with evidence, the
affected boundary, user impact, a minimal fix plan, regression tests, and any
data repair needed. Separate confirmed facts from hypotheses.
```

## 4. Review a change

```text
Review the current change against CLAUDE.md, <TASK_FILE>, and its acceptance
criteria. Focus on correctness, household authorization, privacy, deterministic
quantity math, schema compatibility, offline conflicts, accessibility, and
missing tests. Report actionable findings by severity with file and line. If
there are no findings, say so and list residual testing risks. Do not edit code.
```

## 5. Make an architecture decision

```text
Read CLAUDE.md, docs/architecture/overview.md, docs/decisions/README.md, and the
relevant architecture document. Evaluate this decision:

<DECISION>

Compare at most three credible options using product fit, implementation effort,
operating cost, privacy/security, offline support, vendor lock-in, and exit cost.
Recommend one, state assumptions and evidence that needs verification, and draft
a Proposed ADR. Do not initialize or migrate the project until I accept it.
```

## Context-saving habits

- Start a new Claude session when the task changes substantially.
- Give file paths instead of pasting file contents already in the repository.
- Ask for a plan first on changes spanning schema, API, and both clients.
- Keep one task file authoritative; amend it instead of accumulating chat-only
  requirements.
- Use screenshots or logs only for the failing surface and redact private data.
- Ask Claude to state assumptions once, then record durable ones in docs or ADRs.

