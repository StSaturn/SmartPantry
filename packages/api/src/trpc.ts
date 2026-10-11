import { initTRPC } from "@trpc/server";
import { withUserScope, type Db } from "@smartpantry/database";
import { requireActiveSession, resolveHouseholdAccess } from "./authz";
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

/** Signed-in only. Runs the whole procedure in one RLS-scoped transaction. */
export const authedProcedure = t.procedure.use(async ({ ctx, next }) => {
  const authUserId = requireActiveSession(ctx.session);
  return withUserScope(ctx.db, authUserId, (tx) => next({ ctx: { authUserId, tx } }));
});

/** Signed-in with an active household membership; ctx carries the household. */
export const householdProcedure = authedProcedure.use(async ({ ctx, next }) => {
  const access = await resolveHouseholdAccess(ctx.tx as Db, ctx.authUserId);
  return next({ ctx: { ...access, tx: ctx.tx as Db } });
});
