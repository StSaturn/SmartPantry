# Task 011: Barcode-assisted entry

- Status: Done (2026-10-15). Implementation and Hosted Verification complete; Portfolio PM Closure audit PASS; founder approved the merge; PR #15 merged as `7437dd6`, CI on the merge commit passed (run 38791739682); migration 0010 applied once to hosted development 2026-10-15; migration 0010 and API-contract-owner locks released
- Owner: Technical Lead (Design/Architecture); Delivery Lead (record)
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
- Boundedness and the BINDING split trigger (proposed for review): one reviewable change in three parts that share one data model: a provider adapter behind one module, a catalog product cache (new table), and an editable prefill on the pantry add flow. It stays one task only while the migration is additive (a new cache table only: no `UPDATE`, backfill, or `CHECK` on an existing table, no change to an existing policy, grant, or constraint, and NO new column, grant, or policy on `pantry_items` or any other existing table; the prefill is a client-side proposal saved through the unchanged pantry create path, and any catalog link stored on a pantry row triggers the split; a new SECURITY DEFINER function, new database role, or new EXECUTE grant is reviewed by the Technical Lead at Design/Architecture, and if it needs a role, an extension, or a change to an existing grant, policy, or the connection model, it is Class B and goes to the founder), the pantry write path keeps its current validation and event rules, and only the barcode number (plus the server's own request identification and key) is sent to the provider. If Design/Architecture finds any of those needed, work STOPS and the task is split (for example 011a adapter and cache, 011b entry flow) or escalated as Class B, and the founder sees it before anything else proceeds.
- Scope guards: only the barcode number, plus the server's own request identification and key, is sent to the provider, from the server (never the user, household, pantry, or session data); the server accepts only a digits-only GTIN, UPC, or EAN of 8, 12, 13, or 14 digits with a valid check digit, rejects anything else before any provider call, and never forwards free text; the lookup endpoint requires a signed-in household member, is rate-limited per user and globally, and a cache hit never calls the provider (a miss is also cached for a short time); the provider key (if any) lives only in the server environment, never in source, fixtures, logs, prompts, or client bundles; the prefill is a proposal, never an authoritative inventory mutation, and nothing is saved without the user's confirmation; a barcode identifies a product, not the amount remaining (the user still enters or confirms the quantity); the prefill may propose a name and category, and a package size only as unconfirmed and optional (T009-D1), keeping the original text and confidence; results carry provider, source identifier, observed time, and known limitations, and the stored raw provider payload is limited to what the provider's licence allows; if the chosen provider's terms forbid storing results, the cache is NOT built (a founder-visible scope change: work stops and the founder decides); no price, nutrition, allergen, image, or retailer claims unless the chosen provider's licence allows them and a later task asks for them; an adapter boundary keeps the provider replaceable; a miss, timeout, rate limit, or provider outage falls back to manual entry with a plain message; no AI; no change to quantity parsing, matching, shopping, cooking, reconciliation, or equipment behavior.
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

Task 011 is Done (2026-10-15). Next proposed task: Task 012 (mobile client foundation), not started; camera scanning follows it. The data.gov key was used only for verification and removed; rotating it is the founder's optional decision.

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

- AC1. Prefill. Given a signed-in household member on the add-item form, when they enter a valid barcode and choose Look up, then, if the catalog has the product, the name field (and, only when the provider gives one, an optional package size), where the user has not typed in that field, is prefilled with the text "From a product database, not confirmed", the provider name and the observed date; every prefilled field stays editable; nothing is saved until the user presses the existing Save; the amount field is left as the user had it.
- AC2. Barcode validation. Given input that, after spaces and hyphens are removed, is not digits only, is not 8, 12, 13, or 14 digits, or has a wrong check digit, when the user looks it up, then a specific message names the problem ("Enter the digits only", "A barcode has 8, 12, 13, or 14 digits", "That barcode's check digit is wrong") and no network call to the provider is made; the same rules are enforced by the server, which also refuses anything else before any provider call.
- AC3. Miss. Given a valid barcode the catalog does not know, then the message "No product found for this barcode. You can enter it yourself." is shown, the form is unchanged and usable, and no provider detail is shown.
- AC4. Failure never blocks entry. Given a provider timeout, error, rate-limit response, missing key, or an exhausted budget, then the message "Barcode lookup is not available right now. You can enter the item yourself." is shown with a Try again control; no partial prefill appears; manual entry and saving work exactly as without the feature. When the browser reports it is offline, the same message appears and no request is sent.
- AC5. Wrong results are correctable. Given a prefilled field the user changes or clears, then the saved item holds the user's final values through the unchanged pantry create path, and the catalog entry is not changed by the user's edit; a prefill is applied only to fields the user has not already typed in.
- AC6. No quantity from a barcode. Given any lookup result, then no quantity or fullness is set from it. A package size, when proposed, is optional, labelled unconfirmed, and subject to the existing package-size rules (T009-D1).
- AC7. Cache. Given a barcode looked up before, when it is looked up again within its freshness window, then no provider call is made (a cache hit); a "not found" result is remembered for a short time only; an expired entry triggers one provider call; times are measured with a fake clock in tests.
- AC8. What is stored. The catalog stores only product data (GTIN-14, provider, source identifier, normalized name, brand, optional package size text and normalized value and unit, observed time, the source's own modified date when given, expiry); it stores no raw provider payload beyond what the licence allows, and no household, user, or session identifier; no record links a barcode to a household, user, or session, and no application log records which barcodes anyone looked up (the hour-truncated catalog rows themselves still show that some lookup happened: L-011-4).
- AC9. Limits. Given more lookups than the per-household hourly cap or the global hourly budget (set below the provider's published limit), then the call is refused with the AC4 message without calling the provider; counters hold counts only (no barcode, no user identifier beyond the household counter); cache hits do not consume budget; the global budget is counted per UTC hour with an atomic increment-and-check (a test runs N parallel lookups and never exceeds the cap), and when the provider answers 429 a circuit-breaker flag refuses further lookups for one hour after the 429, which includes the rest of that hour (tested).
- AC10. What leaves the server. Given any provider call, then the request carries only the GTIN-14, the key (in a request header), and the server's own identification; a test captures the outgoing request and asserts that no user, household, pantry, session, or request-origin data appears in it; the key never appears in a client bundle, a log, an error message, a response, a fixture, or a screenshot.
- AC11. Authorization. Given a signed-out, expired-session, or no-household caller, then the lookup returns the existing tokens and nothing is called or written; the anonymous database role has no access to the catalog or counter tables; the authenticated role has no INSERT, UPDATE, or DELETE on the catalog and counter tables, and no API role holds EXECUTE on any catalog function (T011-D3 as designed: an empty grant list); another household's counters are invisible.
- AC12. Provider-neutral contract. The adapter returns `CatalogProduct` values with provider, source identifier, and observed time; swapping the adapter requires no change to the API shape, the cache table, or the client (shown by a second fake adapter in tests).
- AC13. Normalization. Given the provider's brand-owner text and package weight (for example "16 ONZ", "13.5200 LBR", "112 GRM"), then names are cleaned only by trimming whitespace and unsafe control characters, and a package weight is converted by the domain unit code to a normalized size or left out when it cannot be converted exactly; nothing is guessed.
- AC14. Not a safety or allergen claim. The lookup text never describes a product as safe, allergen-free, or accurate; it shows the verbatim wording "Product details come from a public database and may be wrong. Check the package." and the provider's required or requested attribution.
- AC15. Accessibility. The barcode field and Look up button are labelled; results and failures are announced in a polite status region (an alert only for a refusal the user must act on); the whole flow works by keyboard with a visible focus ring; axe reports no violations.
- AC16. Regression. Pantry create, edit, review, matching, shopping, cooking, reconciliation, and equipment behave exactly as before (existing suites pass unmodified); an add without any lookup is byte-identical in effect.
- AC17. Migration. The migration only adds new tables and new `private` functions (with their policies, grants, revokes, indexes, and the internal referential-integrity triggers a new foreign key to `households` adds); it changes no existing table, column, policy, grant, constraint, trigger, function, or row; it ships a tested `.down.sql`, applies in one transaction, and leaves existing rows byte-identical.

## Data and API impact

- Database (expected, final at Design/Architecture; next free number 0010, NOT reserved now): a `catalog_products` table (GTIN-14 primary key, provider, source identifier, normalized fields, observed and expiry times, a found or not-found flag) and two small counters tables for the global and per-household hourly budgets (counts only). Authenticated users get `SELECT` only on the catalog; writes go through one narrow server-side write path (T011-D3), not through a table grant. The provider call must happen OUTSIDE any open database transaction (every API procedure today runs in one row-security-scoped transaction as the `authenticated` role, so a slow provider call inside it would hold a transaction open and a privileged write has no supported place in it). No change to any existing table.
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
- T011-D3 (design note: the shape built is the empty-grant variant, W1, not a grant to `authenticated`; see "Design note" section 1). Catalog cache scope and write path. Recommended: ONE catalog shared by all households (product data only, no household or user link, no lookup log), written only by a narrow privileged server-side path, with the authenticated role limited to `SELECT`. User impact: faster repeat lookups, nobody's scanning history is recorded, and a signed-in user cannot write wrong products for others. Delivery and risk impact: saves provider quota (the 1,000 per hour limit is shared by every household); needs a privileged write path that does not exist today: either a narrowly granted SECURITY DEFINER function in the `private` schema (executable by `authenticated`, validating its input, so direct table writes are still impossible) or a second server-only database role or connection (a new trust boundary). This is a Technical Lead architecture decision at Design/Architecture; the lookup calls the provider outside any open database transaction; if the chosen shape needs a new role, an extension, or a change to an existing grant, policy, or the connection model, it is Class B, the split trigger fires, and the founder decides before anything proceeds. Alternatives: (a) a cache per household (no cross-household write risk, but a barcode history per household is recorded, more provider calls); (b) a shared cache writable by the authenticated role (simplest, but any member with direct database access could put wrong products in front of all households: a cross-household integrity risk the earlier accepted residuals (R1 to R3, own household only) did not cover, NOT recommended).
- T011-D4 (standard governance line, not a product decision). Recommended delegation line, verbatim: "development migration approval delegated to the Portfolio PM for additive, non-destructive migrations". Limited to hosted development; any `UPDATE`, `CHECK` on an existing table, destructive statement, or change to an existing policy, grant, or constraint is Class B and stops for the founder. Alternative: not delegated, the founder approves every hosted migration for this task.

Founder rulings recorded 2026-10-15 (approve the Specification decisions; these replace the "pending" state):

- T011-D1 APPROVED: USDA FoodData Central is the initial provider. A free data.gov API key may be obtained LATER, at Implementation, and must remain server-only (never in source, fixtures, logs, prompts, screenshots, analytics, or the client). No key or account exists yet; none is created by this decision.
- T011-D2 APPROVED: a $0 per month provider budget. Low-cost mass adoption is the product posture; monetization ideas are future research only and do NOT authorize ads, tracking, paid services, or new implementation scope. No paid terms are accepted.
- T011-D3 (Portfolio PM ruling under delegation): one shared product-data cache with no household linkage, writable only through a narrow server-side path (the authenticated role keeps SELECT only). At Design/Architecture the Technical Lead MUST classify that writer (a narrowly granted SECURITY DEFINER function or a second server-only role); if it is Class B (a new role, an extension, or a change to an existing grant, policy, or the connection model), work STOPS and the split trigger fires for the founder.
- T011-D4 (Portfolio PM ruling under delegation): "development migration approval delegated to the Portfolio PM for additive, non-destructive migrations", limited to hosted development; any `UPDATE`, `CHECK` on an existing table, destructive statement, or change to an existing policy, grant, or constraint is Class B and stops for the founder.

Go (historical, 2026-10-15): the Specification was approved and Ready; Design/Architecture then ran in a fresh session, and migration 0010 and the API-contract-owner lock were reserved there.

Ordinary choices with documented defaults (reversible, recorded as assumptions): positive cache lifetime 30 days and "not found" cache 24 hours (within the provider's monthly data refresh); provider timeout 3 seconds with no automatic retry; per-household cap 30 lookups per hour; global budget 600 per hour, AMENDED at Design/Architecture to 500 per hour (review M2: two back-to-back fixed UTC-hour buckets must stay at or below the provider's 1,000 per hour; originally 60 percent of the provider limit; at 30 per household about 20 households could exhaust the global budget in an hour, which is the real ceiling the founder should know, and the provider counts per egress IP, which on serverless hosting may be several addresses, so the global budget is a conservative guard, not a guarantee); input accepts barcodes with spaces or hyphens by stripping them; the Look up control sits beside the name field; the citation line shows "Source: USDA FoodData Central" with the observed date.

## Provider comparison (evidence read 2026-10-14; paraphrased from the providers' own pages unless marked; no account or key was created; the public DEMO_KEY was used for a handful of read-only samples)

| Provider | Cost | Limits | Licence and terms | Coverage and quality (observed) | Fit |
| --- | --- | --- | --- | --- | --- |
| USDA FoodData Central, Branded Foods (`fdc.nal.usda.gov`, API guide, data documentation, branded foods documentation) | Free; a data.gov key is required for every request | 1,000 requests per hour per IP per key; exceeding it blocks the key for 1 hour (HTTP 429); public DEMO_KEY is 30 per hour and 50 per day | Public domain, CC0 1.0; no permission needed; asks to credit FoodData Central and, when possible, to tell USDA; no caching rule stated; keys found publicly are deactivated | Manufacturer and retailer submissions via GS1 GDSN (1WorldSync); US and New Zealand markets; API reflects monthly changes; downloads twice a year; GTIN stored as a zero-padded 14-digit `gtinUpc`; informal sample, to be re-confirmed by an adapter contract test with a recorded fixture at Implementation: 3 of 4 padded lookups found, 12-digit queries found nothing, 1 call hit the demo-key rate limit; modified dates seen: 2018 to 2026; the "US and New Zealand" market statement is from the dataset documentation and was not independently checked | Best: free, explicit limit, CC0 cache-friendly, key handling manageable |
| Open Food Facts (`openfoodfacts.github.io` API docs, terms of use, data page) | Free; reads need no key, only a custom User-Agent (asked for) | 15 requests per minute per IP for product reads (search 10 per minute); data page: production use welcome "as long as 1 API call = 1 real scan by a user" and bulk exports recommended for caching; scraping blocked; the API page adds a per-user limit for calls made from a user's own device and global limits (HTTP 503) regardless of IP | Database under the ODbL, contents under the Database Contents License, images CC BY-SA; visible attribution required (terms of use and data page); share-alike for adapted databases used publicly (as stated on the data page; not re-verified by the reviewer); caching of API responses not addressed (bulk exports recommended for caching); no assurance of accuracy | Crowd-sourced, worldwide; sample: 6 of 8 common US products found, 2 not found, one with a clearly wrong pack size (a single can listed as 144 fl oz) | Good second source (international); licence and rate-limit questions make it a poorer primary |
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
- Gate: Closure complete (Done 2026-10-15). History: Hosted Verification (Gate 6) PASSED and recorded; Portfolio PM Closure audit PASS; Design/Architecture gate approved 2026-10-15; Implementation reviewed by an independent Technical Lead and Independent QA (Pass with changes, made); adapter fix rechecked
- Roles held: Delivery Lead (author sessions); Domain/API Engineer (implementation); Release Manager (hosted verification); independent Technical Lead and Independent QA reviewers (fresh sessions)
- Locks (migration number, API contract owner): migration 0010 and the API contract owner (Domain/API Engineer) were held for Task 011 and RELEASED at Closure on 2026-10-15; next free migration number 0011
- Migration class (A or B) and delegation: Class A, confirmed by the independent Technical Lead review 2026-10-15 (three new tables, three new `private` functions with an empty EXECUTE grant list, one foreign key to `households`; no new role or extension); delegation line approved in T011-D4 (2026-10-15), limited to hosted development; hosted apply still needs the Portfolio PM's recorded approval of the exact package
- Decisions: T011-D1 to T011-D4 decided 2026-10-15 (rulings recorded under "Decisions"); resolved-from-policy list above
- Gate log: Intake drafted 2026-10-14; independent Technical Lead Intake review: Pass with changes (no Critical or High; three Medium and five Low findings, all made in this record: pantry_items guard, enforceable barcode-only boundary, endpoint abuse limits, D3 narrowed, licence and caching stop, typed-entry wording, prefill field boundary, CI line) 2026-10-14
- Design findings: M1 to M6 (Medium), L1 to L5 (Low), L6 (info), all dispositioned in the design note, section 12. Traceability seed: design note section 10. Hosted verification: PASSED 2026-10-15 (Session pooler and direct connection), see section 14 and `011-hosted-verification-record.md`; Portfolio PM Closure audit: PASS 2026-10-15
- CI: Intake PR #9 merged as `35351e9` (run 38639700348 passed); Specification PR #10 merged as `83611e5` (final head `bc8c521`, run 38730361521; merge commit run 38731131596 passed); draft PR #15 (Implementation and Hosted Verification, unmerged): runs 38745917250, 38746599758, 38780022272 (adapter fix `e03c537`), 38781755265, and 38783489404 passed; the corrected Closure-package commit is checked by its own run; merge of PR #15 as `7437dd6`: merge-commit run 38791739682 passed
- Follow-ups and residual risks: carried in status.md (R1 to R7, H-R1-3, L-010-1, and L-011-1 to L-011-4, now recorded in the residual-risk table; L-011-3 is closed for the hosted environment tested; R6 founder-accepted missing VoiceOver and R7 untested transaction-mode pooling are unchanged); the apply ran on the Session pooler, not Task 010's direct connection (the real-provider lookup ran on both)
```

## Design note (Design/Architecture gate, 2026-10-15)

Read first: this file, `delivery/status.md`, `decisions/0002-barcode-product-provider.md`, `architecture/integrations.md`, `architecture/security-privacy.md`. Decisions T011-D1 to T011-D4 are binding and not reopened. Status: reviewed. The independent Technical Lead review (section 12) classified the privileged writer Class A and passed the design with changes M1 to M6 and L1 to L5, all incorporated in this note; the locks are recorded in `status.md` (section 11).

### 1. Split-trigger check and migration class (binding, done first)

Result: the Intake split trigger does NOT fire.

- Migration `0010_catalog.sql` adds THREE NEW tables (`catalog_products`, `catalog_budget_hours`, `catalog_household_hours`) with their own constraints, policies, grants, and indexes, plus THREE NEW functions in the `private` schema. Its only coupling to an existing object is one foreign key FROM `catalog_household_hours.household_id` TO `public.households (id)` (same pattern as `household_equipment` in 0009; a foreign key referencing a table changes nothing about that table).
- It contains no `UPDATE`, no backfill, no `CHECK` on an existing table, no change to `pantry_items` or any existing table, column, row, policy, grant, constraint, trigger, or function, nothing destructive, no new role, no extension.
- The pantry write path is unchanged: the prefill is a client proposal saved through the existing `pantry.create`; the barcode is not stored on any pantry row.
- Only the GTIN-14 plus the key and the server's own identification leave the server (section 7).

Classification requested of the independent Technical Lead (the T011-D3 duty): **Class A**. Basis, stated so the reviewer can contradict it:

1. New objects only. All new grants and policies are on new objects. No existing grant, policy, or constraint changes. No household-boundary change: catalog rows carry no household column; the one household-keyed table (`catalog_household_hours`) holds counts only and has no grant to any API role.
2. No new role, no extension, no change to the connection model. The privileged writer is the EXISTING server connection (`DATABASE_URL`, `apps/web/lib/db.ts`), the one that already runs `withUserScope` and migrations, using the same credential, role, and pool. The calls are single-statement autocommit, so they are safe under any pooler mode; Gate 6 still uses only the direct connection and the Session pooler (R7). What changes is a convention, not the model: `db.ts` says request code never queries on that connection directly; the catalog store becomes the single reviewed exception (section 3).
3. Tested rollback: `0010_catalog.down.sql` drops the functions then the tables; the only data lost is cache and counters.

Shapes considered for the privileged writer (T011-D3 required a choice):

| Shape | Verdict |
| --- | --- |
| W1. `SECURITY DEFINER` functions in `private` with EXECUTE revoked from `public`, `anon`, and `authenticated` and granted to nobody; the server calls them on its existing privileged connection | CHOSEN. Class A (above). This is the tightest form of the "narrowly granted SECURITY DEFINER function" shape in T011-D3: the grant list is empty, so a signed-in user, even one controlling raw SQL, cannot call it |
| W2. Same functions with `grant execute ... to authenticated` (the literal wording in the Task 011 Data and API impact text) | Rejected. A function cannot verify that a product is true, so any signed-in member with raw SQL could put wrong products or burn the shared provider budget for every household, which is the cross-household integrity risk T011-D3 exists to remove |
| W3. Second server-only database role or connection | Rejected. A new role is Class B (new trust boundary) and would stop the task for the founder; W1 reaches the same security property without it |
| W4. Direct table `INSERT`/`UPDATE` by the privileged connection with no functions | Rejected. Loses database-side input validation and the single-statement atomic budget check |

Reviewer questions (answer explicitly in section 12): (a) is W1 inside the T011-D3 ruling (an empty EXECUTE grant list is stricter than "narrowly granted")? (b) is the documented exception to the `db.ts` convention a "change to the connection model"? If either answer is yes the verdict is Class B and work stops for the founder.

Class A boundary (T011-D4, binding): any `UPDATE`, `CHECK` on an existing table, destructive statement, backfill, or change to an existing policy, grant, or constraint found during implementation is Class B and STOPS. The same applies if implementation needs a column on `pantry_items`, a role, an extension, or a different provider.

### 2. Data model (migration `0010_catalog.sql`, one transaction)

`public.catalog_products` (product data only; no household, user, or session column):

| Column | Type and constraint |
| --- | --- |
| `gtin14` | `text primary key check (gtin14 ~ '^[0-9]{14}$')` |
| `status` | `text not null check (status in ('found','not_found'))` |
| `provider` | `text not null check (provider ~ '^[a-z0-9_]{1,32}$')` (a pattern, not a list, so a second adapter needs no schema change; AC12) |
| `source_id` | `text`; the FDC id; not null and 1 to 40 characters when found, null when not found |
| `name` | `text`; 1 to 120 characters, no control characters, when found; null when not found |
| `brand` | `text` null; 1 to 120 characters |
| `package_text` | `text` null; the provider's own package-size text, 1 to 60 characters, kept as given after trimming |
| `package_value`, `package_unit` | `numeric` and `text` null together; unit in (`g`, `ml`); value greater than 0; set only when the domain conversion is exact (AC13) |
| `source_modified_on` | `date` null (the provider's own modified date when given) |
| `observed_at`, `expires_at` | `timestamptz not null`, TRUNCATED to the UTC hour by `catalog_store` (review M5: exact timestamps would show every signed-in user when someone looked a barcode up); `expires_at > observed_at`; only the observed date is displayed. Truncation shortens freshness by less than one hour (the 24-hour negative entry lives 23 to 24 hours); AC7 tests use the truncated values |

A table-level `CHECK` ties `status` to the nullability above. No raw payload column exists (AC8): only the normalized fields listed. `ingredient`/`category` are NOT stored or inferred (the prefill proposes name and package size only).

`public.catalog_budget_hours (hour_start timestamptz primary key, lookups integer not null check (lookups >= 0), tripped_until timestamptz null)`: the global provider budget, one row per UTC hour. `public.catalog_household_hours (household_id uuid references public.households(id) on delete cascade, hour_start timestamptz, lookups integer not null check (lookups >= 0), primary key (household_id, hour_start))`: the per-household cap. Counters hold counts only: no barcode, no user id.

Security on the new objects, explicit like 0009: `enable row level security` on all three; `revoke all ... from public, anon, authenticated`; `grant select on public.catalog_products to authenticated` with policy `catalog_products_select_signed_in ... for select to authenticated using (true)` (same shape as `public.ingredients` and `equipment_types`); NO grant and NO policy on either counter table for any API role; no `INSERT`, `UPDATE`, or `DELETE` grant on any of the three for any API role. The `anon` role has no access to any of them. Because every API-role write is ungranted, the three new tables are written only by the functions below.

Functions (all `language plpgsql security definer set search_path = ''`, fully qualified names, then `revoke all on function ... from public, anon, authenticated, service_role;` and NO grant to anyone (code comment: any EXECUTE grant to an API role later is a new decision, not a fix), so only the owner role, which is the server's existing privileged connection, can execute them; tests prove `authenticated` and `anon` get `permission denied` (SQLSTATE 42501) AND, because the PGlite default role is a superuser that cannot prove the server role can execute, assert catalog facts for each `private.catalog_*` function: `proowner` is the migration role, the ACL holds only the owner entry (no PUBLIC, `anon`, `authenticated`, or `service_role` entry; the test fails on any added grant), `prosecdef` is true, `proconfig` is `{search_path=""}`, and `has_function_privilege` is false for `anon`, `authenticated`, and `service_role`):

1. `private.catalog_reserve(p_household uuid, p_now timestamptz, p_household_cap int, p_global_cap int) returns text`: returns `ok`, `tripped`, `household_cap`, or `global_cap`. In one statement-level transaction: the hour is `date_trunc('hour', p_now, 'UTC')` (PostgreSQL 14+; never the session-time-zone-dependent `at time zone` form, QA H1); refuse `tripped` if any `catalog_budget_hours.tripped_until > p_now`; increment the household row with `insert ... on conflict do update set lookups = lookups + 1 where catalog_household_hours.lookups < p_household_cap` (zero rows updated means `household_cap`); then the global row the same way (zero rows means `global_cap`, and the household increment is undone in the same function). The conditional-update form is the atomic increment-and-check (AC9): row locks serialize concurrent callers and a count can never pass its cap. It validates caps (1 to 10000) and that the household exists, and opportunistically deletes counter rows older than 48 hours (new tables only, bounded to 100 rows per call with `where ctid in (select ctid ... limit 100)`, since `DELETE` has no `LIMIT`; a test proves the bound).
2. `private.catalog_trip(p_now timestamptz) returns void`: sets `tripped_until = p_now + interval '1 hour'` on the current hour's row (upsert). One hour matches the provider's documented 1-hour key block after a 429 and is a superset of AC9's "rest of that hour".
3. `private.catalog_store(p_gtin14 text, p_status text, p_provider text, p_source_id text, p_name text, p_brand text, p_package_text text, p_package_value numeric, p_package_unit text, p_source_modified_on date, p_observed_at timestamptz, p_expires_at timestamptz) returns void`: validates every argument against the same rules as the table constraints and additionally `p_expires_at <= p_observed_at + interval '31 days'`, and truncates both timestamps with `date_trunc('hour', ts, 'UTC')` before storing; upserts on `gtin14` (last write wins; a later provider answer replaces an earlier one, including found to not_found); opportunistically deletes `not_found` rows expired more than 7 days (bounded to 50 rows per call by the same `ctid` subquery form) so a valid-check-digit enumeration cannot grow the table without bound.

`p_now` and the timestamps come from the application clock so tests can use a fake clock (AC7, AC9). The functions are callable only by the server, so they do not try to police clock honesty.

Rollback `0010_catalog.down.sql`: `drop function` x3, `drop table` x3, in one transaction; touches nothing else. Drizzle definitions for the three tables are added to `packages/database/src/schema.ts`.

### 3. Cache ownership and write path

- Reads: the lookup reads `catalog_products` as the signed-in user inside a short row-security-scoped transaction (`withUserScope`), so the `authenticated` SELECT-only grant is the real read control.
- Writes: only `packages/database/src/catalog-store.ts` (new) calls `private.catalog_reserve|trip|store`, through the existing privileged `Db` passed in `Context.db`, as ordinary autocommit statements, never inside `withUserScope`. It is the single exported surface for the privileged path: `reserveLookup`, `tripBreaker`, `storeProduct`. A test fails if any other source file under `packages` or `apps` mentions `private.catalog_` or imports these three functions outside `catalog-store.ts` and the lookup service, and fails on any use of `ctx.db` in `packages/api/src/catalog*`. `db.ts` comment is updated to name this one exception.
- No stale serving: an expired row is a miss; if the refresh fails the answer is `unavailable`, not stale data (keeps AC4 "no partial prefill" simple).
- Concurrent misses for one barcode may cost two provider calls; each is budgeted, the upsert is last-write-wins. Accepted, bounded by the caps.
- Cache privacy: any signed-in user can read all catalog rows by direct SQL (product data is public-domain CC0). The presence of a row reveals that some household looked the barcode up, never which one, and there is no lookup log (T011-D3).

### 4. Lookup flow (provider call OUTSIDE every database transaction)

`catalog.lookup` cannot use `householdProcedure`/`authedProcedure` because those hold one transaction around the whole procedure. A new `unscopedProcedure` (`t.procedure` plus a session-check middleware) is added to `packages/api/src/trpc.ts`, used by this one procedure, and a test asserts it is used nowhere else.

0. Confinement (review M3): `unscopedProcedure`'s middleware passes a NARROWED context: `scoped(fn)` (wraps `withUserScope`), a `catalogStore` capability (`reserveLookup`, `tripBreaker`, `storeProduct`), the adapter, clock, and limits, and sets `db` to `undefined`; the lookup service therefore cannot run arbitrary SQL on the privileged connection. The household id given to `reserveLookup` comes only from T1's resolved access, never from input.
1. Session: `requireActiveSession` runs first (middleware before input parsing), so signed-out and expired callers get `SIGNED_OUT`/`SESSION_EXPIRED` before anything else.
2. Input: `{ barcode: string }` (max 40 raw characters). Domain `normalizeBarcode` strips spaces and hyphens, checks digits only, length 8/12/13/14, and the check digit, and returns a GTIN-14 (zero-padded). Failure throws `BAD_REQUEST` with message `BARCODE_EMPTY`, `BARCODE_NOT_DIGITS`, `BARCODE_BAD_LENGTH`, or `BARCODE_BAD_CHECK_DIGIT`. No I/O yet.
3. Short scoped transaction T1 (`withUserScope`): `resolveHouseholdAccess` (`NO_HOUSEHOLD` if none; nothing else is touched) and a read of the cache row for the GTIN-14. T1 commits before anything else.
4. Cache decision with the injected clock: `expires_at > now` is a hit (`found` or `not_found`, `cached: true`); no provider call and no budget use (AC7, AC9).
5. Otherwise, if no adapter/key is configured, return `unavailable` (no budget used, no call).
6. `reserveLookup` (privileged, autocommit). Not `ok` returns `unavailable`.
7. `adapter.lookup(gtin14, { timeoutMs: 3000 })` with no retry, outside any transaction.
8. Outcomes: `found` calls `storeProduct` (positive expiry now + 30 days); `not_found` calls `storeProduct` as not_found (expiry now + 24 hours); `rate_limited` (HTTP 429) calls `tripBreaker` and returns `unavailable`; `timeout`/`error`/`malformed` return `unavailable`, are not cached, and are not stored. If `storeProduct` itself fails, the already-obtained answer is still returned with `cached: false` and a counts-only log line (the cache is an optimization).
9. Output is the DTO in section 5. Provider detail never appears in any error or response.

Limits are constants in `packages/domain/src/catalog.ts` (positive TTL 30 days, negative TTL 24 hours, timeout 3 s, household cap 30 per hour, global budget 500 per hour) and are injectable in `Context.catalog.limits` for tests. Ordinary documented defaults from "Decisions"; global 500 (amended from the Specification default of 600, review M2) keeps ANY rolling 60 minutes at or below 1,000 even if the provider counts a rolling window and two fixed UTC-hour buckets are spent back to back. An ordinary reversible default recorded as an assumption, not a founder decision.

### 5. API contract (single owner: Domain/API Engineer; frozen here)

New router `catalog` in `packages/api/src/catalog.ts`, merged in `routers.ts` as `catalog`. One procedure, a mutation (POST; it writes cache and counters, so it must not be GET-cached or auto-retried):

```text
catalog.lookup  mutation  signed-in household member
input   { barcode: string }                      // raw, <= 40 characters
output  | { status: "found";     product: CatalogProductDTO; cached: boolean }
        | { status: "not_found"; cached: boolean }
        | { status: "unavailable" }
CatalogProductDTO {
  gtin14: string
  name: string
  brand: string | null
  packageSize: { text: string; ounceKind: "mass" | "fluid" | null } | null   // optional, unconfirmed (T009-D1)
  source: { provider: string; label: string; citation: string /* both supplied by the adapter's registry entry */; sourceId: string;
            observedAt: string /* ISO */; sourceModifiedOn: string | null /* YYYY-MM-DD */ }
  limitations: ("MANUFACTURER_SUPPLIED" | "MAY_BE_STALE" | "US_MARKET_ONLY")[]
}
errors  UNAUTHORIZED SIGNED_OUT | SESSION_EXPIRED   FORBIDDEN NO_HOUSEHOLD
        BAD_REQUEST BARCODE_EMPTY | BARCODE_NOT_DIGITS | BARCODE_BAD_LENGTH | BARCODE_BAD_CHECK_DIGIT
        (no provider failure is ever an error: it is status "unavailable")
```

No quantity, fullness, amount, price, nutrition, allergen, image, or ingredient/category field exists in the output (AC6, scope guards). `Context` gains one optional field, `catalog?: { adapter: CatalogAdapter | null; registry?: ProviderRegistry; now: () => Date; limits?: Partial<CatalogLimits> }` (QA M3: the registry is injectable so a fake provider carries its own label and citation; an absent `catalog` means every lookup returns `unavailable`). It is additive and optional, so every existing `createCaller({ db, session })` call and test compiles and behaves unchanged (AC16). No existing procedure's input or output changes. `index.ts` exports the DTO type for the client.

### 6. Domain (`packages/domain`, all business rules here)

- `barcode.ts`: `normalizeBarcode(raw): Result<{ gtin14: string }, BarcodeError>`, `gs1CheckDigit`, error codes with the AC2 user messages as constants.
- `catalog.ts`: `CatalogProduct` (provider-neutral: gtin14, name, brand, package size, source{provider, sourceId, observedAt, sourceModifiedOn}, limitations), `CatalogLimits` defaults, wording constants verbatim: "From a product database, not confirmed", "Product details come from a public database and may be wrong. Check the package.", "No product found for this barcode. You can enter it yourself.", "Barcode lookup is not available right now. You can enter the item yourself.", a provider registry (`usda_fdc` maps to the label "USDA FoodData Central" and the citation "Source: USDA FoodData Central"; the DTO carries `source.label` and `source.citation` from the registry, and the client renders those, never a constant), `cleanProductText` (trim and strip control characters, nothing else: no whitespace collapsing, no case change, no guessing), and `providerPackageSize(raw)`: a closed grammar `<decimal> <unit>` with units GRM, KGM, ONZ (mass ounce), LBR, MLT, LTR, FLO (fluid ounce); anything else returns null (left out). A convertible value is converted with the existing exact decimal/unit code to `g`/`ml` for storage; the prefill text is the provider's number and unit in the user-facing form the existing `parseQuantity` already reads (for example "16 oz" with `ounceKind: "mass"`, "13.52 lb", "112 g"), so the existing package-size rules (T009-D1) apply unchanged.
- No domain code calls the network or the clock directly.

### 7. FoodData Central adapter contract (`packages/api/src/catalog/`)

Files: `adapter.ts` (interface and result union), `fdc-adapter.ts` (the only module that knows FDC), `lookup.ts` (the flow in section 4). The interface:

```text
interface CatalogAdapter {
  readonly provider: string                                  // registered in the domain provider registry
  lookup(gtin14: string, opts: { timeoutMs: number }): Promise<AdapterResult>
}
AdapterResult = { kind: "found"; product: CatalogProduct }   // provider, sourceId, observedAt set by the adapter
              | { kind: "not_found" }
              | { kind: "rate_limited" }                       // HTTP 429
              | { kind: "unavailable"; reason: "timeout" | "http" | "malformed" | "network" }
```

FDC specifics (provider's own pages re-read 2026-10-15: API guide for the limit, the key requirement, the 429 and 1-hour block, CC0 and the citation request; the dataset documentation page for monthly Branded refresh). What those pages did NOT let me confirm, and so what Implementation must verify with a recorded contract fixture before the adapter is trusted:

- Request: `POST https://api.nal.usda.gov/fdc/v1/foods/search` with a JSON body `{ "query": "<gtin14>", "dataType": ["Branded"], "pageSize": 5 }`. The query is in the body, never in a logged URL. No cookies, no forwarded browser headers, no `Referer`, `credentials: "omit"`, `cache: "no-store"`, and `redirect: "error"` (review M6: Node keeps custom headers such as `X-Api-Key` on a cross-origin redirect, so a redirect is never followed and maps to `unavailable/http`; a test proves a 302 to another host makes no second request).
- Key: sent in header `X-Api-Key`. The API guide shows only the `api_key` query parameter; the header form is NOT confirmed by the pages I read. Implementation preflight: confirm the header form with the real key. If the header is not honored, STOP and escalate (the query-parameter form would put the key in URLs, and AC10 requires the header). The adapter additionally never includes a URL, header, or request in any error value.
- Identification: header `User-Agent: SmartPantry/<app version>` (the server's own identification); nothing else.
- Matching: the search is fuzzy, so the adapter accepts only a result whose `gtinUpc`, left-padded to 14 digits, equals the requested GTIN-14 exactly; with several, the one with the latest `modifiedDate`; with none, `not_found`. Fields mapped: `fdcId` to source id, `description` to name, `brandOwner` to brand, the package-weight field to package text, `modifiedDate` to source modified date. The exact response field names (`gtinUpc`, `fdcId`, `description`, `brandOwner`, `packageWeight`, `modifiedDate`) and the package text format are NOT confirmed by the pages read; the informal sample in "Provider comparison" is the only evidence. Missing name or id means `malformed`. If the real package-weight text is free text (for example "16 oz/454 g") rather than the GDSN-style codes in AC13, the closed grammar leaves the size out; AC13's real-data examples are claimed only after the recorded fixture exists, and a different format found at the preflight is reported, never guessed around.
- Failure map: HTTP 429 to `rate_limited`; other non-2xx to `unavailable/http`; abort at the 3 s timeout to `unavailable/timeout`; invalid JSON or schema (validated with zod, unknown fields ignored) to `unavailable/malformed`; thrown network error to `unavailable/network`. No retry.
- Fixtures: CI never calls the provider. Until a real response is recorded (needs the key, so only after the founder's Implementation authorization), fixtures are SYNTHETIC, built from the documented field names, and marked as such in the file. After the key exists, one scrubbed recorded hit and miss replace or sit beside them; the recording must contain no key or personal data.
- Key handling: read only in a new `server-only` module (`apps/web/lib/fdc-key.ts`, `fdcApiKey()`, optional; QA M2: the existing `env.ts` has no `server-only` import and also serves public values, so the key does not live there) and passed into `createFdcAdapter({ apiKey, fetch, baseUrl })` (QA M8: `baseUrl` and `fetch` are injectable). `.env.example` gets an empty `FDC_API_KEY=` placeholder at Implementation. A missing key makes the adapter `null`, so lookups return `unavailable` (AC4 "missing key"). No key, account, or paid term is created or accepted by this design.

What leaves the server (AC10): a POST body with the GTIN-14, the dataType, and the page size; the key header; the user agent. A test injects `fetch`, captures the request, and asserts the full header set and body contain no user, household, pantry, session, cookie, origin, or client-IP value, using planted sentinel values in the session and household.

### 8. Rate limits, failure, and manual fallback

| Situation | Behavior | Cached | Budget |
| --- | --- | --- | --- |
| Fresh cache hit (found or not found) | Answer from cache, `cached: true` | Existing | None |
| Invalid barcode | `BAD_REQUEST` with the specific code; no I/O | No | None |
| Per-household cap (30 per hour) or global budget (500 per hour) reached | `unavailable`, no provider call | No | Refused |
| Breaker tripped (a 429 in the last hour) | `unavailable`, no provider call | No | Refused |
| Provider 429 | `unavailable`; breaker tripped for one hour | No | Used 1 |
| Timeout (3 s), 5xx, network error, malformed payload | `unavailable`, no partial data | No | Used 1 |
| Provider says not found | `not_found`; negative row for 24 hours | Yes | Used 1 |
| No key configured | `unavailable`, no call | No | None |
| Database error in `reserve` | `unavailable` (fail closed: no provider call without a budget check), counts-only log | No | n/a |
| Database error in `store` | Answer still returned, `cached: false`, counts-only log | No | Used 1 |

Client (AC3, AC4, AC15): the Look up control sits beside the Name field in the add form only. States: idle; loading (polite status, form stays usable, the control disabled only while its own request runs); success; miss; unavailable with a Try again button; offline (`navigator.onLine === false` shows the unavailable message and sends no request); permission denied (the existing sign-in/household messages). Prefill applies only to Name and Package size fields that are BOTH blank and untouched (a per-field dirty flag set on the user's first edit and cleared on form reset; review L2, AC5 "not already typed in"), evaluated at response time; a touched or non-blank field is never overwritten, and the package-size prefill sets the ounce kind only when that field is blank. Nothing is saved without the existing Save. Every failure leaves the form unchanged and usable. Messages announce through a polite status region; an alert only for the validation messages the user must act on.

### 9. Security and privacy boundaries (summary)

Key server-only and never logged; only the GTIN-14 leaves; the privileged path is three functions behind one module with an empty EXECUTE grant list; the catalog has no household link and no lookup log; counters hold counts only and are purged after 48 hours; the endpoint requires a signed-in household member; the log line for `INTERNAL_SERVER_ERROR` in the tRPC route already prints only path and code and stays that way; `catalog.lookup` logs nothing else; no analytics event carries a barcode.

Design-time residual notes (new, Low, for Portfolio PM acknowledgment; they do not touch R1 to R7, `H-R1-3`, or L-010-1): **L-011-1** cache hits cost no budget (AC9), so a signed-in member can issue unlimited cache-only reads; the cost is one indexed read, and general request throttling for the app is not in this task. **L-011-2** the per-household and global caps count provider calls, not outcomes, so a household can spend its 30 per hour on misses; the manual fallback covers it. **L-011-4** catalog rows are readable by every signed-in user, so row presence and the hour-truncated observed time still reveal that some household looked a barcode up in that hour (never which one); the household counter rows (counts only, 48 hours, no API-role grant) are not readable by any API role. **L-011-3** true parallel counter behavior is proven on a single PGlite connection only in CI; true parallelism is a Gate 6 item on hosted development, like the earlier concurrency checks.

### 10. Test strategy and testable seams

Seams: injected `fetch` and clock (`Context.catalog`), a second fake adapter (AC12), a spy adapter counting provider calls, planted sentinel identifiers, the PGlite database with the real migrations. Layers: domain unit, database, API integration, web component, e2e, then hosted.

| AC | Primary evidence |
| --- | --- |
| AC1, AC5, AC6 | Web component tests: prefill text, provider name and date shown; only blank fields prefilled; user edit wins; nothing sent to `pantry.create` until Save; amount untouched; API test asserts the DTO has no quantity field |
| AC2 | Domain table tests (UPC-A, EAN-13, EAN-8, GTIN-14, bad digit, bad length, separators, letters, empty, leading zeros); API test: invalid input never reaches the adapter spy; web test: messages and zero requests |
| AC3, AC4 | API tests per row of the section 8 table; web tests for miss, unavailable plus Try again, offline sends no request, form still saves |
| AC7 | API with fake clock and an UNALIGNED start time (see section 13, M7): hit at `trunc(t0)+TTL-1ms` makes zero adapter calls, `trunc(t0)+TTL` makes exactly one, negative entry expires at `trunc(t0)+24h` |
| AC8, AC17 | Database tests: column list of the new tables asserted, no payload or household/user column in the catalog, additive scan of `0010` SQL (no `UPDATE`/`ALTER`/`DROP` of existing objects), catalog diff of existing objects, row hashes of every existing table before and after, down then up, double apply and rollback, injected failure at three points (same pattern as the 0008 and 0009 tests) |
| AC9 | Database/API tests: the N-parallel test never exceeds the cap on the reserve function (single connection, so it proves the conditional-update logic; true parallelism is Gate 6, L-011-3); cache hits consume nothing; 429 trips the breaker for one hour; counter tables hold no barcode |
| AC10 | Outgoing-request capture test with sentinels; secret scan test over fixtures and logs for the placeholder key; build-output scan that the client bundle contains neither the key placeholder nor the provider host |
| AC11 | Database role tests: `anon` has no access to any new table; `authenticated` has `SELECT` on the catalog only, `permission denied` on `INSERT`/`UPDATE`/`DELETE` and on every counter table, and cannot execute any `private.catalog_*` function; API tests: signed-out, expired, no-household; another household's counter rows invisible |
| AC12 | A second fake adapter with a DIFFERENT provider id and label (registered in a test registry) is stored and served end to end with no change to the API shape, table, or client; the web test renders its label |
| AC13 | Domain tests: "16 ONZ", "13.5200 LBR", "112 GRM", unknown units, ambiguous text, control characters, case preserved |
| AC14 | Verbatim wording-constant tests and a web test that the notice and citation render |
| AC15 | Component tests: labels, polite status, keyboard-only path, focus ring class, axe; the signed-out e2e rejects `catalog.lookup` |
| AC16 | Existing suites pass unmodified; golden captures unchanged |
| Structure | Tests that only `catalog-store.ts` and the lookup service touch `private.catalog_`, that `ctx.db` is never used in `packages/api/src/catalog*`, that `unscopedProcedure` is used once and hands the service `db: undefined`, and that the household id passed to `reserve` equals T1's resolved household (a test puts a second household's id in the input) |

Hosted (Gate 6; HISTORICAL wording, executed 2026-10-15 after the approvals: see section 14 and the hosted record): preflight and one-transaction apply of `0010`, snapshots of every pre-existing object, anonymous and cross-household denial, a recorded check on the app's OWN connection that `current_user` equals the functions' `proowner` and `has_function_privilege(current_user, ...)` is true for all three (STOP if not), plus that `authenticated`, `anon`, and `service_role` cannot, a small number of real lookups on the direct connection and a confirmed Session pooler within the budget, a true-parallel counter probe, a signed-in Chrome pass (keyboard, focus, contrast), exact cleanup counts of catalog and counter rows created by the run label. No VoiceOver (R6); no transaction-mode pooling (R7).

### 11. Locks, files, and delivery plan

Locks (recorded in `status.md` on 2026-10-15, after the Class A verdict): migration `0010` reserved for Task 011; API contract owner: Domain/API Engineer (Task 011, single implementation session). Both released at Closure.

Implementation changed-path inventory (for the engineers; not created now): `packages/database/migrations/0010_catalog.sql` and `.down.sql`; `packages/database/src/schema.ts`, `src/catalog-store.ts`, `src/index.ts`; `packages/domain/src/barcode.ts`, `catalog.ts`, `index.ts`; `packages/api/src/trpc.ts`, `context.ts`, `catalog.ts`, `catalog/adapter.ts`, `catalog/fdc-adapter.ts`, `catalog/lookup.ts`, `routers.ts`, `index.ts`; `apps/web/lib/env.ts`, `lib/trpc-context.ts`, `lib/db.ts` (comment only), `components/barcode-lookup.tsx`, `components/pantry-screen.tsx`; tests under each package; `.env.example`; docs (`architecture/integrations.md`, `architecture/data-model.md`, `architecture/security-privacy.md` and `architecture/overview.md` (the one unscoped procedure and the privileged function path: "every procedure runs in one RLS transaction" now has one documented exception), ADR 0002 consequences, `CLAUDE.md` commands only if a new command exists and passes). Implementation may start only after: ADR 0002 Accepted, this gate's QA testability review, and the founder's authorization to obtain the data.gov key (needed only for the recorded fixture and Gate 6; CI and Gate 4 and 5 do not need it).

Implementation order: domain, migration and database tests, adapter and lookup with fakes, router, client; the migration SQL is prepared and never applied to hosted by engineers. The Class A hosted apply needs Technical Lead review, Independent QA, and the Portfolio PM's recorded approval under T011-D4. (Historical: the Release Manager applied it to hosted development on 2026-10-15 under the Portfolio PM's recorded approval.)

### 12. Independent Technical Lead review (2026-10-15)

Reviewer: a fresh Technical Lead reviewer session that did not write the design (read-only). **CLASSIFICATION: A. Verdict: Class A, Pass with changes** (no Critical or High; six Medium, five Low, one informational). No founder escalation is needed.

Explicit classification of the privileged cache writer: Class A. (a) Shape W1 is inside the T011-D3 ruling: an empty EXECUTE grant list is the strictest form of "a narrowly granted SECURITY DEFINER function", and W2 (grant to `authenticated`) would weaken the ruling's "SELECT only" half. It needs no new role, no extension, and no change to an existing grant, policy, constraint, or default privilege. (b) The documented `db.ts` exception is not a change to the connection model: credential, role, pool, and pooler mode are unchanged; what changes is the privilege at which three fixed function calls run, a reviewed convention exception acceptable only with the confinement in M3. (c) It works on Supabase: migration 0001 revokes function EXECUTE from PUBLIC by default, schema `private` has PUBLIC revoked and USAGE for `authenticated` only, the owner keeps EXECUTE implicitly, and `authenticated` gets 42501; the PGlite superuser harness proves only the denials, so M4 adds catalog assertions and a Gate 6 check. Migration security consequence: the one foreign key to `public.households` adds internal referential-integrity triggers there (the existing catalog-diff tests already filter internal triggers), as in 0009.

| ID | Severity | Finding | Disposition (all made in this note) |
| --- | --- | --- | --- |
| M1 | Medium | AC12 could not pass: `usda_fdc` was hard-coded in the table check, the DTO, and the adapter type | Provider is a pattern-checked id; DTO `provider` and `label` are strings from a domain provider registry; the client renders `source.label`; the AC12 test uses a different provider id end to end |
| M2 | Medium | Fixed UTC-hour buckets of 600 allow 1,200 in a rolling 60 minutes, above the provider's 1,000 | Global budget 500 per hour; recorded as an ordinary default amending the Specification's 600 |
| M3 | Medium | The privileged `Db` was handed raw to the lookup path | Narrowed context (`scoped`, `catalogStore`, `db: undefined`); structural tests extended; household id only from T1 |
| M4 | Medium | The PGlite superuser harness cannot prove the server role can execute | Catalog assertions (owner, ACL, `prosecdef`, `proconfig`, `has_function_privilege`), `service_role` added to the revoke, Gate 6 own-connection check with STOP |
| M5 | Medium | Exact catalog timestamps show every signed-in user when a barcode was looked up | `observed_at` and `expires_at` truncated to the UTC hour; residual L-011-4 recorded |
| M6 | Medium | A redirect would forward the `X-Api-Key` header to another host | `redirect: "error"`, `cache: "no-store"`, 302 test |
| L1 | Low | SECURITY DEFINER adds nothing while only the owner calls; dangerous if a grant is added | Kept per the ruling; the ACL-pin test fails on any added grant; code comment |
| L2 | Low | AC5 says "not already typed in", the design said "blank" | Per-field dirty flag |
| L3 | Low | `DELETE` has no `LIMIT` | `ctid` subquery form and a bound test |
| L4 | Low | Documentation inventory incomplete | `security-privacy.md`, `overview.md`, and ADR 0002 added (ADR records W1, the empty grant list, and Class A) |
| L5 | Low | Provider claims (request shape, header form, field names, package text format) unverified | Already flagged as unconfirmed; AC13 real-data examples claimed only after a recorded fixture; a different format is reported |
| L6 | Info | Local `apps/web/.env.local` appears to use a pooler on port 6543 (transaction mode), while R7 says transaction mode is unused | Not reinterpreted. The new calls are single-statement autocommit and safe under either mode; Gate 6 stays on the direct connection and Session pooler; the Portfolio PM may want to confirm local development configuration against R7 |

The Independent QA testability review (the Gate 3 approver) was run next: section 13.

### 13. Independent QA testability review (2026-10-15)

Reviewer: a fresh Independent QA session that authored and reviewed neither the design nor its first review (read-only; it ran one throwaway in-memory PGlite probe, since deleted). **QA VERDICT: Pass with changes** (no Critical; two High, ten Medium, eleven Low). Confirmed on the harness version (PGlite 0.5.8, PostgreSQL 18.3): plpgsql `SECURITY DEFINER set search_path=''`, `insert ... on conflict do update ... where`, `GET DIAGNOSTICS row_count`, the `ctid`-bounded delete, the catalog facts (`proacl`, `prosecdef`, `proconfig`, `proowner`, `has_function_privilege`), and `set role authenticated` (42501 at the function) all work; `anon` is denied at schema `private` (so the `has_function_privilege` assertions carry that case); PGlite serializes every query and its default session time zone is NOT UTC. All findings are made here. M5 and M6 are Specification WORDING amendments that align the criteria with defaults already approved and the design (no scope, privacy, or cost change); they are recorded in the acceptance criteria above and are listed for the Portfolio PM's acknowledgment.

Binding test and design requirements added by this review:

- **H1 (time zone).** Hour truncation uses `date_trunc('hour', ts, 'UTC')` (section 2). Required database tests run `reserve` and `store` under `set timezone` to `Etc/GMT+5` and `Asia/Kolkata` and assert exact UTC `hour_start`, `observed_at`, and `expires_at`; the jsdom tests set `TZ=UTC` and the displayed date is the UTC date.
- **H2 (Enter must not save).** The barcode field sits inside the add form but Look up is `type="button"`; Enter in the barcode field runs Look up, calls `preventDefault`, and never submits the form. Required test: with the name filled, Enter in the barcode field makes one lookup call and zero `pantry.create` calls.
- **M1 (atomicity proof).** CI cannot prove it (PGlite serializes). Required: a structural test over `pg_get_functiondef` asserting the conditional upsert form and no separate counter read before the write; the true-parallel probe at Gate 6 is the AC9 evidence of record, fixed as: K connections call `reserve` for a temporary household with `p_household_cap` = 5 and a high `p_global_cap`, expecting exactly 5 `ok`; then a global-cap variant on a pre-checked quiet hour, with the global counter delta accounted for as in M9.
- **M2 (key leak proof).** `fdcApiKey()` lives in a `server-only` module (test asserts the import). Playwright's web server runs with `FDC_API_KEY` set to a sentinel and a `baseUrl` override that can never reach the real provider; the test scans the whole `.next` output, the served HTML and RSC payloads, and the tRPC responses for the sentinel. Screenshots (AC10) are checked manually by the Release Manager at Gate 6.
- **M3.** Section 5 DTO and `Context.catalog` amended (above).
- **M4 (client states).** (a) Any failed or unknown request while online maps to the unavailable message with Try again. (b) A response that arrives after the form was saved or reset, or after the barcode text was edited, is discarded (each lookup carries a request counter; only the latest, still-current request may apply). (c) When a lookup succeeds but every proposed field is touched or non-blank, nothing is applied, the status says "Found: <name>. Your entries were kept." and the source line is shown. (d) The provenance line clears on form reset or save. Each case has a component test.
- **M7 (clock under truncation).** Tests use an unaligned start time (for example 10:30Z): a hit at `trunc(t0)+30d-1ms`, exactly one provider call at `trunc(t0)+30d`, negative entry expiry at `trunc(t0)+24h`. The DTO returns the same hour-truncated `observedAt` on the fresh path and the cached path.
- **M8 (wire proof).** The adapter is exercised with the real `fetch` against loopback HTTP servers: a 302 to a second port gets zero requests on that port; the recorded request headers match an allow-list; the timeout test uses a small `timeoutMs`. The injected fetch spy still checks body and sentinels.
- **M9 (hosted cleanup).** The Gate 6 script: chooses GTINs verified absent beforehand; records before and after per key (each GTIN row, the temporary household's counter rows, which the foreign key cascade removes so the expected count is 0, and the global `hour_start` row with its delta); snapshots rows eligible for opportunistic purge before the run; and states that CC0 catalog rows and the global counter delta are either left as documented residue (purged within 48 hours) or removed by a statement the Portfolio PM approves. This is a recorded deviation from the exact-count cleanup rule of `quality-strategy.md` because the catalog is shared reference-like data with no run label; the Portfolio PM acknowledges it at the Gate 6 approval.
- **M10 (provider call outside a transaction).** A spy adapter runs a probe `select 1` on the test database with a short timeout during `lookup`; it would deadlock if a transaction were open (PGlite's mutex). Calling `catalogStore` inside `scoped` already fails with 42501.
- **L1.** "Existing suites pass unmodified" means no existing assertion changes; additions to coverage enumerations (`boundary.test.ts` procedure list, `signed-out.spec.ts` row) are allowed.
- **L2.** Order is session, then barcode validation, then household check (this differs from `householdProcedure`); tests pin it, and the boundary no-household row uses a valid barcode.
- **L3, L4.** The one-hour breaker reading is in AC9. AC13's "only trimming" is kept literally: `cleanProductText` trims and strips control characters and does NOT collapse internal whitespace (section 6 amended below).
- **L5.** `BARCODE_EMPTY` shows "Enter a barcode"; an 8-digit code is treated as EAN-8 and fails with the check-digit message if it is a UPC-E (UPC-E is out of scope and not expanded).
- **L6.** Look up uses `aria-disabled` while loading, not `disabled`, so focus stays; test `activeElement`.
- **L7.** Stale text corrected: the status phase row, the counters table count, the blank Owner, the T011-D3 annotation, and the "per user" wording (the limit is per household, AC9).
- **L8.** The no-log test captures console output across every row of the section 8 table with a sentinel raw barcode, padded GTIN, and key; asserts errors and zod messages do not echo input; and a database-wide text scan shows the GTIN only in `catalog_products`.
- **L10.** No signed-in end-to-end journey exists today (only `signed-out.spec.ts`); the primary journey is covered by component tests plus the Gate 6 signed-in Chrome pass.
- **L11.** The purge bounds are per call and per table; an absent `ctx.catalog` returns `unavailable`.

Traceability seed (QA, all ACs verifiable as amended): AC1, AC5, AC6, AC15: component tests with the tRPC client mocked; AC2: domain tables, spy adapter, web test; AC3, AC4: API rows plus component tests; AC7: unaligned fake clock; AC8, AC17: column-list and 0009-pattern migration tests; AC9: structural test plus Gate 6 parallel probe; AC10: wire-level and sentinel tests; AC11: `set role` denials, ACL pins, boundary suite; AC12: second fake provider with its own label and citation; AC13: domain tests (real-data examples only after the recorded fixture); AC14: constants and render test; AC16: existing suites with additions only.

### 14. Implementation record (2026-10-15)

Authority: the Portfolio PM approved the corrected Design/Architecture gate, accepted ADR 0002, acknowledged L-011-1 to L-011-4, the global budget amendment (600 to 500 per hour), the acceptance-criteria wording amendments, and the Gate 6 per-key before/after cleanup method, and gave the go under T011-D1 to T011-D4. PR #14 merged as `35a80bf`; its merge-commit CI (run 38744346730) passed.

- Preflight (mandatory, public demo key only): the `X-Api-Key` header is honored; see ADR 0002, "Implementation preflight". No account, key, or paid term was created or accepted; no `FDC_API_KEY` exists anywhere; CI never calls the provider.
- Built exactly the designed scope: migration `0010_catalog.sql` (+ `.down.sql`), `catalog-store.ts`, domain `barcode.ts` and `catalog.ts`, the FDC adapter, the lookup service, the `unscopedProcedure`, `catalog.lookup`, `Context.catalog`, the web `BarcodeLookup` on the add form, `lib/fdc-key.ts` (server-only), `.env.example` placeholder.
- Fixtures: two recorded FDC responses (hit and miss) made with the public demo key, trimmed to the fields the adapter reads, plus synthetic variants built in the tests. The AC13 real-data example is "18 ONZ" (recorded); the other AC13 examples ("13.5200 LBR", "112 GRM") are grammar examples, not observed data.
- Recorded details: the package size stored is the provider's text; the DTO text is derived from it by the domain grammar (a non-matching provider text leaves the size out). A provider name over 120 characters is treated as malformed (not truncated). The existing function-privilege enumeration in `packages/database/test/rls.test.ts` gained the three catalog functions as never granted (coverage enumeration addition, QA L1); `boundary.test.ts` gained one row for `catalog.lookup`.
- Independent reviews (fresh read-only sessions, 2026-10-15), one consolidated correction pass each, all made:
  - Technical Lead: Pass with changes (no Critical or High; 2 Medium, 4 Low, 1 Info). Fixed: lookup stuck in "Looking up" after the barcode was edited (editing now abandons the request; test added); the test-only `FDC_BASE_URL` is honored only for `https://api.nal.usda.gov` or a loopback host (`lib/fdc-base-url.ts`, tested); a runtime test proves `db` is undefined and only the narrow capabilities exist; freshness now uses the server clock, not the adapter's timestamp; `cleanProductText` also strips U+2028 and U+2029 (the SQL `[[:cntrl:]]` check could reject them); the lookup input has no size cap beyond the framework body limit (accepted, Low); no response-size cap on the provider body (accepted, trusted provider, page size 5).
  - Independent QA: Pass with changes (no Critical or High; 4 Medium, 6 Low; traceability AC1 to AC17 has evidence). Fixed: no-stale-serving test, Package-size dirty flag and flag-reset tests, `server-only` assertion for the key module and client-source scan, a real stale-response test, failures announced in the polite status region (alert only for validation and session refusals, per AC15), per-zone counter cleanup in the H1 test, barcode input strips only spaces and hyphens (a newline is "digits only"), 429 budget use and `referrerPolicy` assertions. Accepted: a full planted-sentinel run across session and household (the adapter receives only the GTIN; low risk); a CSS-rule test for the focus ring (the global `:focus-visible` rule exists; Gate 6 Chrome pass checks it).
- CI on draft PR #15: run 38745917250 (first head) and run 38746599758 (head after the review corrections) both passed. Local: `pnpm check`, `pnpm test` (domain 427, database 159, api 506, web 246), `pnpm build`, and the 22 Playwright tests pass.
- Hosted verification (Gate 6, 2026-10-15): PASSED. Migration 0010 applied once to hosted development under the recorded approval (Session pooler); exact post-apply delta, privileges, own-connection facts, and 30 behavior checks; true-parallel counter probe 8 of 8; hosted API checks 34 of 34; signed-in Chrome pass 27 of 27; the real provider through the hosted application path 13 of 13 on the Session pooler AND on the direct connection (the design checklist requires both; an earlier version of the record wrongly called the direct variant unnecessary and was corrected on the Closure audit); the real-key run found and fixed an all-zero GTIN match in the adapter. Exact cleanup after every phase; credentials removed; secret scans clean. Record: `011-hosted-verification-record.md`.
- Not run, by design: a hosted rollback (the down migration is tested locally); transaction-mode pooling (R7); VoiceOver (R6, founder-accepted). Nothing in the Gate 6 checklist is pending.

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

