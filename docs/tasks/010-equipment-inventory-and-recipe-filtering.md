# Task 010: Equipment inventory and recipe filtering

- Status: Draft (Intake, 2026-10-14)
- Owner:
- Related decision/docs: `product/roadmap.md` (Phase 2, P1; D4), `product/user-stories.md` US-2.3, `product/mvp.md` ("Equipment (Phase 2)"), `product/user-flows.md` (first useful recipe), `architecture/data-model.md` (Equipment, Recipes), `delivery/phase-2-plan.md` (Task 010, Q-EQUIP, acceptance journey steps 1 and 4), `tasks/005-recipes-and-servings.md` and `tasks/006-pantry-matching-and-suggestions.md` (recipes, suggestions, the time-filter rule this task mirrors), `delivery/status.md` (residual risks R1 to R7, `H-R1-3`)

## Intake record (Gate 1)

- Outcome (one sentence): a user records which cooking equipment their household has, lacks, or prefers, and "What can I cook tonight?" no longer offers recipes that need equipment they say they do not have, while saying plainly when equipment is unknown or a recipe gives no equipment data.
- Roadmap item and stories: Phase 2 P1 "Equipment selection and recipe equipment filter"; US-2.3; decision D4 (equipment filtering is Phase 2). It also feeds Task 015 (AI suggestions must be validated against equipment) and acceptance journey steps 1 and 4.
- Classification:
  - Schema-spanning: YES. It needs new tables (a shared equipment-type reference list, household equipment, recipe equipment requirements), an API contract change, and a client change. The one-schema-task limit applies; the slot is free (Task 009 is Done).
  - External provider: NO. No retailer, barcode, nutrition, product database, or AI service is involved or may be assumed. Equipment types are project-authored, with no brand, model, or capability claims.
  - Founder triggers (`delivery/team-charter.md`, "Escalation"): (1) content: the plan flags that tagging the 12 curated recipes with equipment changes curated content that the founder has not yet reviewed (D6 review gate, which this task must not touch or mark complete); (2) product scope: whether the filter is hard or soft, and whether users author equipment on their own recipes in this task (Q-EQUIP and the scope question). Privacy: household equipment is low-sensitivity household data under the existing household boundary; no new personal data class. Cost: none.
  - Founder-only decisions: to be batched once at Specification (Q-EQUIP and the related semantics).
- Dependencies: Tasks 005 (recipes) and 006 (suggestions, the time filter whose "time not given" rule this task mirrors) are Done; Tasks 008 and 009 are Done and their pantry, cooking, and reconciliation behavior must not change. Task 015 depends on this task. Decisions in force: D4, D6 (open, not touched), D7.
- Work-in-progress fit: the schema-spanning slot is free; this is the only active task.
- Boundedness and the BINDING split trigger: one reviewable change in three parts that share one data model: household equipment (record and edit), recipe equipment requirements (curated and, if approved, user-authored), and the suggestion filter. It stays one task only while it needs no `CHECK`, default change, backfill, or rewrite on an existing table, no change to the immutability of `recipe_versions`, and no change to existing policies, grants, or constraints. If Design/Architecture finds any of those needed, work STOPS and the task is split (for example 010a household equipment and the filter, 010b recipe authoring) or escalated as Class B, and the founder sees it before anything else proceeds.
- Scope guards: no capabilities, counts, sizes, or materials per item (the data model allows them; this task does not); no brand or product claims; no automatic inference of equipment from the pantry, recipes, or purchases; no AI; no change to the 12 curated recipes' text, ingredients, steps, tools note, or review status; no reconciliation, deduction, or pantry change.
- Not reserved at Intake or Specification: migration number 0009 and the API contract owner are reserved at Design/Architecture, not now. No product code is changed at Intake.

## User outcome

To be written at Specification.

## Delivery record

```text
- Gate: Intake (2026-10-14), awaiting independent Technical Lead Intake review
- Roles held: Delivery Lead (author session)
- Locks (migration number, API contract owner): none; reserved at Design/Architecture
- Migration class (A or B) and delegation: to be decided at Specification
- Decisions: Q-EQUIP and related semantics to be batched at Specification
- Gate log: Intake drafted 2026-10-14
- Traceability (AC -> evidence): not started
- Findings: none yet
- Hosted verification, browser record, and cleanup: not started
- Portfolio PM audit: not started
- CI: n/a (docs only at this gate)
- Follow-ups and residual risks: carried in status.md (R1 to R7 accepted or noted; R7 blocks any deployment using transaction-mode pooling until tested; R6 founder-accepted missing VoiceOver evidence, no further VoiceOver run is to be requested; R4 hardening before beta; H-R1-3 outside this task)
```
