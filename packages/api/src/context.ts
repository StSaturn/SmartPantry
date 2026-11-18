import type { Db } from "@smartpantry/database";
import type { CatalogLimits, ProviderRegistry } from "@smartpantry/domain";
import type { CatalogAdapter } from "./catalog/adapter";

/**
 * Result of the web layer's session check. The auth provider lives behind an
 * adapter in apps/web; the API only ever sees this shape and never a token.
 */
export type SessionState =
  { status: "signed-out" } | { status: "expired" } | { status: "active"; authUserId: string };

export interface Context {
  session: SessionState;
  db: Db;
  /**
   * Task 011 barcode lookup wiring. Optional: when absent (or when `adapter` is null, for example no
   * key is configured) every lookup returns "unavailable". Existing callers are unaffected.
   */
  /** Task 016 recipe import test seam: an injected clock and limits. Absent in production. */
  recipeImport?: {
    now?: () => Date;
    limits?: Partial<{ previewsPerMinute: number; savesPerMinute: number }>;
  };
  catalog?: {
    adapter: CatalogAdapter | null;
    registry?: ProviderRegistry;
    now: () => Date;
    limits?: Partial<CatalogLimits>;
  };
}
