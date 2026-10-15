import { initTRPC } from "@trpc/server";
import {
  reserveLookup,
  storeProduct,
  tripBreaker,
  withUserScope,
  type Db,
} from "@smartpantry/database";
import { requireActiveSession, resolveHouseholdAccess } from "./authz";
import { resolveLimits, resolveRegistry, type LookupDeps } from "./catalog/lookup";
import type { Context } from "./context";

const t = initTRPC.context<Context>().create({
  // Never leak stacks, SQL, or input echoes to clients.
  errorFormatter: ({ shape }) => ({
    message: shape.message,
    code: shape.code,
    data: { code: shape.data.code, httpStatus: shape.data.httpStatus },
  }),
});

export const router = t.router;
export const createCallerFactory = t.createCallerFactory;

/** Thrown inside the transaction to make it roll back; the failed result travels separately. */
class Rollback extends Error {
  constructor() {
    super("ROLLBACK");
  }
}

/**
 * Signed-in only. Runs the whole procedure in one RLS-scoped transaction.
 * tRPC's `next()` returns a failed result instead of throwing, so a procedure that
 * wrote and then failed would otherwise be committed. A failed result is turned into
 * a rollback here and handed back unchanged, so clients see the same error.
 */
export const authedProcedure = t.procedure.use(async ({ ctx, next }) => {
  const authUserId = requireActiveSession(ctx.session);
  const failure: { result?: unknown } = {};
  try {
    return await withUserScope(ctx.db, authUserId, async (tx) => {
      const result = await next({ ctx: { authUserId, tx } });
      if (!result.ok) {
        failure.result = result;
        throw new Rollback();
      }
      return result;
    });
  } catch (e) {
    if (e instanceof Rollback) return failure.result as never;
    throw e;
  }
});

/** Signed-in with an active household membership; ctx carries the household. */
export const householdProcedure = authedProcedure.use(async ({ ctx, next }) => {
  const access = await resolveHouseholdAccess(ctx.tx as Db, ctx.authUserId);
  return next({ ctx: { ...access, tx: ctx.tx as Db } });
});

/**
 * Signed-in, but NOT wrapped in a transaction: the barcode lookup calls an external provider, which must
 * never happen while a transaction is open. Used by `catalog.lookup` only (a test asserts it).
 * The procedure gets a NARROWED context: `db` is undefined, so it cannot run SQL on the privileged
 * connection. It can open a row-security-scoped transaction for the caller (`scoped`) and call the
 * three fixed catalog store functions, nothing else.
 */
export const unscopedProcedure = t.procedure.use(async ({ ctx, next }) => {
  const authUserId = requireActiveSession(ctx.session);
  const privileged = ctx.db;
  const catalog = ctx.catalog;
  const lookup: LookupDeps = {
    scoped: (fn) => withUserScope(privileged, authUserId, fn),
    store: {
      reserveLookup: (args) => reserveLookup(privileged, args),
      tripBreaker: (now) => tripBreaker(privileged, now),
      storeProduct: (input) => storeProduct(privileged, input),
    },
    adapter: catalog?.adapter ?? null,
    registry: resolveRegistry(catalog?.registry),
    now: catalog?.now ?? (() => new Date()),
    limits: resolveLimits(catalog?.limits),
  };
  return next({ ctx: { authUserId, lookup, db: undefined } });
});
