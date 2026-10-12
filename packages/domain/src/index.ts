// Pure business rules live here (quantities, scaling, matching, shortfalls).
// This package must not depend on UI, framework, database, auth, or API code.
export const DOMAIN_PACKAGE = "@smartpantry/domain";

export { D, recoverSimpleFraction, type Dec, type Fraction } from "./decimal";
export { err, ok, type Result } from "./result";
export {
  BASE_UNIT,
  UNITS,
  UNIT_IDS,
  dimensionOf,
  isUnitId,
  type Dimension,
  type UnitDefinition,
  type UnitId,
  type UnitSystem,
} from "./units";
export {
  FULLNESS_BANDS,
  createQuantity,
  fromDTO,
  isUncertain,
  toDTO,
  type Confidence,
  type FullnessBand,
  type Quantity,
  type QuantityDTO,
  type QuantityInit,
  type QuantityIssue,
} from "./quantity";
export {
  PRODUCTION_DENSITIES,
  createDensityRegistry,
  productionDensityRegistry,
  type DensityEntry,
  type DensityRegistry,
  type DensityRegistryError,
} from "./density";
export {
  areCompatible,
  convertAmount,
  convertQuantity,
  type ConversionError,
  type ConvertOptions,
} from "./convert";
export { parseQuantity, resolveAmbiguousOunce, type OunceKind } from "./parse";
export { FULLNESS_FRACTIONS, quantityFromFullness } from "./fullness";
export { scaleAmount, scaleServings, type ScaleError } from "./scale";
export {
  computeShortfall,
  type Shortfall,
  type ShortfallReason,
  type ShortfallStatus,
} from "./shortfall";
export { formatAmount, formatQuantity, type FormatAmountOptions } from "./format";
export {
  CATEGORY_LABELS,
  FULLNESS_LABELS,
  PANTRY_CATEGORIES,
  adjustStoredQuantity,
  applyInventoryEvent,
  classifyEdit,
  describeStoredQuantity,
  diffItemState,
  findDuplicates,
  invertChange,
  isStoredQuantityValid,
  matchIngredient,
  normalizeName,
  replayInventoryEvents,
  toStoredQuantity,
  withFullness,
  type AdjustError,
  type DuplicateCandidate,
  type DuplicateCheckItem,
  type EventError,
  type IngredientMatch,
  type IngredientRef,
  type InventoryChange,
  type InventoryEventType,
  type PantryCategory,
  type PantryItemState,
  type QuantityDescription,
  type StoredQuantity,
} from "./pantry";
export {
  DIETARY_TAG_LABELS,
  MAX_SERVINGS,
  MIN_SERVINGS,
  RECIPE_DIETARY_TAGS,
  SERVINGS_ERROR_MESSAGES,
  extractStepRefs,
  formatBaseAmount,
  normalizeRecipeAmount,
  parseRecipeAmount,
  recipeAmountFromStored,
  parseServingsInput,
  renderRecipeAmount,
  renderStep,
  type AmountKind,
  type MeasurementSystem,
  type NormalizedAmount,
  type RecipeAmount,
  type RecipeAmountError,
  type RecipeDietaryTag,
  type RecipeLine,
  type StoredRecipeAmount,
  type ServingsInputError,
} from "./recipe";
export {
  CURATED_ATTRIBUTION,
  CURATED_RECIPES,
  CURATED_SOURCE_LABEL,
  type CuratedIngredientSeed,
  type CuratedRecipeSeed,
} from "./curated-recipes";
export {
  applyDislikePenalty,
  compareSuggestions,
  countMatches,
  findLabelHits,
  matchLine,
  matchRecipe,
  scoreMatches,
  summarizeMatch,
  totalTime,
  withinTimeLimit,
  type LabelHit,
  type LineMatch,
  type LineReason,
  type LineStatus,
  type MatchCounts,
  type MatchLineInput,
  type NamedIngredientText,
  type PantryEntry,
  type RecipeMatch,
  type TimeInfo,
} from "./matching";
