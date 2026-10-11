"use client";
import { createBrowserClient } from "@supabase/ssr";
import { publicEnv } from "../env";

export type MagicLinkResult = { ok: true } | { ok: false; reason: "invalid-email" | "failed" };

/**
 * Browser half of the auth adapter. Sends the magic link. The PKCE verifier is
 * stored in a cookie by the provider client, so the link must be opened in the
 * same browser. Nothing here logs the address.
 */
export async function sendMagicLink(email: string): Promise<MagicLinkResult> {
  const env = publicEnv();
  const client = createBrowserClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
  const { error } = await client.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/callback` },
  });
  if (!error) return { ok: true };
  return {
    ok: false,
    reason: error.status === 400 || error.status === 422 ? "invalid-email" : "failed",
  };
}
