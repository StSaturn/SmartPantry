# Smart Pantry

Smart Pantry is a mobile and web product that turns a household's current food,
equipment, preferences, and goals into realistic recipes and shopping lists.

Product decisions live in `docs/`. The code is a pnpm + Turborepo TypeScript
monorepo (see `docs/decisions/0001-technology-stack.md`): `apps/web` is a
minimal Next.js shell and `packages/domain` holds pure business rules. Other
packages and `apps/mobile` are still reserved placeholders.

## Commands

Requires Node 22+ and pnpm 10.

```bash
pnpm install
pnpm check   # lint, typecheck, format check
pnpm test
pnpm build
```

## Secrets

Never commit credentials. `.env*` files are git-ignored except the placeholder
`.env.example`. Before the repository is hosted, enable the host's secret
scanning (for example GitHub secret scanning with push protection).

## Start here

1. Read [`CLAUDE.md`](CLAUDE.md) for AI coding rules.
2. Read [`docs/00-index.md`](docs/00-index.md) for the smallest relevant context.
3. Pick one task and copy [`docs/tasks/TEMPLATE.md`](docs/tasks/TEMPLATE.md).
4. Record lasting technical decisions in `docs/decisions/`.

## Current status

Foundation (task 001) is in place. The stack is accepted in ADR 0001; no
product features exist yet. No retailer, barcode, or AI provider is selected.

