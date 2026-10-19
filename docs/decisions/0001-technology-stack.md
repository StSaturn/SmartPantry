# 0001: Technology stack for the prototype

- Status: Accepted
- Date: 2026-10-11 (approved by founder as roadmap D1, D3, D8, D9, D10)
- Owners: Founder (approver); Claude (author of proposal)

## Context

The prototype must prove one loop (pantry → recipe → scaling → shortfall →
shopping list) with a small team and a small budget. `CLAUDE.md` requires
business rules in `packages/domain`, one typed API consumed by web and mobile,
server-enforced authorization, decimal arithmetic, and no guessed commands.
`architecture/overview.md` already recommends a TypeScript monorepo and lists
hosting, database, auth, API style, and AI vendors as needing records. This
record covers initial decisions 1–4 from `decisions/README.md`. Decisions 5
(barcode source) and 6 (AI provider) are intentionally deferred to Phase 2
because Phase 1 uses neither (roadmap D9, D11).

Constraints from `open-questions.md`: US-first, US customary and metric,
one-person accounts with a household-ready model, private by default.

## Decision

| Area                         | Choice                                                                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Language                     | TypeScript (strict) everywhere                                                                                                                                     |
| Monorepo                     | pnpm workspaces + Turborepo, layout as in `architecture/overview.md`                                                                                               |
| Web                          | Next.js (App Router) in `apps/web`                                                                                                                                 |
| Mobile                       | React Native + Expo in `apps/mobile`, **started in Phase 2** (D3)                                                                                                  |
| Code sharing                 | `packages/domain`, `packages/api`, `packages/database` are UI-free and shared; `packages/ui` shares tokens only, not web/native components, until a need is proven |
| Database                     | PostgreSQL                                                                                                                                                         |
| Hosting / auth / DB provider | Supabase (managed Postgres, auth, storage), US region; web on Vercel                                                                                               |
| ORM / migrations             | Drizzle ORM with SQL migrations checked into `packages/database`                                                                                                   |
| Authentication               | Supabase Auth, email magic link first (D10); Apple/Google with mobile                                                                                              |
| Authorization                | Enforced server-side in the API layer on every household-owned record; Postgres row-level security added as defense in depth, not as the only control              |
| API style                    | tRPC with Zod schemas, defined in `packages/api`, served from `apps/web`; web and mobile use the same typed client                                                 |
| Validation                   | Zod at every boundary; AI output (later) must pass the same schemas                                                                                                |
| Decimal math                 | `decimal.js` inside `packages/domain` only; quantities serialize as strings                                                                                        |
| Testing                      | Vitest (unit/integration), Playwright (web end to end), a seeded local database for integration tests                                                              |
| Offline (Phase 2)            | TanStack Query persisted cache; mutations carry client-generated IDs and idempotency keys; quantity conflicts go to review, per `architecture/overview.md`         |
| Secrets                      | Environment variables via host secret stores; `.env*` git-ignored; only `.env.example` with placeholders is committed                                              |

Commands (`pnpm check`, `pnpm test`, etc.) are defined in task 001 and recorded
in `CLAUDE.md` only after they exist and pass.

## Consequences

- One language and one schema vocabulary from database to UI; domain tests run
  in plain Node with no framework.
- Shipping web first (D3) delays mobile, but the typed API and domain package
  keep mobile cheap to add. Barcode scanning (a mobile strength) moves to Phase 2.
- tRPC is TypeScript-only. If a non-TypeScript client or public third-party API
  is ever needed, a REST/OpenAPI layer must be added over the same domain code.
  The `packages/api` boundary keeps that change contained.
- Supabase couples auth and database hosting to one vendor. Mitigation: standard
  Postgres, SQL migrations we own, and auth access isolated behind one module so
  it can be replaced.
- RLS plus server checks means two places to keep correct; authorization tests
  (required by `CLAUDE.md`) must cover both.
- Cost is expected within a free/low tier for the prototype; confirm against the
  budget in D9. Monitor Supabase and Vercel tier limits before private beta.
- Privacy: US region only (D8) keeps the prototype simple; non-US users would
  need a new residency decision.

## Alternatives considered

- **Hono/Express + REST with OpenAPI (client generation):** language-agnostic and
  good for a future public API, but adds generation tooling and more boilerplate
  now. Rejected for the prototype; revisit if a public API is needed.
- **Firebase / Firestore:** fast start, but document model fits the relational
  pantry/recipe/shopping data and its invariants poorly, and increases lock-in.
- **Self-managed Postgres + custom auth:** most control and portability, but
  security and operations burden is too high for a solo founder.
- **Prisma instead of Drizzle:** mature and popular; heavier runtime and less
  direct SQL control. Close call; either is acceptable if the founder prefers it.
- **Flutter or native apps:** would not share `packages/domain` or types with
  the web client, violating the one-domain-package rule.
- **Mobile and web in parallel from day one:** doubles UI work before the loop is
  validated. Rejected (D3).
- **Local-first/CRDT sync:** strong offline story, but the quantity-conflict rule
  asks for human review rather than automatic merge; too complex for Phase 1.

## Approval record

Founder approved on 2026-10-11: tRPC (not REST), Drizzle (not Prisma), web first
with Expo in Phase 2, US-region hosting with no geographic blocking, a
$0-$50/month prototype budget, no AI calls in Phase 1, email magic link for web,
and Apple/Google sign-in when mobile begins.
