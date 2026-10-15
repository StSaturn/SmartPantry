import { z } from "zod";
import { router, unscopedProcedure } from "./trpc";
import { lookupBarcode, type LookupResult } from "./catalog/lookup";

export type { CatalogProductDTO, LookupResult } from "./catalog/lookup";

/**
 * Barcode lookup (Task 011). A mutation: it writes cache and counters, so it must not be GET-cached or
 * auto-retried. Provider problems are never errors: they are `status: "unavailable"`.
 */
export const catalogRouter = router({
  lookup: unscopedProcedure
    .input(z.object({ barcode: z.string() }))
    .mutation(({ ctx, input }): Promise<LookupResult> =>
      lookupBarcode(ctx.lookup, ctx.authUserId, input.barcode),
    ),
});
