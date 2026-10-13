# Task 009: Fullness bands in calculations, and pantry reconciliation

- Status: Draft (Intake, 2026-10-13)
- Owner:
- Related decision/docs: `product/roadmap.md` (Phase 2, P0; D5), `product/user-stories.md` US-2.2 and US-2.9, `product/open-questions.md` (question 1, inventory accuracy), `product/mvp.md` (fullness converts to an amount only when package size is known), `architecture/data-model.md` (InventoryEvent, quantity and confidence), `delivery/phase-2-plan.md` (Task 009, Q-FULL, Q-RECON), `tasks/008-confirmed-cooking-deductions.md` (the deductions that create the uncertainty reconciliation resolves)

## Intake record (Gate 1)

- Outcome (one sentence): calculations use an item's fullness band (D5) when its package size is known, always show their uncertainty, and a quick review mode lets the user correct the pantry.
- Roadmap item and stories: Phase 2 P0 "Fullness bands in calculations; uncertainty shown, never hidden"; US-2.2 and US-2.9.
- Classification:
  - Schema-spanning: YES. It is expected to need package-size fields on pantry items and possibly a reconciliation record, which means a migration, an API contract change, and a client change. The work-in-progress limit of one schema-spanning task applies; Task 008 is Done and released its locks, so the slot is free.
  - External provider: NO. No retailer, barcode, nutrition, coupon, or AI service is involved. Nothing in this task may assume one.
  - Founder triggers present (`delivery/team-charter.md`, "Escalation"): (1) uncertainty and safety: a mistaken fullness-to-amount conversion could make the app claim there is enough food, or allergen-relevant stock, that is not there; (2) private-beta inventory accuracy: how accurate the inventory must be and how often users reconcile it is open question 1, to be revisited before the private beta.
  - Founder-only decisions to batch at Specification: Q-FULL and Q-RECON (see `delivery/phase-2-plan.md`).
- Dependencies: Task 008 (Done, merged as `f870a5a`): its deductions leave approximate pantry amounts and cook events that reconciliation resolves; Tasks 004 to 007 (done). Task 015 depends on this task. Decisions D5 (fullness values) and D7 (no mass-to-volume conversion) stay in force.
- Work-in-progress fit: the schema-spanning slot is free (Task 008 closed). No other task is active.
- Boundedness: one reviewable change in two parts that share one data change (package size): fullness in calculations, and a user-opened reconciliation review. If Specification finds this is too large for one reviewable change, it must propose a split (for example 009a package size and fullness in calculations, 009b reconciliation review) as a founder-visible decision rather than growing the task.
- Not reserved at Intake: migration number 0008 and the API contract owner are reserved at Design/Architecture, not now. No product code is changed at Intake.

## User outcome

To be written at Specification.

## Delivery record

```text
- Gate: Intake (2026-10-13), awaiting independent Technical Lead Intake review
- Roles held: Delivery Lead (author session)
- Locks (migration number, API contract owner): none; reserved at Design/Architecture
- Migration class (A or B) and delegation: to be decided at Specification
- Decisions: Q-FULL and Q-RECON to be batched at Specification
- Gate log: Intake drafted 2026-10-13
- Traceability (AC -> evidence): not started
- Findings: none yet
- Hosted verification, browser record, and cleanup: not started
- Portfolio PM audit: not started
- CI: n/a (docs only at this gate)
- Follow-ups and residual risks: carried in status.md (R1 to R5 accepted; H-R1-3 outside this task; R4 ordering hardening before beta)
```
