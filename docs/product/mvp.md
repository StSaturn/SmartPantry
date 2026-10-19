# MVP scope

Phase boundaries follow `roadmap.md` (approved 2026-10-11). Items marked
"Phase 2" are planned but not part of the first release loop.

## Goal

Prove that a user can maintain a practical pantry, discover a suitable recipe,
scale it, and create an accurate missing-items list.

## MVP capabilities

### Account and household

- Email magic-link sign-in on web; Apple and Google sign-in when mobile begins (Phase 2)
- One implicit single-member household per user (household-ready schema);
  invitations, members, and roles are Phase 3
- Dietary preferences and avoidances (allergies/exclusions are hard constraints)

### Pantry

- Pantry, refrigerator, and freezer locations
- Manual item entry (barcode-assisted lookup is Phase 2; provider undecided)
- Item name, category, amount, unit, approximate fullness, expiry, and notes
  (fullness converts to an amount only when package size is known; otherwise
  the quantity is uncertain)
- Fast quantity/fullness adjustment and archive/consume actions
- User correction when catalog data is absent or wrong

### Equipment (Phase 2)

- Select appliances, heat sources, cookware, and basic utensils
- Mark preferred or unavailable equipment

### Recipes

- Save a recipe manually; 12 original project-authored prototype recipes ship
  as internal content (import from structured data is Phase 2)
- Filter suggestions by pantry match, time, and diet (equipment filter is Phase 2)
- Show available, missing, uncertain, and substituted ingredients
- Scale servings using deterministic arithmetic (whole-number servings in Phase 1)
- Present step-by-step instructions

### Shopping

- Generate a list containing only the computed shortfall
- Merge equivalent ingredients and units when conversion is safe
- Allow user edits and checked state
- Require confirmation before any external cart action

## Not in the first release

- Automatic checkout or unattended purchasing
- Universal retailer login or storage of retailer passwords
- Guaranteed cross-retailer price/coupon optimization
- Nutrition or allergen claims generated without verified source data
- A public Facebook-scale feed, advertising system, or creator monetization
- Automatic pantry deduction without confirmation
- Computer vision recognition of an entire pantry from one photo

These remain roadmap candidates, not hidden MVP requirements.

## Release sequence

1. **Foundation:** repository, account, implicit household, pantry, manual recipes
2. **Core loop:** matching, scaling, shortfall calculation, shopping list
3. **Assistance:** post-cooking deduction, equipment, barcode catalog, mobile,
   recipe import, AI-guided suggestions
4. **Collaboration:** household invitations and controlled recipe sharing
5. **Commerce pilots:** one retailer/export integration at a time
6. **Community:** profiles, follows, posts, discovery, and moderation

## MVP acceptance journey

Given a user has six pantry items and a dietary avoidance, the user can choose a four-serving recipe, change it to six servings,
see why it matches, review exact or approximate shortfalls, and add those
shortfalls to a shopping list. (Phase 2 extends the journey: the user also
approves pantry deductions after cooking.)

