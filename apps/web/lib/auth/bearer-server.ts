import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "../env";
import type { VerifyAccessToken } from "./bearer";
import { classifyUserResponse, createBearerVerifier, type BearerVerifier } from "./bearer-verifier";

/**
 * Wiring only: builds one stateless Supabase client and asks the auth server who owns a token
 * (`getUser(jwt)`, the same server-side check the cookie path uses). No session is stored or
 * refreshed. The publishable key is not a secret; no new secret or environment variable exists.
 */
let verifier: BearerVerifier | undefined;

function build(): BearerVerifier {
  const env = publicEnv();
  const client = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      // Backstop for the verifier's own 3 second wait: a stuck socket is released eventually.
      global: {
        fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(10_000) }),
      },
    },
  );
  return createBearerVerifier({
    fetchUser: async (jwt) => classifyUserResponse(await client.auth.getUser(jwt)),
  });
}

/** Verified by the auth server; resolves `{ ok: false }` for any failure. Never throws. */
export const verifyAccessToken: VerifyAccessToken = (jwt) => {
  try {
    verifier ??= build();
    return verifier.verify(jwt);
  } catch {
    console.error("bearer verifier unavailable"); // fixed text: nothing from the request
    return Promise.resolve({ ok: false });
  }
};
