# External integrations

Each provider must use an adapter so the product does not depend on one vendor's
payloads or availability.

## Capability matrix to verify per provider

| Capability | Questions before implementation |
| --- | --- |
| Barcode catalog | Coverage, licensing, rate limits, corrections, images |
| Recipe import | Terms, attribution, copyright, structured data quality |
| Retailer catalog | Store-specific SKU, price, availability, unit size |
| Account connection | Official OAuth/API support; never collect passwords |
| Cart handoff | Add-to-cart API, deep link, affiliate rules, confirmation |
| Coupons/loyalty | Personalized eligibility, clipping, expiry, legal terms |
| Nutrition/allergens | Source authority, locale, update date, liability |

## Integration contract

Every adapter should expose normalized results with:

- provider and source identifier
- observed timestamp and store/location context
- normalized fields plus untouched source payload reference
- data confidence and known limitations
- retry classification and rate-limit metadata
- consent and authorization scope when user-linked

## Barcode behavior

A barcode identifies a packaged product, not the amount remaining. Scan results
must allow correction. A missing barcode should fall back to fast manual entry,
not block pantry setup.

Task 011 (barcode, built): one provider, USDA FoodData Central Branded Foods, behind a `CatalogAdapter`
(`provider`, `lookup(gtin14)`) that returns a provider-neutral `CatalogProduct` or one of not found, rate
limited, or unavailable. Provider ids and display labels come from a registry, so a second adapter needs no
schema, API, or client change. Only the GTIN-14 leaves the server; the key is a server-only header. Failures
never block manual entry. The key is header `X-Api-Key` (confirmed at the Task 011 preflight); the adapter never follows a redirect. Contract and limits: `../tasks/011-barcode-assisted-entry.md` (Design note and Implementation record) and `../decisions/0002-barcode-product-provider.md`.

## Retailer behavior

- Use official public, partner, affiliate, or user-authorized APIs only.
- Prefer cart handoff over in-app payment for initial pilots.
- Do not automate retailer websites in ways that violate their terms.
- Do not store retailer passwords; use delegated authorization where available.
- Show substitutions, package-size rounding, price freshness, and final retailer
  totals before the user leaves or confirms.

## Shopping-list export is not an integration

Task 014 (generic shopping-list export) adds no provider, adapter, account, key, or server call. The app
produces plain text from the list the screen already shows, previews it, and only on the user's action hands
it to the user's own device facility: the clipboard, or the browser or platform share sheet. Share receives
the text only. Where the text goes next is outside the product. No retailer, store, coupon, price, or
checkout capability is implied; those stay Phase 4 integrations behind the capability matrix above. Contract
and limits: `../tasks/014-generic-shopping-list-export.md`.

## Recipe import is not a provider integration

Task 016 (permitted recipe import) adds no provider, adapter, account, key, or server fetch. The member pastes Schema.org Recipe JSON-LD, attests that the recipe is their own or that they have permission to store it, previews the parsed result, and saves a private recipe; the product never fetches a URL, image, or page, never parses HTML, and never decides that web content is reusable. Only the fields the recipe model needs are imported; descriptions, photos, ratings, nutrition, and diet claims never are. Attribution (source title, author, original address as plain text, permission note) is stored in the recipe version's existing source fields behind an `Imported.` marker that editing cannot remove. This is a conservative product policy, not a legal determination; a retailer, recipe-site, or nutrition provider would still need the capability matrix above. Contract and limits: `../tasks/016-permitted-recipe-import.md` and `../decisions/0006-permitted-recipe-import-policy.md`.

## Coupons and optimization

Treat savings as an optimization problem with constraints: required quantity,
package size, price, coupon eligibility, expiry, travel/store preference, and
waste. “Cheapest” should be labeled as an estimate with timestamp and assumptions.

## Failure behavior

If a provider fails, preserve the pantry, recipe, and shopping list. Display
staleness and permit manual continuation. Do not silently substitute provider
data or repeat a purchase action without an idempotency key.

