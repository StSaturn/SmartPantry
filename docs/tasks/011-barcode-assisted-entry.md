# Task 011: Barcode-assisted entry

- Status: Draft (Intake passed with changes 2026-10-14; nothing beyond Intake is authorized)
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

## Smallest founder decisions (to be batched once at Specification, each with a recommended default; none is needed to pass Intake)

- T011-D1 (Q-BARCODE, via Proposed ADR 0002). Which provider. Recommended default: the cheapest provider that is free at the expected volume and whose licence permits caching and display with a simple attribution, chosen from the verified comparison; a paid provider only if the free candidates fail coverage or terms. Needs the Specification gate's document-based comparison first; the founder approves the provider and its contract terms.
- T011-D2. Cost ceiling for barcode lookups inside D9 (kept separate from T011-D1 because the provider can be chosen on coverage and terms while the spend cap is a standing budget limit). Recommended default: $0 per month (a free provider only); any paid plan needs an explicit monthly cap approved by the founder. The per-user and global rate limits in the scope guards are what make a low cap defensible.
- T011-D3. Whether the catalog cache is shared across all households. Recommended default: yes, as product data only, with no household or user link and no lookup log carrying user identifiers (that only the barcode number leaves the server is already resolved from policy, above).
- Not founder decisions unless the chosen provider's terms force them: attribution wording (ordinary UX choice), cache lifetime within the licence, timeout and retry values, the number of lookup fields shown (documented defaults at Specification). A provider whose terms forbid caching or require material attribution or share-alike obligations is a founder-visible change and goes into T011-D1.

## Next steps

Specification (Gate 2) is the next gate, after the independent Technical Lead Intake review. The Specification work that needs no founder decision (reading the candidate providers' official terms, drafting the comparison and Proposed ADR 0002, acceptance criteria, data impact) may proceed; Design/Architecture, migration and lock reservation, and any provider account or key wait for the founder's decisions above and the gate approvals.

## Delivery record

```text
- Gate: Intake (drafted 2026-10-14)
- Roles held: Delivery Lead (author session)
- Locks (migration number, API contract owner): none; 0010 and the contract owner are reserved at Design/Architecture
- Migration class (A or B) and delegation: expected Class A (new cache table only); no delegation requested or recorded for this task
- Decisions: T011-D1 to T011-D3 pending at Specification; resolved-from-policy list above
- Gate log: Intake drafted 2026-10-14; independent Technical Lead Intake review: Pass with changes (no Critical or High; three Medium and five Low findings, all made in this record: pantry_items guard, enforceable barcode-only boundary, endpoint abuse limits, D3 narrowed, licence and caching stop, typed-entry wording, prefill field boundary, CI line) 2026-10-14
- Traceability, findings, hosted verification, Portfolio PM audit: not started
- CI: draft docs-only pull request #9 (not merged); CI recorded in status.md
- Follow-ups and residual risks: carried in status.md (R1 to R7, H-R1-3, L-010-1)
```
