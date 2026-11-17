# Task 016: Permitted recipe import (pasted structured data, attested, preview first)

- Status: In progress (Gates 1 Intake and 2 Specification drafted 2026-11-17; reviews pending)
- Owner: Delivery Lead (Intake), Product/UX Designer role (Specification); reviewers must be separate fresh sessions
- Related decision/docs: `decisions/0006-permitted-recipe-import-policy.md` (Accepted, policy), `delivery/phase-2-plan.md` (Task 016, Q-IMPORT), `product/mvp.md`, `product/open-questions.md`, `architecture/integrations.md`, `architecture/security-privacy.md`, `architecture/data-model.md`, `tasks/005-recipes-and-servings.md`, `product/roadmap.md` D6

This is the one authoritative Task 016 file. Where a later section differs from an earlier one, the later one binds.

## Intake record (Gate 1, 2026-11-17)

- Outcome (one sentence): a signed-in household member can paste structured recipe data (Schema.org `Recipe` JSON-LD), confirm they own it or have permission to store it, review a parsed preview that shows what will and will not be imported, and save it as a private recipe with its source attached, with no change to any pantry, shopping, cooking, purchase, or sharing state.
- Roadmap item: Phase 2 plan Task 016 (US-2.7); `mvp.md` "import from structured data is Phase 2".
- Authority: the founder's explicit delegation on 2026-11-17 to use the PM recommendation, with the decision packet below, plus the standing delegations of 2026-10-18 and 2026-10-25. It authorizes this task under the packet's limits only. It authorizes no provider, account, fetch, release, or hosted migration.
- Predecessor check (2026-11-17): PR #78 (Task 015 closure) is merged as `5c593989038dc992b145ba4397a26b80cc8cb14c`; its `main` run 43998437355 concluded success; `status.md` showed "Active task: None"; no Task 016 file, branch, or PR existed. Dependency 005 is Done.
- Repository note: `PROJECT_INSTRUCTIONS.md` and `PROJECT_PM.md` do not exist in the repository; repository records and test evidence are authoritative.

### Founder decision packet (recorded, 2026-11-17; answers Q-IMPORT)

1. **Cost/provider.** Hard $0. No external recipe provider, API, account, credential, subscription, trial, scraping service, or new third-party terms.
2. **Permitted source.** The user directly supplies structured recipe data and confirms either (a) they created or own it, or (b) they have explicit permission to import and store it. The product does not decide that arbitrary web content is legally reusable. D6 is preserved: no unapproved third-party recipe text.
3. **Input.** Pasted structured data only, initially Schema.org Recipe JSON-LD and/or a product-authored JSON template selected during Specification. No URL fetch, crawling, browser extraction, remote image fetch, clipboard monitoring, or server-to-server retrieval.
4. **Content boundary.** Only fields needed by the existing recipe model. No photos, videos, editorial headnotes, comments, ratings, ads, tracking data, medical or allergen claims, or unrelated page metadata. Unknown fields are rejected or ignored exactly as specified, never silently trusted.
5. **Attribution.** Permissioned non-user-authored data requires a visible source title, author or owner when supplied, original URL if applicable, and a user-entered permission or licence note. User-authored imports are labelled "My recipe". Attribution remains attached after save and export.
6. **Safety and confirmation.** Parse and validate into a preview first. The user explicitly reviews and confirms before saving. Import never mutates pantry, shopping list, cooking records, purchases, or household sharing. No safety or allergen guarantee; existing domain validation and confirmation boundaries stay authoritative.
7. **Privacy/security.** No recipe content leaves the product. Never log, analyze, screenshot, or persist rejected raw input. Strict size, depth, and count limits, deterministic parsing, HTML and script rejection or sanitization as the design requires, household authorization at save.
8. **Legal posture.** A conservative product policy, not a legal determination, based on current U.S. Copyright Office guidance (ingredient listings and procedures may be unprotected; creative explanatory text, photographs, and illustrations may be protected). If implementation would require copying or determining rights in third-party expressive content, stop.

Stop conditions (founder, same packet): failed gate or CI; head drift; unbounded defect; secret or privacy issue; product-scope expansion; any cost; provider, account, credential, or terms; external fetch or scraping; uncertain third-party rights; Class B, destructive, or hosted migration; release risk; or a founder-only decision not covered above. Task 018 and draft PR #31 are not touched. No release. Not-run evidence is never suppressed.

### Classification

| Question | Answer | Basis |
| --- | --- | --- |
| Schema-spanning | NO (Design confirms) | Provenance goes in the existing `source_label` (120) and `source_attribution` (300) columns of `recipe_versions`. No migration; 0012 is not reserved. If Design finds the existing columns cannot carry the required attribution, that is a stop (hosted migration), not a silent change |
| API contract owner | Task 016, claimed at Design | Additive procedures in the `recipes` router: `importPreview` and `importConfirm`. No existing contract changes |
| External provider | NO | The product fetches nothing and calls nothing; the user supplies the text |
| Founder triggers | Resolved by the packet | Source, legal posture, cost, privacy, and attribution are decided above. Any change is a new founder decision |
| Safety | Present, bounded | Imported steps may be unsafe or wrong. Control: preview, no safety or allergen claim, dietary tags never imported, existing validation |
| Rights | Present, bounded by attestation | The product cannot verify the attestation (R-016-1). Control: user-attested, attribution kept, content boundary, private only, stop rule |
| Hosted Verification | Expected required (touches the API and writes recipes); read-only plus temporary-household workflow, no migration | Per `phase-gates.md` rule 6 it is not N/A for a task that touches the API |
| Work-in-progress slot | Non-schema slot | Free |

### Intake verdict

Bounded: one pure domain parser, two additive procedures, one web surface. Mobile surface deferred (T016-D6). Serves the approved roadmap. Gate 1 passes on merge of the review-corrected record.

## Specification (Gate 2, 2026-11-17)

Docs only at this gate: no code, schema, or migration is created.

### Behavior

On the recipes page the member chooses "Import a recipe". A page explains, in plain words, what may be pasted (JSON data of one recipe, not a web page), that nothing is fetched, and that the user is responsible for having the right to store it. The user pastes text, chooses "This is my own recipe" or "I have permission to import and store this", and for permission fills in the source title and a permission or licence note (the original URL and author are prefilled from the data when present and editable). "Preview" parses the text on the server and shows: the parsed title, servings, times, every ingredient line, every step, the attribution as it will be saved, a count of fields not imported, and any problems. The member may correct servings and the title. "Save recipe" is a separate, explicit confirmation; it creates a private recipe through the same write path as manual creation. Closing the page discards everything.

### In scope

- Pure parser and attribution composer in `packages/domain` (`recipe-import.ts`), deterministic, no I/O.
- `recipes.importPreview` and `recipes.importConfirm` on the shared typed API, web surface (slice W), shared types for mobile.
- Records: this file, ADR 0006, status, and later `integrations.md` and `security-privacy.md` updates when behavior exists.

### Out of scope

URL entry or fetch; HTML pages, `<script>` extraction, or DOM parsing; microdata, RDFa, or Markdown input; file upload; clipboard monitoring or auto-paste; photos, video, and any image handling; descriptions and headnotes; nutrition, diet, allergen, or medical fields; ratings, reviews, comments; equipment inference; bulk or multiple-recipe import; AI assistance or repair; unit-aware rewriting of imported text; sharing, publishing, or community use of imported recipes; a mobile screen (T016-D6); a product-authored JSON template (T016-D1); recipe export; any migration; Task 018; PR #31; release.

### Accepted input (T016-D1)

After trimming, the text must start with `{` or `[` and be valid JSON. Text starting with `<` (a web page) is refused with a message that says to paste only the recipe data. Accepted shapes: a `Recipe` object; an array containing exactly one `Recipe`; an object whose `@graph` array contains exactly one `Recipe` (other graph members are ignored, never read). A `Recipe` is an object whose `@type` is `"Recipe"` or an array containing `"Recipe"` (also accepted: `"https://schema.org/Recipe"` and `"http://schema.org/Recipe"`). Zero or more than one recipe is refused (no choosing, no bulk).

### Field map and content boundary (AC2)

| Source field (Schema.org) | Becomes | Rule |
| --- | --- | --- |
| `name` | title | string, 1 to 120 after normalization; required |
| `recipeYield` | base servings | number, or string or array whose first element starts with a whole number 1 to 100; otherwise the preview marks servings "needs your input" and Save is disabled until the member enters a whole number 1 to 100 |
| `prepTime`, `cookTime` | prep and cook minutes | ISO-8601 duration of hours and minutes only (`PT1H30M`); 0 to 1440; anything else (days, weeks, months, fractions, invalid) is dropped with a visible note. `totalTime` is ignored |
| `recipeIngredient` | ingredient lines | array of strings, 1 to 60; each split by the existing `parseRecipeAmount` rules into amount and name; a line with no leading amount is a name with an empty amount; a line whose amount fails the existing parser is kept as a name with an empty amount and flagged in the preview (never dropped, never guessed); over 60 lines refuses the recipe (never truncates) |
| `recipeInstructions` | steps | a string (split on line breaks, empty lines removed); an array of strings; an array of `HowToStep` objects (only `text`); `HowToSection` objects are flattened in order and their names are ignored; 1 to 40 steps, each 1 to 1000 characters; over the limits refuses the recipe (never truncates, because truncating directions changes them) |
| `author` | attribution author | string, or `Person` or `Organization` object `name`; 1 to 50 characters; the only use is attribution; absent is allowed |
| `url`, then `mainEntityOfPage` (string only) | attribution original URL | `http` or `https` with a host, no credentials, no whitespace, at most 120 characters; shown as plain text, never a link, never fetched; invalid is dropped with a visible note and the member may type one |
| everything else | not imported | see below |

Dietary tags, tools note, description, and equipment are always empty on import (the member can add them after saving through the normal edit form). Ingredient lines link to canonical ingredients exactly as manual creation does.

"Not imported" handling: the preview shows only a count and, from a fixed allow-list of names (`image`, `video`, `description`, `aggregateRating`, `review`, `comment`, `nutrition`, `suitableForDiet`, `keywords`, `recipeCategory`, `recipeCuisine`, `publisher`, `datePublished`, `thumbnailUrl`, `totalTime`), which of those were present. Any other key is counted as "other", never named, never stored, never echoed (keys are untrusted text). Ignored values are not read beyond the bounded walk.

### Text normalization and hygiene (AC4)

Applied to every imported string, in order: Unicode NFC; decode only the entities `&amp;`, `&quot;`, `&#39;`, `&apos;`, `&nbsp;` (to a space); collapse runs of spaces and tabs; trim. Then reject the whole recipe (naming the field and position only, never the content) if a string contains a control character other than line break, tab, an invisible or bidirectional-control character (zero-width, bidi override and isolate, byte-order mark, line and paragraph separators), a markup-looking pattern (`<` followed by a letter, `/`, `!`, or `?`), or a `javascript:`, `data:`, or `vbscript:` scheme anywhere. Nothing is stripped or repaired silently; a rejection tells the member which field to fix. Stored text is plain text that every client renders as text (no HTML rendering path exists or is added).

### Limits (AC3)

Raw text at most 100,000 characters (and at most 100 KB as UTF-8); JSON nesting depth at most 8; at most 2,000 nodes walked in total; at most 50 `@graph` members; any single string at most 2,000 characters before field limits apply; object keys `__proto__`, `constructor`, and `prototype` anywhere refuse the input; arrays inside ignored fields are counted, not walked beyond the node limit. The parser uses `JSON.parse` on size-checked text and then a single iterative walk with explicit counters; no recursion beyond depth 8, no regular expression with nested quantifiers, no `eval`, no dynamic key assignment into plain objects (own-property reads only). The same input always yields the same preview. Exceeding any limit refuses the input with a specific, plain message.

### Attribution (AC5)

Attestation is required and has exactly two values. Composition is a pure domain function with a golden test; the server composes the stored fields and ignores any client-supplied source text.

| Attestation | `sourceLabel` (max 120) | `sourceAttribution` (max 300) |
| --- | --- | --- |
| `own` | `My recipe` | `Imported from pasted data; the member confirmed this is their own recipe.` |
| `permission` | member-entered source title, 1 to 120 (required) | `By {author}. Original: {url}. Permission: {note}.` with absent parts omitted; limits author 50, url 120, note 10 to 90 (required); fixed text and separators cannot exceed 300 in total |

The member sees the exact two strings in the preview and on the saved recipe detail ("Source: ..." line already exists). Edit creates a new version and carries both fields forward; copy already carries both. The member may edit or clear them in the recipe form like any field of their own private recipe (the product does not lock a user's own recipe); clearing is a user act and is recorded as R-016-2.

### Authorization, state, and write path (AC6, AC8)

`importPreview` and `importConfirm` run in the existing household-scoped procedure. Preview reads nothing about the household beyond the canonical ingredient catalog it needs for link hints, writes nothing, and keeps nothing. Confirm re-parses nothing from the client's preview: it receives the already-validated recipe content fields the member confirmed (title, servings, times, lines, steps) plus the attestation fields, runs the same shared validation as `recipes.create` (`recipeContentInput` and the domain amount parser), composes attribution server-side, and calls the same creation path, so the recipe limit, row security, and ingredient linking are unchanged. Both procedures are declared as mutations so that clients never cache, retry, refetch, or dedupe them (the `catalog.lookup` precedent); preview has no write path (static test). A best-effort in-process limit of 10 previews and 5 saves per minute per household answers a distinct "too many requests" error (single instance; the hosted limit is a known weakness, R-016-3).

### Acceptance criteria

- AC1 (pasted JSON-LD only; no fetch). Given the feature, when used, then the only input is pasted text of at most the stated size; there is no URL field, no file control, no clipboard read on load or focus (paste is the browser's ordinary paste into a text area), and the module graph of the import code (domain parser, API procedures, web surface) contains no `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `navigator.clipboard`, `FileReader`, `DOMParser`, `innerHTML`, `dangerouslySetInnerHTML`, or HTML parser import (static test). Text starting with `<` is refused with the page-versus-data message, and no part of it is parsed as HTML.
- AC2 (content boundary). Given a fixture containing every field in the map plus image, video, description, rating, review, comment, nutrition, `suitableForDiet`, keywords, publisher, and an unknown key carrying a sentinel, when previewed, then the preview contains only title, servings, times, ingredient lines, steps, and attribution; description is empty; dietary tags are empty; the sentinel and the unknown key name appear nowhere in the response, the preview, the saved row, or any log; the "not imported" note lists only allow-listed names and a count of others.
- AC3 (limits and determinism). Given inputs at and one past each limit (raw size, depth 8 and 9, 2,000 and 2,001 nodes, 50 and 51 graph members, 60 and 61 ingredients, 40 and 41 steps, 1,000 and 1,001 characters per step, 2,000 and 2,001 characters per string, `__proto__` key, deeply nested array, huge repeated-key object), when parsed, then exactly the limit passes and one past is refused with the specific message, never a crash, never a hang (each case completes within a fixed time budget in the test), never a partial recipe; two runs on the same input return identical output (property test over generated inputs).
- AC4 (hygiene). Given strings containing markup, script tags, event-handler text inside tags, `javascript:` or `data:` URLs, control characters, zero-width and bidi characters, and the five allowed entities, when previewed, then the markup, scheme, control, and invisible cases refuse the recipe naming the field only, the entity cases are decoded exactly as specified, and a decoded string that becomes markup-looking is refused; no stored or returned string contains `<` followed by a letter, `/`, `!`, or `?`; the web surface renders all of it as text (a component test with an attack string asserts no element is created from it).
- AC5 (attribution). Given `own` and `permission` attestations, when saved, then `sourceLabel` and `sourceAttribution` equal the golden strings; `permission` with a missing or too-short source title or permission note, or an attestation not chosen, is refused by the server (and the Save control is disabled with an announced reason); client-supplied source text is ignored; the detail page shows the source line; edit and copy carry both fields forward (integration tests); a test fails if any recipe-text-bearing output surface (current: none beyond the recipe detail) drops the source line, and the composer is the single place the strings are built.
- AC6 (preview first, explicit confirm). Given a successful preview, then nothing has been written (row counts for recipes, versions, ingredients, steps, pantry, shopping, cooking, and events are unchanged) until the member activates "Save recipe"; given a failed or abandoned preview, then nothing is written or kept; Save requires the attestation, a valid servings value, and the member's activation, and a second activation while in flight does nothing (single-flight).
- AC7 (no mutation elsewhere). Given a successful save, then exactly one recipe, one version, its lines, and its steps are created; no pantry, shopping, cooking, purchase, equipment, preference, sharing, or event row changes (row-count test); there is no link or control on the import surface to any of those flows beyond ordinary navigation.
- AC8 (authorization). Given an anonymous caller, an expired session, or a caller without a household, then both procedures are denied before any parsing; given two households, a saved recipe belongs only to the caller's household and is invisible to the other; a caller cannot set `household`, `visibility`, `curated`, `isPrototypeContent`, `createdBy`, or `copiedFrom` (the input schema does not accept them, unknown keys are rejected); the per-household limit answers "too many requests" with a tested window.
- AC9 (no persistence or logging of raw input). Given any run, including every rejected input, then the raw text, the parsed preview, and rejected content are never written to a database, file, log, analytics event, error message, crash report, fixture, or screenshot by product code; server logs carry only a fixed event name, a duration, and a result code; tests spy on the logger and console and search all output, thrown errors, and tRPC error shapes for a sentinel planted in every field; error objects never carry the input; Playwright traces, videos, and screenshots stay off for the import specs and use only the synthetic fixture; the web surface keeps the pasted text in component state only (no localStorage, sessionStorage, IndexedDB, URL, cookie, or form autofill; `autocomplete="off"`, `spellCheck={false}`) and clears it on Save, Cancel, and unmount.
- AC10 (states). The surface has tested empty (nothing pasted; Preview disabled with a reason), loading (Preview and Save in flight, controls disabled, status announced), error (each refusal reason in plain words with the field, the limit, and what to do; server error; too many requests), offline (the client's existing network-error state with the pasted text kept), signed-out, expired-session (pasted text and choices kept in memory for the retry), no-household, and permission-denied states. The preview warns, without blocking, when a non-archived private recipe with the same title exists in the household.
- AC11 (no safety claim). Given any preview or saved imported recipe, then no text claims the recipe is safe, allergen-safe, nutritionally verified, or checked; the preview carries the fixed notice "Imported as written. Not checked for allergens, nutrition, or food safety." and the user-responsibility line "Only import a recipe you created or have permission to store."; dietary tags are empty; a text test searches the surface for forbidden claim words outside those fixed lines.
- AC12 (zero cost and no new dependency). Given the final change, then no provider, account, credential, subscription, or external terms are referenced, no package enters the lockfile, no native module is added, `pnpm audit --prod` totals do not rise from the baseline recorded at Design, and the secret scan over changed paths is clean.
- AC13 (no schema). Given the final change, then no migration file is added and number 0012 is unreserved.
- AC14 (shared API and rules). Given the final change, then the procedures and their Zod types live in the shared API package, the parser, normalizer, limits, and attribution composer are in `packages/domain` with no duplicate in a client, the web client consumes only the typed API, and a type test in the mobile workspace imports the procedures' input and output types.
- AC15 (accessibility). The paste area, attestation radio group, fields, Preview, Save, and every message are keyboard operable with accessible names and visible focus; errors are associated with their field and announced; status changes are announced politely; the preview is real lists; focus moves to the preview heading after Preview and to the first error on refusal; axe passes in light and dark at desktop and phone width; a manual check that no state relies on colour alone is recorded (screen-reader session may be Not run and is then reported as Not run).
- AC16 (existing boundaries and curated set unchanged). Given the final change, then the 12 curated recipes, the curated seed test, and every existing confirmation (purchases, substitutions, pantry deductions, invitations, sharing) are unchanged, and imported recipes are `private` with `isPrototypeContent` false.

### Threat and privacy analysis

| Threat | Control | Evidence |
| --- | --- | --- |
| Stored XSS or markup injection through recipe text | Markup rejection, plain-text storage, no HTML render path, React text rendering | AC4, AC1 static test |
| Script, `javascript:` or `data:` URL in the URL field | Scheme allow-list `http` and `https`; URL shown as text, never a link | AC4, AC5 |
| Resource exhaustion (huge, deep, wide, repeated-key JSON) | Size check before parse; depth, node, array, string limits; iterative walk; fixed time budget tests; rate limit | AC3, AC8 |
| Prototype pollution | Own-property reads only; refuse `__proto__`, `constructor`, `prototype` keys; no object merge | AC3 |
| Server-side fetch (SSRF) or tracking pixels via fields | No fetch code path; URL never resolved; images never read | AC1, AC2 |
| Leaking pasted content (logs, analytics, errors, storage) | Fixed-event logging, no input in errors, memory-only client state, no autofill | AC9 |
| Rejected input retained | Preview keeps nothing; no persistence of raw input | AC6, AC9 |
| Cross-household write or forged ownership | Household-scoped procedure; server composes provenance; strict input schema | AC8 |
| Unverifiable rights claim | Attestation and permission note kept visible; content boundary excludes description, images; private only; stop rule | AC5, AC2, ADR 0006, R-016-1 |
| Misleading safety impression | Fixed notice; no dietary tags; no claims | AC11 |
| Double submit creating duplicates | Single-flight Save; duplicate-title warning at preview | AC6, AC10, R-016-4 |
| Silent alteration of directions | Over-limit refuses instead of truncating; nothing repaired silently | AC3, AC4 |
| Provider, cost, or terms creep | No dependency, no network, no account | AC12 |

Data collected: the pasted text exists in the browser's memory and in one request body; the saved recipe holds only the mapped fields and the two attribution strings. The pasted text contains no household data, but a member's own recipe can be personal; it is treated as private household data under existing row security.

### Decisions

| ID | Decision | Default and status |
| --- | --- | --- |
| T016-D1 | Input format: Schema.org `Recipe` JSON-LD only; the product JSON template is deferred | Decided by the PM recommendation under the founder's delegation (packet item 3 allows "and/or ... selected during Specification"). Reason: one grammar, real-world data uses it, "My recipe" works with it |
| T016-D2 | Description and headnote are not imported | Decided (packet item 4; they are the creative text the Office guidance flags) |
| T016-D3 | Attribution lives in the existing `sourceLabel` and `sourceAttribution` text fields; no migration | Decided; revisited only if the limits (120, 300) cannot carry it, which is a stop |
| T016-D4 | Over-limit or unsafe input refuses the whole recipe; nothing is truncated or repaired | Decided |
| T016-D5 | The original URL is plain text, never a link | Decided (removes a click-through and scheme risk) |
| T016-D6 | Web only in this task; mobile deferred, the typed API is mobile-ready | Decided; recorded as a deferral, not a gap (US-2.7 mobile evidence Not run) |
| T016-D7 | Imported recipes are private; sharing them is a future decision | Decided (ADR 0006 consequences) |
| T016-D8 | Preview and save are separate procedures; the server composes attribution | Decided |

No open founder decision remains; the founder is informed of T016-D1 and T016-D6 in the PR.

### Test plan

- Unit (`packages/domain`): parser shapes (object, array of one, `@graph`, zero, two), every field-map row, ISO duration forms, yield forms, instruction forms (string, list, `HowToStep`, `HowToSection`), every limit at and past, prototype keys, entity decoding, markup, scheme, control, invisible and bidi characters, golden attribution strings for both attestations and at maximum lengths, determinism property test, sentinel property test (ignored fields never appear), time-budget cases.
- Integration (`packages/api` with the existing local test database): preview writes nothing; confirm creates exactly one private recipe, version, lines, steps; ingredient linking matches manual create; authorization (anonymous, expired session, no household, cross-household, forged fields); rate limit window; attribution carried by edit and copy; no logging of sentinels (logger and console spies, error shapes); static test of forbidden APIs and imports.
- Component (`apps/web`): all states of AC10, single-flight, text-only rendering of an attack string, no storage use, axe light and dark desktop and phone width, keyboard and focus order, announcements.
- End-to-end: Playwright signed-out checks (the route requires sign-in); a signed-in journey is Not run locally if it cannot be done with the existing seeded test identity and is reported as Not run, as in Tasks 013 and 014. Hosted verification (Gate 6) runs the workflow through the real API code against hosted development on a temporary household, with cleanup counts.
- Mobile: type-only test of the shared procedure types (AC14); no screen.

### Slices

W1: domain parser, normalizer, attribution composer, and tests (no API, no UI). A1: API procedures, rate limit, integration tests. W2: web surface, component and axe tests, Playwright signed-out check. Each slice is one reviewable change under the 500-line stop; slices merge only on a reviewed-green exact head.

## Delivery record

```text
- Gate: 2 Specification (drafted, reviews pending)
- Roles held: Delivery Lead and Product/UX Designer by this session; Technical Lead, QA/testability, and Portfolio PM-seat reviewers are separate fresh sessions
- Locks (migration number, API contract owner): migration none (0012 free, not reserved); API contract owner Task 016, claimed at Design
- Migration class (A or B) and delegation: no migration planned. Not delegated: any hosted migration is a stop and goes to the founder
- Decisions: T016-D1 to T016-D8 above; founder packet items 1 to 8
- Gate log: see status.md
- Traceability (AC -> evidence): filled at Implementation and QA
- Findings: review findings and dispositions below once the reviews run
- Hosted verification, browser record, and cleanup: Gate 6 required (API touched); not yet run (Not run)
- Portfolio PM audit: pending
- CI: see status.md
- Follow-ups and residual risks:
  R-016-1 the attestation is unverifiable; the product cannot stop a user storing content they should not; mitigations are the content boundary, private-only storage, visible attribution, and ADR 0006.
  R-016-2 a member can edit or clear the attribution of their own imported recipe; provenance is text, not a structured field, so a future sharing task must add a structured provenance field (migration) before any sharing of imported recipes.
  R-016-3 the rate limit is in process and per instance; weak on a multi-instance host; acceptable for the hosted development stage.
  R-016-4 a repeated Save across tabs can create duplicate recipes (archivable); no idempotency store without a migration.
  R-016-5 the legal posture is a product policy, not a legal opinion; legal review remains a public-launch gate (open-questions, public launch item 2).
  R-016-6 mobile import is deferred (T016-D6).
```

## Claude implementation prompt

```text
Implement only this task, one slice at a time, only after its gate has passed. First read CLAUDE.md,
docs/00-index.md, docs/delivery/status.md, this file, and docs/decisions/0006-permitted-recipe-import-policy.md.
Keep rules in packages/domain. Do not fetch, scrape, or add a dependency. Never log or persist raw input.
Stop on any condition in the founder packet.
```
