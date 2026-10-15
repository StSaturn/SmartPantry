# Proposed architecture

This is a starting architecture, not an accepted vendor decision.

## Repository shape

```text
apps/
  mobile/               cross-platform iOS and Android client
  web/                  interactive web client
packages/
  api/                  API contracts and client
  database/             schema, migrations, queries, seed helpers
  domain/               pure business rules and shared types
  ui/                   shared design tokens and compatible components
  config/               lint, format, TypeScript, and build configuration
docs/
  product/              why and what
  architecture/         system boundaries and durable models
  ai/                   model inputs, outputs, evaluation, safety
  decisions/            architecture decision records
  tasks/                bounded implementation briefs
sources/                 read-only synced reference material
```

## Recommended direction to evaluate

- TypeScript monorepo
- React Native with Expo for iOS and Android
- Next.js for the web application and public recipe pages
- PostgreSQL for relational household, pantry, recipe, and shopping data
- Object storage for user-approved recipe and profile media
- Background jobs for imports, catalog enrichment, notifications, and sync
- Typed API boundary shared by web and mobile

The database, authentication, hosting, search, analytics, and AI vendors require
decision records before implementation.

## Logical components

- **Identity:** users, sessions, household membership, roles
- **Inventory:** products, pantry items, lots, quantities, locations, events
- **Recipes:** canonical ingredients, recipe versions, steps, equipment
- **Planner:** constraints, recipe ranking, substitutions, serving scaling
- **Shopping:** needs, list entries, retailer mappings, checked state
- **Catalog:** barcode and product-provider normalization (Task 011: `catalog.lookup` is the one API procedure that does not run inside a single row-security transaction, because it calls the provider outside any transaction; see `security-privacy.md`)
- **Community:** profiles, recipe visibility, follows, reactions, moderation
- **AI orchestration:** structured context, model calls, validation, evaluation
- **Integration adapters:** retailer, coupon, barcode, nutrition, and import sources

## Boundary rules

- Clients never call third-party providers with server secrets.
- Provider payloads are translated into internal canonical models.
- Domain calculations remain deterministic and testable without a model call.
- AI can rank, explain, draft, and propose; validated domain code calculates.
- Inventory changes use an append-only event trail plus current projections.
- Every household-owned record carries a household identifier and authorization
  is enforced on the server, not only in the interface.

## Offline and synchronization

Mobile should cache pantry and shopping-list data for intermittent connectivity.
Mutations use client-generated IDs and idempotency keys. Conflicts preserve both
the server event and the user's intent; quantity conflicts require review instead
of silent last-write-wins replacement.

