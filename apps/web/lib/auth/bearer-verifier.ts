import { createHash } from "node:crypto";
import type { VerifyAccessToken, VerifyResult } from "./bearer";

/**
 * Hardening around the vendor token check (ADR 0004; design note 3.2). The vendor `GET /user` route
 * has no rate limiter in the source read, so a forged three-segment token with a future `exp` would
 * cost one vendor call each. This wrapper bounds that: a timeout (a timeout is a failure), a short
 * failure-only cache keyed by the SHA-256 of the token, and a cap on concurrent vendor calls.
 *
 * What the vendor said is one of: a user id, a rejection (definitive), or unavailable (timeout,
 * network, 5xx). Only definitive rejections are cached, so a slow or down vendor never locks out a
 * good token for the cache lifetime. A success is never cached.
 */

export type FetchUserResult =
  { kind: "user"; userId: string } | { kind: "rejected" } | { kind: "unavailable" };

export interface VerifierOptions {
  fetchUser: (jwt: string) => Promise<FetchUserResult>;
  now?: () => number;
  timeoutMs?: number;
  cacheTtlMs?: number;
  cacheMax?: number;
  maxConcurrent?: number;
}

export const VERIFIER_DEFAULTS = {
  timeoutMs: 3000,
  cacheTtlMs: 60_000,
  cacheMax: 1000,
  maxConcurrent: 16,
} as const;

export interface BearerVerifier {
  verify: VerifyAccessToken;
  /** Clears module state; for tests. */
  reset(): void;
  stats(): { cached: number; inFlight: number };
}

const FAIL: VerifyResult = { ok: false };

export function createBearerVerifier(options: VerifierOptions): BearerVerifier {
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? VERIFIER_DEFAULTS.timeoutMs;
  const ttl = options.cacheTtlMs ?? VERIFIER_DEFAULTS.cacheTtlMs;
  const max = options.cacheMax ?? VERIFIER_DEFAULTS.cacheMax;
  const maxConcurrent = options.maxConcurrent ?? VERIFIER_DEFAULTS.maxConcurrent;
  const failures = new Map<string, number>();
  let inFlight = 0;

  const verify: VerifyAccessToken = async (jwt) => {
    const key = createHash("sha256").update(jwt).digest("hex");
    const until = failures.get(key);
    if (until !== undefined) {
      if (now() < until) return FAIL;
      failures.delete(key);
    }
    if (inFlight >= maxConcurrent) return FAIL;

    inFlight += 1;
    let call: Promise<FetchUserResult>;
    try {
      call = options.fetchUser(jwt);
    } catch {
      inFlight -= 1;
      return FAIL;
    }
    // The slot is released when the vendor call really settles, not when we stop waiting for it.
    const settled = call.then(
      (r) => r,
      (): FetchUserResult => ({ kind: "unavailable" }),
    );
    void settled.finally(() => {
      inFlight -= 1;
    });

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<FetchUserResult>((resolve) => {
      timer = setTimeout(() => resolve({ kind: "unavailable" }), timeoutMs);
    });
    const answer = await Promise.race([settled, timeout]);
    clearTimeout(timer);

    if (answer.kind === "user" && answer.userId.length > 0) {
      return { ok: true, userId: answer.userId };
    }
    if (answer.kind === "rejected") {
      if (failures.size >= max) {
        const oldest = failures.keys().next().value;
        if (oldest !== undefined) failures.delete(oldest);
      }
      failures.set(key, now() + ttl);
    }
    return FAIL;
  };

  return {
    verify,
    reset() {
      failures.clear();
      inFlight = 0;
    },
    stats: () => ({ cached: failures.size, inFlight }),
  };
}

/** Maps the vendor `getUser(jwt)` response to a verifier answer. Pure, so it is unit tested. */
export function classifyUserResponse(response: {
  data?: { user?: { id?: unknown } | null } | null;
  error?: { status?: number | undefined; name?: string } | null;
}): FetchUserResult {
  const { data, error } = response;
  if (error) {
    const status = typeof error.status === "number" ? error.status : 0;
    // Only these mean "this token is not good". 429, 408, 5xx and network errors say nothing about it.
    const definitive = [400, 401, 403, 404, 422].includes(status);
    return definitive && error.name !== "AuthRetryableFetchError"
      ? { kind: "rejected" }
      : { kind: "unavailable" };
  }
  const id = data?.user?.id;
  return typeof id === "string" && id.length > 0
    ? { kind: "user", userId: id }
    : { kind: "rejected" };
}
