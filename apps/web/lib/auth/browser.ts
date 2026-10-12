"use client";
import { createBrowserClient } from "@supabase/ssr";
import { publicEnv } from "../env";

export type MagicLinkFailure = "invalid-email" | "rate-limited" | "config" | "failed";
export type MagicLinkResult = { ok: true } | { ok: false; reason: MagicLinkFailure };

/** Maps a provider error to a safe category. Never carries provider text onward. */
export function classifyAuthError(error: {
  status?: number | undefined;
  code?: string | undefined;
}): MagicLinkFailure {
  if (
    error.status === 429 ||
    error.code === "over_email_send_rate_limit" ||
    error.code === "over_request_rate_limit"
  ) {
    return "rate-limited";
  }
  if (error.status === 400 || error.status === 422) return "invalid-email";
  return "failed";
}

/**
 * Browser half of the auth adapter. Sends the magic link. The PKCE verifier is
 * stored in a cookie by the provider client, so the link must be opened in the
 * same browser. Nothing here logs the address or the provider's error text.
 */
export async function sendMagicLink(email: string): Promise<MagicLinkResult> {
  let env: ReturnType<typeof publicEnv>;
  try {
    env = publicEnv();
  } catch {
    return { ok: false, reason: "config" };
  }
  const client = createBrowserClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
  const { error } = await client.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/callback` },
  });
  return error ? { ok: false, reason: classifyAuthError(error) } : { ok: true };
}
