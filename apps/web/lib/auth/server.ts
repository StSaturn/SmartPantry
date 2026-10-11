import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SessionState } from "@smartpantry/api";
import { cookies } from "next/headers";
import { publicEnv } from "../env";

/**
 * Server half of the auth adapter. This module and `browser.ts` are the only
 * places that know the auth provider is Supabase; swapping providers means
 * replacing them. The rest of the app sees a `SessionState`.
 */
export async function createAuthClient() {
  const env = publicEnv();
  const store = await cookies();
  return createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list) => {
          try {
            for (const { name, value, options } of list) store.set(name, value, options);
          } catch {
            // Called from a Server Component: the proxy refreshes cookies instead.
          }
        },
      },
    },
  );
}

/** Resolves the current session, distinguishing never-signed-in from expired. */
export async function getSessionState(): Promise<SessionState> {
  const store = await cookies();
  const hadCookie = store.getAll().some((c) => c.name.startsWith("sb-"));
  if (!hadCookie) return { status: "signed-out" };
  try {
    const client = await createAuthClient();
    // getUser validates the token with the auth server, unlike getSession.
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) return { status: "expired" };
    return { status: "active", authUserId: data.user.id };
  } catch {
    return { status: "expired" };
  }
}

export async function exchangeCodeForSession(code: string): Promise<SessionState> {
  const client = await createAuthClient();
  const { data, error } = await client.auth.exchangeCodeForSession(code);
  if (error || !data.user) return { status: "expired" };
  return { status: "active", authUserId: data.user.id };
}

export async function signOut(): Promise<void> {
  const client = await createAuthClient();
  await client.auth.signOut();
}
