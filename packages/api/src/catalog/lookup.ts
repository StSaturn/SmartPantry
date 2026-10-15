import { TRPCError } from "@trpc/server";
import {
  findCatalogRow,
  type CatalogRow,
  type Db,
  type ReserveOutcome,
  type StoreProductInput,
} from "@smartpantry/database";
import {
  DEFAULT_CATALOG_LIMITS,
  PROVIDER_REGISTRY,
  normalizeBarcode,
  providerPackageSize,
  truncateToUtcHour,
  type CatalogLimitation,
  type CatalogLimits,
  type ProviderRegistry,
} from "@smartpantry/domain";
import { resolveHouseholdAccess } from "../authz";
import type { CatalogAdapter } from "./adapter";

// ---------------------------------------------------------------------------
// Task 011 lookup flow. The provider call happens OUTSIDE every database transaction.
// This service never receives the privileged Db: only `scoped` (a row-security transaction as the
// signed-in user) and the three narrow store capabilities.
// ---------------------------------------------------------------------------

export interface CatalogProductDTO {
  gtin14: string;
  name: string;
  brand: string | null;
  /** Optional and unconfirmed (T009-D1). The text is in the form the package-size field reads. */
  packageSize: { text: string; ounceKind: "mass" | "fluid" | null } | null;
  source: {
    provider: string;
    label: string;
    citation: string;
    sourceId: string;
    observedAt: string;
    sourceModifiedOn: string | null;
  };
  limitations: CatalogLimitation[];
}

export type LookupResult =
  | { status: "found"; product: CatalogProductDTO; cached: boolean }
  | { status: "not_found"; cached: boolean }
  | { status: "unavailable" };

export interface CatalogStoreCapability {
  reserveLookup(args: {
    householdId: string;
    now: Date;
    householdCap: number;
    globalCap: number;
  }): Promise<ReserveOutcome>;
  tripBreaker(now: Date): Promise<void>;
  storeProduct(input: StoreProductInput): Promise<void>;
}

export interface LookupDeps {
  scoped: <T>(fn: (tx: Db) => Promise<T>) => Promise<T>;
  store: CatalogStoreCapability;
  adapter: CatalogAdapter | null;
  registry: ProviderRegistry;
  now: () => Date;
  limits: CatalogLimits;
}

const MAX_RAW_BARCODE = 40;

export function resolveLimits(partial?: Partial<CatalogLimits>): CatalogLimits {
  return { ...DEFAULT_CATALOG_LIMITS, ...partial };
}

export function resolveRegistry(registry?: ProviderRegistry): ProviderRegistry {
  return registry ?? PROVIDER_REGISTRY;
}

function toDTO(row: CatalogRow, registry: ProviderRegistry): CatalogProductDTO {
  const info = registry[row.provider];
  const size = row.packageText ? providerPackageSize(row.packageText) : null;
  return {
    gtin14: row.gtin14,
    name: row.name ?? "",
    brand: row.brand,
    packageSize: size === null ? null : { text: size.text, ounceKind: size.ounceKind },
    source: {
      provider: row.provider,
      label: info?.label ?? row.provider,
      citation: info?.citation ?? `Source: ${row.provider}`,
      sourceId: row.sourceId ?? "",
      observedAt: row.observedAt.toISOString(),
      sourceModifiedOn: row.sourceModifiedOn,
    },
    limitations: [...(info?.limitations ?? ["MANUFACTURER_SUPPLIED", "MAY_BE_STALE"])],
  };
}

function answer(row: CatalogRow, registry: ProviderRegistry, cached: boolean): LookupResult {
  return row.status === "found"
    ? { status: "found", product: toDTO(row, registry), cached }
    : { status: "not_found", cached };
}

/** Counts-only operational line: never a barcode, key, user, household, or provider detail. */
function logCountsOnly(event: string): void {
  console.error(`catalog: ${event}`);
}

export async function lookupBarcode(
  deps: LookupDeps,
  authUserId: string,
  rawBarcode: string,
): Promise<LookupResult> {
  // 2. Input: validated before any I/O.
  const normalized = rawBarcode.length > MAX_RAW_BARCODE ? null : normalizeBarcode(rawBarcode);
  if (normalized === null || !normalized.ok) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: normalized === null ? "BARCODE_BAD_LENGTH" : normalized.error,
    });
  }
  const { gtin14 } = normalized.value;

  // 3. Short scoped transaction: household access and the cache row. It commits before anything else.
  const { householdId, row } = await deps.scoped(async (tx) => {
    const access = await resolveHouseholdAccess(tx, authUserId);
    return { householdId: access.householdId, row: await findCatalogRow(tx, gtin14) };
  });

  // 4. Cache decision: a fresh row (found or not found) is served with no provider call and no budget.
  const now = deps.now();
  if (row && row.expiresAt.getTime() > now.getTime()) return answer(row, deps.registry, true);

  // 5. No adapter or key configured.
  if (!deps.adapter) return { status: "unavailable" };

  // 6. Reserve budget (privileged, autocommit). Fail closed: no budget check, no provider call.
  let reserved: ReserveOutcome;
  try {
    reserved = await deps.store.reserveLookup({
      householdId,
      now,
      householdCap: deps.limits.householdCapPerHour,
      globalCap: deps.limits.globalBudgetPerHour,
    });
  } catch {
    logCountsOnly("reserve failed");
    return { status: "unavailable" };
  }
  if (reserved !== "ok") return { status: "unavailable" };

  // 7. One provider call, no retry, outside any transaction.
  const result = await deps.adapter.lookup(gtin14, { timeoutMs: deps.limits.timeoutMs });

  // 8. Outcomes.
  if (result.kind === "rate_limited") {
    try {
      await deps.store.tripBreaker(now);
    } catch {
      logCountsOnly("trip failed");
    }
    return { status: "unavailable" };
  }
  if (result.kind === "unavailable") return { status: "unavailable" };

  // The server clock decides freshness; an adapter's own timestamp can never skew a cache lifetime.
  const observedAt = now;
  const ttl = result.kind === "found" ? deps.limits.positiveTtlMs : deps.limits.negativeTtlMs;
  const expiresAt = new Date(observedAt.getTime() + ttl);
  const fresh: CatalogRow =
    result.kind === "found"
      ? {
          gtin14,
          status: "found",
          provider: result.product.source.provider,
          sourceId: result.product.source.sourceId,
          name: result.product.name,
          brand: result.product.brand,
          packageText: result.product.packageSize?.text ?? null,
          packageValue: result.product.packageSize?.value ?? null,
          packageUnit: result.product.packageSize?.unit ?? null,
          sourceModifiedOn: result.product.source.sourceModifiedOn,
          observedAt: truncateToUtcHour(observedAt),
          expiresAt: truncateToUtcHour(expiresAt),
        }
      : {
          gtin14,
          status: "not_found",
          provider: deps.adapter.provider,
          sourceId: null,
          name: null,
          brand: null,
          packageText: null,
          packageValue: null,
          packageUnit: null,
          sourceModifiedOn: null,
          observedAt: truncateToUtcHour(observedAt),
          expiresAt: truncateToUtcHour(expiresAt),
        };
  try {
    await deps.store.storeProduct({ ...fresh, observedAt, expiresAt });
  } catch {
    // The cache is an optimization: the answer already obtained is still returned.
    logCountsOnly("store failed");
    return answer(fresh, deps.registry, false);
  }
  return answer(fresh, deps.registry, false);
}
