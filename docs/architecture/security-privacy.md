# Security and privacy baseline

## Sensitive data

Household membership, dietary and allergy information, inventory, shopping
behavior, addresses, retailer identifiers, tokens, and precise usage history can
be sensitive. Collect only what serves an explained feature.

## Required controls

- Encrypt transport and managed storage.
- Store secrets and provider tokens in a secrets system, never the client.
- Use short-lived sessions and platform-secure mobile credential storage.
- Enforce household authorization on every server-side read and write.
- Separate public profile data from private account and household records.
- Log security-relevant actions without logging credentials or raw prompts.
- Provide account export, household departure, and deletion workflows.
- Define retention windows for imports, logs, analytics, and deleted content.
- Rate-limit authentication, imports, sharing, comments, and model endpoints.

## High-risk confirmations

Explicit confirmation is required before:

- submitting or handing off a retailer cart
- applying a substitution that conflicts with a dietary rule
- decrementing multiple pantry quantities after cooking
- publishing a recipe, image, or profile publicly
- inviting or removing a household member
- deleting household history or an account

## Food safety

- Allergen rules use verified structured data and user-entered restrictions.
- AI must not claim that a recipe is allergen-safe from uncertain data.
- Expiry guidance distinguishes quality dates from safety advice and cites the
  appropriate authoritative source when presented to users.
- Generated cooking guidance must not override validated minimum temperatures or
  other jurisdiction-specific safety rules.

## Children and community

Before launching public social features, decide minimum age, consent model,
moderation operations, reporting, blocking, image policy, and applicable privacy
obligations. Community launch requires human moderation and abuse escalation.

