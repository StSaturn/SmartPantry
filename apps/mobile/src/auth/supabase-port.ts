import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AppConfig } from "../config/env";
import { describeAccount } from "./account-info";
import type { AuthPort, Provider, RefreshResult, RestoreResult } from "./ports";
import { signInWithApple, signInWithGoogle, type AppleDeps, type GoogleDeps } from "./providers";
import {
  AUTH_STORAGE_KEY,
  PROVIDER_HINT_KEY,
  type ChunkStore,
  type SecureStoreLike,
} from "./secure-chunk-store";

export interface AppStateLike {
  readonly current: string;
  addListener(cb: (state: string) => void): () => void;
}

export interface AuthPortDeps {
  config: AppConfig;
  chunks: ChunkStore;
  /** Plain keystore access for the small provider hint. */
  store: SecureStoreLike;
  apple: (AppleDeps & { isAvailable(): Promise<boolean> }) | null;
  google: GoogleDeps;
  appState: AppStateLike;
  signOutTimeoutMs?: number;
  /** How long launch and token reads wait for the library's own network retries before reporting No connection. */
  waitMs?: number;
  /** Test seam: the vendor client's network layer. */
  fetchImpl?: typeof fetch;
  createClientImpl?: typeof createClient;
}

export interface SupabaseAuthPort extends AuthPort {
  /** Starts foreground-only auto refresh; returns the stop function. */
  startLifecycle(): () => void;
  readonly client: SupabaseClient;
}

class TimedOut extends Error {}

function within<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimedOut()), ms);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

/** auth-js treats only 500 to 530 as retryable; a 429 is rate limiting, never proof the session is gone. */
const isRetryable = (e: { name?: string; status?: number | undefined } | null | undefined) =>
  e?.name === "AuthRetryableFetchError" || e?.status === 429;

/** The single Supabase client of the app and the only place that talks to it (lint-enforced). */
export function createSupabaseAuthPort(deps: AuthPortDeps): SupabaseAuthPort {
  const make = deps.createClientImpl ?? createClient;
  const client = make(deps.config.supabaseUrl, deps.config.supabasePublishableKey, {
    auth: {
      storage: deps.chunks,
      storageKey: AUTH_STORAGE_KEY,
      flowType: "pkce",
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
    ...(deps.fetchImpl ? { global: { fetch: deps.fetchImpl } } : {}),
  });
  const timeoutMs = deps.signOutTimeoutMs ?? 5000;
  const waitMs = deps.waitMs ?? 8000;

  const hint = async () => {
    try {
      return await deps.store.getItemAsync(PROVIDER_HINT_KEY);
    } catch {
      return null;
    }
  };

  return {
    client,
    async restore(): Promise<RestoreResult> {
      try {
        const { data, error } = await within(client.auth.getSession(), waitMs);
        if (data.session) return { kind: "session" };
        if (deps.chunks.unavailable) return { kind: "none" };
        if (isRetryable(error)) return { kind: "offline" };
        return error ? { kind: "expired" } : { kind: "none" };
      } catch {
        return deps.chunks.unavailable ? { kind: "none" } : { kind: "offline" };
      }
    },
    async signIn(provider: Provider) {
      const result =
        provider === "apple"
          ? deps.apple
            ? await signInWithApple(client.auth, deps.apple)
            : ({ kind: "failed" } as const)
          : await signInWithGoogle(client.auth, deps.google);
      if (result.kind === "success") {
        await deps.store.setItemAsync(PROVIDER_HINT_KEY, provider).catch(() => undefined);
      }
      return result;
    },
    async signOut() {
      let reachedServer = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const timeout = new Promise<"timeout">((r) => {
          timer = setTimeout(() => r("timeout"), timeoutMs);
        });
        const outcome = await Promise.race([client.auth.signOut({ scope: "local" }), timeout]);
        reachedServer = outcome !== "timeout" && !outcome.error;
      } catch {
        reachedServer = false;
      } finally {
        clearTimeout(timer);
      }
      await client.auth.stopAutoRefresh().catch(() => undefined);
      // A failed purge is retried once and then reported, never shown as a clean sign-out.
      const purged = (await deps.chunks.purgeAll()) || (await deps.chunks.purgeAll());
      return { reachedServer, purged };
    },
    async purge() {
      await deps.chunks.purgeAll();
    },
    /** null only when there is truly no session; a retryable failure throws so the caller reports No connection. */
    async getAccessToken() {
      let result;
      try {
        result = await within(client.auth.getSession(), waitMs);
      } catch {
        throw new Error("network");
      }
      if (result.data.session) return result.data.session.access_token;
      if (isRetryable(result.error) || deps.chunks.unavailable) throw new Error("network");
      return null;
    },
    async refresh(): Promise<RefreshResult> {
      try {
        const { data, error } = await within(client.auth.refreshSession(), waitMs);
        if (data.session) return { kind: "token", token: data.session.access_token };
        return isRetryable(error) ? { kind: "offline" } : { kind: "refused" };
      } catch {
        return { kind: "offline" };
      }
    },
    async accountInfo() {
      try {
        const { data } = await client.auth.getSession();
        return data.session ? describeAccount(data.session.user, await hint()) : null;
      } catch {
        return null;
      }
    },
    async localIdentity() {
      try {
        const raw = await deps.chunks.peekItem(AUTH_STORAGE_KEY);
        if (raw === null) return null;
        const id = (JSON.parse(raw) as { user?: { id?: unknown } } | null)?.user?.id;
        return typeof id === "string" && id.length > 0 && id.length <= 64 ? { userId: id } : null;
      } catch {
        return null;
      }
    },
    async appleAvailable() {
      try {
        return deps.apple ? await deps.apple.isAvailable() : false;
      } catch {
        return false;
      }
    },
    startLifecycle() {
      const apply = (state: string) => {
        if (state === "active") void client.auth.startAutoRefresh();
        else void client.auth.stopAutoRefresh();
      };
      apply(deps.appState.current);
      return deps.appState.addListener(apply);
    },
  };
}
