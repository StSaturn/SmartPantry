import { createTRPCClient, httpBatchLink } from "@trpc/client";
import type { AppRouter } from "@smartpantry/api";
import { NetworkError, SessionRejectedError } from "./errors";

export type ApiClient = ReturnType<typeof createTRPCClient<AppRouter>>;

export interface TokenSource {
  getAccessToken(): Promise<string | null>;
  /** Forced shared refresh. Resolves a token only when a new one was issued. */
  refresh(): Promise<{ kind: "token"; token: string } | { kind: "refused" } | { kind: "offline" }>;
  /** Called once when the server still refuses a token that was just renewed, or the renewal was refused. */
  onSessionLost?(): void;
}

/** T013-D4: a call not finished within 15 seconds ends as No connection. */
export const REQUEST_TIMEOUT_MS = 15_000;

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

/** True when a response carries a tRPC UNAUTHORIZED result (a batch can answer 207, so HTTP 401 alone is not enough). */
async function isUnauthorized(res: Response): Promise<boolean> {
  if (res.status !== 401 && res.status !== 207) return false;
  try {
    const body: unknown = await res.clone().json();
    const items = Array.isArray(body) ? body : [body];
    return items.some(
      (i) => (i as { error?: { data?: { code?: string } } })?.error?.data?.code === "UNAUTHORIZED",
    );
  } catch {
    return false;
  }
}

/**
 * Wraps fetch for the tRPC link: sends the bearer token, and on an UNAUTHORIZED result asks for one
 * shared refresh and retries once, only if a new token was issued. A refused refresh is terminal
 * (`onSessionLost`); a retryable network failure surfaces as a network error and never signs out.
 */
export function createAuthedFetch(
  tokens: TokenSource,
  fetchImpl: FetchLike = fetch,
  requestTimeoutMs: number = REQUEST_TIMEOUT_MS,
): FetchLike {
  const send = async (
    input: string | URL | Request,
    init: RequestInit | undefined,
    token: string | null,
  ) => {
    const headers = new Headers(init?.headers);
    if (token) headers.set("authorization", `Bearer ${token}`);
    else headers.delete("authorization");
    try {
      return await fetchImpl(input, { ...init, headers });
    } catch {
      throw new NetworkError();
    }
  };
  const run = async (
    input: string | URL | Request,
    init: RequestInit | undefined,
    timedOut: () => boolean,
  ) => {
    // A token read that fails for a network reason is No connection, never a signed-out request.
    const token = await tokens.getAccessToken().catch(() => {
      throw new NetworkError();
    });
    const first = await send(input, init, token);
    if (token === null || !(await isUnauthorized(first))) return first;
    const renewed = await tokens.refresh();
    if (timedOut() || renewed.kind === "offline") throw new NetworkError();
    if (renewed.kind === "refused") {
      tokens.onSessionLost?.();
      return first;
    }
    // A renewed token the server still refuses is the server failing to verify it (timeout, load shedding),
    // not proof the session ended: surface a plain error and keep the credentials. A truly ended session
    // is refused at the next refresh and handled above.
    if (renewed.token === token) throw new SessionRejectedError();
    const second = await send(input, init, renewed.token);
    if (await isUnauthorized(second)) throw new SessionRejectedError();
    return second;
  };
  // One deadline for the whole call (token read, send, refresh, retry). A timeout is No connection,
  // never an auth rejection, and a result that arrives after it changes nothing.
  return (input, init) => {
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const abort = new AbortController();
    if (init?.signal?.aborted) abort.abort();
    init?.signal?.addEventListener("abort", () => abort.abort());
    const work = run(input, { ...init, signal: abort.signal }, () => timedOut);
    work.catch(() => undefined);
    const limit = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        timedOut = true;
        abort.abort();
        reject(new NetworkError());
      }, requestTimeoutMs);
    });
    return Promise.race([work, limit]).finally(() => clearTimeout(timer));
  };
}

export function createApiClient(
  baseUrl: string,
  tokens: TokenSource,
  fetchImpl?: FetchLike,
  requestTimeoutMs?: number,
): ApiClient {
  return createTRPCClient<AppRouter>({
    links: [
      httpBatchLink({
        url: `${baseUrl}/api/trpc`,
        fetch: createAuthedFetch(tokens, fetchImpl, requestTimeoutMs),
      }),
    ],
  });
}
