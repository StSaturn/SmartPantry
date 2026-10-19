# MVP development roadmap

- Status: Approved 2026-10-11 (decisions D1-D13 below)
- Basis: `open-questions.md` (approved prototype decisions), `mvp.md`, `vision.md`
- Companion documents: `user-stories.md`, `../decisions/0001-technology-stack.md`,
  `../tasks/001`–`005`

## Guiding loop

The first release is built around one loop and nothing else:

> Add pantry items → find a suitable recipe → adjust servings → calculate
> missing ingredients → create a shopping list

Everything is prioritized by whether it shortens or hardens that loop. Retailer
checkout, coupon optimization, and public social networking are later phases and
must not leak into earlier phases as "small extras".

## Priority rules

1. A capability that sits on the loop beats one that sits beside it.
2. Deterministic domain code (units, scaling, matching, shortfall) comes before
   any AI feature, because AI proposals must be checkable against it.
3. Data model is household-ready from day one; collaboration UI is not.
4. Every phase ends with a demonstrable acceptance journey, not a feature list.

## Phases

### Phase 0: Decisions and foundation (blocks everything)

Goal: an approved stack and an empty-but-green repository.

| Priority | Item                                                           | Task |
| -------- | -------------------------------------------------------------- | ---- |
| P0       | ADR 0001 accepted; product decisions D1-D13 approved           | done |
| P0       | Monorepo scaffold, lint/format/typecheck/test commands, CI     | 001  |
| P0       | Record real commands in `CLAUDE.md` (currently "do not guess") | 001  |

Exit: `check` command passes in CI on an empty codebase. ADR 0001 is `Accepted`.

### Phase 1: Core loop prototype (single user, web first)

Goal: one person completes the full loop end to end. This is the first thing
shown to real users.

| Priority | Item                                                                     | Task |
| -------- | ------------------------------------------------------------------------ | ---- |
| P0       | Quantity, unit, conversion, and serving-scaling domain logic             | 002  |
| P0       | Sign-in, user-owned data, household-ready schema, authorization tests    | 003  |
| P0       | Pantry items: manual entry, locations, edit, archive, empty/error states | 004  |
| P0       | Recipes: manual entry, curated seed set, recipe detail with scaling      | 005  |
| P0       | Pantry matching (available / missing / uncertain) and recipe suggestions | 006* |
| P0       | Shortfall calculation and shopping list (merge, edit, check off)         | 007* |
| P1       | Hard dietary exclusions (allergy, medical, religious) as filters         | 006* |
| P1       | Time filter; "What can I cook tonight?" entry point                      | 006* |

\* Tasks 006 and 007 are named here but not yet written; they are drafted after
001–005 are reviewed so they reflect what was learned.

Exit (acceptance journey, simplified from `mvp.md`): a user with six pantry
items and one dietary exclusion picks a four-serving recipe, changes it to six,
sees why it matches, sees exact or approximate shortfalls, and saves them to a
shopping list.

### Phase 2: Loop quality and assistance

Goal: make the loop trustworthy and less laborious.

| Priority | Item                                                                                |
| -------- | ----------------------------------------------------------------------------------- |
| P0       | Pantry deduction after cooking, only with explicit confirmation (event trail)       |
| P0       | Fullness bands in calculations; uncertainty shown, never hidden                     |
| P1       | Equipment selection and recipe equipment filter                                     |
| P1       | Barcode-assisted lookup; a miss or wrong result never blocks entry                  |
| P1       | Mobile client (Expo) consuming the same typed API; offline cache of pantry and list |
| P2       | AI-guided suggestions as proposals validated by domain code                         |
| P2       | Recipe import where permitted (separate attribution/safety decision)                |
| P2       | Generic shopping-list export (text/share sheet), no retailer integration            |

Exit: private-beta readiness checklist from `open-questions.md` answered.

### Phase 3: Household collaboration

Shared household, owner/member roles, invitations (confirmation required),
household-only recipe sharing, conflict review for concurrent quantity edits.

### Phase 4: Commerce pilots

One retailer or list-export integration at a time, chosen after Phase 2 data.
Checkout stays user-confirmed. Coupon optimization only where a verified
provider contract exists; no invented API capabilities.

### Phase 5: Community

Profiles, follows, posts, discovery, moderation, reporting, age rules. Requires
the public-launch items in `open-questions.md` first.

## Deliberately out of the first release

Retailer checkout or login, coupon optimization, public feed, creator features,
automatic deduction, whole-pantry photo recognition, generated nutrition or
allergen claims, multi-user households.

## Founder decisions (approved 2026-10-11)

| ID  | Decision                                                                                                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Stack approved: pnpm, Turborepo, Next.js, Expo (Phase 2), Supabase, PostgreSQL, Drizzle, tRPC, Zod, Vitest, Playwright. See ADR 0001 (`Accepted`).                                                                        |
| D2  | `open-questions.md` wins. Each user gets an implicit single-member household. Schema stays household-ready; invitations and additional members are Phase 3.                                                               |
| D3  | Web first; mobile begins in Phase 2.                                                                                                                                                                                      |
| D4  | Barcode lookup, equipment filtering, and post-cooking pantry deduction are Phase 2.                                                                                                                                       |
| D5  | Fullness values: unopened 100%, mostly full 75%, half 50%, low 20%, empty 0%. Applied only when package size is known; otherwise the quantity is uncertain.                                                               |
| D6  | 12 simple, original, project-authored recipes, labeled internal prototype content, with source/attribution fields in the schema. No third-party recipe text or directions. Founder review required before public release. |
| D7  | US customary and metric units for mass, volume, and counts. No mass-to-volume conversion without a reviewed ingredient-density entry.                                                                                     |
| D8  | US-region hosting; US-focused prototype; no geographic blocking.                                                                                                                                                          |
| D9  | Operating budget $0-$50/month. No AI calls in Phase 1.                                                                                                                                                                    |
| D10 | Email magic link for the web prototype. Apple and Google sign-in when mobile development begins.                                                                                                                          |
| D11 | Barcode provider decision deferred to Phase 2; no integration yet.                                                                                                                                                        |
| D12 | "Smart Pantry" is an internal working name until trademark, domain, and app-store clearance is complete.                                                                                                                  |
| D13 | Phase 1 servings are whole numbers. Fractional servings are a possible later enhancement.                                                                                                                                 |

## Still open

None block Phase 0. Revisit before private beta: open questions 1 and 3-6 in
`open-questions.md`.
