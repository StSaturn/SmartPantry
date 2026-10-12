# Task 007: Recipe shortfall and shopping list

- Status: Done (depends on 002, 003, 004, 005, 006, all Done; decisions D19-D23 approved 2026-10-12)
- Owner:
- Related decision/docs: `product/mvp.md` (Shopping), `product/roadmap.md` (Phase 1, item 007), `product/user-stories.md` US-1.14 to US-1.17, `architecture/data-model.md` (Planning and shopping), `architecture/security-privacy.md` (high-risk confirmations)

## User outcome

A user can pick a recipe and a serving count, see exactly what they are short, add only
the shortfall to a shopping list they can edit and check off, and finish the Phase 1
journey: pantry, recipe, servings, shortfall, list.

## In scope

- Pure shortfall logic in `packages/domain` built on the task 002 `computeShortfall` and the task 006 matching: for each recipe line at the chosen servings, a needed amount or a labeled approximate/unknown one, never negative and never for covered lines
- A review step: the user sees the lines (needed, approximate, already covered) and confirms which to add before anything is saved
- Tables (migration): `shopping_lists` (one active list per household) and `shopping_list_items` (name, optional canonical ingredient, normalized quantity plus original text and confidence, user override, checked state, source recipes)
- Merging: adding a shortfall to an existing unchecked item for the same ingredient adds the amounts when units convert safely; otherwise a separate line
- Edit quantity and name, add manual items, check and uncheck, remove an item, clear checked items
- Procedures: `shopping.get`, `shopping.preview` (read-only shortfall review), `shopping.addFromRecipe`, `shopping.addManual`, `shopping.updateItem`, `shopping.setChecked`, `shopping.removeItem`, `shopping.clearChecked`, all authorized per task 003
- Web: a "Shopping list" page and a "Check what to buy" action on the recipe and suggestion views, with empty, loading, error, and permission-denied states

## Out of scope

- Retailer carts, prices, coupons, store lookup, or any external call; nothing is purchased or sent anywhere
- Moving checked items into the pantry, pantry deduction after cooking (Phase 2)
- Substitutions, multiple named lists, sharing a list, offline queueing (Phase 2), AI

## Decisions (approved by the founder 2026-10-12: all recommended defaults)

Assumptions made while implementing, within those decisions: for a range line the shortfall is
computed against the high end (buy enough for the top of the range); text lines are offered only when
missing and are not pre-selected (D20); a manual item or edit with a range is kept as text; adding the
same selection twice adds twice, so the button is disabled while saving (no idempotency key in Phase 1).

- **D19 What counts as a shortfall.** For a numeric line: needed = required minus what the pantry holds, computed exactly with the existing functions, shown in the user's measurement system and never below zero. If the pantry holds approximate, unknown, or incomparable amounts (task 006 `uncertain`), the line is offered with the full required amount labeled "may not need all of this" and is not pre-selected. Lines the pantry covers are shown as covered and are never added. Text lines ("to taste") are offered only when the item is not in the pantry, as a name with no amount, and are pre-selected only if missing.
- **D20 Confirm before saving.** Nothing is added without the user's explicit confirmation on the review step. Recommended: lines with a confirmed shortfall are pre-selected; approximate and text lines are not.
- **D21 Merge rule.** Merge into an existing unchecked item when it has the same canonical ingredient (or, for unlinked items, the same normalized name) and the amounts are in the same dimension (mass, volume, or count): sum exactly and display in the user's measurement system. Never merge mass with volume. A checked item is never merged into: a new line is created so something already bought is not changed. The item keeps a list of the recipes and servings that contributed. A user-edited quantity is kept as the user's value and later additions add to it, with the item marked as edited.
- **D22 One list per household.** A single active list per household, with "clear checked items". No multiple or named lists in Phase 1.
- **D23 Checking an item does not change the pantry.** Check-off only marks it on the list. Updating the pantry from bought items is a separate, confirmed Phase 2 action.

## Implementation status

Implemented: `previewShortfall`, quantity/merge helpers in `packages/domain/src/shopping.ts`
(built on `computeShortfall` and the task 006 `analyzeLine`); migration `0006_shopping.sql` (not yet
applied to hosted Supabase); `shopping.*` procedures; the `/shopping` page; and the
"Check what to buy" review at `/recipes/[id]/shop`, linked from the recipe. Verified locally: domain
tests (every shortfall case, never negative, covered never offered, ranges, counts, approximate lines,
text lines, both measurement systems, every merge rule), database tests (RLS, grants, reversible
migration), API integration tests (read-only preview, confirmation required, exact merges with both
sources, mass vs volume separate, checked items never merged into, edits, check-off leaves the pantry
unchanged, clear, limits, household isolation at the API and database level, every procedure in the
boundary test), component tests (states, announcements, keyboard, input kept on failure, axe), and
Playwright signed-out checks.

Hosted verification (2026-10-12): migration 0006 applied (with founder approval) to the development
Supabase project in one transaction after confirming it matched commit 777a3c2 and was not partly
applied. Checked there: RLS and policies (4 on items, 3 on lists), explicit grants (no anon/PUBLIC; items
insert/select/delete and column-limited update; lists insert/select), anonymous denial, the household-scoped
foreign key, and the full workflow on two isolated temporary households (read-only preview, confirmation
required, exact shortfalls and recomputation, exact merges with both sources, approximate lines unselected,
mass and volume kept separate, checked items never merged into, edit/manual/check/remove/clear, pantry
unchanged by check-off, cross-household denial at the API and database level), all removed afterward.

Signed-in browser verification (2026-10-12, founder, Chrome): with milk 1 cup, eggs 6, flour 2 lb, and rice
"half a bag", Fluffy Pancakes at 4 servings showed milk short by 1/4 cup, missing items preselected, flour
under "Check these" unselected (incomparable units), eggs covered without a checkbox, and nothing saved
before confirmation. At 8 servings milk became 1 1/2 cups, flour "up to 3 cups", eggs still covered; servings
0, 2.5, and abc gave announced messages and kept the valid amounts. Confirming added six items with an
announcement and a list link and disabled the button. Baked Apple Oatmeal at 6 servings added only milk and
butter, which merged into single lines (milk 2 cups, butter 0.56 cup) with both recipes as sources. Manual add,
editing (marked edited), keyboard-only check-off, the "does not change your pantry" note, clearing, and
persistence after reload all worked. Adding oatmeal milk after checking off the milk created a separate
1/2-cup line without touching the checked 2-cup line. Pantry quantities never changed. The test data was then
removed from the development database: the four archived test pantry items and their 8 events, and the now
empty shopping list row; nothing else changed.

Acceptance criteria: all verified. Announcements and keyboard operation are covered by component tests, axe
scans, and the browser pass; a manual screen-reader session was not run and remains a low-risk follow-up.

Follow-ups (not blocking): (1) the founder saw the first Recipes page load briefly return an internal
recipes-list error that "Try again" cleared immediately and did not recur; the cause is unknown (it may be
a cold database connection or the development server compiling) and should be investigated if it recurs,
starting with the server log for `trpc error path=recipes.list`. (2) There is no idempotency key on
"add to shopping list", so a repeated confirmed request would add amounts again; the UI disables the button
after a successful add. (3) Moving bought items into the pantry is a separate, confirmed Phase 2 action.

## Acceptance criteria

- Given a recipe line needing 3 cups and a pantry with 1 cup, when previewing, then the shortfall is exactly 2 cups; given a pantry with 5 cups, then the line is covered, is not offered, and no negative amount appears anywhere.
- Given a pantry amount that is "half a bag" or in an incompatible unit, when previewing, then the line is offered with the full required amount labeled approximate, is not pre-selected, and no invented number is shown.
- Given the user changes servings, when previewing again, then every shortfall is recomputed from exact scaled amounts.
- Given the review step, when the user does not confirm, then nothing is saved; when they confirm selected lines, then only those are added.
- Given two recipes both needing flour in compatible units, when both are added, then they merge into one item with the exact summed amount and a record of both sources; given mass and volume, then they stay separate lines.
- Given a checked item, when the same ingredient is added again, then a new unchecked line is created and the checked one is unchanged.
- Given an item, when the user edits its quantity or name, checks it, unchecks it, or removes it, then the list reflects it and the change persists after reload; clearing checked items removes only checked ones.
- Given a manual item such as "paper towels", when added, then it is accepted with free-text name and optional amount.
- Given another household's list or item id, when requested or modified, then access is denied (reuses the 003 boundary tests for every new procedure).
- Given an empty list, a failed request, a slow request, or lost connectivity while saving, then the UI shows empty, error-with-retry, loading, and a clear failure message that keeps the user's input.
- No external request is made and no data leaves the household.
- Accessibility: every control labeled; the list and review step are real lists; checked and approximate states are conveyed by text, not color alone; changes are announced politely; full keyboard operation.
- Logs and analytics contain no list contents.

## Data and API impact

One migration: `shopping_lists`, `shopping_list_items` (both carry `household_id`, with composite foreign keys so an item cannot point at another household's list or recipe), row-level security, explicit grants, and reversible rollback. Quantities are stored normalized (decimal strings) with original text, confidence, and issues. Business rules live in `packages/domain`; clients do not reimplement them. Any hosted migration is applied only after the founder approves its exact contents.

## Privacy and safety

A shopping list reveals diet and household habits: private to the household, never logged, never sent to a model or third party. Nothing is purchased, handed to a retailer, or shared; if a cart or export is added later it needs a separate task and explicit confirmation (security-privacy high-risk list). No allergen or safety claims.

## Test plan

- Unit: shortfall for every case (short, covered, exact, approximate, unknown, cross-dimension, count and dozen, text lines, ranges), non-negative guarantee, merge rules (same ingredient, units convert, mass vs volume, checked item, unlinked by name), provenance, display in both measurement systems.
- Integration: preview, add, merge, edit, check, remove, clear on a real local database; migration reversible; RLS and grants; cross-household denial for every procedure; confirmation required (preview writes nothing).
- End-to-end/component: review step and confirmation, list editing, check-off, empty/loading/error/failure-keeps-input states, announcements, axe.
- Hosted: apply the approved migration, then verify schema, RLS, grants, anonymous denial, and the full flow with an isolated temporary household and cleanup; signed-in browser pass by the founder.

## Claude implementation prompt

```text
Implement only this task. First read CLAUDE.md, docs/00-index.md, this file, and
the related documents listed above. Decisions D19-D23 must be approved or amended
by the founder before coding. Summarize assumptions and affected files. Reuse
packages/domain (computeShortfall, matching, conversion, formatting); do not
duplicate rules in clients. Make the smallest coherent change that satisfies every
acceptance criterion. Do not apply any migration to hosted Supabase without
reporting exactly what it changes and getting approval. Run relevant checks and
report changed files, verification results, remaining risks, and any decision that
still needs human approval.
```
