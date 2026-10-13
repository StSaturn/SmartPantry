# Task 009: Fullness bands in calculations, and pantry reconciliation

- Status: Draft (Specification drafted 2026-10-13; waiting for founder approval of the decision package)
- Owner:
- Related decision/docs: `product/roadmap.md` (Phase 2, P0; D5, D7), `product/user-stories.md` US-2.2 and US-2.9, `product/open-questions.md` (question 1, inventory accuracy), `product/mvp.md` (fullness converts to an amount only when package size is known), `architecture/data-model.md` (InventoryEvent, quantity and confidence), `architecture/security-privacy.md` (confirmation before inventory changes), `delivery/phase-2-plan.md` (Task 009, Q-FULL, Q-RECON), `tasks/008-confirmed-cooking-deductions.md` (deductions create the uncertainty reconciliation resolves)

## Intake record (Gate 1, passed with changes 2026-10-13)

- Outcome (one sentence): calculations use an item's fullness band (D5) when its package size is known, always show their uncertainty, and a quick review mode lets the user correct the pantry.
- Roadmap item and stories: Phase 2 P0 "Fullness bands in calculations; uncertainty shown, never hidden"; US-2.2 and US-2.9. Decisions D5 (fullness values) and D7 (no mass-to-volume conversion) stay in force.
- Classification:
  - Schema-spanning: YES (new nullable package-size columns on `pantry_items`, an API contract change, a client change). The one-schema-task limit applies; the slot was free when Task 008 closed.
  - External provider: NO. No retailer, barcode, nutrition, coupon, or AI service is involved or may be assumed (this includes prefilling package size from a barcode or product database, which is Task 011).
  - Founder triggers (`delivery/team-charter.md`, "Escalation"): (1) uncertainty and safety, including "anything that mutates inventory without confirmation": a wrong fullness-to-amount conversion could overstate stock, allergen-relevant stock included; reconciliation writes must be explicitly user-initiated and revertible; (2) private-beta inventory accuracy (open question 1). Privacy: no new personal data. Cost: none.
  - Founder-only decisions: batched below (T009-D1 to T009-D5), including the plan-level Q-FULL (T009-D1) and Q-RECON (T009-D2).
- Dependencies: Task 008 (Done, merged as `f870a5a`), Tasks 004 to 007 (done). Task 015 depends on this task. The approved Task 008 cooking, deduction, and undo behavior and its `reverts_event_id` chain must keep working (AC13).
- Work-in-progress fit: schema-spanning slot taken by this task; nothing else active.
- Boundedness and the BINDING split trigger: the task stays one reviewable change only while reconciliation needs no new table, no new event type, and no `CHECK`, backfill, or rewrite on an existing table. Reconciliation reuses `inventory_events` (`correct`, which already exists). If Design/Architecture finds any of those needed, work STOPS and the task is split into 009a (package size and fullness in calculations) and 009b (reconciliation review), and the split is put in front of the founder before anything else proceeds. A `CHECK` or backfill on an existing table is a Class B migration and is a founder item.
- Scope guards: no mass-to-volume conversion when applying fullness (D7); no provider or barcode prefill; no periodic or unprompted prompting (T009-D2); no automatic application of fullness to existing items (AC12).
- Not reserved at Intake or Specification: migration number 0008 and the API contract owner are reserved at Design/Architecture.

## User outcome

An Organizer who marks how full a package is (and, once, how big the package is) gets calculations that use a clearly labelled estimated amount instead of silently treating the item as unknown, and can open a quick review to confirm, adjust, empty, or skip items so the pantry stays trustworthy, with nothing changed without their explicit action.

## In scope

- Package size on a pantry item: an optional exact amount with a mass, volume, or count unit (for example 500 g, 1 l, 12 each), stored normalized with the user's original text.
- Fullness to amount in `packages/domain` (exact decimals; unopened 1, mostly full 0.75, half 0.5, low 0.2, empty 0): applied only when the package size is a known exact number, result confidence `estimated`. The existing `quantityFromFullness` is the starting point.
- Uncertainty everywhere it is used: the pantry list, matching, "cook tonight" suggestions, and shortfall keep labelling fullness-derived amounts as approximate ("about", "probably enough", estimated shortfall reasons) and never present them as confirmed.
- A user-opened "Review pantry" mode: list active items (approximate and unknown first), and per item Confirm, Adjust, Mark empty, or Skip. Writes are one item at a time, explicit, stale-checked, and recorded as `correct` events that item-level undo can revert.
- Web client for both (pantry form field and review page). Same typed API for web and (later) mobile.

## Out of scope

- Barcode, product database, or nutrition prefill of package size (Task 011); any external provider.
- Mass-to-volume conversion; a density table (D7).
- Automatic or periodic reconciliation prompts, notifications, banners, schedules, or reminders (T009-D2).
- Bulk "confirm everything" and any AI-proposed values.
- Applying fullness or package size automatically to existing items; backfilling data.
- Deducting estimated (fullness-derived) amounts in the Task 008 cooking flow: they stay non-deductible.
- A reconciliation table or session record, a new event type, and changes to Task 008 tables (see the binding split trigger).
- Mobile screens, offline writes, household roles (Phase 3), the 12 curated recipes review, and the production hardening `H-R1-3`.

## Acceptance criteria

Each criterion is observable by someone who did not write it. States listed apply to every new screen or call: loading, empty, error with retry, offline (error with retry, edits kept), permission denied (signed out, expired session, no household).

- AC1. Package size entry. Given a pantry item form, when the user enters a package size such as "500 g", "1 l", or "12 each", then it is stored normalized (g, ml, each) with the original text, and shown back in the user's measurement system. Blank clears it. Approximate or unparseable text ("about 500 g", "a big bag", "1e3", negative, zero) is rejected with a specific message and nothing changes.
- AC2. Fullness to amount. Given an item with a fullness band other than unknown and a known package size, when the band is set or the size changes, then the stored amount is size times the D5 fraction in exact decimals (for example 1 kg, half: 500 g), with confidence `estimated` and no rounding in storage. A band of empty gives 0, and the item is empty, not archived.
- AC3. No size, no number. Given an item with a fullness band and no package size, then no amount is invented: it stays uncertain, is labelled as such, and the item explains that adding a package size gives an estimate. Behavior is unchanged from today for these items.
- AC4. Explicit band beats an old exact amount only when size is known. Given an item with an exact amount and a known package size, when the user explicitly chooses a fullness band, then the amount becomes the estimate (confidence `estimated`) after the form states this plainly, and the change is recorded and undoable. Given no package size, an exact amount stays exact (today's rule).
- AC5. Dimension safety (D7). The package size unit must be in the same dimension as the item's amount unit (mass with mass, volume with volume, count with count). A mismatch is rejected with a specific message; mass-to-volume conversion is never attempted.
- AC6. Uncertainty shown, never hidden. Given an estimated fullness-derived amount, then the pantry list, matching ("probably enough" rather than "enough"), suggestions, and shortfall (available-estimated reason) all mark it approximate in words, and a confirmed amount is never described as estimated or the reverse.
- AC7. Not deductible. Given an estimated fullness-derived amount, then the Task 008 review lists it under "Cannot be deducted" and `cooking.confirm` refuses it (`NOT_DEDUCTIBLE`), exactly as for other approximate amounts.
- AC8. Reconciliation is user-opened only. Given any state of the pantry, then no prompt, modal, banner, notification, badge count, or scheduled reminder about reconciliation appears; the only entry is an ordinary link or button the user chooses (T009-D2).
- AC9. Review list. Given the Review pantry page, then active items appear grouped by location with items whose amount is approximate, estimated, or unknown first; each row shows name, location, the amount with its uncertainty in words, and when it was last corrected or added; archived items do not appear.
- AC10. Item actions. Given a row, then Confirm (only when there is a numeric amount: keeps the amount, sets confidence to confirmed), Adjust (enter an exact amount, or choose a fullness band), Mark empty (amount 0, item stays active), and Skip (writes nothing, row stays). Each write is one explicit press for one item, shows what will change, and is announced when done.
- AC11. Writes are events and are revertible. Given Confirm, Adjust, or Mark empty, then exactly one `correct` event is recorded with before and after, the item row and the event share one timestamp taken after the item lock (HV-1 rule), replaying the item's event trail gives the stored quantity, and `pantry.undo` can revert it while it is the item's latest event.
- AC12. No automatic changes. Given existing items, then no migration or code path changes any existing item's amount, confidence, fullness, or package size; package size starts empty everywhere; opening the review page, viewing, or skipping writes nothing.
- AC13. Task 008 regression. Cooking review, `cooking.confirm`, replay by idempotency key, `cooking.undo`, the revert chain, and the 0007 integrity triggers behave exactly as before. Reconciling an item that a cook touched is allowed; a later cook undo is then refused `NOT_LATEST` as already designed.
- AC14. Stale screens cannot overwrite. Given a review row loaded before the item changed, when the user acts, then the write is refused with a clear "this changed, refresh" message and nothing is written; a double press writes once.
- AC15. Authorization and privacy. Every new or changed procedure is household-scoped. A second household sees and changes none of this household's items or events (not found, identical to unknown ids); signed-out, expired, and no-household callers are refused with the existing tokens; the anonymous role has no access. No pantry names, amounts, or ids appear in logs, and no new personal data is collected.
- AC16. Migration. The migration only adds nullable columns to `pantry_items` (and any needed explicit grants for them), changes no existing column, policy, grant, constraint, or row, ships with a tested `.down.sql`, applies in one transaction, and leaves existing rows byte-identical.
- AC17. Exactness. Conversion and sums use exact decimals; the display layer rounds for reading only; round trips (size, band, back to band) lose nothing in storage.
- AC18. Accessibility. All controls have labels; the review list is a real list; status and errors are announced politely or as alerts; uncertainty and state are conveyed by words, not color; the whole flow works by keyboard with a visible focus ring; axe reports no violations. A manual VoiceOver pass of the review page is required at Hosted Verification, with database-verified evidence before cleanup (lesson from Task 008 R5).

## Data and API impact

- Database: one additive migration on the existing `pantry_items` table: nullable package-size value, unit, and original text columns (final names at Design/Architecture). No new table, no new event type, no backfill, no `CHECK` on existing tables (binding split trigger). Expected Class A.
- Domain (`packages/domain`): package-size parsing and validation reusing the quantity parser; fullness-to-amount (exists, extended); same-dimension check; describing estimated amounts. Business rules stay here.
- API: pantry create and update accept package size; new reconcile procedure(s) taking the item, the action, and the expected current version (updatedAt or last event id) for the stale check; a list procedure (or an option on `pantry.list`) for the review ordering. Contract frozen by one owner at Design/Architecture.
- Client: package-size field and fullness help in the pantry form; Review pantry page and link; uncertainty wording reused from the domain.
- Compatibility: all new fields optional; old clients and existing rows unaffected; Task 008 tables and triggers untouched.

## Privacy and safety

- Data: pantry package sizes only; no new personal data; logs carry stable error codes only.
- Confirmation: every inventory change is an explicit user press for one item; nothing is proposed-then-applied by the system; no AI.
- Safety: estimated amounts are labelled in words everywhere and never deducted by the cooking flow; matching says "probably" for estimated stock; allergen and exclusion logic is untouched and still ingredient-name based.
- Risks: users may over-trust estimates (mitigated by wording and AC6); a mistaken package size skews every estimate (mitigated by showing the size, easy edit, undo); reconciliation fatigue (mitigated by user-opened only and skip).

## Decisions

Founder decisions (batched once; approval records them as approved defaults or amendments):

- T009-D1 (plan label Q-FULL). Confidence and package-size entry for fullness. Recommended: a fullness-derived amount is labelled `estimated`; package size is OPTIONAL everywhere (never required to save an item); items without a size stay uncertain exactly as today. Alternatives: label them `inferred`; require a package size whenever a fullness band is chosen.
- T009-D2 (plan label Q-RECON). How often to prompt reconciliation. Recommended: never prompt. The Review pantry page is reachable only from a normal link the user chooses; no banner, badge, count, notification, or schedule. Alternative: a passive, non-blocking line on the pantry page such as "12 items have approximate amounts. Review".
- T009-D3. One task or two. Recommended: keep one task, with the binding split trigger above (stop and split into 009a and 009b if reconciliation needs a new table or event type, or a Class B change). Alternative: split now.
- T009-D4. Choosing a fullness band on an item that has an exact amount and a known package size. Recommended: the explicit choice replaces the exact amount with the estimate, after the form says so plainly, recorded and undoable (AC4). Alternative: keep the exact amount and store the band only as a note.
- T009-D5. Development migration approval. Recommended delegation line, verbatim: "development migration approval delegated to the Portfolio PM for additive, non-destructive migrations". Alternative: not delegated, founder approves every hosted migration for this task.

Ordinary choices with documented defaults (reversible, recorded as assumptions):

- Review order: approximate, estimated, unknown first, then confirmed; within a group by location then name; hard cap at the existing pantry list limit.
- Confirm applies only to a numeric amount; a fullness-only item has no Confirm and must be adjusted or skipped.
- Mark empty sets the amount to 0 and keeps the item active (as for cooking to zero); archive remains a separate action.
- The review writes `correct` events (existing type) and never `consume`.
- Stale check uses the item's `updated_at` carried from the list; refused writes ask for a refresh.
- Display rounding follows the existing formatter; storage never rounds.
- No bulk actions; Skip is per row and session-local (not stored).
- Package size is editable any time; changing it recomputes an estimate only for an item whose current amount is itself fullness-derived.

## Test plan

- Unit (domain): fullness fractions and exact decimals for every band and unit; package-size parsing and rejection list; same-dimension and no mass-to-volume; recompute rules (band change, size change, empty); describing estimated vs confirmed; round trips; matching and shortfall with mixed confirmed and estimated amounts ("probably enough", reasons).
- Integration (API on PGlite): create and update with package size; AC2 to AC5 matrix; reconcile actions each produce one `correct` event, fold equals stored, undo works, stale and double-press refusals; Skip and view write nothing; cross-household, signed-out, expired, no-household, anonymous; existing rows unchanged by the migration; forward and `.down.sql` and mid-failure rollback; Task 008 suites unchanged and passing; deterministic ordering tests like `event-ordering.test.ts` for the new writes.
- End-to-end and component (web): form field and help text; review page states (loading, empty, error with retry, offline, permission denied), per-row actions, keyboard-only run, axe, uncertainty in words.
- Hosted Verification: preflight and one-transaction apply of the additive migration, catalog and grants, anonymous and cross-household denial, the AC11 fold on real connections (direct and Session pooler), signed-in Chrome pass, manual VoiceOver pass with database-verified evidence before cleanup, exact cleanup counts.

## Delivery record

```text
- Gate: Specification (drafted 2026-10-13), waiting for founder approval of T009-D1 to T009-D5
- Roles held: Delivery Lead and Product/UX Designer (author session); Technical Lead seat for the Intake review (independent reviewer session)
- Locks (migration number, API contract owner): none; migration 0008 and the contract owner are reserved at Design/Architecture
- Migration class (A or B) and delegation: expected Class A (additive nullable columns on an existing table). Delegation line recommended in T009-D5; not yet approved
- Decisions: T009-D1 (Q-FULL), T009-D2 (Q-RECON), T009-D3, T009-D4, T009-D5 pending founder approval; ordinary defaults listed above
- Gate log: Intake drafted and passed with changes (independent Technical Lead review, four changes made) 2026-10-13; Specification drafted 2026-10-13
- Traceability (AC -> evidence): not started
- Findings: none yet
- Hosted verification, browser record, and cleanup: not started
- Portfolio PM audit: not started
- CI: n/a (docs only at this gate)
- Follow-ups and residual risks: carried in status.md (R1 to R5 accepted; R4 ordering hardening before beta; H-R1-3 outside this task)
```

## Claude implementation prompt

```text
Implement only this task. First read CLAUDE.md, docs/00-index.md,
docs/delivery/status.md, this file, and the related documents listed above. Summarize assumptions and affected files.
Make the smallest coherent change that satisfies every acceptance criterion.
Respect the binding split trigger: stop and report if reconciliation needs a new
table, a new event type, or a Class B change.
Run relevant checks and report changed files, verification results, remaining
risks, and any decision that still needs human approval.
```
