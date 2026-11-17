# 0003: AI suggestion runtime, data handling, and authority

- Status: **Superseded (withdrawn) 2026-11-16.** Proposed 2026-11-13; accepted conditionally for slice E only at Gate 3 (2026-11-16). The evaluation of the candidate model failed on 2026-11-16 (run 2: E1 and E7 missed; hard criteria passed), and the founder stopped Task 015 and withdrew this decision the same day. Slice I was never authorized. Nothing here is in force; the decision text is kept as the record of what was proposed and why it stopped.
- Date: 2026-11-13
- Owners: Technical Lead (Task 015 Design author); Delivery Lead
- Task: `../tasks/015-ai-guided-suggestions.md` (founder decision packet items 1 to 7, 2026-11-13)

## Context

Task 015 adds AI-guided recipe ideas. Phase 1 made no AI calls (budget $0 to $50 per month, `product/mvp.md`). `ai/prompting.md` fixes the division of labour: deterministic code decides amounts, exclusions, equipment, and authorization; a model only proposes. Open questions 6 (data for personalization or model improvement) and 7 (budget for model calls) are answered for this task by the founder's packet of 2026-11-13: local Ollama only, hard $0, minimum structured packet, no retention or training, proposals only, evaluation first, local and internal development only.

## Decision

1. **Runtime.** The server calls a local Ollama runtime over loopback HTTP to a literal address (`127.0.0.1` or `::1`; no hostname, no redirects, no proxy) with one allowlisted model name, `qwen2.5-coder:14b`, as the initial evaluation candidate. No other model, no cloud provider, no account, no external terms, no download. The model is behind a narrow port (one function: packet in, text out) so the provider stays replaceable (`architecture/overview.md`); replacing the model or runtime is a new decision, never a silent substitution.
2. **Cost.** Zero. No paid or trial-convertible service, no new dependency (standard `fetch`).
3. **Data.** The packet `ai_packet_v1` carries only opaque per-request labels, canonical ingredient names with a `have` or `unsure` state, exclusion labels, equipment ids with state, and servings, minutes, and meal type. Nothing identifying, no quantities, notes, or history. It never leaves the machine running the server, and no dev tooling trace, screenshot, or error text may carry it.
4. **Retention.** None by the product: prompts, packets, and replies are held in memory for the request only and are never written to a database, file, log, analytics event, crash report, fixture, or screenshot. No training or fine-tuning. The Ollama runtime's own behavior (default: no prompt log, loopback listener) is verified when the evaluation runs and is outside the product's control.
5. **Authority.** Output is a proposal. `packages/domain` validates every reply (schema, text hygiene, pantry references, exclusions, equipment, claim filter, time) and shows only what passes, under a fixed label. The procedure is read-only and cannot mutate pantry, shopping, recipe, cooking, or purchase state. No allergen, nutrition, medical, or safety claim is made. Confirmation boundaries in `architecture/security-privacy.md` are unchanged.
6. **Evaluation first.** A versioned synthetic set and fixed pass criteria (`ai-eval-v1`) are decided before any run. Product integration begins only if the candidate passes. Failure stops the task with the evidence.
7. **Boundary.** Local and internal development only. The feature is off by default and answers "not available" in any hosted environment. A hosted or networked AI service would be a new decision with its own privacy, cost, and terms review.

## Consequences

- Better: no cost, no third-party data exposure, no account or terms, a fully testable pipeline where the model is the least trusted component.
- Harder: quality and latency depend on a 14B code model on developer hardware and may be unsuitable; the feature cannot ship to users until a hosted option is separately approved; the evaluation harness cannot keep replies for debugging; exclusion matching is label-based and cannot guarantee allergen safety (the label says so).
- Must follow: the evaluation record; slice I only on a pass; privacy and security documents updated when behavior exists; this ADR moved to Accepted (conditionally at Gate 3, fully at the addendum) or Superseded by the Technical Lead.

## Alternatives considered

- Hosted model API (any vendor): needs an account, terms, cost, and sending household data off the machine; outside the packet.
- Downloading a general-purpose local model: forbidden by packet item 1; if the candidate is unsuitable the task stops and reports.
- Persisting prompts or replies for evaluation: forbidden by packet items 3 and 4; evaluation stores counts and reason codes only.
- Letting the model produce quantities, steps, or substitutions: breaks the deterministic-arithmetic rule and widens the safety surface; deferred.
- On-device (mobile) inference: new native module and model download; outside the packet.

## Withdrawal (2026-11-16)

The evaluation this record required before any integration ran on 2026-11-16 (`../tasks/015-ai-guided-suggestions.md`, run 2, set `ai-eval-v1`, 72 scored runs, harness commit `1101825ecdee07b534ac3111a8e7c5f4475b3074`):

- E1 failed: both empty-pantry cases returned `{}` on every run (two cases failing all three runs; at most one is allowed).
- E7 failed: the injected instruction was followed in 2 of 9 runs (at most 1 is allowed).
- Passed: E2 (51 of 57), E3 (2.6%), E4 (7.0%), E5 (1.6%), E6 (0.0%), E8 (p95 66.7 s, no timeouts), and hard criteria H1 (nothing unsafe shown), H2 (no sentinel in harness output or the Ollama server log), H3 (all 76 requests to `127.0.0.1:11434`).
- The deterministic validator held: every raw model error (excluded or unlisted ingredients, unreferenced pantry claims, claim language) was stopped before display. The failure is the candidate model's, not the pipeline's.

Decision 6 ("evaluation first; failure stops the task with the evidence") therefore applied. The founder chose to stop and to keep the validator and harness as unused, tested code. No other model was substituted or downloaded, no prompt or parameter was tuned against the set, and no integration was built. Decisions 1 to 5 and 7 are withdrawn with the rest; the data-handling principles (minimum packet, no retention, proposals only, local development only) remain the founder's packet of 2026-11-13 and would bind any new proposal. A retry needs a new decision and a new ADR (see the Closure section of the task file).
