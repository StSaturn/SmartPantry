import { D } from "./decimal";
import type { OunceKind } from "./parse";
import { parsePackageSize } from "./reconcile";

// ---------------------------------------------------------------------------
// Task 011: provider-neutral catalog product, limits, wording, and normalization.
// Pure; no network and no clock. A catalog result is a PROPOSAL from a public
// database, never an authoritative inventory fact, and carries no quantity.
// ---------------------------------------------------------------------------

export type CatalogLimitation = "MANUFACTURER_SUPPLIED" | "MAY_BE_STALE" | "US_MARKET_ONLY";

/** Normalized package size stored with a product; only set when the conversion is exact (AC13). */
export interface CatalogPackageSize {
  /** The provider's own text, trimmed (for example "16 ONZ"). */
  text: string;
  /** Exact decimal string in `unit`. */
  value: string;
  unit: "g" | "ml";
}

export interface CatalogProduct {
  gtin14: string;
  name: string;
  brand: string | null;
  packageSize: CatalogPackageSize | null;
  source: {
    provider: string;
    sourceId: string;
    observedAt: Date;
    sourceModifiedOn: string | null;
  };
}

export interface CatalogLimits {
  /** How long a found product is served without a provider call. */
  positiveTtlMs: number;
  /** How long a "not found" answer is remembered. */
  negativeTtlMs: number;
  timeoutMs: number;
  householdCapPerHour: number;
  /** Provider calls per UTC hour. Two back-to-back buckets stay at or below the provider's 1,000. */
  globalBudgetPerHour: number;
}

export const HOUR_MS = 3_600_000;

export const DEFAULT_CATALOG_LIMITS: Readonly<CatalogLimits> = {
  positiveTtlMs: 30 * 24 * HOUR_MS,
  negativeTtlMs: 24 * HOUR_MS,
  timeoutMs: 3000,
  householdCapPerHour: 30,
  globalBudgetPerHour: 500,
};

export const CATALOG_WORDING = {
  prefillLabel: "From a product database, not confirmed",
  notice: "Product details come from a public database and may be wrong. Check the package.",
  notFound: "No product found for this barcode. You can enter it yourself.",
  unavailable: "Barcode lookup is not available right now. You can enter the item yourself.",
} as const;

export interface CatalogProviderInfo {
  label: string;
  citation: string;
  limitations: readonly CatalogLimitation[];
}

export type ProviderRegistry = Readonly<Record<string, CatalogProviderInfo>>;

export const PROVIDER_REGISTRY: ProviderRegistry = {
  usda_fdc: {
    label: "USDA FoodData Central",
    citation: "Source: USDA FoodData Central",
    limitations: ["MANUFACTURER_SUPPLIED", "MAY_BE_STALE", "US_MARKET_ONLY"],
  },
};

/** Provider ids are lowercase words so a second adapter needs no schema change (AC12). */
export const PROVIDER_ID_PATTERN = /^[a-z0-9_]{1,32}$/;

/** Trims and strips control characters. Nothing else: no case change, no whitespace collapsing, no guessing. */
export function cleanProductText(raw: string): string {
  return raw.replace(/[\p{Cc}\u2028\u2029]/gu, "").trim();
}

/** Truncates to the start of the UTC hour (the catalog never stores exact lookup times). */
export function truncateToUtcHour(date: Date): Date {
  return new Date(Math.floor(date.getTime() / HOUR_MS) * HOUR_MS);
}

const PROVIDER_UNITS: Readonly<Record<string, { word: string; ounceKind: OunceKind | null }>> = {
  GRM: { word: "g", ounceKind: null },
  KGM: { word: "kg", ounceKind: null },
  ONZ: { word: "oz", ounceKind: "mass" },
  LBR: { word: "lb", ounceKind: null },
  MLT: { word: "ml", ounceKind: null },
  LTR: { word: "l", ounceKind: null },
  FLO: { word: "fl oz", ounceKind: "fluid" },
};

export interface ProviderPackageSize {
  /** The provider's text as given (trimmed). */
  providerText: string;
  /** The form the existing quantity parser reads, for the package-size field (for example "16 oz"). */
  text: string;
  ounceKind: OunceKind | null;
  value: string;
  unit: "g" | "ml";
}

/**
 * Closed grammar `<decimal> <UNIT>` with UNIT in GRM, KGM, ONZ, LBR, MLT, LTR, FLO.
 * Anything else, or anything the existing package-size rules cannot convert exactly,
 * returns null: the size is left out, never guessed (AC13).
 */
export function providerPackageSize(raw: string): ProviderPackageSize | null {
  const cleaned = cleanProductText(raw);
  const m = /^(\d{1,12}(?:\.\d{1,12})?) ([A-Z]{3})$/.exec(cleaned);
  if (!m) return null;
  const unit = PROVIDER_UNITS[m[2]!];
  if (!unit) return null;
  const number = D(m[1]!);
  if (number.lessThanOrEqualTo(0)) return null;
  const text = `${number.toString()} ${unit.word}`;
  const parsed = parsePackageSize(text, unit.ounceKind ?? undefined);
  if (!parsed.ok) return null;
  const { value, unit: baseUnit } = parsed.value;
  if (baseUnit !== "g" && baseUnit !== "ml") return null;
  return { providerText: cleaned, text, ounceKind: unit.ounceKind, value, unit: baseUnit };
}
