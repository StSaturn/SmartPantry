# Product decisions

These defaults are approved for prototype planning. The founder approved the
roadmap decisions D1-D13 on 2026-10-11; see `roadmap.md` for the full record. They can be revised before
implementation if user research or technical constraints reveal a better path.

## Approved prototype decisions

- **First audience:** US families and household organizers.
- **First “wow” moment:** The user asks, “What can I cook tonight?” and receives
  realistic recipe options based on available food, equipment, time, dietary
  needs, and desired servings.
- **Initial market and measurements:** Launch planning begins with the United
  States and supports both US customary and metric measurements.
- **Households:** The first prototype supports one-person accounts, each with an
  implicit single-member household. Invitations and additional members are
  Phase 3. The data model stays household-ready.
- **Pantry entry:** Support manual entry first. Barcode-assisted lookup is Phase 2 and the
  provider is undecided (D11). A missing or incorrect barcode result must never
  block the user.
- **Dietary rules:** Allergies and user-designated medical or religious exclusions
  are hard constraints. Dislikes and ordinary preferences influence ranking but
  can be changed by the user.
- **Initial recipe sources:** Begin with 12 original project-authored prototype
  recipes (internal content, founder review before public release) and
  user-entered recipes. No AI calls in Phase 1 (budget $0-$50/month). Imported recipes and fully generated recipes require
  separate attribution, validation, and safety decisions.

## Supporting prototype defaults

- Fullness values: unopened 100%, mostly full 75%, half 50%, low 20%, empty 0%,
  applied only when package size is known; otherwise the quantity is uncertain.
- Whole-number servings in Phase 1; fractional servings are a possible later
  enhancement.
- US-region hosting; US-focused prototype; no geographic blocking.
- "Smart Pantry" is an internal working name until clearance is complete.

- Allow approximate inventory quantities and preserve uncertainty.
- Keep sharing private or household-only during the prototype.
- Require confirmation before pantry deductions or consequential changes.
- Export a generic shopping list rather than attempting retailer checkout.
- Keep barcode, retailer, coupon, nutrition, and AI vendors replaceable.

## Needed before private beta

1. How accurate must inventory be, and how often will users reconcile it?
2. ~~Fullness meanings~~ Resolved (starting values above); revisit with beta data.
3. Which retailer or shopping-list export provides the best first pilot?
4. Which social action matters first: household sharing, link sharing, following,
   posting, commenting, or saving?
5. What content and moderation work can the founder sustain?
6. What data may be used for personalization or model improvement, if any? (For Task 015 only: none; no retention, training, or fine-tuning; local minimum packet. Founder packet 2026-11-13. Broader use stays open. Task 015 closed 2026-11-16 as evaluated-unsuitable; nothing from the packet is in force for a feature.)
7. What budget limits apply to model calls, product data, hosting, and storage? (For Task 015 only: $0 hard cap, local model only. Founder packet 2026-11-13. Other budgets stay open. Task 015 closed 2026-11-16.)

## Needed before public launch

1. Final product name and completed trademark/domain/app-store clearance
2. Business entity, terms, privacy policy, and data retention commitments
3. Food-safety review and supported jurisdictions
4. Community age rules, moderation, copyright, reporting, and appeals
5. Support process for retailer, payment, privacy, and account incidents
6. Legal review of recipe import (Task 016, ADR 0006): the attestation wording, the verbatim-steps exposure, and non-U.S. jurisdictions

