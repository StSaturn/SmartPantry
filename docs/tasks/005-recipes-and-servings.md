# Task 005: Recipes, curated seed set, and serving adjustment

- Status: In progress (depends on 002, 003, 004, all Done; D6 approved)
- Owner:
- Related decision/docs: `architecture/data-model.md` (Recipes), `product/user-stories.md` US-1.9, US-1.10, US-1.13, `product/roadmap.md` D6

## Implementation status

Implemented (migrations 0004 and 0005, domain `recipe` and `curated-recipes` modules,
`recipes.*` procedures, `/recipes`, `/recipes/[id]`, `/recipes/new`, `/recipes/[id]/edit`).
Verified locally: domain tests (parsing every ingredient form, scaling up and down with
exact decimals and fractions, ranges, counts, unscalable text, measurement preference,
step references, whole-number servings validation, all 12 seed recipes scaled at several
serving counts in both systems), database tests (RLS, grants, immutability, seed SQL equals
its source data, attribution validation), API integration tests (create/edit/version,
curated read-only, copy, cross-household denial for every procedure, composite
constraints), component tests of the library, detail (stepper, announcements, errors,
axe), and form, and Playwright signed-out checks.

Design notes: recipes are stable identities with immutable versions (the API role can only
insert versions, ingredient lines, and steps). Amounts keep the author's exact text and are
stored as decimal strings in the authored unit (so 1/3 cup scales to an exact 1/2 cup) plus
base-unit equivalents for later matching. Ranges, bare counts, and text ("to taste") are
supported; text and unparseable numeric text are never scaled and are flagged. Bare "oz" is
refused ("oz wt" or "fl oz"). Steps may embed `{iN}` to show a scaled amount and name.
Amounts display in the user's measurement preference, converting only within a dimension
(never mass to volume). Servings are whole numbers 1-100 (D13). Editing an unchanged recipe
creates no version. Private recipes are archived, not deleted, so versions stay referencable.
Curated recipes are generated into migration 0005 from `packages/domain/src/curated-recipes.ts`
(`pnpm --filter @smartpantry/database seed:recipes`); a test fails if they drift.

Remaining before Done: apply migrations 0004 and 0005 to the hosted Supabase project (needs
approval), verify there, then a signed-in browser pass: open a curated recipe, change 4 to
6 servings and check amounts, create and edit a private recipe, copy a curated recipe.

## User outcome

A user can create or browse a recipe, open it, and change the number of servings
to see exactly scaled ingredient amounts and steps.

## In scope

- Tables: Recipe, RecipeVersion (immutable), RecipeIngredient, RecipeStep; time, base servings, source/attribution fields
- Visibility limited to `private` (owner) and `curated` (read-only for all signed-in users)
- Manual recipe create/edit form; editing creates a new RecipeVersion
- Seed set of 12 simple, original, project-authored recipes (D6), labeled "internal prototype content", each with source/attribution fields populated; no third-party recipe text or directions; founder review required before public release
- Recipe list and detail pages with servings stepper; all amounts scaled with task 002 functions and displayed in the user's measurement preference
- Ingredients link to canonical Ingredient when possible; unlinked allowed and flagged
- Recipe lines preserve original text; "to taste" and similar lines stay unscaled and non-numeric
- Dietary tags are stored as author-provided metadata only

## Out of scope

- Matching against pantry, ranking, shortfall (task 006)
- Shopping list (task 007)
- Import from URLs or structured data, AI-generated recipes, photos, sharing
- Equipment fields beyond a free-text "tools" note (Phase 2 equipment filter)
- Nutrition or allergen claims

## Acceptance criteria

- Given a 4-serving recipe, when the user sets 6, then every numeric ingredient is scaled by 6/4 using decimal math and shown in a friendly fraction or decimal; non-numeric lines are unchanged.
- Given servings below 1 or non-integer entry, when submitted, then the stepper rejects it with an announced message (D13: whole servings only in Phase 1; fractional servings are a possible later enhancement).
- Given a user edit to a recipe used earlier, when saved, then a new version is created and the previous version is unchanged.
- Given a curated recipe, when a user tries to edit or delete it, then it is denied; they can copy it into a private recipe.
- Given another user's private recipe id, when requested, then access is denied.
- Given empty library, loading, and error conditions, then appropriate states appear.
- Given a recipe without a source or attribution, when saved as private, then allowed; curated recipes without attribution fail the seed validation.
- Accessibility: stepper has labels and keyboard support, ingredient lists are real lists, step order is conveyed semantically.

## Data and API impact

New migrations, typed procedures, a validated seed file (Zod-checked). Recipe
versions are immutable so later meal plans can reference them safely.

## Privacy and safety

Private recipes are owner-only. Seed content must be original and project-authored (D6); no scraped recipes. Dietary tags are labeled as
author-supplied, not verified.

## Test plan

- Unit: scaling of every ingredient form (fractions, ranges, unitless, non-numeric), version immutability, seed validation.
- Integration: create/edit/version, curated read-only enforcement, cross-user denial.
- End-to-end: open curated recipe, change 4 to 6 servings, verify displayed amounts; create and edit a private recipe.

## Claude implementation prompt

```text
Implement only this task. First read CLAUDE.md, docs/00-index.md, this file, and
the related documents listed above. Roadmap D6 is approved: author 12 original recipes yourself, copying nothing from third-party sites. Summarize assumptions and affected files. Reuse packages/domain for
all scaling; do not duplicate it in clients. Make the smallest coherent change
that satisfies every acceptance criterion. Run relevant checks and report
changed files, verification results, remaining risks, and any decision that
still needs human approval.
```
