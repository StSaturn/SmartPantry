# 0006: Permitted recipe import is user-supplied, attested, structured data only

- Status: Accepted (policy) 2026-11-17 by the founder's Task 016 decision packet; mechanics bind at Task 016 Gate 3
- Date: 2026-11-17
- Owners: Founder (policy), Delivery Lead (record), Technical Lead (mechanics)

## Context

Roadmap D6 forbids unapproved third-party recipe text in the product. Phase 2 plan Task 016 needs a source and legal decision before any import ships (Q-IMPORT: "No import until decided"). Constraints: hard $0 (no provider, API, account, credential, subscription, trial, scraping service, or new terms); no fetching of any kind by the product; household privacy; `CLAUDE.md` rule not to invent provider capabilities.

Basis for the legal posture, as the founder specified it (current U.S. Copyright Office guidance, Circular 33 "Works Not Protected by Copyright", <https://www.copyright.gov/circs/circ33.pdf>, and the Office FAQ "What Does Copyright Protect?"): a mere listing of ingredients, and a simple set of directions, may be unprotected; a recipe with substantial creative explanation, photographs, illustrations, or a cookbook as a compilation can be protected. This record is a conservative product policy. It is not a legal determination, not legal advice, and not a finding about any particular recipe or website. The guidance is U.S. only; other jurisdictions are not assessed. A legal review of recipe import and the attestation wording is a human public-launch gate (added to `open-questions.md`; see also its items 2 and 4) and is not replaced by this record. This record ratifies the founder's packet as policy; the technical mechanics (Task 016 T016-D1 to D9) are the PM recommendation under the founder's delegation.

## Decision

1. **Permitted source.** Only data the user pastes directly, after the user confirms one of: (a) they created or own the recipe ("My recipe"), or (b) they have explicit permission to import and store it. The product never decides that arbitrary web content is reusable and never verifies the attestation.
2. **Input.** Pasted Schema.org `Recipe` JSON-LD text only (Task 016 Specification, T016-D1). No URL fetch, crawling, browser extraction, remote image fetch, clipboard monitoring, file upload, or server-to-server retrieval. No HTML parsing.
3. **Content boundary.** Import only the fields the existing recipe model needs: title, servings, prep and cook minutes, ingredient lines, steps. Never import photos, video, descriptions or headnotes, comments, ratings, ads, tracking data, nutrition, diet or allergen claims, keywords, or other page metadata. Ignored fields are dropped before storage and never echoed.
4. **Attribution.** Permissioned data carries a source title, the author when supplied, the original URL when applicable, and a user-entered permission or licence note, stored in the recipe version's existing source fields and shown wherever the recipe is shown. User-authored data is labelled "My recipe". Attribution is carried forward by edit and copy.
5. **Confirmation.** Parse and validate into a preview first; nothing is saved until the user reviews and explicitly confirms. Import never touches pantry, shopping, cooking, purchase, or sharing state.
6. **Privacy.** Recipe content never leaves the product. Rejected raw input is never logged, analyzed, screenshotted, or persisted.
7. **Stop rule.** If implementing any behavior would require copying or determining rights in third-party expressive content, work stops and goes to the founder.

## Consequences

- Improves: a useful import with $0 cost, no provider terms, and a clear user-owned responsibility statement; D6 stays intact for product-supplied content.
- Harder: the attestation is unverifiable, so the product cannot prevent a user from storing content they should not. Residual risk R-016-1 is recorded in the task file.
- Imported recipes are private to the household. Any future sharing, publishing, or community feature (Phase 3 and later) must be a new decision and must be able to tell imported-with-permission recipes from original ones. Task 016 stores provenance only in existing text fields (no migration); a sharing task will need a structured provenance field and so a migration of its own.
- Recipe export (account export, a future recipe export) must include the attribution text (follow-up F-016-1). Imported steps are verbatim and can be long; that residual exposure is borne by the attestation.
- Provenance is a marker (`Imported.`) in the existing text fields, protected against removal on edit. It has no actor or time record.

## Alternatives considered

- **Fetch from URLs or use a recipe API.** Rejected: cost, terms, scraping risk, and rights determination by the product.
- **Allowlist of "open" sites.** Rejected: the product would be deciding the reusability of content and would depend on an external fetch.
- **Import the ingredient list only.** Rejected for now: the founder's boundary permits steps because the Office guidance suggests simple directions may be unprotected, but the attestation, not the product, carries the rights responsibility, so partial import adds complexity without removing the user's responsibility.
- **A product-authored JSON template as a second format.** Deferred (T016-D1): a second grammar doubles the parser surface; the JSON-LD path serves the "My recipe" case too.
- **Import description and photos.** Rejected: these are the creative text and images the Office guidance identifies as protectable.
