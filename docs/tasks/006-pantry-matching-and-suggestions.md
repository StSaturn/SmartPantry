# Task 006: Pantry matching, recipe suggestions, and dietary exclusion filter

- Status: Done (depends on 002, 003, 004, 005, all Done; decisions D14-D18 approved 2026-10-12)
- Owner:
- Related decision/docs: `product/mvp.md` (Recipes), `product/roadmap.md` (Phase 1, items marked 006), `product/user-stories.md` US-1.11, US-1.12, `architecture/security-privacy.md` (Food safety), `architecture/data-model.md`

## User outcome

A user can ask "What can I cook tonight?" and see recipes ranked by how well they
match their pantry, with a plain explanation per ingredient of what is available,
missing, or uncertain, filtered by time and by their hard dietary exclusions.

## In scope

- Pure matching logic in `packages/domain`: for a recipe version at a chosen serving count, classify every ingredient line as `available`, `missing`, or `uncertain` against the household's active (non-archived) pantry items, using the task 002 conversion and scaling functions
- Read-only API procedures (no mutations, no external calls, no AI): `suggestions.list` (ranked recipes for the household) and `suggestions.explain` (per-ingredient detail for one recipe and servings)
- Filters: maximum total time (prep + cook) and the user's hard dietary exclusions
- Web: a "What can I cook tonight?" page: servings and time controls, ranked list with a one-line "why it matches", a detail view with per-ingredient status, and clear empty, loading, error, and permission-denied states
- Recipe detail (task 005) shows the same per-ingredient status when opened from a suggestion
- Every status carries a reason the user can read ("2 cups needed, about 1 cup in your pantry")

## Out of scope

- Shortfall amounts and the shopping list (task 007). This task shows status and what the pantry holds, not "buy 1 cup"
- Substitutions and substitute suggestions (D15)
- Pantry deduction after cooking, equipment filters, AI ranking or generation, barcode data, nutrition or allergen claims
- Changing pantry or recipe data: this task only reads it

## Decisions (approved by the founder 2026-10-12: all recommended defaults)

Assumptions made while implementing, within those decisions: a range line ("2-3 cloves") is
`available` at the high end, `uncertain` when the pantry covers only the low end; a disliked
ingredient lowers the score by 0.1 per matching line (floor 0) and shows its reason; a pantry amount
marked "about" counts toward a total but caps the line at `uncertain`; an assumed count ("3 onions",
inferred) is treated as a confirmed count.

- **D14 Statuses and amount rules.** A line is `available` only when the household has enough, compared in one dimension (mass, volume, or count) after the task 002 conversion, summing all active pantry items linked to that ingredient. It is `missing` when no matching item exists or the exact amount is clearly insufficient with confirmed amounts. It is `uncertain` when the amount cannot be compared: an approximate or fullness-only pantry item ("half a bag"), an unknown amount, mass versus volume with no reviewed density, or an item whose unit is unresolved. Lines written as text ("to taste", "a pinch") are `available` if any matching pantry item exists and otherwise `missing`, and they never block a recipe on their own.
- **D15 No substitutions in Phase 1.** `mvp.md` lists "substituted" ingredients, but there is no reviewed substitution data and substitutions require user confirmation. Recommended: leave it out and say so in the UI.
- **D16 How pantry items match recipe lines.** Recommended: match on the linked canonical ingredient id only. A free-text (unlinked) pantry item or recipe line matches only when its normalized name equals the other side's normalized name, and that match is always `uncertain`, never `available`.
- **D17 Ranking.** Recommended transparent score: available lines count 1, uncertain lines count 0.5, missing lines count 0, divided by the number of lines, with text lines weighted half. Ties break by shorter total time, then title. The score and the counts are shown, never hidden.
- **D18 Hard dietary exclusions.** Allergies, medical, and religious exclusions are entered as free-text labels, and Smart Pantry has no verified allergen data. Recommended: hide any recipe where an exclusion label matches a recipe ingredient's name or aliases, or the linked ingredient's name or aliases (normalized word match). Show "N recipes hidden by your exclusions" with a way to list them and the matching ingredient. State plainly in the UI that filtering is by ingredient names only, cannot see ingredients inside other ingredients (for example wheat in flour or soy sauce), and is not a safety guarantee. Dislikes are soft and only lower the score, with the reason shown. Author-supplied dietary tags may be offered as an optional, labeled-unverified filter but never replace the exclusion check.

## Implementation status

Implemented: `packages/domain/src/matching.ts` (line matching, scoring, label matching, time
filter, ordering), `suggestions.list` and `suggestions.explain` (read-only), the `/cook` page,
and per-ingredient status on the recipe detail when opened from a suggestion (`?match=1`). No
migration was needed. Verified locally: domain tests for every status and edge, API integration
tests (matching against a real pantry, scaling, archived items, unlinked-by-name, exclusions
and dislikes, time filter, household isolation, no writes, validation), component tests for the
page and the detail view (states, announcements, axe), and Playwright signed-out checks.

Hosted verification (2026-10-12, no migration needed): run through the real API code against the
development database using an isolated temporary household (created and fully removed; the
founder's household and data were untouched). Checked: statuses and reasons for a seeded pantry
(milk enough, flour mass-vs-volume uncertain, "half a bag" uncertain, butter insufficient, vanilla
not in pantry), recomputation at 40 servings, ranked order, the time filter, hidden recipes by
exclusion with the matching ingredient, "wheat" not detected inside pasta (names only, as
documented), dislike penalty, name-only match uncertain, archived items ignored, both procedures
write nothing, isolation from the real household, signed-out rejection, and anon denial.

Signed-in browser verification (2026-10-12, founder, Chrome): with milk (2 cups), eggs (6),
all-purpose flour (2 lb), and rice ("half a bag") in the pantry, `/cook` ranked recipes sensibly
with match counts and explanations. For Fluffy Pancakes, milk was available, flour uncertain
(incompatible units), eggs uncertain (inexact amount), and the rest missing. At 8 servings every
match recalculated and milk became missing (2.5 cups needed, 2 in the pantry). Servings 0, 2.5, and
text gave announced messages and kept the last valid amounts. The 15-minute filter returned only Soft
Scrambled Eggs on Toast and Cucumber Tomato Feta Salad. A peanuts exclusion hid Peanut Butter Banana
Oat Cookies, reported one hidden recipe, showed the names-only disclosure, and the expanded view named
peanuts in "peanut butter". The substitutions-not-included note was visible. The temporary exclusion
and the four test pantry items (and their 8 events) were then removed from the development database;
nothing else changed.

Acceptance criteria: all verified. Announcements and keyboard operation are covered by component tests,
axe scans, and the browser pass; a manual screen-reader session was not run and remains a low-risk
follow-up.

## Acceptance criteria

- Given a pantry with 2 cups of rice (linked) and a recipe needing 1 cup scaled to 4 servings, when matched, then that line is `available` with the reason shown; at 12 servings needing 3 cups it is `missing` with confirmed amounts.
- Given "half a bag of rice" and a recipe needing rice, when matched, then the line is `uncertain`, never `available`, and no invented number is shown.
- Given a pantry amount in a different dimension with no reviewed density, when matched, then the line is `uncertain` ("cannot compare mass and volume").
- Given a text line such as "salt to taste", when the pantry has salt then `available`, otherwise `missing`, and it does not dominate the ranking.
- Given an archived pantry item, when matching, then it is ignored.
- Given an unlinked pantry item whose name equals a recipe line's name, when matched, then the line is `uncertain` and says it matched by name only.
- Given the user's hard exclusion "peanuts" and a recipe whose ingredient name or alias contains peanut, when suggestions are listed, then the recipe is not suggested, and the hidden count and matching ingredient are available on request.
- Given the same recipe, when the user changes servings, then statuses are recomputed from exact scaled amounts.
- Given a time limit, when set, then only recipes with prep + cook at or below it are listed; recipes with no time data are shown with a "time not given" label rather than silently dropped.
- Given two households, when either requests suggestions, then only that household's pantry, exclusions, and private recipes are used and nothing of the other is revealed (reuses the 003 boundary tests for the new procedures).
- Given no pantry items, no matching recipes, a slow request, or a failed request, then the UI shows empty, loading, and error-with-retry states.
- Accessibility: controls are labeled; the ranked list and per-ingredient statuses are real lists; status is conveyed by text, not color alone; changes to results are announced politely.
- Logs and analytics contain no pantry contents, exclusions, or dietary information.

## Data and API impact

No new tables are expected: matching reads `pantry_items`, `recipes` and versions, `preference_profiles`, `dietary_restrictions`, `food_dislikes`, and `ingredients`. Two read-only procedures in `packages/api`. No migration unless approved decisions require an alias index. Business rules live in `packages/domain`; clients do not reimplement them.

## Privacy and safety

Reads private household data (pantry, exclusions, dislikes) and returns it only to that household. Dietary exclusions are sensitive: never logged, never sent to analytics or any model. The UI must not claim a recipe is safe or allergen-free, only that no matching ingredient name was found by the filter. AI is not involved.

## Test plan

- Unit: matching for every status (enough, insufficient, approximate, unknown, cross-dimension, text lines, unlinked-by-name, archived items, multiple items summed, unit conversion, scaling), ranking and tie-breaks, exclusion matching (names, aliases, plurals, partial words that must not match), time filter.
- Integration: suggestions and explain on a real local database; household isolation for both procedures; exclusions and dislikes read from the user's own household only; no writes occur.
- End-to-end/component: ranked list, explanation, servings and time controls, empty/error/loading states, announcements, axe.
- Hosted: read-only verification against the development database (no new migration expected).

## Claude implementation prompt

```text
Implement only this task. First read CLAUDE.md, docs/00-index.md, this file, and
the related documents listed above, including architecture/security-privacy.md.
Decisions D14-D18 must be approved or amended by the founder before coding.
Summarize assumptions and affected files. Reuse packages/domain for all quantity
and scaling logic and add matching there; do not duplicate it in clients. Make
the smallest coherent change that satisfies every acceptance criterion. Do not
make allergen or safety claims. Run relevant checks and report changed files,
verification results, remaining risks, and any decision that still needs human
approval.
```
