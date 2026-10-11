# Task 003: Sign-in, household-ready schema, and authorization boundary

- Status: In progress (depends on 001 and 002; D2 and D10 approved)
- Owner:
- Related decision/docs: `decisions/0001-technology-stack.md`, `architecture/data-model.md`, `architecture/security-privacy.md`, `product/roadmap.md` D2 D10

## Implementation status

Implemented and verified locally (unit, integration, RLS on PGlite, authorization
boundary for every procedure, provisioning idempotency and concurrency, reversible
migration, signed-out and expired-session behavior in a browser). Not yet verified:

- Migration 0001 applied to the hosted Supabase project (manual step, see
  `packages/database/README.md`) and `DATABASE_URL` set in `.env.local`.
- A real magic-link sign-in end to end, then preferences persisting across reload.
- Keyboard and screen-reader pass on the signed-in preferences screen.
- Playwright end-to-end tests (not added; no Playwright setup yet).

Migration hardening (before first hosted apply): the forward and down migrations
each run in one transaction; default EXECUTE on functions is revoked from `PUBLIC`
role-wide, so every function needs an explicit grant; the three private helpers are
granted to `authenticated` only. Regression tests cover anon denial, the exact
authenticated grant set, no `PUBLIC` EXECUTE in `public`/`private`, a new function
not being executable by inheritance, and a mid-migration failure leaving nothing
behind. The down migration drops the tables, functions, and `private` schema; it
intentionally keeps the hardened default privileges. The default-privilege change
covers functions created by the migration role; functions owned by other roles
(for example Supabase-owned) need separate review.

Design notes: profiles are separate from `auth.users` and hold no email; the API
runs each procedure in a transaction as role `authenticated` with the user's
claims, so RLS applies on top of explicit `household_id` filters; provisioning is
`private.provision_account()` (advisory lock plus unique-index backstop). Account
deletion UI is a follow-up (privacy policy dependent).

## User outcome

A person can sign in, and everything they create is stored under a household
boundary that only they can access.

## In scope

- Email magic-link sign-in via the chosen auth provider, behind one adapter module
- On first sign-in, create `User`, one `Household`, and one owner `HouseholdMember` (implicit single-member household, D2)
- Initial migrations in `packages/database` for: User, Household, HouseholdMember, PreferenceProfile (units display, allergens/exclusions as hard, dislikes as soft), StorageLocation (seeded pantry/refrigerator/freezer), InventoryEvent skeleton
- Every household-owned table carries `household_id`
- API context in `packages/api` resolving the current user and household; a single authorization helper used by all procedures
- Row-level security policies as defense in depth
- Seeded local test users (fake emails on a reserved test domain) in seed helpers
- Preferences screen: measurement system, allergies/exclusions, dislikes (US-1.1 to US-1.3)
- Signed-out, expired-session, and loading states in the web app

## Out of scope

- Invitations, additional members, roles beyond owner
- Apple/Google sign-in (added when mobile begins, D10), passwords, account deletion UI (record as follow-up; privacy policy dependent)
- Pantry, recipe, or shopping tables

## Acceptance criteria

- Given a new email, when the user completes the link, then exactly one household and one owner membership exist and the user lands in the app.
- Given user A and user B, when A requests any record id belonging to B (by any procedure), then the API returns not found/forbidden and no data.
- Given an unauthenticated request, when any protected procedure is called, then it is rejected.
- Given a direct database query as user A, when RLS is active, then B's rows are not returned.
- Given the preferences screen, when allergies are added, then they are stored as hard constraints distinct from dislikes.
- Sessions expire gracefully with a clear message; error and loading states are present.
- Accessibility: form fields have labels, errors are announced, full keyboard operation.
- Logs and analytics contain no email addresses or tokens.

## Data and API impact

First migrations and the API context shape. `household_id` convention becomes
mandatory for later tables. Reversible migrations required.

## Privacy and safety

Stores email and dietary exclusions, which are sensitive. No sharing paths exist
yet. Magic-link tokens are never logged. Allergen data is user-entered and the
app makes no safety guarantee beyond filtering on it (see `vision.md`).

## Test plan

- Unit: authorization helper, preference validation.
- Integration: cross-user access tests for every procedure (this is the required authorization-boundary test), RLS tests against a real local database, first-sign-in provisioning is idempotent.
- End-to-end: sign in, set preferences, reload, see them persisted; signed-out redirect.

## Claude implementation prompt

```text
Implement only this task. First read CLAUDE.md, docs/00-index.md, this file, and
the related documents listed above, including architecture/security-privacy.md.
ADR 0001 is Accepted and roadmap D2 and D10 are approved. Summarize assumptions and affected files. Make the smallest coherent
change that satisfies every acceptance criterion. Do not put secrets or personal
data in source, fixtures, or logs. Run relevant checks and report changed files,
verification results, remaining risks, and any decision that still needs human
approval.
```
