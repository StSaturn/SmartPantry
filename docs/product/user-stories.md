# User stories by release phase

- Status: Approved with `roadmap.md` (2026-10-11). Decision IDs (D#) refer to
  that document.
- Persona shorthand: **Organizer** = US household organizer who plans meals and
  shops; **Cook** = the person making dinner tonight.

IDs are stable (`US-<phase>.<n>`) so tasks can cite them.

## Phase 1: Core loop (single user)

### Account

- US-1.1 As an Organizer, I can sign in with my email so my pantry is saved
  and private to me.
- US-1.2 As an Organizer, I can set measurement display (US customary or metric)
  so quantities read naturally.
- US-1.3 As an Organizer, I can record allergies and exclusions as hard
  constraints and dislikes as soft preferences so unsafe recipes never appear.

### Pantry

- US-1.4 As an Organizer, I can add an item with name, amount, unit, and location
  (pantry, refrigerator, freezer) so my inventory reflects my kitchen.
- US-1.5 As an Organizer, I can enter an approximate amount ("half a bag") and
  see it stored as approximate, with my original words kept.
- US-1.6 As an Organizer, I can add expiry dates and notes so I can see what
  needs using up.
- US-1.7 As an Organizer, I can quickly adjust, archive, or delete an item so
  corrections take seconds.
- US-1.8 As an Organizer, I see clear empty, loading, error, and offline-failure
  states so I know whether my data is safe.

### Recipes

- US-1.9 As a Cook, I can save my own recipe with ingredients, steps, time, and
  base servings so I can reuse it.
- US-1.10 As a Cook, I can browse a small curated set of recipes so the app is
  useful before I enter my own (12 internal prototype recipes, D6).
- US-1.11 As a Cook, I can ask "What can I cook tonight?" and see recipes ranked
  by how well they match my pantry, time, and exclusions.
- US-1.12 As a Cook, I can see for each recipe which ingredients are available,
  missing, uncertain, or substitutable so I understand the match.
- US-1.13 As a Cook, I can change servings (for example 4 to 6) and see every
  ingredient amount scale exactly.

### Shopping

- US-1.14 As an Organizer, I can see exactly what I'm short for a chosen recipe
  and servings, with approximate shortfalls labeled as approximate.
- US-1.15 As an Organizer, I can add the shortfall to a shopping list that
  merges equivalent items when units convert safely.
- US-1.16 As an Organizer, I can edit quantities, add manual items, and check
  items off.
- US-1.17 As an Organizer, I never see a negative or already-covered shortfall
  on the list.

## Phase 2: Loop quality and assistance

- US-2.1 As a Cook, after cooking I'm asked to confirm which pantry amounts to
  deduct, and nothing changes until I approve.
- US-2.2 As an Organizer, I can mark fullness (unopened, mostly full, half, low)
  so calculations use it and show their uncertainty (D5).
- US-2.3 As a Cook, I can list my equipment and mark items unavailable so
  suggestions only need what I own.
- US-2.4 As an Organizer, I can scan a barcode to prefill an item, and edit or
  ignore a wrong or missing result (D11).
- US-2.5 As an Organizer, I can use the app on my phone and still view my pantry
  and list with poor connectivity.
- US-2.6 As a Cook, I can receive AI-suggested recipe ideas that are clearly
  labeled proposals and are checked against my exclusions and pantry by the app.
- US-2.7 As a Cook, I can import a recipe from permitted structured data with
  its source attributed.
- US-2.8 As an Organizer, I can export my shopping list as plain text or via the
  share sheet.
- US-2.9 As an Organizer, I can reconcile my pantry in a quick review mode.

## Phase 3: Household collaboration

- US-3.1 As an Organizer, I can invite a household member, who must accept before
  seeing anything.
- US-3.2 As an Owner, I can assign owner or member roles and remove members.
- US-3.3 As a Member, I can add items and check off shopping-list entries.
- US-3.4 As a Member, if my quantity edit conflicts with another, I'm asked to
  review instead of silently overwriting.
- US-3.5 As an Organizer, I can share a recipe with my household only.
- US-3.6 As an Organizer, I can plan meals for the week and combine their
  shortfalls into one list.

## Phase 4: Commerce pilots

- US-4.1 As an Organizer, I can send my list to one supported retailer cart or
  export format, and review it before anything is purchased.
- US-4.2 As an Organizer, I can map an ingredient to a preferred product I choose.
- US-4.3 As an Organizer, I can see prices or offers only where a verified
  provider supplies them, labeled with store and time.

## Phase 5: Community

- US-5.1 As a Cook, I can create a public profile separate from my private
  account.
- US-5.2 As a Cook, I can publish a recipe publicly without exposing my pantry.
- US-5.3 As a user, I can follow cooks, save recipes, react, and comment.
- US-5.4 As a user, I can report content and see the outcome.
- US-5.5 As a moderator, I can review reports and appeals.
