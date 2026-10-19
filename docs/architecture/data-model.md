# Conceptual data model

This model names stable concepts. It is not yet a database migration.

## Identity and ownership

- `User`: identity and personal settings
- `Household`: security and inventory boundary
- `HouseholdMember`: user, household, role, status
- `PreferenceProfile`: diets, allergens, dislikes, budget, skill, time defaults

## Inventory

- `StorageLocation`: pantry, refrigerator, freezer, or custom location
- `CatalogProduct`: provider-neutral product with optional barcode identifiers
  (Task 011, migration 0010: a shared, household-free cache table `catalog_products` keyed by GTIN-14, written only by server-only functions; it is not linked from `PantryItem`.)
- `Ingredient`: canonical culinary concept such as “yellow onion”
- `PantryItem`: household-owned item linked to product and/or ingredient
- `InventoryLot`: purchase/opened/expiry details for part of a pantry item
- `InventoryEvent`: add, adjust, consume, move, expire, archive, or correct

Suggested quantity representation:

```text
quantity_value       decimal, nullable
quantity_unit        canonical unit, nullable
fullness_band        unopened | mostly_full | half | low | empty | unknown
original_text        exactly what the user entered
confidence           confirmed | estimated | inferred
```

Never manufacture precision. “Half a bag” remains approximate until packaging
size and usable amount are known.

## Equipment

- `EquipmentType`: oven, grill, knife, Dutch oven, sheet pan, mixer, etc.
  (Task 010 implements 24 project-authored types as shared, read-only reference data; names and groups only.)
- `HouseholdEquipment`: type, count, size/capacity, material, capabilities,
  preferred flag, and notes
  (Task 010 implements only the state per type: Have, Have and preferred, Don't have, or Not sure
  (no record). Counts, sizes, materials, capabilities, and notes are deferred.)

## Recipes

- `Recipe`: identity, owner/source, visibility, metadata
- `RecipeVersion`: immutable content revision and attribution
- `RecipeIngredient`: ingredient, amount, unit, preparation, optional group
- `RecipeStep`: ordered instruction with timing and equipment references
- `RecipeEquipment`: required or optional capability
  (Task 010 implements `RecipeEquipment` per recipe VERSION as required or optional equipment TYPES, with a source of `curated_unreviewed` or `user`; it does not implement capabilities.)
- `RecipeConstraint`: diet, allergen, cuisine, time, or skill metadata

## Planning and shopping

- `MealPlan`: household and date range
- `MealPlanEntry`: recipe version, servings, date, and meal slot
- `IngredientRequirement`: normalized requirement for a recipe/plan
- `PantryAllocation`: pantry quantity proposed or committed to a requirement
- `ShoppingList`: household, status, and optional retailer preference
- `ShoppingListItem`: required amount, pantry shortfall, user override, state
- `RetailerProductMapping`: internal ingredient/product to retailer SKU mapping

## Community

- `Profile`: public-facing identity separate from private account details
- `Post`: author, recipe reference, caption, visibility, moderation status
- `Follow`, `Reaction`, `Comment`, `Save`: social interactions
- `Report`: abuse, safety, copyright, or quality report and resolution status

## Critical invariants

- Household data cannot be read through community objects.
- Recipe versions used by completed plans do not change in place.
- Quantities use decimal arithmetic, never binary floating point.
- Unit conversion occurs only within compatible dimensions and known densities.
- Serving scaling is deterministic: `scaled = base × target / base_servings`.
- Shopping shortfall never drops below zero.
- AI output is schema-validated before it enters application data.

