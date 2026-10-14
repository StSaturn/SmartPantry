# 0002: Barcode product provider

- Status: Proposed (drafted 2026-10-14 at the Task 011 Specification gate; NOT Accepted. Acceptance needs the founder's T011-D1 decision and the Technical Lead's review)
- Date: 2026-10-14
- Owners: Delivery Lead (draft); Technical Lead (review); founder (provider and contract decision)

## Context

Task 011 (barcode-assisted entry, US-2.4, D11) needs a product catalog that turns a typed barcode into a prefill proposal for a pantry item. D11 deferred the provider. D9 limits operating cost to $0 to $50 per month. `architecture/integrations.md` requires an adapter, normalized results with provider, source identifier, and observed time, correctable results, and a manual fallback that never blocks entry. Nothing about any provider's capability may be assumed; every statement below comes from the provider's own pages read on 2026-10-14 (sources in the Task 011 file, "Provider comparison"), plus a small informal sample (public DEMO_KEY, read-only, no account or key created) and is marked where it could not be verified. This is not legal advice; no legal review of any licence was performed.

## Decision (proposed)

Use the USDA FoodData Central (FDC) Branded Foods data through its official API as the single provider for Task 011, behind one adapter module, with the manual entry path as the only fallback in this task. Open Food Facts stays the documented alternative and the likely second adapter later, not part of Task 011.

Why FDC: free (a free data.gov API key); the data is published as public domain under CC0 1.0 (no attribution or share-alike obligation, only a citation request), so a shared cache of normalized fields raises no licence question; the rate limit is documented (1,000 requests per hour per IP for a key); product records come from manufacturers and retailers through the GS1 GDSN (1WorldSync); records carry the GTIN, brand, description, and often a package weight; the API is official and stable. A GTIN lookup works through the search endpoint only with the zero-padded 14-digit GTIN as the query (in the informal sample, 12-digit queries found nothing; padded queries found three of four tested products; an observation to be re-confirmed by an adapter contract test with a recorded fixture, not a documented guarantee).

## Consequences

- Cost: $0 at the expected volume (D2 ceiling $0); no paid terms are accepted.
- What leaves the server: the 14-digit GTIN, the API key (sent in a request header, never in a logged URL or the client), and the server's own network identity. No user, household, pantry, or session data.
- Coverage: US (and New Zealand) packaged foods only per the dataset documentation; international and non-food items will miss and fall back to manual entry. Records can be stale (sample modified dates ranged from 2018 to 2026) and the barcode identifies a product, not an amount remaining.
- Key handling: a data.gov key must stay secret (keys found in public repositories are deactivated); obtaining the key is a step that needs the founder's authorization (T011-D1) and happens at Implementation, not now.
- Lock-in and exit: low. The adapter returns the provider-neutral `CatalogProduct` shape with provider, source identifier, and observed time; the cache stores normalized fields only (no raw payload), so replacing the provider means writing another adapter and letting old cache rows expire.
- Architecture: a shared cache that authenticated users cannot write needs a privileged server-side write path (a narrowly granted SECURITY DEFINER function or a second server-only role), which does not exist today; every API procedure currently runs in one row-security-scoped transaction as `authenticated`, so the lookup must call the provider outside any open transaction. This is a Technical Lead decision at Design/Architecture and may be Class B (see T011-D3 and the split trigger in the task file).
- Exposure: the provider's 1,000 requests per hour applies to the hosting egress (per IP, so on serverless hosting possibly several addresses), so the design needs a global hourly budget below it, a per-household cap, a long-lived positive cache, and a short negative cache.
- Residual: the provider's terms were read, not negotiated; the page states no caching restriction and the data is CC0, but if the terms change the cache must be re-evaluated. Data accuracy is the manufacturer's; the UI must say the prefill is unconfirmed.

## Alternatives considered

- Open Food Facts (live API). Free, no key, worldwide crowd-sourced coverage (6 of 8 sampled products found, one with a wrong pack size). Rejected as primary because: product reads are limited to 15 per minute per IP; its terms ask for one API call per real user scan and say bulk exports are for caching, while saying nothing about caching API responses; data is under the ODbL with CC BY-SA images, which require visible attribution and share-alike for publicly used adapted databases, a legal question that needs a decision the project should not take lightly; and it states no assurance of accuracy ("1 API call = 1 real scan" and "bulk exports for caching" are from the data page; the API page adds per-user limits for device-originated calls and global HTTP 503 limits; the ODbL share-alike statement is from the data page and was not re-verified by the reviewer). It remains the best second source for international coverage.
- UPCitemdb. A free plan exists (100 combined requests per day, 2 codes per request, no sign-up); the paid DEV plan is reported at $99 per month and PRO $699, above D9; its terms grant a license "solely for Customer's operations" and are silent on commercial use, caching, and attribution. Rejected: cost above D9 and unresolved terms.
- Go-UPC. Paid plans only (Developer shown as 74.95 per month for 5,000 requests per month, above D9); terms on caching not found. Rejected for cost.
- Barcode Lookup. The official pages could not be fetched (HTTP 403), so no capability or term was verified. Excluded; nothing is assumed.
- Bulk download of OFF or FDC data into our own database. Gives exact control and no per-scan call, but is a large data load, an ongoing refresh job, and (for OFF) an ODbL derivative database. Rejected for Task 011 as disproportionate; revisit if lookup volume grows.
