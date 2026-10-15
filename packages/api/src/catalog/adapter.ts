import type { CatalogProduct } from "@smartpantry/domain";

/**
 * Provider-neutral lookup result. An adapter never throws for a provider problem and never puts a
 * URL, header, key, or request in a value: only a fixed reason code.
 */
export type AdapterResult =
  | { kind: "found"; product: CatalogProduct }
  | { kind: "not_found" }
  | { kind: "rate_limited" }
  | { kind: "unavailable"; reason: "timeout" | "http" | "malformed" | "network" };

export interface CatalogAdapter {
  /** Registered in the domain provider registry (label and citation come from there). */
  readonly provider: string;
  lookup(gtin14: string, opts: { timeoutMs: number }): Promise<AdapterResult>;
}
