# Security and privacy baseline

## Sensitive data

Household membership, dietary and allergy information, inventory, shopping
behavior, addresses, retailer identifiers, tokens, and precise usage history can
be sensitive. Collect only what serves an explained feature.

## Required controls

- Encrypt transport and managed storage.
- Store secrets and provider tokens in a secrets system, never the client.
- Use short-lived sessions and platform-secure mobile credential storage.
- Enforce household authorization on every server-side read and write.
- Separate public profile data from private account and household records.
- Log security-relevant actions without logging credentials or raw prompts.
- Provide account export, household departure, and deletion workflows.
- Define retention windows for imports, logs, analytics, and deleted content.
- Rate-limit authentication, imports, sharing, comments, and model endpoints.

## Mobile sessions (Task 012, ADR 0004 Accepted)

- The mobile client presents its Supabase access token as `Authorization: Bearer` to the same `/api/trpc` endpoint; the server verifies it with the auth service and resolves the same `SessionState` the cookie path produces. Session credentials live only in platform-secure storage; sign-out ends only the device's session. ADR 0004 was Accepted 2026-10-16; the behavior exists only once Task 012 is implemented. Details: `../decisions/0004-mobile-bearer-token-authentication.md`, `../tasks/012-design-architecture.md`.

## Mobile saved data (Task 013 slice 013a, ADR 0005 Accepted)

- The mobile app is built to keep a read-only, device-local copy of the last successful pantry and shopping-list responses for the signed-in user's own household, for at most 7 days (founder decisions T013-D1, T013-D2); it is displayed only under a "Saved on this device" banner with its age (slice 013b, read-only). Files are AES-256-GCM sealed in the app's cache directory (excluded from backup); the key and one-way tags of the user and household ids sit in one this-device-only secure-store item written at `account.bootstrap`, deleted by every credential purge. Saved data is purged on sign-out, session end, a refused renewal, `NO_HOUSEHOLD`, a permission denial, a server-refused renewed token (`SessionRejectedError`; the session itself is kept), a different user or household, and after 7 days; an unreadable identity hides it without purging. On a permission denial (`READ_DENIED`) only the snapshot files are purged and the session is kept; the binding record and key remain until a credential or session purge or the next bootstrap household comparison. It is never logged, sent, or used by any calculation. Details: `../tasks/013-mobile-offline-read-cache.md`, `../decisions/0005-mobile-offline-cache-storage-and-binding.md`.

## Shared product catalog (Task 011)

- Every API procedure runs in one row-security-scoped transaction except `catalog.lookup`, which is the single documented exception: the provider call must happen outside any open transaction, so it uses short scoped transactions for the household check and cache read, and three server-only `private.catalog_*` database functions for budget counters and cache writes.
- Those functions have an empty EXECUTE grant list; API roles cannot call them. The shared catalog holds product data only (no household or user link, no lookup log); signed-in users can read it, nobody but the server can write it.
- The provider key is server-only. Only the barcode number leaves the server. The server code path is `packages/database/src/catalog-store.ts` and the narrowed `unscopedProcedure` context (no raw database handle); a test fails if anything else mentions the functions. Details: `../tasks/011-barcode-assisted-entry.md` (Design note) and `../decisions/0002-barcode-product-provider.md`.

## Recipe import (Task 016, ADR 0006)

- Only pasted JSON-LD text is accepted, at most 102,400 bytes, 10 levels deep, 5,000 nodes; markup, scripts, scheme-like text, control and invisible characters are refused whole (never repaired) with a reason that names the field and never repeats the input. Nothing is fetched and no HTML is parsed or rendered.
- The server parses the text itself on both preview and save; nothing from a preview is trusted back. Both procedures are household-scoped, strict about unknown input keys, and rate limited in process per household (10 previews and 5 saves a minute; per instance only).
- Pasted and rejected text is never logged, stored, or sent anywhere: the server logs one fixed event name, errors carry fixed ids, and the web client keeps the text in component state only (no storage, URL, cookie, or autofill).
- The member's attestation is not verified; the attribution is kept and locked against removal on edit. Imported recipes are private to the household; sharing them needs a new decision and a structured provenance field.

## High-risk confirmations

Explicit confirmation is required before:

- submitting or handing off a retailer cart
- applying a substitution that conflicts with a dietary rule
- decrementing multiple pantry quantities after cooking
- publishing a recipe, image, or profile publicly
- inviting or removing a household member
- deleting household history or an account

## Food safety

- Allergen rules use verified structured data and user-entered restrictions.
- AI must not claim that a recipe is allergen-safe from uncertain data.
- Expiry guidance distinguishes quality dates from safety advice and cites the
  appropriate authoritative source when presented to users.
- Generated cooking guidance must not override validated minimum temperatures or
  other jurisdiction-specific safety rules.

## Children and community

Before launching public social features, decide minimum age, consent model,
moderation operations, reporting, blocking, image policy, and applicable privacy
obligations. Community launch requires human moderation and abuse escalation.

