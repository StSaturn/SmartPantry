# Task 016: Permitted recipe import (pasted structured data, attested, preview first)

- Status: In progress (Gates 1 Intake and 2 Specification PASSED, PR #79 merged as `8bfe1ca766663a47582a299dd3bc043541aa506d`; Gate 3 Design/Architecture drafted 2026-11-18 and corrected after QA and Technical Lead reviews)
- Owner: Delivery Lead (Intake), Product/UX Designer role (Specification); reviewers are separate fresh sessions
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
| Schema-spanning | NO (Design confirms) | Provenance goes in the existing `source_label` (120) and `source_attribution` (300) columns of `recipe_versions`. No migration; 0012 is not reserved. If Design finds the columns cannot carry the required attribution, that is a stop (hosted migration), not a silent change |
| API contract owner | Task 016, claimed at Design | Additive procedures in the `recipes` router: `importPreview` and `importConfirm`, plus one additive guard in `recipes.update` (attribution lock, below). No existing input or output shape changes |
| External provider | NO | The product fetches nothing and calls nothing; the user supplies the text |
| Founder triggers | Resolved by the packet | Source, legal posture, cost, privacy, and attribution are decided above. Any change is a new founder decision |
| Safety | Present, bounded | Imported steps may be unsafe or wrong. Control: preview, no safety or allergen claim, dietary tags never imported, existing validation |
| Rights | Present, bounded by attestation | The product cannot verify the attestation (R-016-1). Control: user-attested, attribution locked, content boundary, private only, stop rule |
| Hosted Verification | Required (touches the API and writes recipes), no migration | `phase-gates.md` rule 6. Writes only synthetic fixtures into a temporary hosted-development household with exact cleanup counts (AC17) |
| Work-in-progress slot | Non-schema slot | Free |

### Intake verdict

Bounded: one pure domain parser, two additive procedures plus one guard, one web surface. Mobile surface deferred (T016-D6). Serves the approved roadmap. Gate 1 passes on merge of the review-corrected record.

## Specification (Gate 2, 2026-11-17, corrected after review)

Docs only at this gate: no code, schema, or migration is created.

### Behavior

On the recipes page the member chooses "Import a recipe". A page explains, in plain words, what may be pasted (JSON data of one recipe, not a web page), that nothing is fetched, and that the member is responsible for having the right to store it. The member pastes text, chooses "This is my own recipe" or "I have permission to import and store this", and for permission fills in the source title and a permission or licence note (author and original URL are prefilled from the data when present and are editable). "Preview" sends the text to the server, which parses it and shows: the parsed title, servings, times, every ingredient line, every step, the attribution exactly as it will be saved, which categories of data were not imported, and any problems. The member may correct the title and servings only; ingredient lines and steps are fixed in the preview, and lines whose amount could not be read are marked "amount not read; fix after saving in Edit". "Save recipe" is a separate, explicit confirmation. Closing the page discards everything.

### In scope

- Pure functions in `packages/domain` (`recipe-import.ts`): hygiene and normalizer, ingredient-line splitter, JSON-LD parser, attribution composer. Deterministic, no I/O.
- `recipes.importPreview`, `recipes.importConfirm`, and the attribution lock in `recipes.update`, on the shared typed API; web surface; shared types for mobile.
- Records: this file, ADR 0006, status, `open-questions.md`, and later `integrations.md` and `security-privacy.md` updates when behavior exists.

### Out of scope

URL entry or fetch; HTML pages, `<script>` extraction, or DOM parsing; microdata, RDFa, or Markdown input; file upload; clipboard monitoring or auto-paste; photos, video, and any image handling; descriptions and headnotes; nutrition, diet, allergen, or medical fields; ratings, reviews, comments; equipment inference; bulk or multiple-recipe import; AI assistance or repair; editing ingredient lines or steps inside the preview; sharing, publishing, or community use of imported recipes; a mobile screen (T016-D6); a product-authored JSON template (T016-D1); recipe or account export (follow-up F-016-1); any migration; Task 018; PR #31; release.

### Accepted input (T016-D1)

After trimming, the text must start with `{` or `[` and be valid JSON. Text starting with `<` is refused with a message that says to paste only the recipe data, not a web page. Accepted shapes: a `Recipe` object; an array of exactly one element that is a `Recipe`; an object whose `@graph` array contains exactly one `Recipe` (other members are never walked). A `Recipe` is an object whose `@type` is the string `Recipe`, `https://schema.org/Recipe`, or `http://schema.org/Recipe`, or an array containing one of those. Prefixed types such as `schema:Recipe`, a `@graph` inside an array, zero recipes, or more than one recipe are refused with distinct messages (no choosing, no bulk).

### Check order and limits (AC3)

Applied in this order; the first failure refuses the input with its own message id, and a refusal never contains any part of the input:

1. Size: at most 102,400 bytes as UTF-8 (the Zod `.max()` on the input and a byte check in the domain agree; the Next.js body limit is checked at Design).
2. First non-space character is `{` or `[`; `<` gets the page-versus-data message.
3. Bracket-depth pre-scan outside strings: nesting depth at most 10 (the root counts as depth 1). Deeper input is refused as "too deep" before `JSON.parse` runs.
4. `JSON.parse` inside try/catch; any `SyntaxError` or `RangeError` is replaced by the fixed "not valid recipe data" message (V8 syntax errors echo input and must never be surfaced or logged).
5. Walk: a single iterative walk over the selected Recipe object counts every node (each object, array, and primitive value) and every key, collects only the mapped fields, never copies any other value, and refuses beyond 5,000 nodes ("contains too much unrelated data; paste only the Recipe object"). Non-Recipe `@graph` members and non-selected top-level array elements are examined shallowly (their `@type` only) and are not walked or counted; the graph holds at most 50 members. The keys `__proto__`, `constructor`, and `prototype` anywhere in the walked Recipe refuse the input. Reads use own-property access only; no merge or dynamic assignment into plain objects.
6. Per-field limits: any string at most 2,000 characters before field rules; title 1 to 120; ingredient `name` at most 120 and amount at most 100 (the existing caps) with refusal, never truncation; ingredients 1 to 60; steps 1 to 40; each step 1 to 1,000 characters.

No regular expression with nested quantifiers or unbounded backtracking is used on input; hygiene scans use single-pass character classes. The same input always yields the same output.

### Field map and content boundary (AC2)

| Source field (Schema.org) | Becomes | Rule |
| --- | --- | --- |
| `name` | title | string, or the first string of an array; 1 to 120 after normalization; required |
| `recipeYield` | base servings | a number, or a string or first array element starting with a whole number; accepted only when a whole number 1 to 100; otherwise (absent, 0, 4.5, over 100, text) the preview shows "needs your input" and Save stays disabled until the member enters a whole number 1 to 100 |
| `prepTime`, `cookTime` | prep and cook minutes | ISO-8601 duration of hours and minutes only (`PT1H30M`), 0 to 1440; anything else is dropped with a visible note. `totalTime` is ignored |
| `recipeIngredient` | ingredient lines | array of strings, 1 to 60; each line goes through `splitIngredientLine` (below); over 60 or any over-length refuses the recipe |
| `recipeInstructions` | steps | a string (split on line breaks, empty lines removed); an array of strings; an array of `HowToStep` objects (`text` only); a `HowToSection` has its `itemListElement` array of steps or strings flattened in order (one level of nesting; section names ignored). A step object with no `text` refuses the recipe (nothing is silently dropped). A step containing the literal pattern `{i` followed by digits and `}` refuses the recipe (that syntax is the app's own ingredient reference, which would change the text) |
| `author` | attribution author | string, first string of an array, or `Person` or `Organization` `name`; 1 to 50 characters; used only in attribution; absent or invalid is allowed (the member may type one) |
| `url`, then `mainEntityOfPage` (string only; an object's `@id` is dropped) | attribution original URL | `http` or `https`, with a host, no credentials, no whitespace, at most 120 characters; shown as plain text, never a link, never fetched; invalid is dropped with a visible note and the member may type one |
| everything else | not imported | see below |

Dietary tags, tools note, description, and equipment are always empty on import (the member can add them after saving through the normal edit form). Ingredient lines are linked to canonical ingredients at write time exactly as manual creation does; the preview shows no link hints.

**`splitIngredientLine(text)`** (domain, W1): after normalization, try the leading 1 to 4 whitespace-separated tokens as an amount candidate, longest first, and take the longest prefix that `parseRecipeAmount` accepts with kind other than `text`; the remainder is the name (a leading `of` is dropped). Unicode vulgar fractions (`½`), mixed numbers (`1 1/2`), ranges (`1-2`), and a leading parenthetical size (`(14 oz) can`: the whole `(14 oz) can` stays in the name, the amount is empty) are covered by goldens. If no prefix qualifies, or the parser reports `ambiguous_unit` (bare `oz`) or another error, the amount is empty and the whole line is the name, and the line is flagged "amount not read" in the preview. A name over 120 or amount over 100 characters refuses the recipe. A flagged line will not scale or match the pantry until the member fixes it in Edit; the preview says so.

"Not imported" handling: the preview shows only a count and, from a fixed allow-list of names (`image`, `video`, `description`, `aggregateRating`, `review`, `comment`, `nutrition`, `suitableForDiet`, `keywords`, `recipeCategory`, `recipeCuisine`, `publisher`, `datePublished`, `thumbnailUrl`, `totalTime`), which of those were present. Any other key is counted as "other", never named, never stored, never echoed (keys are untrusted text). The walk counts nodes inside ignored fields but never copies their values.

### Text normalization and hygiene (AC4)

Applied to every string that can be stored or shown: imported strings and member-typed title, servings edits, source title, author, URL, and permission note. In order, each as a single pass:

1. Unicode NFC.
2. Decode the entities `&amp;`, `&quot;`, `&#39;`, `&apos;`, `&nbsp;` in one regular-expression replacement over the original string, so `&amp;#39;` becomes `&#39;` and is never decoded twice; replace U+00A0 with a space. Other entities, including `&lt;` and `&gt;`, stay literal text.
3. Line breaks and tabs: in single-line fields (title, ingredient lines, author, URL, source title, note) runs of whitespace including line breaks collapse to one space; steps are single lines because splitting already removed line breaks.
4. Trim.

Then refuse the whole recipe, naming the field and position only (never the content), if a string contains: a control character or NUL; a lone surrogate; an invisible or direction-changing character (U+00AD, U+200B to U+200F, U+202A to U+202E, U+2060 to U+2064, U+2066 to U+2069, U+180E, U+FEFF, U+FE00 to U+FE0F, U+E0000 to U+E007F, U+2028, U+2029); a markup-looking pattern, `<` followed by a Unicode letter, `/`, `!`, or `?` (a prose `x<y` or `<b` is refused too, and the refusal message says so); or a scheme at a token start, matched case-insensitively as `javascript:`, `vbscript:`, or `data:` after a start of string, whitespace, or one of `( [ " ' < > =` (so "metadata:" and "update data:" are not matched by the word-internal rule, while a bare "data:" at a token start is refused as a known false positive). Nothing is stripped or repaired silently. Stored text is plain text that every client renders as text; no HTML render path exists or is added.

### Attribution and the lock (AC5)

Attestation is required and has exactly two values. Composition is a pure domain function with golden tests, and the server composes the stored fields; any client-supplied source text is ignored.

| Attestation | `sourceLabel` (max 120) | `sourceAttribution` (max 300) |
| --- | --- | --- |
| `own` | `My recipe` | `Imported. Confirmed by the member as their own recipe.` |
| `permission` | member-entered source title, 1 to 120 (required) | `Imported. By {author}. Original: {url}. Permission: {note}.` with absent parts omitted; author 1 to 50, url at most 120, note 10 to 80 (required) |

Worst case length is exactly 10 (`Imported. `) + 55 (author part) + 132 (URL part) + 93 (note part: 12 + 80 + 1) = 290 characters, 10 under the 300 limit; a unit test builds the worst case and asserts it. Anything longer is refused, never truncated.

**Attribution lock (answers packet item 5, "remains attached").** The leading `Imported.` marks provenance. In `recipes.update`, when the current version's `sourceAttribution` begins with `Imported.`, the new version must also have a non-empty `sourceLabel` and a `sourceAttribution` that begins with `Imported.`; otherwise the update is refused (`ATTRIBUTION_REQUIRED`) and nothing is written. The member can still correct the wording after the marker. `copy` carries both fields unchanged (already true). The lock does not stop a member from typing similar text into a new manual recipe; that residual is R-016-2.

### Authorization, state, and write path (AC6, AC8)

Both new procedures use `householdProcedure`, are declared as mutations (the `catalog.lookup` precedent, so clients never cache or retry them), and take strict inputs (`z.strictObject`, never `recipeContentInput`, so unknown keys such as `household`, `visibility`, `description`, `dietaryTags`, `equipment`, `sourceLabel`, `sourceAttribution`, `createdBy`, `copiedFrom`, `isPrototypeContent` are rejected, not stripped). Order: authentication and household resolution, then the rate limiter, then parsing.

- `importPreview({ text, attestation, sourceTitle?, author?, url?, permissionNote?, title?, servings? })`: pure; reads nothing from the database and writes nothing; returns the preview or the refusal.
- `importConfirm`: the same input. The server parses the text again with the same deterministic parser, applies only the member's edits and attestation fields (with the same hygiene), composes the attribution, and then calls the same creation path as `recipes.create` (recipe limit, row security, ingredient linking, and `recipeContentInput` validation unchanged). It never trusts content sent from a preview, because there is none: the second request body (up to 102,400 bytes) is held in memory only. The server is stateless between the two calls.
- Rate limit: best-effort in the API package with an injectable clock, keyed by `householdId`, 10 previews and 5 saves per minute, after authentication and before parsing; answers `TOO_MANY_REQUESTS`. In process and per instance (R-016-3).
- The duplicate-title warning is computed in the web client from the household's own recipe list that the page already loads; the server returns no title information.

### Acceptance criteria

- AC1 (pasted JSON-LD only; no fetch). Given the feature, then the only input is pasted text of at most 102,400 bytes: no URL field, no file control, no clipboard read on load or focus. A Vitest static test reads a named file list (`recipe-import.ts`, the two procedure files, the import page and its components, and their transitive relative imports inside the repo) and asserts zero matches of `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `navigator.clipboard`, `FileReader`, `DOMParser`, `innerHTML`, `dangerouslySetInnerHTML`, and any HTML-parser import; the web tRPC client file is the one explicitly listed exemption for `fetch`. A negative-control test plants each token in a fixture and asserts the scanner fires. Text starting with `<` is refused with the page-versus-data message id and nothing is parsed as HTML.
- AC2 (content boundary). Given a fixture containing every mapped field plus image, video, description, rating, review, comment, nutrition, `suitableForDiet`, keywords, publisher, and an unknown key whose name and value are distinct sentinels, when previewed and saved, then the serialized response and the serialized rows of the recipe, version, ingredient, and step tables contain neither sentinel; description and dietary tags are empty; the "not imported" note lists only allow-listed names and a count of others.
- AC3 (limits, counted not timed). Given inputs at and one past each limit (bytes, depth 10 and 11, 5,000 and 5,001 nodes, 50 and 51 graph members, 60 and 61 ingredients, 40 and 41 steps, 1,000 and 1,001 characters per step, 2,000 and 2,001 characters per string, `__proto__`, `constructor`, and `prototype` keys, `[[[[` repeated past stack depth, a huge repeated-key object, long runs of spaces and entity-like text for the scanners, multibyte text at the byte limit), when parsed, then exactly the limit passes and one past is refused with its own message id; the walk's node counter (exposed to tests) never exceeds limit plus one; there is never a crash or a partial recipe. A coarse per-case guard of 2 seconds exists only as a backstop, not as the assertion. Determinism is checked with a table-driven generator with a fixed seed (no new package): two runs give identical output.
- AC4 (hygiene). Given strings containing markup, script tags, `javascript:` and `data:` at token starts, control and NUL characters, lone surrogates, every listed invisible character, and each allowed entity, then refusals name the field only, the entities decode exactly once (`&amp;#39;` becomes `&#39;`; `&amp;lt;` becomes `&lt;`), `&lt;b&gt;` stays literal, "metadata: x" is accepted, and the same hygiene applies to the member-typed fields and in `importConfirm` (hostile strings posted directly to confirm are refused). A component test mocks a response containing an angle-bracket string, asserts `container.querySelector("script,img,svg")` is null and `textContent` contains the literal string.
- AC5 (attribution). Given `own` and `permission`, when saved, then both fields equal the golden strings including the worst case of 290 characters; a missing or too-short source title or note, an attestation not chosen, or any over-length part is refused by the server (and Save is disabled with an announced reason); client-supplied source text is ignored; the detail page shows the source line; `copy` carries both fields; `recipes.update` on an imported recipe is refused with `ATTRIBUTION_REQUIRED` when the label is blank or the marker is removed and succeeds when only the wording after the marker changes; a recipe without the marker is unaffected (existing tests pass unchanged). A static test enumerates the web files that read `sourceAttribution` and the recipe renderers and asserts each renders the source line or is on a documented allow-list; the composer is the only place the strings are built.
- AC6 (preview first, explicit confirm). Given a successful preview, then no row has been written until "Save recipe" is activated; a shared `snapshotCounts` helper counts the recipe, version, ingredient, step, and equipment tables and the pantry, shopping, cooking, and event tables (names listed from the schema at Design) before and after; a failed or abandoned preview writes and keeps nothing; Save requires the attestation, valid servings, and activation; two rapid activations produce exactly one mutation call, the control is `aria-disabled` while in flight, and its label changes; a Save the server refuses (for example the recipe limit) leaves the counts unchanged and keeps the member's pasted text and choices in memory.
- AC7 (no mutation elsewhere). Given a successful save, then exactly one recipe, one version, its ingredient lines, and its steps are created and the other counted tables are unchanged (the `snapshotCounts` helper, shared with AC6); the import surface has no control leading to pantry, shopping, cooking, purchase, or sharing flows beyond ordinary navigation.
- AC8 (authorization and abuse). A table-driven test over {anonymous, expired session, no household, a member of a different household} for each procedure asserts the error code the existing `householdProcedure` returns for each case (taken from its existing tests), that the parser was never called (spy), and that counts are unchanged; forged keys are rejected by the strict schema (not ignored); a saved recipe belongs to the caller's household and is invisible to the other; with the injected clock, the 10th preview passes, the 11th is `TOO_MANY_REQUESTS`, a call after 60 seconds passes, the 5-save limit behaves the same, and one household's usage never throttles another.
- AC9 (no persistence or logging of raw input). A sentinel planted in every accepted and rejected field, including a malformed-JSON case, must appear in none of: calls to the injected logger, any `console.*` call, the serialized tRPC error (message, data, cause, stack), properties of thrown errors, any database row after a refused preview or refused confirm, or any server log line; server logs carry only a fixed event name, a duration, and a result code. In the web client the pasted text lives in component state only (no `localStorage`, `sessionStorage`, IndexedDB, URL, or cookie; `autocomplete="off"`, `spellCheck={false}`) and is cleared on Save, Cancel, and unmount. A unit test reads `playwright.config` and the import spec and asserts trace, video, and screenshot are off for the import spec; the signed-out Playwright check never contains pasted text. Platform request logging, browser extensions, password managers, and the operating system's clipboard history are outside the product's control and are listed under residual risk.
- AC10 (states). Each of the following has a test asserting a message id and role (`role="alert"` for errors, `role="status"` for progress): empty (Preview disabled with the reason attached through `aria-describedby`), loading (controls disabled, status announced), each refusal reason (asserted by message id, one id per cause, with the field and limit named), server error, too many requests, offline (simulated by a rejected fetch with a `TypeError`, pasted text kept), signed-out, expired session (text and choices kept in memory for retry), no household, and permission denied (defined as the authorization failure code of an authenticated member lacking access). The duplicate-title warning is client-side, non-blocking, matches case-insensitively among the household's own non-archived recipes, ignores archived ones, and can never reflect another household's titles.
- AC11 (no safety claim). Any preview or saved imported recipe carries no claim of safety, allergen safety, nutrition, or being checked; the preview shows the fixed notice "Imported as written. Not checked for allergens, nutrition, or food safety." and the line "Only import a recipe you created or have permission to store."; dietary tags are empty; a text test searches the surface for forbidden claim words outside those two fixed lines.
- AC12 (zero cost and no new dependency). The diff of `pnpm-lock.yaml` is empty; no native module is added; no provider, account, credential, or external terms are referenced; the secret scan over changed paths is clean; `pnpm audit --prod` is run and recorded for information only.
- AC13 (no schema). The file-list diff of `packages/database/migrations` against `main` is empty and number 0012 is unreserved.
- AC14 (shared API and rules). The procedures and Zod types live in the shared API package; the web import files import the parser, splitter, and composer only from `@smartpantry/domain`; a mobile-workspace type test asserts the procedures' input and output types with `expectTypeOf` and compiles under `tsc`.
- AC15 (accessibility). Keyboard operation, accessible names, associated and announced errors, and focus order (focus moves to the preview heading, which has `tabIndex=-1`, after Preview, asserted through `document.activeElement`, and to the first error on refusal) are component tests; axe in jsdom covers structure and names only. Contrast, visible focus, phone-width layout, and "no state relies on colour alone" are manual or Playwright checks recorded as such; any that cannot be run signed in or with a screen reader is listed as Not run and never counted as passing.
- AC16 (existing boundaries unchanged). The curated seed test and its 12 recipes, and the existing recipe, authorization, and confirmation tests, pass unchanged; imported recipes are `private` with `isPrototypeContent` false.
- AC17 (hosted verification). At Gate 6 the workflow (preview, confirm, edit with the lock, copy, cross-household denial) runs through the real API code against hosted development on a temporary household using only the synthetic fixture, with exact before and after row counts, and no migration. Until then it is Not run.

### Threat and privacy analysis

| Threat | Control | Evidence |
| --- | --- | --- |
| Stored XSS or markup injection through recipe text | Markup rejection on every stored string including confirm, plain-text storage, no HTML render path | AC4, AC1 |
| Script, `javascript:` or `data:` URL in the URL field or text | `http` and `https` only for URLs; token-start scheme refusal; URL shown as text | AC4, AC5 |
| Resource exhaustion (huge, deep, wide, repeated-key JSON) | Byte check first, depth pre-scan, counted walk, field limits, rate limit | AC3, AC8 |
| Prototype pollution | Own-property reads, refused `__proto__`, `constructor`, `prototype` keys, no merge | AC3 |
| Parser error text leaking input | Fixed messages replace `SyntaxError` and `RangeError` text | AC3, AC9 |
| Server-side fetch (SSRF) or tracking pixels via fields | No fetch path; URL never resolved; images never read | AC1, AC2 |
| Leaking pasted content from product code | Fixed-event logging, no input in errors, memory-only client state, no autofill | AC9 |
| Leaking pasted content from outside the product (hosting request capture, crash reporters, browser extensions, password managers, clipboard history) | Not controlled by the product; no new logging or reporter is added; documented honestly | R-016-7 |
| Rejected input retained | Preview and confirm keep nothing; the server is stateless between them | AC6, AC9 |
| Cross-household write or forged ownership | Household-scoped procedures, strict input schemas, server-composed provenance | AC8 |
| Unverifiable rights claim | Attestation and permission note kept visible and locked; content boundary excludes description and images; private only; stop rule | AC5, AC2, ADR 0006, R-016-1 |
| Long verbatim steps carrying expressive text | Not controlled by the product beyond limits (40 steps of at most 1,000 characters); borne by the attestation | R-016-1 |
| Stored step text later used as input to an AI feature | Imported text is untrusted data; any future AI use must treat it so | R-016-8 |
| Retention and deletion | Imported recipes follow the existing recipe archive rules and the retention item in `security-privacy.md` | R-016-9 |
| No record of who attested and when | The attestation lives only in the attribution text; recorded as a limit | R-016-2 |
| Misleading safety impression | Fixed notice; no dietary tags; no claims | AC11 |
| Double submit creating duplicates | Single-flight Save; client-side duplicate warning | AC6, AC10, R-016-4 |
| Silent alteration of directions | Over-limit refuses; nothing repaired; app step-reference syntax refused | AC3, AC4 |
| Provider, cost, or terms creep | No dependency, no network, no account | AC12 |

Data collected: the pasted text exists in browser memory and in two request bodies; the saved recipe holds only the mapped fields and the two attribution strings. A member's own recipe can be personal and is treated as private household data under existing row security.

### Decisions

| ID | Decision | Default and status |
| --- | --- | --- |
| T016-D1 | Input format: Schema.org `Recipe` JSON-LD only; the product JSON template is deferred | Decided by the PM recommendation under the founder's delegation (packet item 3 allows "and/or ... selected during Specification") |
| T016-D2 | Description and headnote are not imported | Decided (packet item 4; the creative text the Office guidance flags) |
| T016-D3 | Attribution lives in the existing `sourceLabel` and `sourceAttribution` text fields, with an `Imported.` marker; no migration | Decided; if the limits cannot carry it, stop |
| T016-D4 | Over-limit or unsafe input refuses the whole recipe; nothing is truncated or repaired | Decided |
| T016-D5 | The original URL is plain text, never a link | Decided |
| T016-D6 | Web only in this task; mobile deferred, the typed API is mobile-ready | Decided; US-2.7 stays "web only, mobile open" in `status.md`; mobile evidence Not run; the web-to-mobile parity goldens get an explicit exclusion for the import page at the web slice if that test enumerates routes (Design verifies) |
| T016-D7 | Imported recipes are private; sharing them is a future decision | Decided (ADR 0006) |
| T016-D8 | Preview and confirm are separate procedures; confirm re-parses the text; the server composes attribution | Decided |
| T016-D9 | Imported attribution is locked against removal in `recipes.update` (packet item 5), by the `Imported.` marker | Decided by the PM seat's review as the faithful reading of "remains attached"; no migration |

ADR 0006 ratifies the founder's packet (policy). The mechanics T016-D1 to D9 are the PM recommendation under the founder's delegation and are reported to the founder in the PR; none is a founder-only trigger. No open founder decision remains.

### Test plan and traceability map

- Unit (`packages/domain/test/`): `recipe-import.hygiene.test.ts` (AC4), `recipe-import.split.test.ts` (ingredient-line goldens), `recipe-import.parse.test.ts` (shapes and field map, AC2), `recipe-import.limits.test.ts` (AC3), `recipe-import.attribution.test.ts` (AC5 goldens and worst case).
- Integration (`packages/api/test/`): `recipe-import.test.ts` (AC5 lock, AC6, AC7, AC8 matrix and rate limit with an injected clock), `recipe-import.privacy.test.ts` (AC9 sentinels in logger, console, and error shapes), `recipe-import.static.test.ts` (AC1 scan with negative control, AC13, AC12 lockfile check).
- Component (`apps/web/test/`): `recipe-import-ui.test.tsx` (AC4 rendering, AC6 single-flight, AC9 client state, AC10 states, AC11, AC15 structure and focus, axe).
- End-to-end: Playwright signed-out check of the route (requires sign-in); the signed-in journey is Not run unless it can be done with the existing seeded identity.
- Mobile: type-only test (AC14).
- Hosted (Gate 6): AC17.
- Every Not-run item (signed-in end-to-end, screen-reader session, mobile, contrast and phone-width checks, hosted verification before Gate 6) is listed in the delivery record with its reason and is never counted as passing.

### Slices

W1: hygiene, normalizer, `splitIngredientLine`, and tests. W2: the JSON-LD parser, limits, attribution composer, and tests. A1: API procedures, rate limiter, attribution lock, integration and static tests. U1: web surface, component tests, Playwright signed-out check, parity exclusion. Each is one reviewable change under the 500-line stop (W1 and W2 are separate for that reason); slices merge only on a reviewed-green exact head.

## Design/Architecture (Gate 3, 2026-11-18)

Docs only. Binding where it differs from the Specification (it only adds mechanics; no criterion changes).

### Locks and baseline

- Migration: none. 0012 stays free and unreserved. API contract owner: Task 016 (the `recipes` router additions `importPreview` and `importConfirm`, the `ATTRIBUTION_REQUIRED` guard in `recipes.update`, and one optional `Context` field). Released at closure. Rollback: revert the commits; there is no stored state to undo beyond ordinary private recipes the member created.
- Baseline: `main` `8bfe1ca766663a47582a299dd3bc043541aa506d` (PR #79 merge; its `main` run is recorded in `status.md`). `pnpm audit --prod` is run and recorded at the first code slice for information only (AC12).
- Reuse: `parseRecipeAmount`, `recipeContentInput`, `createPrivate`/`writeVersion` (ingredient linking, recipe limit, row security), `householdProcedure`, the tRPC error formatter that already strips input echoes, the fixed-event `console.error` pattern of `catalog/lookup.ts`, and the recipe detail "Source:" line.

### Domain (`packages/domain/src/recipe-import.ts`, pure, no I/O, no clock)

Exports (all re-exported from `index.ts`):

- `normalizeImportText(raw: string): Result<string, HygieneRefusal>`: steps 1 to 4 of the normalization and the hygiene refusals (control, surrogate, invisible, markup, scheme), single-pass, no nested-quantifier patterns. A `HygieneRefusal` is a bare id string (the caller adds `field` and `index`); it never holds input text.
- `splitIngredientLine(line: string): { amount: string; name: string; amountRead: boolean }`: leading 1 to 4 tokens, longest first, remainder non-empty, kind other than `text`, bare `oz` and other errors give an empty amount and `amountRead: false`.
- `parseRecipeImport(text: string, opts?: { onNode?: (n: number) => void }): Result<ImportDraft, ImportRefusal>`: the check order of the Specification (bytes, first character, bracket-depth pre-scan, guarded `JSON.parse`, counted walk, field rules). `onNode` is the test seam for the counted-bound assertions; it is not used by product code. `ImportDraft` holds title, servings (number or `null`), minutes, lines (`amount`, `name`, `amountRead`), steps, author, url, a notes object (dropped duration, dropped URL, allow-listed ignored names, other-count). It is JSON-serializable and holds no ignored value.
- `composeImportAttribution(a: ImportAttestation): Result<{ sourceLabel: string; sourceAttribution: string }, AttributionRefusal>`: the only place the strings are built; refuses over-length parts; exports `IMPORT_MARKER = "Imported."` and `hasImportMarker(attribution)` for the lock.
- `buildImportRecipe(draft, edits, attribution): Result<RecipeContentFields, ImportRefusal>`: applies the member's title and servings edits (with hygiene) and returns the fields `recipeContentInput` expects (description null, dietary tags empty, no equipment, tools note null).

Every refusal id is a string constant in one exported table (`IMPORT_REFUSAL_IDS`) with member-facing wording kept in the domain beside it, so web and mobile show the same words. Wording never contains input.

### API (`packages/api/src/recipe-import.ts`, wired into `recipesRouter`)

- Inputs: `z.strictObject({ text: z.string().max(102400), attestation: z.enum(["own","permission"]), sourceTitle, author, url, permissionNote, title, servings })` with the typed fields optional and length-bounded; the confirm input is the same object. Neither extends `recipeContentInput`.
- Order inside each procedure: `householdProcedure` (authentication and household) then `limiter.check(householdId)` then the domain call. A refusal maps to `TRPCError("BAD_REQUEST", message = id + optional ":field:index")`, the existing convention (`AMOUNT_...:n`); rate limit maps to `TOO_MANY_REQUESTS`.
- `importPreview` returns `{ draft, attribution, flags }` or throws the refusal; no database call. `importConfirm` re-parses, builds the recipe fields, and calls `createPrivate` with them; it returns `{ id }`.
- Limiter: `createImportLimiter({ now, limits })` in the API package, module-level instance, sliding one-minute window per `householdId` and kind, injectable clock and limits through a new optional `Context.recipeImport?: { now?: () => Date; limits?: Partial<{ previewsPerMinute: number; savesPerMinute: number }> }` (same pattern as `Context.catalog`); expired windows are pruned on each call so memory stays bounded.
- Logging: one fixed event helper (`recipe-import: <event>`), where event is one of `preview_ok`, `preview_refused`, `save_ok`, `save_refused`, `rate_limited`; no duration or code is added beyond that. It writes only the event name via `console.error` as the catalog helper does. No other logging exists in the module; a static test (AC1/AC9) forbids `console` use except through the helper.
- `recipes.update` guard: after loading the current version, if `hasImportMarker(current.version.sourceAttribution)` then `content.sourceLabel` must be non-empty and `hasImportMarker(content.sourceAttribution)` must hold, else `TRPCError("BAD_REQUEST", "ATTRIBUTION_REQUIRED")` before any write. No other behavior of `update` changes.
- Authorization model: no new table. Row security on `recipes`/`recipe_versions`/lines/steps is unchanged; the new procedures write only through the existing household-scoped transaction; anonymous and expired sessions are denied by `requireActiveSession` (`UNAUTHORIZED`), no household by `resolveHouseholdAccess` (`FORBIDDEN`/`NO_HOUSEHOLD`); there is no id input, so cross-household access by id does not exist.
- Request size: the Zod `.max(102400)` and the domain byte check bound the processed text; the platform's own request limit (not under the product's control) bounds what is read. The tRPC route handler sets no lower limit; Design finds no Next.js body setting to change.

### Web (slice U1)

- Route `apps/web/app/recipes/import/page.tsx` (server page with `requireSession`, as `recipes/new`), component `apps/web/components/recipe-import.tsx` (client). A link "Import a recipe" is added next to "New recipe" on the library.
- State is `useState` only: text, attestation, typed fields, preview, status. Textarea has `autoComplete="off"`, `spellCheck={false}`; text is cleared on Save success, Cancel, and unmount. The duplicate-title warning compares the preview title with the `recipes.list({ scope: "mine" })` data the library already loads (loaded on the import page once; archived are excluded by that query).
- Single-flight Save uses an in-flight ref plus `aria-disabled`; the label becomes "Saving..."; success routes to the new recipe's detail page. Messages are looked up by refusal id from the domain wording table; the status region is `role="status"`, errors `role="alert"` associated with the field by `aria-describedby`; focus moves to the preview heading (`tabIndex={-1}`) after Preview and to the first error on refusal.
- Mobile parity goldens (`mobile-parity.test.tsx`) import named components and do not enumerate routes, so no exclusion entry is needed; Design records that and U1 re-checks it.

### Failure modes

| Failure | Behavior |
| --- | --- |
| Refused input (any id) | BAD_REQUEST with a stable id; nothing written, nothing kept, input never echoed |
| Rate limit | `TOO_MANY_REQUESTS`; the web shows wording and keeps the text in memory |
| Recipe limit reached on Save | the existing create error; counts unchanged; text kept |
| Network failure or offline | the client's existing network-error state; text kept |
| Session expiry between preview and save | `UNAUTHORIZED`; text and choices kept for retry after sign-in |
| Server restart between calls | none: the server is stateless between preview and confirm |
| Parser crash | cannot reach the member: every domain call is inside the procedure's existing error handling, which maps an unexpected error to a generic internal error with no input |

### Test seams and evidence

`onNode` counter (AC3); `Context.recipeImport.now` and `limits` (AC8); logger spy on `console.error` and `console.*` (AC9); `snapshotCounts(tx, tables)` helper in `packages/api/test/support` with the table list read from the Drizzle schema exports (AC6/AC7); the existing `createCaller`, `createTestDb`, and `createAuthUser` helpers; component tests with a mocked tRPC client as in `recipes-ui.test.tsx`; static scanners with negative controls (AC1). Evidence types follow `quality-strategy.md`.

### QA testability confirmation

Each of AC1 to AC17 maps to a file in the Specification test plan, a seam above, or a Not-run item with its reason; QA confirms this at the Design review. The one criterion that cannot be fully local (AC17) is stated as Gate 6 evidence.

### Design corrections after the Gate 3 reviews (binding; they override the Design text above)

QA testability and Technical Lead reviews of the first Design draft were both PASS WITH CHANGES (no Specification change, no founder trigger). The Technical Lead ran a probe against the real `parseRecipeAmount` and found that the first splitter rule misparsed common lines. Corrections:

1. **`splitIngredientLine` (replaces the rule above).** Before parsing, map the vulgar fractions (`½ ¼ ¾ ⅓ ⅔ ⅛ ⅜ ⅝ ⅞`) to ASCII (`1/2`; `1½` becomes `1 1/2`); the stored amount is the mapped text, which re-parses in `prepareLines`. Then, on the first 4 whitespace-separated tokens: (a) try candidates of 4, 3, then 2 tokens; if any returns `ambiguous_unit` (bare `oz`), stop with an empty amount, the whole line as the name, and `amountRead: false`; (b) otherwise accept the first candidate whose kind is `exact` or `range`; (c) otherwise accept a count only as a bare single number token (never a number plus words, so `3 medium ripe bananas` is amount `3`, name `medium ripe bananas`, and `1 large egg` is amount `1`, name `large egg`); (d) if the accepted amount would leave an empty remainder (`1 cup`) or nothing qualifies (`(14 oz) can tomatoes`, `salt to taste`), the amount is empty, the whole line is the name, and `amountRead` is false. Goldens include every line in the probe: `1 1/2 cups flour`, `2-3 tbsp honey`, `3 eggs`, `1 large egg`, `1 red onion`, `½ cup milk`, `8 oz cream cheese`, `1 cup`, `(14 oz) can tomatoes`, `salt to taste`, `1 pinch salt`.
2. **Confirm validates through the schema.** `importConfirm` builds the exact `Content` shape (`dietaryTags: []`, `description`, `toolsNote`, `equipment` absent or null) and runs `recipeContentInput.safeParse` on it; a failure maps to the fixed id `IMPORT_INVALID` with no Zod message and no input. This keeps `stepRefsValid`, the control-character refinements, and the existing caps authoritative; a test posts a step containing `{i99}` and expects refusal. A domain test asserts the domain limits equal those caps.
3. **No parser leak.** Each procedure wraps the domain call in try/catch and rethrows a fixed `TRPCError("INTERNAL_SERVER_ERROR", "IMPORT_FAILED")` with no `cause`; a test stubs the parser to throw an error carrying a sentinel and asserts the serialized error is clean. (tRPC's formatter keeps `shape.message`, so an unwrapped throw would reach the client.)
4. **Write helpers extracted.** A1a moves `createPrivate`, `writeVersion`, and `prepareLines` from `recipes.ts` unchanged into `packages/api/src/recipe-write.ts` (behavior-identical, existing recipe tests unchanged) so `recipe-import.ts` imports them without a cycle. The import procedures are defined as an object in `recipe-import.ts` and spread into `recipesRouter`.
5. **Limiter shape.** One module-level `Map` keyed by `householdId` and kind; `check(householdId, kind, now, limits)` takes the clock and limits per call from `Context.recipeImport`; `resetImportLimiterForTests()` is exported; windows are pruned on each call (a clock that moves backwards only delays pruning). Counting happens in memory before parsing, so it survives a rolled-back `BAD_REQUEST` transaction; a test proves the 11th call after refused calls is limited. Tests use a fresh household each.
6. **Byte limit.** The Zod `.max()` is set to 307,200 UTF-16 units (3 bytes per unit worst case) so it never rejects text that the 102,400-byte domain check would accept or reports a different reason; the domain check refuses with the id `TOO_LARGE`. Tests cover 102,400 and 102,401 ASCII bytes and multibyte text at both sides.
7. **Counters.** `onNode(kind, n)` reports `"node"` (Recipe walk) and `"graph_member"` separately, so "50 passes, 51 refuses" and "5,000 passes, 5,001 refuses" are asserted on counts, not only outcomes.
8. **AC9 wording.** There is no injected logger. AC9 is read as: spies on `console.*` (the module logs only through the one event helper, event name alone, no duration or code), the serialized tRPC error, thrown error properties, and database rows. Sentinels are values; strict-schema errors can echo unknown key names, so key names are not treated as sensitive (the forged-key test asserts rejection, not silence).
9. **Preview database use.** Reword: `importPreview` reads and writes no recipe, pantry, shopping, or cooking table; `householdProcedure` still reads membership. `snapshotCounts` stays unchanged.
10. **Update guard.** It runs after the `ARCHIVED` check and after `loadContent(current)`, before `prepareLines` and the unchanged-content comparison. It treats a null, undefined, or whitespace-only label and a null or missing attribution as removal. Tests: null, empty, whitespace-only, and omitted label refused; marker removed refused; only the wording after the marker changed succeeds; no write happens on refusal; a recipe without the marker is unaffected.
11. **`snapshotCounts`.** The helper names `recipes`, `recipe_versions`, `recipe_ingredients`, `recipe_steps`, `recipe_equipment`, `pantry_items`, `inventory_events`, `shopping_list_items`, `shopping_add_requests`, `cooking_records`, and `cooking_deductions`, asserts the list is non-empty, and a drift guard fails if the schema exports a table that is in neither the list nor a documented exclusion list.
12. **AC1 scanner.** It strips comments and string literals before matching, matches identifiers and calls by word boundary (`fetch` followed by an open parenthesis, `XMLHttpRequest`, `navigator.clipboard`, and so on), so the page wording "nothing is fetched" and identifiers such as `refetch` and `prefetch` do not match, resolves type-only imports like runtime imports, and keeps its negative control. The web tRPC client file stays the one listed exemption.
13. **Web mapping (U1).** `toScreenError` in `apps/web/lib/trpc-client.ts` gains one new `ScreenError` kind for import refusals that carries the refusal id, plus `TOO_MANY_REQUESTS` and `ATTRIBUTION_REQUIRED`; any non-id message (for example a Zod message) falls back to a generic validation wording. The shared recipe form shows the `ATTRIBUTION_REQUIRED` reason next to the Source and Attribution fields (kept at `maxLength` 120 and 300), so an imported recipe is never unfixable and unexplained. U1 adds the "Import a recipe" link next to "New recipe" in `recipe-library.tsx`.
14. **Slices (replace the Specification list).** The 500-line stop counts all added lines including tests. W1 hygiene and normalizer; W1b splitter and goldens; W2a parser, limits, counters; W2b composer, wording table, `buildImportRecipe`; A1a extraction of the write helpers plus the update guard and its tests; A1b procedures, limiter, privacy and authorization tests, static scanner; U1a page and component; U1b component tests, Playwright signed-out check, type test, `toScreenError`. Any slice that would exceed 500 lines is split again before review.

### Gate 3 decision on ADR 0006

No change. The Design adds mechanics only; the policy stays as the founder's packet recorded it.

### Design obligations carried to Implementation

W1 and W2 are separate changes. The first code slice records the `pnpm audit --prod` output for information. Each slice stays under 500 added lines or stops. The `recipes.update` guard ships with A1 and the existing recipe tests must pass unchanged.

## Implementation record

Gate 3 Design/Architecture PASSED on merge of PR #80 (`aad428c98da2d74cd7140a8628160d002306eec2`; PR check `verify` success at exact head `b4b9f24a556b1a5c5f8581a8080b322d609b21ff`; QA testability and Technical Lead reviews applied). Main run for `aad428c` is recorded in `status.md`.

### Slice W1: hygiene and normalizer (2026-11-18)

`packages/domain/src/recipe-import-text.ts` exports `normalizeImportText` (NFC, single-pass entity decode of the five named entities, NBSP, whitespace collapse, trim; refusals `HYGIENE_CONTROL`, `HYGIENE_SURROGATE`, `HYGIENE_INVISIBLE`, `HYGIENE_MARKUP`, `HYGIENE_SCHEME`; refusals carry an id only, never input). `packages/domain/test/recipe-import.hygiene.test.ts`: 44 tests (normalization, no double decode, `&lt;`/`&gt;` literal, 28 refusal cases, every invisible code point and its edges, token-start scheme rule, no input in refusals, 100,000-space and 25,000-entity runs). Local: `pnpm check` passes, domain suite 25 files and 644 tests pass. Review (Technical Lead, APPROVE WITH CHANGES) applied: Arabic letter mark U+061C added to the invisible set; every code point of every listed range and the points just outside are tested; only space, tab, CR, and LF collapse (other Unicode spaces pass through); whitespace-only input returns an empty string, so callers must enforce non-empty fields; token-start scheme limits pinned as accepted by design; `HygieneRefusal` is a bare id and callers add field and index. Tooling note for later slices: the characters in the invisible set are built from code points, not escape sequences, so the source holds no invisible characters.

### Slice W1b: ingredient-line splitter (2026-11-18)

Slice W1 merged as PR #81 (`ea1108077186a8ed7f49180125385cc381395e77`; PR check `verify` success at exact head `8c93d50e3068b9e7ddf9a298e9f22f467911888f`; Technical Lead code review APPROVE WITH CHANGES, applied). Main run 44338517528 for the Design merge `aad428c` succeeded.

`packages/domain/src/recipe-import-split.ts` exports `splitIngredientLine` per the Design correction, with two refinements found by the goldens and recorded here (they bind): (1) a number followed by words is never part of the amount, for ranges as well as counts (`2 to 3 cloves garlic` is amount `2 to 3`, name `cloves garlic`); (2) `amountRead` is false only when the line contains a number (or a vulgar fraction) that could not be read, so a line with no number at all (`salt to taste`, `fresh basil`) has an empty amount and `amountRead` true (nothing to read, nothing to fix). `packages/domain/test/recipe-import.split.test.ts`: 29 tests, goldens for every probe line plus vulgar fractions (`1½`, `11¼`, `⅓`), amounts re-parsing with `parseRecipeAmount`, original-line name on failure, and a 50,000-character line. Technical Lead code review (APPROVE WITH CHANGES, no High) applied: only the tokens consumed into the amount are rewritten and the name is cut from the original text (fractions in the name are untouched and the name cannot grow); `amountRead` is false whenever the line contains a number (or vulgar fraction) anywhere but no amount was read from its start (so `Kosher salt (about 1 tsp)` and `2% milk` are flagged, `salt to taste` is not); a parenthetical after a read amount stays in the name (`1 (14 oz) can tomatoes` is amount `1`); a unit the amount grammar does not know (`1 T oil`, `2 c flour`) stays at the start of the name unflagged, a documented limitation the preview makes visible; `2 cups plus 2 tbsp flour` reads only `2 cups`; the input must already be normalized. Each of these is pinned by a test.

### Slice W2a: structural checks (2026-11-18)

Slice W1b merged as PR #82 (`109969e182b68223c4ca26dc59b4fec811c0f010`; PR check `verify` success at exact head `f6bfbacebad18f8636797a0f80834f2a772d2f7a`; Technical Lead code review applied). Main run 44340936649 for the W1 merge succeeded.

The first full parser came to 742 added lines, over the 500-line stop, so it was split before review (slice names after the Design list: W2a structural, W2b field map, W2c composer and builder). W2a: `packages/domain/src/recipe-import-select.ts` exports `IMPORT_LIMITS`, `selectImportRecipe` (bytes, first character, bracket-depth pre-scan, guarded `JSON.parse`, recipe selection among object, one-element array, and `@graph`, and the counted walk with forbidden keys), the refusal and option types, and the `onNode` test seam. `packages/domain/test/recipe-import.select.test.ts`: 16 tests (shapes, web page and non-data refusals, bytes at the limit and one past including multibyte, depth 10 and 11, nodes 5,000 and 5,001 asserted on the counter, graph members 50 and 51 asserted on the counter, non-recipe graph members not walked, forbidden keys, no input echoed, determinism). Depth is counted with the root as depth 1, so nine arrays wrapped inside the recipe object reach depth 10. Technical Lead code review (APPROVE WITH CHANGES, no High) applied, and these decisions bind: a top-level array is examined shallowly, two or more recipes give `MANY_RECIPES`, one recipe among other elements gives `ARRAY_NOT_SINGLE` (the spec says an array of exactly one element), a `@graph` inside an array gives `GRAPH_IN_ARRAY`, zero gives `NO_RECIPE`, and only prefixed forms ending in `:Recipe`, `/Recipe`, or `#Recipe` give `UNSUPPORTED_TYPE` (a type such as `MyRecipe` is just another type); when a forbidden key and bulk both occur, the first one found in walk order wins (pinned by a test); the parser is never reached for too-deep or too-large input (asserted with a spy on `JSON.parse`); bytes are tested for 2-, 3-, and 4-byte characters and a BOM. Local: `pnpm check` passes; domain suite 689 tests pass. W2b (field map, `parseRecipeImport`) was built and held for the next change.

### Slice W2b: field map and `parseRecipeImport` (2026-11-18)

Slice W2a merged as PR #83 (`d37f8514b431ffe38865d1c9def59ed720e028f4`; PR check `verify` success at exact head `1b2ac3d3a8ae00fe45423aa8fbd4392e9fea8953`; Technical Lead code review applied). Main run 44343436085 for the W1b merge succeeded.

`packages/domain/src/recipe-import.ts` exports `parseRecipeImport` and the `ImportDraft` and `ImportLine` types: it runs `selectImportRecipe` and then the field map of the Specification (title, yield, hours-and-minutes durations, ingredient lines through `splitIngredientLine`, instruction forms including `HowToStep` and one level of `HowToSection`, author, plain-text http/https URL, allow-listed ignored names and an "other" count). Hygiene applies to every stored string and refusals name only the field and position. One refinement found while building it binds: the 2,000-character per-string limit applies to every mapped string except a single instructions string, which may be up to 41,000 characters because it is split into steps that are each limited to 1,000. `packages/domain/test/recipe-import.parse.test.ts`: 22 tests (field map and sentinel exclusion, yield, duration, author, URL, instruction forms and refusals, flagged lines, hygiene, ingredient, step, and title limits, no input in refusals, determinism). Technical Lead code review (APPROVE WITH CHANGES, no High) applied, and these decisions bind: a dropped URL is noted whenever `url` or `mainEntityOfPage` is present and unusable (any type); a URL must have a host right after the scheme and no whitespace anywhere (padded addresses are refused, not trimmed), an uppercase scheme is kept as typed, and a `&amp;` in a query drops the URL (the preview says so); hostile URLs are dropped with the note while a hostile author, title, line, or step refuses the recipe; "first string of an array" means the first string element; a `HowToSection` that also carries `text` is refused; a single instructions string over 41,000 characters is refused with `FIELD_TOO_LONG` on the step field (the 41,000 exception to the 2,000 string limit binds in the field map and AC3). Tests: 22.

### Slice W2c: attribution composer and recipe builder (2026-11-18)

Slice W2b merged as PR #84 (`972662251b271de1937a4b1d35011fc4a35e03c7`; PR check `verify` success at exact head `78bdf78eed16b78c7badffdd44215e1c52418931`; Technical Lead code review applied). Main run 44343436085 (W1b merge) and 44346711090 (W2a merge `d37f851`) succeeded.

`packages/domain/src/recipe-import-build.ts` exports `composeImportAttribution` (the only place the attribution strings are built; `own` and `permission` goldens; the worst case is exactly 290 characters; hygiene on every typed part; the original address is checked by the same rule as imported addresses), `hasImportMarker` and `IMPORT_MARKER` (for the `recipes.update` lock), `buildImportRecipe` (applies the member's title and servings edits and returns exactly the fields the recipe model takes, with description, tools note, dietary tags, and equipment empty), and the shared types. The member-facing wording (`IMPORT_WORDING`, `describeImportRefusal`, the two fixed notices) was split out to slice W2d to stay within the 500-line stop (the reviewed code and its tests are built and held). Added ids: `ATTESTATION_REQUIRED`, `SOURCE_TITLE_REQUIRED`, `NOTE_TOO_SHORT`, `URL_INVALID`, `SERVINGS_REQUIRED`, and the API-level `ATTRIBUTION_REQUIRED`, `TOO_MANY_REQUESTS`, `IMPORT_INVALID`, `IMPORT_FAILED`. `packages/domain/test/recipe-import.build.test.ts`: 15 tests. Technical Lead code review (APPROVE WITH CHANGES, one High) applied, and these decisions bind: the composer and builder never throw on wrong-typed or inherited input (an unknown attestation kind is `ATTESTATION_REQUIRED`; fields are read as own string properties only); blank or entity-only optional parts are omitted; a hostile typed part is refused by hygiene before its own check (so `javascript:` in the original address is `HYGIENE_SCHEME`, `ftp://` is `URL_INVALID`); the note is measured after normalization (10 to 80), and one trailing period is dropped so the sentence has one; a padded address is refused (clients trim before sending); refusals are typed `BuildRefusal` and the added ids are `ImportBuildRefusalId`; `IMPORT_ATTRIBUTION_LIMITS` is exported for client counters. Local: `pnpm check` passes.

### Slice W2d: member-facing wording (2026-11-18)

Slice W2c merged as PR #85 (`e7b0d327eefe690f0476dd66e57cb8ca34c98ca5`; PR check `verify` success at exact head `687c5488b183fc0e2f75cf29f7a7601119fa82a9`; Technical Lead code review applied). Main run 44348648530 for the W2b merge succeeded.

`packages/domain/src/recipe-import-wording.ts` exports `IMPORT_WORDING` (one plain sentence for each of the 39 refusal and API ids, a total `Record` so a new id without wording fails to compile), `describeImportRefusal` (adds a member label and position, and the limit for a too-long value), and the fixed notices `IMPORT_NOTICE` and `IMPORT_RESPONSIBILITY`. `packages/domain/test/recipe-import.wording.test.ts`: 5 tests (no input or safety claim, coverage, labels and limits, braces only where the sentence names the syntax, the fixed notices). The domain work for Task 016 is complete with this slice; the next slices are the API (A1a, A1b) and the web (U1a, U1b).

### Slice A1a: write-helper extraction and the attribution lock (2026-11-18)

Slice W2d merged as PR #86 (`5a87fcce21c355e7516116edc128e1f6a54cbfed`; PR check `verify` success at exact head `1c1d628533c752ae67e24c0cb7c0d7bc7ea75a8c`). Main run 44351191660 for the W2c merge `e7b0d32` succeeded.

`packages/api/src/recipe-write.ts` now holds `prepareLines`, `writeVersion`, `createPrivate` (with the `Content` and `Access` types and `fail`), moved unchanged out of `recipes.ts` (behavior-identical; the existing recipe tests pass unchanged). `recipes.update` gained the Design guard, placed after the `ARCHIVED` check and after the current version is loaded, before any write: when the current version's attribution starts with the marker, a blank, null, or omitted label, or an attribution without the marker first, is refused with `BAD_REQUEST` / `ATTRIBUTION_REQUIRED`. `packages/api/test/recipe-import-lock.test.ts`: 15 tests (Technical Lead code review APPROVE, optional tests added: an unchanged re-save is `changed:false` and an equipment-only change succeeds; nine refusal forms each leaving the recipe at version 1, wording-only changes as version 2, the lock on later versions, an unmarked recipe unaffected, copy carries and is locked, an archived recipe reports `ARCHIVED` first). Local: `pnpm check` passes; `pnpm test` passes for domain (729), database (171), api (559 and 1 skipped), web (342).

### Slice A1b: import procedures, limiter, wiring (2026-11-18)

Slice A1a merged as PR #87 (`36533ae1a7db0507b1f268b545f76c868aabedfb`; PR check `verify` success at exact head `608247277fe38a43f0b69202563ff8b6d622d3c5`; Technical Lead code review APPROVE, optional tests added). Main run 44353412165 for the W2d merge succeeded.

`packages/api/src/recipe-import.ts` adds `recipes.importPreview` and `recipes.importConfirm` (household procedures, mutations, `z.strictObject` inputs that do not extend `recipeContentInput`): both parse the pasted text on the server; preview returns the draft, the exact attribution strings or the reason they are not ready, and why saving is not yet possible (no database table read or written); confirm parses again, composes, builds, validates through `recipeContentInput.safeParse` (a failure is `IMPORT_INVALID`), and creates one private recipe through the extracted `createPrivate`. Order: authentication and household, then the rate limit, then parsing. Refusals are `BAD_REQUEST` with `ID[:field[:index]]`; any unexpected failure is `INTERNAL_SERVER_ERROR` / `IMPORT_FAILED` with no cause; logging is one event name through one helper (`preview_ok`, `preview_refused`, `save_ok`, `save_refused`, `rate_limited`, `failed`). `packages/api/src/recipe-import-limiter.ts`: a module-level sliding one-minute window per household and kind (10 previews, 5 saves), clock and limits injected through the new optional `Context.recipeImport`; a refused call is not recorded; entries older than the window are pruned. The preview takes the attestation as optional so the web can show the data and prefill author and address before the member has chosen. `packages/api/test/boundary.test.ts` registers both procedures (signed-out, expired session, and no household denied for every procedure). `packages/api/test/recipe-import.test.ts` and the shared `test/support/snapshot-counts.ts` helper: preview writes nothing; confirm creates exactly one recipe, one version, its lines and steps and changes no other counted table; own and permission goldens; edits; forged and unknown keys rejected by the strict schema; hostile content posted straight to confirm refused with counts unchanged. The rate-limit, catch-all, guard, privacy, and static-scan tests (A1c) are built and held for the next change to stay within the 500-line stop; the limiter was probed by the reviewer (window edges 59,999 and 60,000 ms, refused calls not recorded). Technical Lead code review (APPROVE WITH CHANGES, no High) applied as records: the limiter runs after the shape parse of the input (unknown keys, wrong types, and text over 307,200 characters are refused by the schema first and are not counted; the domain parser is after the limiter, and a refused domain parse is counted), so the Specification's "before parsing" means before the domain parser; schema-level messages are a JSON dump of issues that can name a client-sent key or type but never a value, so clients treat any message that is not a known id as a generic invalid request; idle limiter keys stay in memory until restart (R-016-3, accepted); `servings` is bounded by the domain (`SERVINGS_REQUIRED`), not the schema; the `IMPORT_INVALID` path is tested in A1c. Local: `pnpm check` and `pnpm test` pass; `pnpm-lock.yaml` and the migration set unchanged.

### Slice A1c: guard, privacy, and static-scan tests (2026-11-18)

Slice A1b merged as PR #88 (`fb915eacfd7cbe484e141114e4a9aeffb2e77e1a`; PR check `verify` success at exact head `9694e783d3931a9a98287b4aa693e6af6d3030e9`; Technical Lead code review applied). Main run 44355584203 for the A1a merge succeeded.

Tests only, no product code. `recipe-import.guard.test.ts`: denial matrix for both procedures (anonymous `UNAUTHORIZED`/`SIGNED_OUT`, expired `UNAUTHORIZED`/`SESSION_EXPIRED`, no household `FORBIDDEN`/`NO_HOUSEHOLD`) with an unparseable body to prove denial comes before parsing, household isolation of a saved recipe, the rate limit with the injected clock (10th preview passes, 11th refused, 59,999 ms still refused, 60,001 ms passes; another household not throttled; 5 saves; refused saves count; previews and saves separate), production defaults when nothing is injected, and the schema guard (`expectNoUnlistedTables`, restored in the snapshot helper); counts are unchanged after every denial. `recipe-import.privacy.test.ts`: sentinels in seven refused inputs and in typed parts appear in no console call, no serialized error, and no recipe row; an accepted import logs only `recipe-import: preview_ok` and `save_ok`; an unexpected failure is `IMPORT_FAILED` with no cause and only `recipe-import: failed` logged; a recipe the shared schema rejects is `IMPORT_INVALID` with nothing saved. `recipe-import.static.test.ts`: the AC1 scan over the import files and their relative imports (pre-existing shared modules excluded and named), done on the TypeScript syntax tree (the `typescript` dev dependency already in the lockfile) so comments, string contents, regex literals, and template expressions cannot blind it, with 20 planted negative controls (including a regex literal holding quotes before a `fetch`, a `fetch` inside a template, `const f = fetch`, dynamic `import()`, `require`, `export * from`, and `console["error"]`), console use limited to the one helper, and the migration set pinned (AC13). Review (QA, APPROVE WITH CHANGES, no High) applied: the first text-based scanner could be blinded by a regex literal containing a quote (latent, not live) and was replaced; typed-part sentinels are now each refused by their own part with the exact id asserted, and preview reports the same refusal as data; refused-input tests assert the exact refusal id; the leak check scans every public table; the production default limits are exercised. Not changed: no parser spy (denial before parsing is shown by an unparseable body returning the access error and unchanged counts); the lock-follows-imported-recipe case is covered in A1a's lock tests.

### Slice U1a: web surface (2026-11-18)

Slice A1c merged as PR #89 (`07bc56ab85b859ee36f7f370c3735d9d109744d2`; PR check `verify` success at exact head `536f786fb746c08e260a0b56e4686f9da54b0ffa`; QA review applied). Main run 44358588567 for the A1b merge succeeded.

`apps/web/app/recipes/import/page.tsx` (server page with `requireSession`, as `recipes/new`) and `apps/web/components/recipe-import.tsx`: a paste area (`autoComplete="off"`, `spellCheck={false}`, hint text with the responsibility line and "nothing is fetched"), a two-way attestation radio group, source fields for the permission case (author and address are prefilled from the first preview and editable), a Preview button that is `aria-disabled` with its reason attached by `aria-describedby`, and a preview section whose heading takes focus: the fixed notice, editable title and servings, the duplicate-title warning (client-side, against the member's own recipe list, non-blocking), ingredient and step lists, lines flagged "amount not read; fix after saving in Edit", the exact attribution strings, what was not imported (allow-listed names and a count of other fields), and a Save button that is disabled with a reason until a preview of exactly the current inputs exists. Save is single-flight (an in-flight ref), clears the pasted text, and routes to the new recipe. State is component state only; the text is cleared on save and on unmount. `apps/web/lib/trpc-client.ts` adds a `ScreenError` kind `import` for any message of the form `ID[:field[:index]]` that is a known import id (including `ATTRIBUTION_REQUIRED` and `TOO_MANY_REQUESTS`), so the shared recipe form shows the lock reason without change; any other message stays generic. `error-message.tsx` renders it with the shared wording. `recipe-library.tsx` links to the page. `apps/web/test/recipe-import-ui.test.tsx`: 3 tests (empty state and axe, preview then single save, Save stays available after author and address are prefilled). Technical Lead review (APPROVE WITH CHANGES, one High) applied: the preview is keyed on the values after prefill (the first version made Save stale after any prefill, found by review), title and servings reset when the pasted text changes, every input has autofill off, the error wrapper no longer double-announces, the meaningless unmount reset is gone, servings points at its reason, the title is sent trimmed, and two ignored-field labels read "nutrition facts" and "diet labels" (a negative statement; the U1b word test allows exactly these). Not changed: the build refusal from the preview is not shown before Save (the server refuses with the same wording), and the dynamic duplicate-title status stays. The refusal-keeps-text, changed-input-blocks-Save, and no-carry-over (title and servings reset on a new paste) tests move to U1b. The full component test set, the Playwright signed-out check, and the mobile type test follow in U1b. Local: `pnpm check` and the web suite pass. The mobile parity goldens do not enumerate routes, so no exclusion is needed.

### Slice U1b: web component tests, Playwright, mobile type test (2026-11-18)

Slice U1a merged as PR #90 (`1122c601429f8dab871dca45fc63ce0663c30c21`; PR check `verify` success at exact head `395f0901bbaf398a1a4f331eac23cd9d36b4106f`; Technical Lead review applied). Main run 44361384362 for the A1c merge succeeded.

Tests only. `apps/web/test/recipe-import-ui.test.tsx` now has 18 tests: the three from U1a plus no carry-over of title and servings, Save blocked by a changed input or unusable servings (with the reason attached), nine failure states each shown in plain words with the pasted text kept and a retry working (a web page, a field problem with its position, too many tries, the attribution lock, an expired session, signed out, no household, offline, an unknown server message as a generic problem), a refused Save keeping the text and the preview, hostile text rendered as text with no element created (`script`, `img`, `svg` absent), the duplicate-title warning (case-insensitive, non-blocking), no browser storage or cookie use, and no claim words outside the two fixed lines and the not-imported line. `apps/web/test/recipe-import-config.test.ts`: the Playwright config turns no trace, video, or screenshot on (with a control that the pattern fires), and the only spec holds no pasted recipe text. `apps/web/e2e/signed-out.spec.ts`: `/recipes/import` redirects a signed-out visitor, and both procedures answer an anonymous request with 401. `apps/mobile/test/recipe-import-types.test.ts`: compile-time equality checks on the procedures' input and output types, run by the mobile typecheck and Jest. Local: `pnpm check` and `pnpm test` pass; `pnpm --filter @smartpantry/web e2e` 24 passed on the second run (the first run stopped at `next build` with a security-advisory notice for the installed Next.js version, the known F9 risk; the build succeeded on retry and nothing was upgraded).

## Review record (Gate 2, 2026-11-17)

Three independent fresh-session reviews of the first draft, all PASS WITH CHANGES, no stop condition. Dispositions in this corrected record:

- Technical Lead (16 findings): ingredient-line splitter added (W1); confirm re-parses the text and never trusts preview content; strict inputs and a dedicated confirm schema; scheme rule changed to token start; single-pass entity decoding with a double-decode test; markup, invisible, surrogate, and member-typed-field hygiene extended; node counting redefined to the selected Recipe with shallow graph handling and a 5,000 limit; depth pre-scan and fixed parser-error messages; `HowToSection` flattening, text-less steps refused, `{iN}` refused; duplicate-title warning moved to the client; type edge cases and the bytes limit fixed; rate-limiter placement and injectable clock; AC5 static check made concrete; W1 split to respect the 500-line stop.
- QA/testability (19 findings): AC3 changed from time budgets to counted bounds with a seeded table-driven generator; AC1 static scope named with a negative control; AC9 given exact observation points and a malformed-JSON case; AC8 made a table-driven matrix with an injected clock; AC2 serialization check; AC4 double-decode and component-injection method; AC5 arithmetic recomputed (the first draft's note limit of 90 gave 300 plus the marker and is now 80, worst case 290); AC6 and AC7 shared `snapshotCounts` and single-flight observables; AC10 roles and message ids; AC12 gated on an empty lockfile diff; AC13 and AC16 concrete checks; AC15 and AC9 manual and config items split; AC17 added; traceability map added.
- Portfolio PM seat (11 findings): attribution lock added (T016-D9) so packet item 5 is not weakened, with a recipe-export follow-up (F-016-1); confirm hygiene fixed; legal-gate citation and wording corrected in ADR 0006 and `open-questions.md`; step-length rights exposure and U.S.-only scope added to the risks; preview-read contradiction removed; threat table extended; mobile deferral governed (T016-D6, R-016-6); sibling docs updated (`phase-2-plan.md` Q-IMPORT, `open-questions.md`); ADR 0006 scope of ratification stated; ignored-value wording clarified; Gate 6 line added.

## Delivery record

```text
- Gate: 3 Design/Architecture (drafted; Gates 1 and 2 PASSED with PR #79)
- Roles held: Delivery Lead and Product/UX Designer by this session; Technical Lead, QA/testability, and Portfolio PM-seat reviewers were separate fresh sessions
- Locks (migration number, API contract owner): migration none (0012 free, not reserved); API contract owner Task 016, claimed at Design
- Migration class (A or B) and delegation: no migration planned. Not delegated: any hosted migration is a stop and goes to the founder
- Decisions: T016-D1 to T016-D9; founder packet items 1 to 8
- Gate log: see status.md
- Traceability (AC -> evidence): the test-plan map above; the final matrix is filled at Implementation and QA
- Findings: Review record above
- Hosted verification, browser record, and cleanup: Gate 6 required (API touched); Not run
- Portfolio PM audit: Gate 2 review recorded above; closure audit pending
- CI: see status.md
- Follow-ups and residual risks:
  F-016-1 any recipe export or account export must carry the attribution text (precondition of that future task).
  F-016-2 mobile import (backlog, after web evidence).
  R-016-1 the attestation is unverifiable; the product cannot stop a member storing content they should not; imported steps are verbatim (up to 40 steps of 1,000 characters), so long narrative steps are the residual rights exposure, borne by the attestation; mitigations are the content boundary, private-only storage, visible and locked attribution, and ADR 0006.
  R-016-2 provenance is text, not a structured field, and has no actor or time record; a member can still type similar text into a new manual recipe; a future sharing task must add a structured provenance field (its own migration) before any sharing of imported recipes.
  R-016-3 the rate limit is in process and per instance.
  R-016-4 a repeated Save across tabs can create duplicate recipes (archivable).
  R-016-5 the legal posture is a product policy, based on U.S. guidance only (other jurisdictions are not assessed), not a legal opinion; legal review is a public-launch gate (`open-questions.md`).
  R-016-6 mobile import is deferred (T016-D6).
  R-016-7 content outside the product's control (platform request capture, browser extensions, password managers, clipboard history) cannot be excluded.
  R-016-8 stored imported text is untrusted input to any future AI feature.
  R-016-9 retention and deletion follow existing recipe rules; no dedicated deletion path for imports.
```

## Claude implementation prompt

```text
Implement only this task, one slice at a time, only after its gate has passed. First read CLAUDE.md,
docs/00-index.md, docs/delivery/status.md, this file, and docs/decisions/0006-permitted-recipe-import-policy.md.
Keep rules in packages/domain. Do not fetch, scrape, or add a dependency. Never log or persist raw input.
Stop on any condition in the founder packet.
```
