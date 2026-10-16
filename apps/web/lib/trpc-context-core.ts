import type { Context, SessionState } from "@smartpantry/api";
import { resolveBearerSession, type VerifyAccessToken } from "./auth/bearer";

export interface ContextDeps {
  /** Bearer-token verification by the auth server. */
  verifyAccessToken: VerifyAccessToken;
  /** The unchanged cookie resolver; runs only when the request carries no Bearer credential. */
  cookieSession: () => Promise<SessionState>;
  db: () => Context["db"];
  catalog: () => NonNullable<Context["catalog"]>;
  nowSeconds?: () => number;
}

/**
 * Builds the API context. A request with a Bearer header is resolved only by the bearer path
 * (cookies are never read or merged); any other request, and any call without a request (server
 * components, the auth callback), keeps the cookie path exactly as before.
 */
export async function createContextWith(
  deps: ContextDeps,
  opts?: { req?: Request },
): Promise<Context> {
  const nowSeconds = deps.nowSeconds ?? (() => Math.floor(Date.now() / 1000));
  const bearer = opts?.req
    ? await resolveBearerSession(
        opts.req.headers.get("authorization"),
        deps.verifyAccessToken,
        nowSeconds(),
      )
    : null;
  const session = bearer ?? (await deps.cookieSession());
  return { session, db: deps.db(), catalog: deps.catalog() };
}
