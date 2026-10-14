# Task 010: Equipment inventory and recipe filtering

- Status: Draft (Specification drafted and independently reviewed 2026-10-14; waiting for the founder's decisions T010-D1 to T010-D4)
- Owner:
- Related decision/docs: `product/roadmap.md` (Phase 2, P1; D4), `product/user-stories.md` US-2.3, `product/mvp.md` ("Equipment (Phase 2)"), `product/user-flows.md` (first useful recipe), `architecture/data-model.md` (Equipment, Recipes), `delivery/phase-2-plan.md` (Task 010, Q-EQUIP, acceptance journey steps 1 and 4), `tasks/005-recipes-and-servings.md` and `tasks/006-pantry-matching-and-suggestions.md` (recipes, suggestions, the time-filter rule this task mirrors), `delivery/status.md` (residual risks R1 to R7, `H-R1-3`)

## Intake record (Gate 1, passed with changes 2026-10-14)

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
- Added by the independent Technical Lead Intake review (all made): (1) STOP condition: requirements attach to a recipe VERSION and `recipe_versions` and the 12 curated rows seeded by migration 0005 stay unchanged (an `UPDATE` of any existing row, a backfill, or an edit of those rows is Class B and stops work); (2) the curated equipment tags are data rows in NEW tables only, with provenance "project-authored, unreviewed"; the free-text `tools_note` is left untouched and tags are NOT derived from it by code; (3) "X or Y" notes (skillet or wok, blender or immersion blender) are a Specification question, answered below; (4) unset equipment is a state distinct from "do not have"; (5) the filter is an exclusion applied BEFORE ranking, the Task 006 scoring and tie-breaks (D17) stay unchanged, and it is a reusable pure function in `packages/domain` for Task 015; (6) the equipment filter is an availability filter, never a safety or allergen claim, and stays separate from the dietary exclusion filter.
- Scope guards: no capabilities, counts, sizes, or materials per item (the data model allows them; this task does not); no brand or product claims; no automatic inference of equipment from the pantry, recipes, or purchases; no AI; no change to the 12 curated recipes' text, ingredients, steps, tools note, or review status; no reconciliation, deduction, or pantry change.
- Not reserved at Intake or Specification: migration number 0009 and the API contract owner are reserved at Design/Architecture, not now. No product code is changed at Intake.

## User outcome

A Cook can tell Smart Pantry which cooking equipment their household has, lacks, or prefers, and "What can I cook tonight?" then stops offering recipes that need equipment they said they do not have, while still showing, with a plain label, recipes whose equipment is unknown or not given.

## In scope

- A shared, read-only list of project-authored equipment types (names and groups only; no brands, models, or capability claims).
- Household equipment: per equipment type, one of Have, Have and preferred, Don't have, or Not sure (no record). Edited on the Preferences page; changes are explicit user actions.
- Recipe equipment requirements: per recipe VERSION, a set of equipment types each marked required or optional.
- The 12 curated recipes tagged with requirements, as data rows in the new tables only, labelled project-authored and unreviewed (subject to T010-D2).
- A pure, reusable filter in `packages/domain`, applied before ranking in `suggestions.list` and explained in `suggestions.explain` and the recipe detail page.
- Optionally, authoring requirements on the household's own recipes in the recipe form (subject to T010-D3).
- Web client for all of the above, using the same typed API.

## Out of scope

- Capabilities, counts, sizes, materials, or notes per equipment item (the data model allows them; this task does not).
- Brand, model, or product claims; any external provider, product database, or AI; automatic inference of equipment from the pantry, from recipe text, from `tools_note`, or from purchases.
- "Any of" groups and substitution logic (a recipe step that works with a skillet or a wok). See the type-granularity default below.
- Equipment-aware step text, onboarding flow changes, and mobile screens.
- Any change to the Task 006 scoring (D17) or tie-breaks, to the dietary exclusion filter (D18), to shopping, cooking, deductions, or reconciliation.
- Any change to `recipe_versions`, to the text, ingredients, steps, tools note, or review status of the 12 curated recipes, or to the founder's D6 review gate.
- Changing the equipment of an existing recipe version (versions are immutable; editing a recipe creates a new version).

## Acceptance criteria

States, for each of the four screens (Preferences equipment section, "What can I cook tonight?", recipe detail, recipe form): loading (a polite status), empty, error with retry, offline (error with retry; for a radio choice the previous saved value is shown again and the failed choice is not applied; typed recipe-form text is kept), permission denied (signed out, expired session, no household, using the existing tokens). Concurrent edits to one equipment type from two windows: the last write wins and both windows show the saved value after reload (a single-value set needs no stale token).

- AC1. Equipment types. Given a signed-in user, then the equipment list is available with project-authored names grouped (heat sources and appliances, cookware, bakeware, tools). It contains no brand, model, or capability claim and is identical for every household. It cannot be changed through the API: no mutation procedure exists for it, and a database test shows the signed-in role has no `INSERT`, `UPDATE`, or `DELETE` on it and the anonymous role has no access.
- AC2. Recording equipment. Given the Preferences page, when the user sets a type to Have, Have and preferred, Don't have, or Not sure, then the choice is saved for that household only, announced politely, and shown again after reload. Not sure stores nothing (the type is simply unrecorded). A change is one explicit action for one type.
- AC3. Preferred. A type can be marked preferred only while it is Have. Setting it to Don't have or Not sure clears the preferred mark.
- AC4. Unset is not lacking. Given a household that has recorded nothing, then no recipe is hidden for equipment reasons, and equipment the household has not answered about is never treated as missing.
- AC5. Hard exclusion for what the user says they lack. Given a recipe version that requires a type the household marked Don't have, when suggestions are listed, then that recipe is not offered. This happens before ranking and does not change any score or tie-break (D17). If a type appears both required and optional for the same version, required wins. Recipes already dropped by the time filter never reach either hidden count; the exclusion filter and the equipment filter are evaluated independently of each other.
- AC6. Hidden recipes are accounted for. Given recipes hidden for equipment, then the page shows "N recipes hidden by your equipment" with an inline toggle (like the exclusions list) that lists them with the missing equipment for each and lets the user open them. The response carries NEW fields `equipmentHiddenCount` and `equipmentHidden`; the existing `hiddenCount` and `hidden` keep their meaning (dietary exclusions only) so older clients are unaffected. A recipe hidden by both filters is counted under each. If equipment hides every recipe, the page says so plainly ("every recipe is hidden by your equipment") and offers the list, never a blank page; an empty hidden list is not shown.
- AC7. Unknown equipment is labelled, not dropped. Given a recipe requiring a type the household has not answered about (and nothing it marked Don't have), then it is offered with the label "needs <type>, which you haven't said you have", and the label appears in the per-recipe explanation.
- AC8. No data is labelled, not dropped. Given a recipe version with no equipment requirements recorded, then it is offered with the label "equipment not given", mirroring "time not given" in Task 006.
- AC9. Optional and preferred are notes, not filters. Given a recipe whose optional equipment the household lacks, then it stays offered with a note "works without <type>". Given a recipe that uses equipment the household marked preferred (required or optional), then the explanation says "uses your preferred <type>"; neither changes score or order: for the same pantry, order and scores equal those of a household with no equipment records, except that blocked recipes are absent (T010-D1).
- AC10. Recipe detail. Given a recipe, then its detail page lists required and optional equipment, each with the household's state in words (Have, Preferred, Don't have, Not sure), and the existing free-text tools note is shown unchanged. A recipe with no requirements says "equipment not given". Archived recipes keep showing their requirements to their household.
- AC11. Requirements belong to a version. Given a recipe that is edited (including an edit that changes only its requirements), then a NEW version is created that carries its own requirements (copied then changed); older versions keep theirs. Copying a curated recipe to the household's recipes copies its requirements as the household's own data: the curated "project-authored, unreviewed" provenance is not carried over and the copy shows no "unreviewed" label for them. No existing version row is changed.
- AC12. Curated tags (T010-D2; dropped with its tests if the founder leaves curated recipes untagged, and the filter then reads "equipment not given" for them). Given the 12 curated recipes, then each has the requirements in the approved tagging table, stored as rows in the new tables with provenance "project-authored, unreviewed"; the recipes' text, ingredients, steps, tools note, `is_prototype_content` flag, and review status are byte-identical before and after.
- AC13. Authoring (T010-D3; dropped with its tests and the recipe-form change if authoring is deferred; AC11 still applies to copies of curated recipes). Given the recipe form, then an optional "Equipment" field lets the user mark types required or optional; saving without it records no requirements (labelled "equipment not given" later); an invalid or unknown type is refused with a specific message and nothing is saved.
- AC14. Not a safety claim. Given any equipment screen or explanation, then it shows the fixed wording constant "Equipment filtering only reflects what you told us you have. It says nothing about whether a recipe is safe or suits your diet." (a domain constant asserted verbatim by tests together with the other labels: "equipment not given", "needs <type>, which you haven't said you have", "works without <type>", "uses your preferred <type>", "N recipes hidden by your equipment"); no equipment string describes a recipe as safe or allergen-free; the dietary exclusion filter's own disclaimer is unchanged.
- AC15. Authorization and privacy. Every new or changed procedure is household-scoped. A second household sees and changes none of this household's equipment (not found, identical to an unknown id); signed-out, expired, and no-household callers get the existing tokens; the anonymous database role has no access to household equipment; recipe requirements follow the same visibility as their recipe version (curated: readable by all signed-in users; private: that household only). No equipment data appears in logs or any analytics event.
- AC16. Reusable pure filter. The equipment check is a pure function in `packages/domain` (no I/O) returning, per recipe, one of: blocked (with the missing required types), unknown (with the unanswered required types), ok, or no data, plus the optional-lacking and preferred-used lists, so Task 015 can validate proposals with it unchanged.
- AC17. Regression. Task 005 recipes, Task 006 suggestions (scores, tie-breaks, time filter, exclusions), Task 007 shopping, Task 008 cooking and deductions, and Task 009 reconciliation behave exactly as before for a household with no equipment records and for recipes with no requirements; for such a household, the output of `suggestions.list` and `suggestions.explain` (items, scores, order, counts) equals the Task 009 output for the same data apart from the added labels and fields.
- AC18. Migration. The migration only adds new tables (and their policies, grants, indexes, and seed rows); it changes no existing table, column, policy, grant, constraint, trigger, or row; it ships with a tested `.down.sql`, applies in one transaction, and leaves existing rows byte-identical.
- AC19. Exactness of states. The same household state always produces the same filter result regardless of the order types were recorded; setting a type to the value it already has changes no row (row count and `updated_at` unchanged).
- AC20. Accessibility. All controls have labels; the equipment list and the hidden-recipe list are real lists; Have/Don't have/Not sure and the preferred mark are conveyed by words, not color alone; each type's choices are a labelled radio group and the preferred mark a labelled checkbox; changes and filter results are announced in a polite status region asserted by tests; the whole flow works by keyboard (a Playwright keyboard-only path through setting equipment and viewing the hidden list) with a visible focus ring; axe reports no violations. Manual VoiceOver is NOT required (R6; no further VoiceOver run is to be requested); automated evidence stands.

## Data and API impact

- Database (expected, final shape at Design/Architecture): three new tables in one additive migration, numbered at Design/Architecture (the next free number is 0009; it is NOT reserved now): `equipment_types` (shared, read-only reference list, seeded), `household_equipment` (household, type, state have or unavailable, preferred flag; unique per household and type; household-scoped row security like the other household tables), and `recipe_equipment` (recipe version, type, requirement required or optional; follows its version's visibility). Seed rows: the equipment types and, if approved, the curated tags. No change to any existing table (the binding split trigger).
- Row security and grants (sketch, final at Design/Architecture; new tables only): `equipment_types` is read-only reference data (`select` to signed-in users, no write policy or grant, deterministic stable ids so seed rows and domain constants cannot drift; a test fails if they diverge, like the recipe seed test). `household_equipment`: member-scoped `select`, `insert`, `update`, `delete` for the household's own rows (a Not sure choice deletes the row), column grants limited to state and preferred. `recipe_equipment` follows its version's visibility (curated versions readable by every signed-in user, private versions only by their household); `insert` only for a version of the caller's own household recipe; NO `update` and NO `delete` grant, preserving version immutability; no trigger on or change to `recipe_versions`. Its foreign key references existing rows and modifies none; `on delete` behavior and the `.down.sql` (drops only the three new tables) are fixed at Design.
- Domain (`packages/domain`): equipment types and states, the pure filter (AC16), explanation wording constants.
- API: `equipment.types` (list), `equipment.list` and `equipment.set` for the household; `recipes.get`/`create`/`update`/`copy` carry requirements; `suggestions.list`/`explain` apply the filter and return the new fields `equipmentHiddenCount` and `equipmentHidden` (the existing `hiddenCount` and `hidden` are unchanged); requirements for all candidate versions are loaded in one query (no per-recipe query), and the domain function is called from the API only. Contract frozen by one owner at Design/Architecture.
- Client: an Equipment section on the Preferences page, requirements on the recipe detail page and (if approved) the recipe form, labels and hidden-recipe list on "What can I cook tonight?".
- Compatibility: all new inputs optional; old clients and existing recipes and households unaffected; Task 008 and 009 tables and procedures untouched.

## Privacy and safety

- Data: which equipment a household has, lacks, or prefers. Low sensitivity, household-scoped, never logged and never sent to any model or analytics (CLAUDE.md). No new personal data class.
- Safety: the equipment filter is an availability filter. It never changes allergen or dietary logic, and the UI does not present it as safety information.
- Confirmation: nothing changes without an explicit user action; no inference, no automatic tagging by code.
- Risks: wrongly tagged curated recipes could hide a cookable recipe or show one needing unlisted gear (mitigated by hard exclusion only for equipment the user marked Don't have, a hidden list with reasons, "unreviewed" provenance, and the founder's review in T010-D2); users who never fill the list see no change.

## Decisions

Resolved from existing approved policy (no founder input needed):
- Unanswered is not lacking. Equipment the household has not answered about is never treated as missing, by the "never guess" and "the user may skip exhaustive onboarding" principles (`product/user-flows.md`, `architecture/data-model.md`, `CLAUDE.md`). Journey step 4 ("equipment that does not include an oven") is met by the user marking Oven as Don't have; the phrase "or labels it" applies to unknown equipment and to recipes with no data.
- The filter is applied before ranking and leaves D17 and the time filter unchanged; it is separate from the D18 exclusion filter and mirrors its "N recipes hidden, listable with reasons" pattern.
- Requirements attach to recipe versions (immutability, Task 005); curated tagging adds rows to new tables only.
- A reusable pure domain function (CLAUDE.md "business rules in `packages/domain`"; Task 015 dependency).
- No capabilities, counts, sizes, notes, brands, inference, or any-of groups (data-model fields beyond type and state are deferred).
- No manual VoiceOver run (R6); R1 to R7 and `H-R1-3` carried; R7 blocks any deployment using transaction-mode pooling until that mode is tested.

Founder decisions (batched once here; approval records them as approved defaults or amendments):
- T010-D1 (plan label Q-EQUIP). How the filter treats missing equipment, and what "preferred" does. This reads the plan's "soft for preferred" as notes only, deliberately: marking an appliance preferred changes which recipes appear or their order not at all, it only adds an explanation. An empty list never hides anything; "no oven recorded" does not hide a recipe, only "Don't have" does (journey step 4 is met by marking Oven as Don't have). Recommended: a recipe is hidden only when it REQUIRES a type the household marked Don't have (hard); unknown required equipment is shown with a label (soft); optional equipment and preferred equipment never hide or re-rank anything and appear only as notes and reasons; recipes with no data are shown labelled "equipment not given". Hidden recipes are counted and listable with the missing equipment. Alternatives: (a) never hide, label only; (b) also use "preferred" as a final tie-break after D17's tie-breaks.
- T010-D2. Tag the 12 curated recipes now. Recommended: yes, with the provisional table below, as rows in the new tables only, labelled "project-authored, unreviewed"; the recipes' content and the D6 review gate are untouched; you review the tags when you review the recipes. Alternatives: (a) do not tag them in this task (the filter then does nothing for curated recipes until tagged); (b) you supply or approve the list of tags first.
- T010-D3. Equipment on the household's own recipes. Recommended: include an optional "Equipment" field in the recipe form in this task (small, optional, no effect when left empty), under the binding split trigger (if it grows beyond that, split into 010a household equipment and the filter, and 010b recipe authoring). Alternative: defer authoring to a follow-up; user recipes then always read "equipment not given" for now.
- T010-D4. Development migration approval (the standard governance line Gate 2 requires for every schema task, not a product decision). Recommended delegation line, verbatim: "development migration approval delegated to the Portfolio PM for additive, non-destructive migrations". Limited to hosted development; the seed `INSERT`s into new tables are new data, not a backfill; any `UPDATE` of an existing row, `CHECK` on an existing table, or change to an existing policy, grant, or constraint is Class B and stops for you. Alternative: not delegated, you approve every hosted migration for this task.

Provisional curated tagging table (for T010-D2; derived by hand from each recipe's authored tools note and steps, not by code; "R" required, "O" optional):

| Recipe | Required | Optional |
| --- | --- | --- |
| Garlic Butter Spaghetti | Stovetop, Large pot, Skillet or frying pan | Colander |
| Black Bean Quesadillas | Stovetop, Skillet or frying pan | none |
| Sheet-Pan Lemon Chicken and Potatoes | Oven, Baking sheet | Instant-read thermometer |
| Weeknight Tomato Soup | Stovetop, Large pot | Blender, Immersion blender |
| Veggie Fried Rice | Stovetop | Skillet or frying pan (authored note: "skillet or wok") |
| Fluffy Pancakes | Stovetop | Skillet or frying pan (authored note: "skillet or griddle"), Mixing bowls |
| Chickpea and Spinach Curry | Stovetop | Saucepan, Skillet or frying pan (authored note: "saucepan or deep skillet"; no pot-class requirement claimed) |
| Baked Apple Oatmeal | Oven, Baking dish | none |
| Simple Three-Bean Chili | Stovetop, Large pot | none |
| Cucumber Tomato Feta Salad | none (no heat) | Mixing bowls |
| Soft Scrambled Eggs on Toast | Stovetop, Skillet or frying pan | Toaster |
| Peanut Butter Banana Oat Cookies | Oven, Baking sheet | Mixing bowls |

Where the authored note says "X or Y" (blender or immersion blender, saucepan or skillet, skillet or wok, skillet or griddle), the alternatives are marked optional, because there are no any-of groups and Wok and Griddle are not types; this under-restricts (it can show a recipe a household cannot make in one specific way) and never over-restricts. Three recipes keep a skillet-class pan as required (Garlic Butter Spaghetti, Black Bean Quesadillas, Soft Scrambled Eggs) because their authored notes name a single skillet with no alternative.

Ordinary choices with documented defaults (reversible, recorded as assumptions):
- Equipment types, a first project-authored list of 24 (final list at Design/Architecture): Oven, Stovetop, Microwave, Toaster, Toaster oven, Grill, Slow cooker, Pressure cooker, Rice cooker, Air fryer, Blender, Immersion blender, Food processor, Stand or hand mixer, Large pot, Saucepan, Skillet or frying pan, Dutch oven, Baking sheet, Baking dish, Colander, Mixing bowls, Instant-read thermometer, Cutting board and knife.
- The Preferences page hosts the Equipment section; each type shows the three answers as a labelled group of radio options plus a "Preferred" checkbox that is enabled only for Have.
- The hidden list opens inline on the suggestions page like the exclusions list; labels use fixed wording constants in the domain.
- A household may record every type (limit equals the number of types); a recipe version may carry up to 20 requirements.
- Recording the same state twice is a no-op; no history table is kept (a later task may add undo).

## Test plan

- Unit (domain): the pure filter for every combination (blocked, unknown, ok, no data; optional-lacking; preferred-used), order independence, empty household, empty recipe, duplicate requirement, a type both required and optional (required wins), exact wording constants.
- Integration (API on PGlite): types read-only for everyone; household equipment CRUD and isolation; `suggestions.list` with and without equipment, hidden count and reasons, D17 order unchanged versus a household with no records, time and exclusion filters unchanged, both hidden counts independent; requirements per version through create, update, and copy; curated tags present with provenance and curated rows byte-identical; row-level security and anonymous denial; signed-out, expired, and no-household tokens; migration additive scan, catalog diff, row hashes before and after, down then up, mid-failure leaves nothing.
- End-to-end and component (web): Preferences equipment section states and keyboard use, the labels on the suggestions page, the hidden list, the recipe detail and (if approved) the recipe form field, axe.
- Hosted Verification: preflight (0001 to 0008 present, the new tables absent), one-transaction apply, snapshots of every pre-existing object, anonymous and cross-household denial, the filter on real data through direct and a confirmed Session pooler, a signed-in Chrome pass, exact cleanup counts; no VoiceOver run; QA writes the script after Design.

## Delivery record

```text
- Gate: Specification (drafted and independently reviewed 2026-10-14), waiting for the founder's approval of T010-D1 to T010-D4
- Roles held: Delivery Lead and Product/UX Designer (author session); Technical Lead seat for the Intake review (independent reviewer session)
- Locks (migration number, API contract owner): none; migration 0009 and the contract owner are reserved at Design/Architecture
- Migration class (A or B) and delegation: expected Class A (new tables and seed rows only). Delegation line recommended in T010-D4; not yet approved
- Decisions: T010-D1 to T010-D4 pending founder approval; resolved-from-policy and ordinary defaults listed above
- Gate log: Intake drafted and passed with changes (independent Technical Lead review, six changes made) 2026-10-14; Specification drafted 2026-10-14 and passed an independent Technical Lead review with changes (six made)
- Traceability (AC -> evidence): not started
- Findings: none yet
- Hosted verification, browser record, and cleanup: not started
- Portfolio PM audit: not started
- CI: draft pull request not yet opened (docs only so far)
- Follow-ups and residual risks: carried in status.md (R1 to R7; R6 founder-accepted missing VoiceOver evidence, no further VoiceOver run to be requested; R7 blocks any deployment using transaction-mode pooling until tested; R4 hardening before beta; H-R1-3 outside this task); curated tags are unreviewed content
```

## Claude implementation prompt

```text
Implement only this task. First read CLAUDE.md, docs/00-index.md,
docs/delivery/status.md, this file, and the related documents listed above. Summarize assumptions and affected files.
Make the smallest coherent change that satisfies every acceptance criterion.
Respect the binding split trigger: stop and report if the work needs any change to an existing table, to recipe_versions or the curated rows, or a Class B migration.
Run relevant checks and report changed files, verification results, remaining
risks, and any decision that still needs human approval.
```
