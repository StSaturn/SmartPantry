export type Dimension = "mass" | "volume" | "count";
export type UnitSystem = "us" | "metric" | "none";

export type UnitId =
  | "mg"
  | "g"
  | "kg"
  | "oz"
  | "lb"
  | "ml"
  | "l"
  | "tsp"
  | "tbsp"
  | "fl_oz"
  | "cup"
  | "pint"
  | "quart"
  | "gallon"
  | "each"
  | "dozen";

export interface UnitDefinition {
  readonly id: UnitId;
  readonly dimension: Dimension;
  readonly system: UnitSystem;
  /** Exact decimal string: how many base units (g, ml, each) one of this unit equals. */
  readonly toBase: string;
  readonly label: { readonly one: string; readonly other: string };
  /** Lowercase spellings accepted by the parser. "oz" alone is deliberately absent. */
  readonly aliases: readonly string[];
}

/**
 * Reviewed conversion constants (decimal strings, no floating point):
 * - 1 lb = 453.59237 g and 1 oz = 1/16 lb (international avoirdupois definitions)
 * - 1 US gallon = 3.785411784 L (231 in^3); 1 fl oz = gallon/128; cup = 8 fl oz;
 *   tbsp = fl oz / 2; tsp = tbsp / 3; pint = 16 fl oz; quart = 32 fl oz.
 * "Cup" is the US customary cup (236.5882365 ml), not the 240 ml nutrition-label cup.
 * The base units are gram, milliliter, and each.
 */
export const UNITS: Readonly<Record<UnitId, UnitDefinition>> = {
  mg: u("mg", "mass", "metric", "0.001", ["mg", "milligram", "milligrams"], "mg", "mg"),
  g: u("g", "mass", "metric", "1", ["g", "gram", "grams"], "g", "g"),
  kg: u(
    "kg",
    "mass",
    "metric",
    "1000",
    ["kg", "kilogram", "kilograms", "kilo", "kilos"],
    "kg",
    "kg",
  ),
  oz: u(
    "oz",
    "mass",
    "us",
    "28.349523125",
    [
      "oz wt",
      "wt oz",
      "weight oz",
      "weight ounce",
      "weight ounces",
      "ounce weight",
      "ounces weight",
      "oz by weight",
      "avoirdupois ounce",
      "avoirdupois ounces",
    ],
    "oz",
    "oz",
  ),
  lb: u("lb", "mass", "us", "453.59237", ["lb", "lbs", "pound", "pounds"], "lb", "lb"),
  ml: u(
    "ml",
    "volume",
    "metric",
    "1",
    ["ml", "milliliter", "milliliters", "millilitre", "millilitres"],
    "ml",
    "ml",
  ),
  l: u("l", "volume", "metric", "1000", ["l", "liter", "liters", "litre", "litres"], "l", "l"),
  tsp: u(
    "tsp",
    "volume",
    "us",
    "4.92892159375",
    ["tsp", "tsps", "teaspoon", "teaspoons"],
    "tsp",
    "tsp",
  ),
  tbsp: u(
    "tbsp",
    "volume",
    "us",
    "14.78676478125",
    ["tbsp", "tbsps", "tbs", "tbl", "tablespoon", "tablespoons"],
    "tbsp",
    "tbsp",
  ),
  fl_oz: u(
    "fl_oz",
    "volume",
    "us",
    "29.5735295625",
    ["fl oz", "floz", "fl-oz", "fluid ounce", "fluid ounces", "fluid oz"],
    "fl oz",
    "fl oz",
  ),
  cup: u("cup", "volume", "us", "236.5882365", ["cup", "cups"], "cup", "cups"),
  pint: u("pint", "volume", "us", "473.176473", ["pint", "pints", "pt"], "pint", "pints"),
  quart: u("quart", "volume", "us", "946.352946", ["quart", "quarts", "qt"], "quart", "quarts"),
  gallon: u(
    "gallon",
    "volume",
    "us",
    "3785.411784",
    ["gallon", "gallons", "gal"],
    "gallon",
    "gallons",
  ),
  each: u("each", "count", "none", "1", ["each", "ea", "piece", "pieces", "pc", "pcs"], "", ""),
  dozen: u("dozen", "count", "none", "12", ["dozen", "doz"], "dozen", "dozen"),
};

function u(
  id: UnitId,
  dimension: Dimension,
  system: UnitSystem,
  toBase: string,
  aliases: string[],
  one: string,
  other: string,
): UnitDefinition {
  return { id, dimension, system, toBase, label: { one, other }, aliases };
}

export const UNIT_IDS = Object.keys(UNITS) as UnitId[];

export function isUnitId(value: string): value is UnitId {
  return Object.prototype.hasOwnProperty.call(UNITS, value);
}

export function dimensionOf(unit: UnitId): Dimension {
  return UNITS[unit].dimension;
}

export const BASE_UNIT: Readonly<Record<Dimension, UnitId>> = {
  mass: "g",
  volume: "ml",
  count: "each",
};
