# Task 019: Shopping-list add idempotency

- Status: Draft (Gate 1 Intake passed 2026-10-25)
- Owner: Delivery Lead (Intake)
- Related decision/docs: `delivery/phase-2-plan.md` (Task 019), `tasks/007-shortfall-and-shopping-list.md` (follow-up 2), `tasks/008-confirmed-cooking-deductions.md` (T008-A3, AC13, section 5: the reusable pattern), `delivery/quality-strategy.md` ("Required boundary tests" item 5, "Known gaps"), `architecture/security-privacy.md`

This is the one authoritative Task 019 file. It holds the Intake record (Gate 1) and each later gate adds its own section below it. Where a later section differs from an earlier one, the later one binds.

## Intake record (Gate 1, 2026-10-25)

- Outcome (one sentence): repeating a confirmed `shopping.addFromRecipe` request (a double click, a retry after a lost response, a replayed request) never adds or merges the same amounts into the household's shopping list twice.
- Roadmap item: Phase 2 plan Task 019, the Task 007 follow-up (no idempotency key on "add to shopping list"); quality strategy boundary test 5 ("a repeated request is idempotent").
- Authority: the founder's standing authority of 2026-10-25 to run Task 019 from Gate 1 forward, plus the standing direction of 2026-10-18 (routine gates without approval requests). It does not authorize release, PR #31 changes, accounts, credentials, providers, or terms.
- Predecessor check: Task 014 is durably Done. `origin/main` is `da60afae1617d73c392b373ebc51cb8bc8139910`, the recorded tip, with `main` CI run 40250022455 success. Tasks 007 and 008 are Done; Task 008's pattern is the reference.
- Repository note: `PROJECT_INSTRUCTIONS.md` and `PROJECT_PM.md` were named in the start request but do not exist in the repository at this head. Repository task, status, and ADR records are authoritative, as the request says; `status.md` and `phase-2-plan.md` are the synchronized surfaces.

### Scope

In: the `shopping.addFromRecipe` procedure, its input contract, the web client that calls it (`apps/web/components/shortfall-review.tsx`), the storage the idempotency needs, tests at every layer the change touches, and the records.

Design decides required versus optional key; the default is required, since web is the only caller and an optional key leaves an unprotected path.

Out: every other shopping procedure (`addManual`, `updateItem`, `setChecked`, `removeItem`, `clearChecked`), the deduction endpoint (Task 008, unchanged), mobile (it calls only `shopping.get`), key expiry or cleanup jobs, offline queued writes, moving bought items into the pantry (Task 017), and Tasks 015, 016, and 018.

### Classification

| Question | Answer | Basis |
| --- | --- | --- |
| Schema-spanning | LIKELY, decided at Design/Architecture | A repeat after the list has changed (an item removed, merged, or checked off) can only be recognised by a durable per-household record of the key. List rows cannot carry it without corrupting merge semantics. Design confirms or finds a no-migration alternative; if a migration is needed it takes the schema-spanning slot and migration number 0011; if Design finds a no-migration route the task runs in the non-schema slot instead |
| API contract owner | Task 019, claimed at Design | The input change is certain (a key field); only the storage is undecided. Web is the only caller; mobile does not call it |
| Migration class | Class A expected | One new table, additive, no existing table, policy, grant, or constraint touched; tested rollback. Development apply is delegated only if the Specification says so |
| External provider | NO | No retailer, store, price, or SDK |
| Founder triggers (`team-charter.md`) | None at Intake | No new personal data (the record holds a key, a hash, and two counts, no list contents), no cost, no provider, no household-boundary change |
| Safety | Charter safety trigger not present | Shopping-list rows are not pantry inventory. Explicit confirmation is unchanged: nothing is added without the user's confirm; a repeat only ever adds nothing |
| Hosted Verification | Required if the migration exists (rule 6) | Class A hosted apply and the hosted run are the Release Manager's; any step needing credentials this session does not hold is reported, never invented |
| Work-in-progress slot | Schema-spanning slot (limit 1), claimed at Design if the migration is confirmed | Free. No other task is active. Tasks 015, 016, 018 are not started |

### Dependencies

| Dependency | State | Effect |
| --- | --- | --- |
| Task 007 `shopping.*` procedures and tests | Done | Behavior to preserve: household authorization, anonymous and expired-session denial, exact decimal quantity merge (`mergeQuantities`), list limit, explicit positions |
| Task 008 idempotency pattern (`unique (household_id, idempotency_key)`, canonical request fingerprint, replay returns the original result, same key with a different payload is `CONFLICT`, rolled-back first attempt frees the key) | Done | Reused. Differences to decide at Design: the shopping list already serializes writers with a row lock, which can order the replay check |
| Task 012 and 013 mobile | Done | No mobile call path to `addFromRecipe`; the mobile allowed-API surface must stay unchanged |
| Next.js advisory (project risk F9) | Open | Not part of this task. It is triaged as its own item before any hosted exposure; recorded in the status Blockers |

### Success measures

1. A repeated identical confirmed request changes nothing and returns the original `{ added, merged }`.
2. The same key with a different payload is rejected and changes nothing.
3. Two truly concurrent requests with the same key apply exactly once.
4. A failed first attempt leaves nothing and the key usable.
5. Web double submit and retry-after-error send one key per confirmation and the user is not told an item was added twice. A replay returns the original `{ added, merged }`, optionally with `replayed: true` as in Task 008.
6. Authorization, anonymous and expired-session denial, privacy in logs, and exact decimals are as before.

### Intake verdict (Delivery Lead)

Bounded: one procedure, one client, at most one additive migration. Serves the approved roadmap. Classified. Fits the work-in-progress limit. Gate 1 Technical Lead review (independent session, 2026-10-25): APPROVE WITH CHANGES, seven findings (five low, one medium, one info), none blocking. All applied in one correction pass in this file; Gate 1 PASSED.

## Delivery record

- Gate: 1 Intake PASSED; Specification next (Draft)
- Roles held: Delivery Lead: this session. Technical Lead (Gate 1 approver): independent review subagent session. Other seats are assigned at their gates.
- Locks: migration none yet (0011 free, decided at Design); API contract owner none yet
- Migration class and delegation: expected Class A; delegation line is set at Specification
- Decisions: none yet
- Gate log: Gate 1 Intake, 2026-10-25, owner Delivery Lead, approver Technical Lead, PASS WITH CHANGES applied
- Traceability: not yet (Specification)
- Findings: none
- Hosted verification, browser record, and cleanup: not yet
- Portfolio PM audit: not yet
- CI: base `main` run 40250022455 success at `da60afae1617d73c392b373ebc51cb8bc8139910`
- Follow-ups and residual risks: the Task 007 gap (no idempotency key on add-to-list) is marked resolved only when this task closes; Next.js advisory F9 (open, outside this task); key growth is unbounded but small if a table is added (to be recorded at Design)
