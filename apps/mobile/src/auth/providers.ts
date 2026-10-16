import { AUTH_CALLBACK_URL } from "../config/env";
import type { SignInResult } from "./ports";

/** The slice of the vendor client that sign-in needs, so adapter tests can use a stub. */
export interface SignInClient {
  signInWithIdToken(args: {
    provider: "apple";
    token: string;
    nonce: string;
  }): Promise<{ error: { name?: string } | null }>;
  signInWithOAuth(args: {
    provider: "google";
    options: { redirectTo: string; skipBrowserRedirect: true };
  }): Promise<{ data: { url: string | null }; error: { name?: string } | null }>;
  exchangeCodeForSession(code: string): Promise<{ error: { name?: string } | null }>;
}

const failureOf = (error: { name?: string }): SignInResult =>
  error.name === "AuthRetryableFetchError" ? { kind: "offline" } : { kind: "failed" };

export interface AppleDeps {
  apple: {
    signInAsync(options: { requestedScopes: unknown[]; nonce: string }): Promise<{
      identityToken: string | null;
    }>;
    scopeEmail: unknown;
  };
  digestSha256Hex(value: string): Promise<string>;
  randomHex(bytes: number): Promise<string>;
}

/**
 * Apple: a random raw nonce; its SHA-256 hex goes to Apple, the raw value to Supabase, which compares
 * the hash with the token's nonce claim. Only the email scope is requested (no name).
 */
export async function signInWithApple(
  client: SignInClient,
  deps: AppleDeps,
): Promise<SignInResult> {
  let credential: { identityToken: string | null };
  const raw = await deps.randomHex(32);
  try {
    credential = await deps.apple.signInAsync({
      requestedScopes: [deps.apple.scopeEmail],
      nonce: await deps.digestSha256Hex(raw),
    });
  } catch (e) {
    return (e as { code?: string } | null)?.code === "ERR_REQUEST_CANCELED"
      ? { kind: "cancelled" }
      : { kind: "failed" };
  }
  if (!credential.identityToken) return { kind: "failed" };
  try {
    const { error } = await client.signInWithIdToken({
      provider: "apple",
      token: credential.identityToken,
      nonce: raw,
    });
    return error ? failureOf(error) : { kind: "success" };
  } catch {
    return { kind: "failed" };
  }
}

export type CallbackParse = { kind: "code"; code: string } | { kind: "error" } | { kind: "none" };

/** Parses the redirect by hand: the React Native URL class is not relied on for query strings. */
export function parseCallbackUrl(url: string): CallbackParse {
  const queryStart = url.indexOf("?");
  const hashStart = url.indexOf("#");
  const parts = [
    queryStart >= 0
      ? url.slice(queryStart + 1, hashStart > queryStart ? hashStart : undefined)
      : "",
    hashStart >= 0 ? url.slice(hashStart + 1) : "",
  ];
  const params = new Map<string, string>();
  for (const part of parts) {
    for (const pair of part.split("&")) {
      if (!pair) continue;
      const eq = pair.indexOf("=");
      const key = eq < 0 ? pair : pair.slice(0, eq);
      let value = eq < 0 ? "" : pair.slice(eq + 1);
      try {
        value = decodeURIComponent(value.replace(/\+/g, " "));
      } catch {
        // keep the raw value
      }
      if (!params.has(key)) params.set(key, value);
    }
  }
  if (params.has("error") || params.has("error_code")) return { kind: "error" };
  const code = params.get("code");
  return code ? { kind: "code", code } : { kind: "none" };
}

export interface GoogleDeps {
  openAuthSession(
    url: string,
    redirectUrl: string,
  ): Promise<
    { type: "success"; url: string } | { type: "cancel" | "dismiss" | "locked" | "opened" }
  >;
}

/** Google: Supabase authorization-code flow with PKCE in the system browser; the app never sees a Google token. */
export async function signInWithGoogle(
  client: SignInClient,
  deps: GoogleDeps,
): Promise<SignInResult> {
  try {
    const { data, error } = await client.signInWithOAuth({
      provider: "google",
      options: { redirectTo: AUTH_CALLBACK_URL, skipBrowserRedirect: true },
    });
    if (error) return failureOf(error);
    // PKCE must be S256. A plain challenge (no WebCrypto) would let an intercepted redirect be redeemed.
    if (!data.url || !/[?&]code_challenge_method=s256(?:&|$)/i.test(data.url))
      return { kind: "failed" };
    const result = await deps.openAuthSession(data.url, AUTH_CALLBACK_URL);
    if (result.type === "cancel" || result.type === "dismiss") return { kind: "cancelled" };
    if (result.type !== "success") return { kind: "failed" };
    const parsed = parseCallbackUrl(result.url);
    if (parsed.kind !== "code") return { kind: "failed" };
    const exchanged = await client.exchangeCodeForSession(parsed.code);
    return exchanged.error ? failureOf(exchanged.error) : { kind: "success" };
  } catch {
    return { kind: "failed" };
  }
}
