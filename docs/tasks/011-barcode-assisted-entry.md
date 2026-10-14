# Task 011: Barcode-assisted entry

- Status: Draft (Specification drafted 2026-10-14; Intake passed with changes; Design/Architecture is NOT authorized: needs the founder's T011-D1 to T011-D4 decisions and the Technical Lead's Specification review)
- Owner:
- Related decision/docs: `product/roadmap.md` (Phase 2, P1; D4, D9, D11), `product/user-stories.md` US-2.4, `product/mvp.md`, `product/open-questions.md` (pantry entry), `architecture/integrations.md` (barcode catalog, barcode behavior, integration contract), `architecture/data-model.md` (`CatalogProduct`), `delivery/phase-2-plan.md` (Task 011, Q-BARCODE), `tasks/004-pantry-management.md` (the entry flow this prefills), `delivery/status.md` (residual risks R1 to R7, `H-R1-3`, L-010-1)

## Intake record (Gate 1, drafted 2026-10-14)

- Outcome (one sentence): a user types or pastes a barcode on the web to prefill a pantry item from a product catalog, the prefill is always editable and never saved without the user's confirmation, and a miss, an error, or a wrong result never blocks manual entry (D11).
- Roadmap item and stories: Phase 2 P1 "Barcode-assisted lookup; a miss or wrong result never blocks entry"; US-2.4; decisions D4 (barcode is Phase 2), D9 (operating budget $0 to $50 per month), D11 (provider deferred to Phase 2; no integration yet). Camera scanning on phones is delivered after Task 012, not here (phase plan); in this task the web client takes a typed or pasted barcode only, and browser camera scanning is out of this task.
- Classification:
  - Schema-spanning: YES (expected). A catalog product cache table (new), an API contract change, and a client change. The one-schema-task limit applies; the slot is free (Task 010 is Done and its locks are released).
  - External provider: YES. The provider is NOT selected and no capability may be assumed. Candidates to evaluate from the providers' own documents, not pre-selected: Open Food Facts (licence and attribution terms to verify) and commercial UPC providers (terms and cost to verify). The Specification gate produces a Proposed ADR 0002 (provider, coverage, licence and attribution, rate limits, cost within D9, what leaves the device). No ADR 0002 exists yet; ADR 0002 must be Accepted before implementation.
  - Founder triggers (`delivery/team-charter.md`, "Escalation"): external provider and integration contract (new integration, API key, terms); cost (D9 ceiling); privacy (a lookup sends data to a third party); possibly licence or attribution obligations shown to users. These are batched once at Specification, not asked now.
  - Founder-only decisions: none needed to pass Intake. See "Smallest founder decisions" below.
- Dependencies: Task 004 (pantry entry, Done) and Task 010 (Done); ADR 0002 Accepted (open). Decisions in force: D4, D9, D11, D7. Mobile camera scanning depends on Task 012 and is out of this task.
- Work-in-progress fit: the schema-spanning slot is free; this is the only active task. Task 010's migration 0009 and API-contract-owner locks are released; the next free migration number is 0010 and it is NOT reserved now.
- Boundedness and the BINDING split trigger (proposed for review): one reviewable change in three parts that share one data model: a provider adapter behind one module, a catalog product cache (new table), and an editable prefill on the pantry add flow. It stays one task only while the migration is additive (a new cache table only: no `UPDATE`, backfill, or `CHECK` on an existing table, no change to an existing policy, grant, or constraint, and NO new column, grant, or policy on `pantry_items` or any other existing table; the prefill is a client-side proposal saved through the unchanged pantry create path, and any catalog link stored on a pantry row triggers the split), the pantry write path keeps its current validation and event rules, and only the barcode number (plus the server's own request identification and key) is sent to the provider. If Design/Architecture finds any of those needed, work STOPS and the task is split (for example 011a adapter and cache, 011b entry flow) or escalated as Class B, and the founder sees it before anything else proceeds.
- Scope guards: only the barcode number, plus the server's own request identification and key, is sent to the provider, from the server (never the user, household, pantry, or session data); the server accepts only a digits-only GTIN, UPC, or EAN of 8 to 14 digits with a valid check digit, rejects anything else before any provider call, and never forwards free text; the lookup endpoint requires a signed-in household member, is rate-limited per user and globally, and a cache hit never calls the provider (a miss is also cached for a short time); the provider key (if any) lives only in the server environment, never in source, fixtures, logs, prompts, or client bundles; the prefill is a proposal, never an authoritative inventory mutation, and nothing is saved without the user's confirmation; a barcode identifies a product, not the amount remaining (the user still enters or confirms the quantity); the prefill may propose a name and category, and a package size only as unconfirmed and optional (T009-D1), keeping the original text and confidence; results carry provider, source identifier, observed time, and known limitations, and the stored raw provider payload is limited to what the provider's licence allows; if the chosen provider's terms forbid storing results, the cache is NOT built (a founder-visible scope change: work stops and the founder decides); no price, nutrition, allergen, image, or retailer claims unless the chosen provider's licence allows them and a later task asks for them; an adapter boundary keeps the provider replaceable; a miss, timeout, rate limit, or provider outage falls back to manual entry with a plain message; no AI; no change to quantity parsing, matching, shopping, cooking, reconciliation, or equipment behavior.
- Not reserved at Intake: migration number 0010 and the API contract owner are reserved at Design/Architecture, not now. No product code, migration, hosted data, or provider account is touched at Intake.

## Resolved from existing policy (no founder input needed)

- The provider is not assumed and is chosen only from a verified comparison of the providers' own documents (`phase-2-plan.md`, `integrations.md`).
- Camera scanning is deferred until after Task 012; web is typed or pasted barcode entry (`phase-2-plan.md`).
- Only the barcode number leaves the server; the key stays server-side; results are normalized with source and observed time and are correctable; a miss never blocks entry (`integrations.md`, D11, CLAUDE.md privacy rules).
- A prefill is a proposal that requires user confirmation (CLAUDE.md "AI suggestions are proposals" principle applied to any external suggestion, and the confirmation rules).
- No new residual risk is introduced at Intake; R1 to R7, `H-R1-3`, and L-010-1 are carried unchanged (R6: no VoiceOver, founder-accepted, none requested; R7: transaction-mode pooling untested and unused).

## Smallest founder decisions (as drafted at Intake; SUPERSEDED by the decision package in "Decisions" below, which adds T011-D4 and reframes T011-D3 around the cache write path)

- T011-D1 (Q-BARCODE, via Proposed ADR 0002). Which provider. Recommended default: the cheapest provider that is free at the expected volume and whose licence permits caching and display with a simple attribution, chosen from the verified comparison; a paid provider only if the free candidates fail coverage or terms. Needs the Specification gate's document-based comparison first; the founder approves the provider and its contract terms.
- T011-D2. Cost ceiling for barcode lookups inside D9 (kept separate from T011-D1 because the provider can be chosen on coverage and terms while the spend cap is a standing budget limit). Recommended default: $0 per month (a free provider only); any paid plan needs an explicit monthly cap approved by the founder. The per-user and global rate limits in the scope guards are what make a low cap defensible.
- T011-D3. Whether the catalog cache is shared across all households. Recommended default: yes, as product data only, with no household or user link and no lookup log carrying user identifiers (that only the barcode number leaves the server is already resolved from policy, above).
- Not founder decisions unless the chosen provider's terms force them: attribution wording (ordinary UX choice), cache lifetime within the licence, timeout and retry values, the number of lookup fields shown (documented defaults at Specification). A provider whose terms forbid caching or require material attribution or share-alike obligations is a founder-visible change and goes into T011-D1.

## Next steps

Independent Technical Lead Specification review, then the founder's decisions T011-D1 to T011-D4 (one package, in "Decisions"). Design/Architecture, migration and lock reservation, any provider account or key, and any code wait for those decisions and the gate approvals.

## User outcome

A household member can type or paste a barcode on the web add-item form and get a prefill proposal (name, and a package size when the product database has one), clearly labelled as unconfirmed and sourced, that they can edit freely before saving; when the barcode is unknown, the lookup fails, or the result is wrong, they simply carry on entering the item by hand.

## In scope

- One barcode lookup on the pantry add form (typed or pasted), web only.
- A provider adapter behind one module (provider recommended in the Proposed ADR 0002: USDA FoodData Central Branded Foods), returning a provider-neutral `CatalogProduct` with provider, source identifier, observed time, and known limitations.
- Server-side normalization of any scanned or typed code to a GTIN-14 with check-digit validation (UPC-A, EAN-13, EAN-8, GTIN-14 accepted), before any provider call.
- A catalog cache of normalized product fields (positive results kept long, "not found" results kept briefly), per the decision in T011-D3.
- Abuse and budget limits on the lookup endpoint (per household and global), without recording what was looked up.
- An editable prefill with a plain "from a product database, not confirmed" label, the source and the observed date, and a manual fallback for every failure.

## Out of scope

- Camera or phone scanning (after Task 012; browser camera is out of this task); bulk import; images; prices, nutrition, allergens, retailer data, brand claims beyond the provider's own fields.
- Any change to quantity parsing, matching, shortfall, shopping, cooking, reconciliation, or equipment behavior; any new column, grant, or policy on `pantry_items` or any existing table (binding split trigger); storing the barcode on a pantry item.
- A second provider, a bulk data load, user-contributed catalog edits, and sending anything to a provider other than the barcode.
- Creating a provider account or key (needs the founder's authorization at Implementation), AI, and mobile screens.

## Acceptance criteria

States, for the lookup control on the add form: idle, loading (a polite status while a lookup runs; the form stays usable), success, miss, error or unavailable (with retry), offline (error with retry), and permission denied (signed out, expired session, no household, using the existing tokens).

- AC1. Prefill. Given a signed-in household member on the add-item form, when they enter a valid barcode and choose Look up, then, if the catalog has the product, the name field (and, only when the provider gives one, an optional package size) is prefilled with the text "From a product database, not confirmed", the provider name and the observed date; every prefilled field stays editable; nothing is saved until the user presses the existing Save; the amount field is left as the user had it.
- AC2. Barcode validation. Given input that is not digits only, is not 8, 12, 13, or 14 digits, or has a wrong check digit, when the user looks it up, then a specific message names the problem ("Enter the digits only", "A barcode has 8, 12, 13, or 14 digits", "That barcode's check digit is wrong") and no network call to the provider is made; the same rules are enforced by the server, which also refuses anything else before any provider call.
- AC3. Miss. Given a valid barcode the catalog does not know, then the message "No product found for this barcode. You can enter it yourself." is shown, the form is unchanged and usable, and no provider detail is shown.
- AC4. Failure never blocks entry. Given a provider timeout, error, rate-limit response, missing key, or an exhausted budget, then the message "Barcode lookup is not available right now. You can enter the item yourself." is shown with a Try again control; no partial prefill appears; manual entry and saving work exactly as without the feature.
- AC5. Wrong results are correctable. Given a prefilled field the user changes or clears, then the saved item holds the user's final values through the unchanged pantry create path, and the catalog entry is not changed by the user's edit; a prefill is applied only to fields the user has not already typed in.
- AC6. No quantity from a barcode. Given any lookup result, then no quantity or fullness is set from it. A package size, when proposed, is optional, labelled unconfirmed, and subject to the existing package-size rules (T009-D1).
- AC7. Cache. Given a barcode looked up before, when it is looked up again within its freshness window, then no provider call is made (a cache hit); a "not found" result is remembered for a short time only; an expired entry triggers one provider call; times are measured with a fake clock in tests.
- AC8. What is stored. The catalog stores only product data (GTIN-14, provider, source identifier, normalized name, brand, optional package size text and normalized value and unit, observed time, the source's own modified date when given, expiry); it stores no raw provider payload beyond what the licence allows, and no household, user, or session identifier, and there is no log of which barcodes anyone looked up.
- AC9. Limits. Given more lookups than the per-household hourly cap or the global hourly budget (set below the provider's published limit), then the call is refused with the AC4 message without calling the provider; counters hold counts only (no barcode, no user identifier beyond the household counter); cache hits do not consume budget.
- AC10. What leaves the server. Given any provider call, then the request carries only the GTIN-14, the key (in a request header), and the server's own identification; a test captures the outgoing request and asserts that no user, household, pantry, session, or request-origin data appears in it; the key never appears in a client bundle, a log, an error message, a response, a fixture, or a screenshot.
- AC11. Authorization. Given a signed-out, expired-session, or no-household caller, then the lookup returns the existing tokens and nothing is called or written; the anonymous database role has no access to the catalog or counter tables; the authenticated role cannot write the catalog (T011-D3); another household's counters are invisible.
- AC12. Provider-neutral contract. The adapter returns `CatalogProduct` values with provider, source identifier, and observed time; swapping the adapter requires no change to the API shape, the cache table, or the client (shown by a second fake adapter in tests).
- AC13. Normalization. Given the provider's brand-owner text and package weight (for example "16 ONZ", "13.5200 LBR", "112 GRM"), then names are cleaned only by trimming whitespace and unsafe control characters, and a package weight is converted by the domain unit code to a normalized size or left out when it cannot be converted exactly; nothing is guessed.
- AC14. Not a safety or allergen claim. The lookup text never describes a product as safe, allergen-free, or accurate; it shows the verbatim wording "Product details come from a public database and may be wrong. Check the package." and the provider's required or requested attribution.
- AC15. Accessibility. The barcode field and Look up button are labelled; results and failures are announced in a polite status region (an alert only for a refusal the user must act on); the whole flow works by keyboard with a visible focus ring; axe reports no violations.
- AC16. Regression. Pantry create, edit, review, matching, shopping, cooking, reconciliation, and equipment behave exactly as before (existing suites pass unmodified); an add without any lookup is byte-identical in effect.
- AC17. Migration. The migration only adds new tables (and their policies, grants, indexes); it changes no existing table, column, policy, grant, constraint, trigger, function, or row; it ships a tested `.down.sql`, applies in one transaction, and leaves existing rows byte-identical.

## Data and API impact

- Database (expected, final at Design/Architecture; next free number 0010, NOT reserved now): a `catalog_products` table (GTIN-14 primary key, provider, source identifier, normalized fields, observed and expiry times, a found or not-found flag) and a small counters table for the global and per-household hourly budgets (counts only). Authenticated users get `SELECT` only on the catalog; writes go through one narrow server-side write path (the decision in T011-D3), not through a grant. No change to any existing table.
- Domain (`packages/domain`): barcode normalization and check-digit validation to GTIN-14, the `CatalogProduct` type, package-weight conversion reuse, wording constants.
- API: `catalog.lookup` (signed-in household member): input one barcode string, output `found` (with the product and its source, observed time, and cached flag), `not_found`, or `unavailable`; no provider detail in errors. Contract frozen by one owner at Design/Architecture.
- Client: the Look up control and prefill on the pantry add form only.
- Compatibility: all inputs optional; old clients and every existing flow unaffected.

## Privacy and safety

- Data sent: the GTIN-14, the server's key, and the server's own identity; never user, household, pantry, or session data (CLAUDE.md). Data stored: product data only, shared across households if T011-D3 is approved as recommended, with no household or user link and no lookup log.
- The key: server environment only; a data.gov key found in a public repository is deactivated by the provider, so it must never be committed; obtaining it is gated by the founder's authorization.
- Confirmation and safety: a prefill is a proposal; nothing is saved without the user's action; product data is manufacturer-supplied and may be stale or wrong (sampled modified dates ran from 2018 to 2026); the UI says so and never claims safety.
- Risks: a wrong or stale product proposal (mitigated: editable, labelled, source and date shown); provider outage or rate limit (manual fallback, budgets, cache); licence or terms change (cache is normalized fields only, replaceable adapter); a privileged server write path is new architecture (T011-D3; reviewed at Design).

## Decisions

Resolved from existing approved policy (no founder input needed): see the Intake record, plus: typed or pasted barcode on the web only; the adapter returns the provider-neutral shape; the provider key and any user data stay out of requests, logs, and the client; failures fall back to manual entry; budgets sit below the provider's published limit; cache keyed by GTIN-14; no raw payload stored beyond what the licence allows; the barcode is not stored on pantry rows (the split trigger).

Founder decision package (batched once, here; each with a recommended default and a viable alternative; the evidence is in "Provider comparison" and ADR 0002):

- T011-D1 (Q-BARCODE, ADR 0002). Provider. Recommended: USDA FoodData Central Branded Foods as the single provider for this task, and authorization to obtain ONE free data.gov API key in the project's name at Implementation (stored only in the server environment, never in source). User impact: lookups work for most US packaged foods, show the manufacturer's text, cost nothing, and need no attribution wording beyond a citation line; international and unusual items fall back to manual entry. Delivery and risk impact: smallest surface (one adapter, free, public-domain data, documented limit of 1,000 requests per hour); risks are US-only coverage, some stale records, and the key handling. Alternative: Open Food Facts as the single provider (broader coverage worldwide, no key) at the price of the ODbL attribution and share-alike question, a 15 requests per minute per IP limit, no stated caching rule for API responses, and weaker accuracy assurances; or both providers (more coverage, more scope, and the ODbL question remains).
- T011-D2. Cost ceiling inside D9. Recommended: $0 per month (FDC is free; no paid terms accepted; any paid provider needs a new decision and a stated monthly cap). User impact: none. Delivery and risk impact: removes billing risk; the global request budget is the protection. Alternative: allow a capped paid plan (UPCitemdb DEV is reported at $99 per month, above the $50 D9 ceiling, so it would need a D9 change; Go-UPC from about $75 per month).
- T011-D3. Catalog cache scope and write path. Recommended: ONE catalog shared by all households (product data only, no household or user link, no lookup log), written only by a narrow privileged server-side path, with the authenticated role limited to `SELECT`. User impact: faster repeat lookups, nobody's scanning history is recorded, and a signed-in user cannot write wrong products for others. Delivery and risk impact: saves provider quota (the 1,000 per hour limit is shared by every household); needs a privileged database path that does not exist today (a new architecture piece the Technical Lead reviews at Design/Architecture; if it cannot be done as an additive change the split trigger fires and the founder decides). Alternatives: (a) a cache per household (no cross-household write risk, but a barcode history per household is recorded, more provider calls); (b) a shared cache writable by the authenticated role (simplest, but any member with direct database access could put wrong products in front of all households: a cross-household integrity risk the earlier accepted residuals (R1 to R3, own household only) did not cover, NOT recommended).
- T011-D4 (standard governance line, not a product decision). Recommended delegation line, verbatim: "development migration approval delegated to the Portfolio PM for additive, non-destructive migrations". Limited to hosted development; any `UPDATE`, `CHECK` on an existing table, destructive statement, or change to an existing policy, grant, or constraint is Class B and stops for the founder. Alternative: not delegated, the founder approves every hosted migration for this task.

Ordinary choices with documented defaults (reversible, recorded as assumptions): positive cache lifetime 30 days and "not found" cache 24 hours (within the provider's monthly data refresh); provider timeout 3 seconds with no automatic retry; per-household cap 30 lookups per hour; global budget 600 per hour (60 percent of the provider limit); input accepts barcodes with spaces or hyphens by stripping them; the Look up control sits beside the name field; the citation line shows "Source: USDA FoodData Central" with the observed date.

## Provider comparison (evidence read 2026-10-14; paraphrased from the providers' own pages unless marked; no account or key was created; the public DEMO_KEY was used for a handful of read-only samples)

| Provider | Cost | Limits | Licence and terms | Coverage and quality (observed) | Fit |
| --- | --- | --- | --- | --- | --- |
| USDA FoodData Central, Branded Foods (`fdc.nal.usda.gov`, API guide, data documentation, branded foods documentation) | Free; a data.gov key is required for every request | 1,000 requests per hour per IP per key; exceeding it blocks the key for 1 hour (HTTP 429); public DEMO_KEY is 30 per hour and 50 per day | Public domain, CC0 1.0; no permission needed; asks to credit FoodData Central and, when possible, to tell USDA; no caching rule stated; keys found publicly are deactivated | Manufacturer and retailer submissions via GS1 GDSN (1WorldSync); US and New Zealand markets; API reflects monthly changes; downloads twice a year; GTIN stored as a zero-padded 14-digit `gtinUpc`; sample: 3 of 4 padded lookups found, 12-digit queries found nothing, 1 call hit the demo-key rate limit; modified dates seen: 2018 to 2026 | Best: free, explicit limit, CC0 cache-friendly, key handling manageable |
| Open Food Facts (`openfoodfacts.github.io` API docs, terms of use, data page) | Free; reads need no key, only a custom User-Agent (asked for) | 15 requests per minute per IP for product reads (search 10 per minute); production use welcome "as long as 1 API call = 1 real scan by a user"; scraping blocked | Database under the ODbL, contents under the Database Contents License, images CC BY-SA; visible attribution required; share-alike for adapted databases used publicly; caching of API responses not addressed (bulk exports recommended for caching); no assurance of accuracy | Crowd-sourced, worldwide; sample: 6 of 8 common US products found, 2 not found, one with a clearly wrong pack size (a single can listed as 144 fl oz) | Good second source (international); licence and rate-limit questions make it a poorer primary |
| UPCitemdb (`upcitemdb.com` plan page, terms of service) | FREE plan $0 (no sign-up); paid DEV reported at $99 per month and PRO at $699 (price figures from a search summary of UPCitemdb's plan comparison; the page fetched did not show prices; re-verify) | FREE: 100 combined requests per day, 20 searches, 2 codes per request; DEV: 20,000 lookups per day | License "solely for Customer's operations"; terms silent on commercial use, caching, and attribution; may end access without notice; no accuracy or uptime warranty | Marketing claim of a very large database (not verified) | Rejected for now: paid tier above D9; terms unresolved |
| Go-UPC (`go-upc.com/api`) | Paid: Developer shown as 74.95 per month (page formatting unclear), Startup 245, Enterprise 795 | 5,000, 45,000, 450,000 requests per month; a trial key is offered (terms not stated) | Caching and commercial-use terms not stated on the page | Marketing claim of 500 million products (not verified) | Rejected: above D9; terms unresolved |
| Barcode Lookup (`barcodelookup.com/api`) | Not verified | Not verified | Official page returned HTTP 403; nothing verified | Not verified | Excluded; nothing assumed |

Sample caveat: the sample was a handful of well-known US products chosen by the Delivery Lead, not a coverage measurement; its only purpose is to test the adapter assumptions (GTIN-14 padding, stale or wrong records). Provider pages can change; the Design/Architecture gate re-reads the terms before any key is requested.

## Test plan

- Unit (domain): barcode normalization and check digit for UPC-A, EAN-13, EAN-8, GTIN-14 (valid, wrong digit, wrong length, separators, letters, empty, leading zeros), package-weight conversion cases, wording constants verbatim (AC14).
- Adapter contract tests (no live calls in CI): recorded provider fixtures for a hit, a miss, a malformed payload, a timeout, a 429, a missing key; a second fake adapter proves AC12; an outgoing-request capture test proves AC10.
- Integration (API on PGlite): lookup success, miss, failure, cache hit and expiry with a fake clock, negative cache, budgets and per-household caps, no provider call on cache hit, authorization tokens, anonymous and authenticated-role grants on the new tables, no write by the authenticated role, migration additive scan, catalog diff, row hashes, down then up, mid-failure, log and error captures with no key, no barcode-by-user.
- Web (component and e2e): the lookup states and messages, labelled controls, polite status, keyboard path, prefill applies only to untouched fields, nothing saved without Save, axe; signed-out e2e rejects the new procedure.
- Hosted verification (Gate 6, later and only after approvals): preflight, one-transaction apply, snapshots of every pre-existing object, anonymous and cross-household denial, a small number of real lookups on the direct connection and a confirmed Session pooler within the budget, a signed-in Chrome pass (keyboard, focus, contrast), exact cleanup counts; no VoiceOver (R6); no transaction-mode pooling (R7).

## Delivery record

```text
- Gate: Specification (drafted 2026-10-14); waiting for an independent Specification review and the founder's decisions
- Roles held: Delivery Lead (author session)
- Locks (migration number, API contract owner): none; 0010 and the contract owner are reserved at Design/Architecture
- Migration class (A or B) and delegation: expected Class A (new cache table only); no delegation requested or recorded for this task
- Decisions: T011-D1 to T011-D4 pending the founder (package in "Decisions"); resolved-from-policy list above
- Gate log: Intake drafted 2026-10-14; independent Technical Lead Intake review: Pass with changes (no Critical or High; three Medium and five Low findings, all made in this record: pantry_items guard, enforceable barcode-only boundary, endpoint abuse limits, D3 narrowed, licence and caching stop, typed-entry wording, prefill field boundary, CI line) 2026-10-14
- Traceability, findings, hosted verification, Portfolio PM audit: not started
- CI: draft docs-only pull request #9 (not merged); CI recorded in status.md
- Follow-ups and residual risks: carried in status.md (R1 to R7, H-R1-3, L-010-1)
```

## Claude implementation prompt

```text
Implement only this task, and only after Design/Architecture is approved. First read CLAUDE.md, docs/00-index.md,
docs/delivery/status.md, this file, docs/decisions/0002-barcode-product-provider.md (must be Accepted), and the
related documents listed above. Summarize assumptions and affected files.
Make the smallest coherent change that satisfies every acceptance criterion.
Respect the binding split trigger: stop and report if the work needs any change to an existing table (including
pantry_items), a Class B migration, a provider other than the one approved, or the key in source.
Never put the provider key, a barcode-by-user record, or personal data in source, fixtures, logs, prompts,
screenshots, or analytics. Do not create a provider account without the founder's recorded authorization.
Run relevant checks and report changed files, verification results, remaining risks, and any decision that still
needs human approval.
```

