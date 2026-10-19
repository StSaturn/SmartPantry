import { TRPCClientError } from "@trpc/client";
import { createAllowedApi } from "../src/api/allowed-api";
import { createApiClient, type TokenSource } from "../src/api/client";
import { mapApiError } from "../src/api/errors";
import { err, json, ok, paths } from "./support/trpc";

type Call = { url: string; auth: string | null; method: string };

function setup(responses: Array<Response | Error>, tokens: Partial<TokenSource> = {}) {
  const calls: Call[] = [];
  const queue = [...responses];
  const fetchImpl = jest.fn(async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(input),
      auth: new Headers(init?.headers).get("authorization"),
      method: init?.method ?? "GET",
    });
    const next = queue.shift();
    if (!next) throw new Error("unexpected extra request");
    if (next instanceof Error) throw next;
    return next;
  });
  const lost = jest.fn();
  const refresh = jest.fn(
    tokens.refresh ?? (async () => ({ kind: "token", token: "new-token" }) as const),
  );
  const source: TokenSource = {
    getAccessToken: tokens.getAccessToken ?? (async () => "old-token"),
    refresh,
    onSessionLost: lost,
  };
  const client = createApiClient("http://localhost:3000", source, fetchImpl);
  return {
    api: createAllowedApi(client),
    calls,
    lost,
    refresh,
    fetchImpl,
    get methods() {
      return calls.map((c) => c.method);
    },
  };
}

const unauthorized = (msg = "SESSION_EXPIRED") => json(401, err("UNAUTHORIZED", msg, 401));

describe("api client", () => {
  it("sends the bearer token to the typed endpoint", async () => {
    const t = setup([json(200, ok([]))]);
    await expect(t.api.pantry.list()).resolves.toEqual([]);
    expect(t.calls[0]!.auth).toBe("Bearer old-token");
    expect(t.calls[0]!.url.startsWith("http://localhost:3000/api/trpc/pantry.list")).toBe(true);
  });
  it("sends no Authorization header without a stored session", async () => {
    const t = setup([unauthorized("SIGNED_OUT")], { getAccessToken: async () => null });
    await expect(t.api.pantry.list()).rejects.toMatchObject({ message: "SIGNED_OUT" });
    expect(t.calls[0]!.auth).toBeNull();
    expect(t.refresh).not.toHaveBeenCalled();
  });
  it("refreshes once on UNAUTHORIZED and retries once with the new token (AC6)", async () => {
    const t = setup([unauthorized(), json(200, ok([{ id: "1" }]))]);
    await expect(t.api.pantry.list()).resolves.toEqual([{ id: "1" }]);
    expect(t.refresh).toHaveBeenCalledTimes(1);
    expect(t.calls.map((c) => c.auth)).toEqual(["Bearer old-token", "Bearer new-token"]);
    expect(t.lost).not.toHaveBeenCalled();
  });
  it("acts on the UNAUTHORIZED code in a 207 batch body, not only on HTTP 401", async () => {
    const t = setup([json(207, err("UNAUTHORIZED", "SESSION_EXPIRED", 401)), json(200, ok([]))]);
    await t.api.pantry.list();
    expect(t.refresh).toHaveBeenCalledTimes(1);
  });
  it("treats a refused refresh as terminal: session lost once, error maps to expired", async () => {
    const t = setup([unauthorized()], { refresh: async () => ({ kind: "refused" }) });
    const e = await t.api.pantry.list().catch((x: unknown) => x);
    expect(mapApiError(e)).toEqual({ kind: "expired" });
    expect(t.lost).toHaveBeenCalledTimes(1);
    expect(t.fetchImpl).toHaveBeenCalledTimes(1);
  });
  it("a retryable refresh failure is No connection and never loses the session", async () => {
    const t = setup([unauthorized()], { refresh: async () => ({ kind: "offline" }) });
    const e = await t.api.pantry.list().catch((x: unknown) => x);
    expect(mapApiError(e)).toEqual({ kind: "offline" });
    expect(t.lost).not.toHaveBeenCalled();
  });
  it("a token the server still refuses after a renewal is not a sign-out: plain error, credentials kept", async () => {
    const same = setup([unauthorized()], {
      refresh: async () => ({ kind: "token", token: "old-token" }),
    });
    const e1 = await same.api.pantry.list().catch((x: unknown) => x);
    expect(mapApiError(e1)).toEqual({ kind: "rejected" });
    expect(same.fetchImpl).toHaveBeenCalledTimes(1);
    expect(same.lost).not.toHaveBeenCalled();

    const twice = setup([unauthorized(), unauthorized()]);
    const e2 = await twice.api.pantry.list().catch((x: unknown) => x);
    expect(mapApiError(e2)).toEqual({ kind: "rejected" });
    expect(twice.fetchImpl).toHaveBeenCalledTimes(2);
    expect(twice.lost).not.toHaveBeenCalled();
    expect(twice.refresh).toHaveBeenCalledTimes(1);
  });
  it("a rejecting token read is No connection with no request; a rejecting refresh is a plain error", async () => {
    const noToken = setup([], {
      getAccessToken: async () => {
        throw new Error("network");
      },
    });
    expect(mapApiError(await noToken.api.pantry.list().catch((x: unknown) => x))).toEqual({
      kind: "offline",
    });
    expect(noToken.fetchImpl).not.toHaveBeenCalled();
    const badRefresh = setup([unauthorized()], {
      refresh: async () => {
        throw new Error("x");
      },
    });
    expect(mapApiError(await badRefresh.api.pantry.list().catch((x: unknown) => x))).toEqual({
      kind: "unknown",
    });
  });
  it("retries a 207 batch with one UNAUTHORIZED entry once, with the new token", async () => {
    const mixed = [
      { result: { data: [] } },
      {
        error: {
          message: "SESSION_EXPIRED",
          code: -32001,
          data: { code: "UNAUTHORIZED", httpStatus: 401 },
        },
      },
    ];
    const t = setup([
      json(207, mixed),
      json(200, [{ result: { data: [] } }, { result: { data: { items: [] } } }]),
    ]);
    await Promise.all([t.api.pantry.list(), t.api.shopping.get()]);
    expect(t.refresh).toHaveBeenCalledTimes(1);
    expect(t.calls.map((c) => c.auth)).toEqual(["Bearer old-token", "Bearer new-token"]);
  });
  it("does not refresh for other errors", async () => {
    const t = setup([json(403, err("FORBIDDEN", "NO_HOUSEHOLD", 403))]);
    const e = await t.api.shopping.get().catch((x: unknown) => x);
    expect(mapApiError(e)).toEqual({ kind: "denied" });
    expect(t.refresh).not.toHaveBeenCalled();
  });
  it("maps a request that never reached the server to offline", async () => {
    const t = setup([new TypeError("Network request failed")]);
    const e = await t.api.pantry.list().catch((x: unknown) => x);
    expect(e).toBeInstanceOf(TRPCClientError);
    expect(mapApiError(e)).toEqual({ kind: "offline" });
  });
  it("maps a server error and an HTML gateway error to unknown, with no server text", async () => {
    const a = setup([json(500, err("INTERNAL_SERVER_ERROR", "boom with secrets", 500))]);
    expect(mapApiError(await a.api.pantry.list().catch((x: unknown) => x))).toEqual({
      kind: "unknown",
    });
    const b = setup([new Response("<html>bad gateway</html>", { status: 502 })]);
    expect(mapApiError(await b.api.pantry.list().catch((x: unknown) => x))).toEqual({
      kind: "unknown",
    });
  });
  it("maps signed-out, expired, denied and other FORBIDDEN codes", async () => {
    const f = async (code: string, message: string, status: number) =>
      mapApiError(
        await setup([json(status, err(code, message, status))], {
          refresh: async () => ({ kind: "refused" }),
        })
          .api.pantry.list()
          .catch((x: unknown) => x),
      );
    expect(await f("UNAUTHORIZED", "SIGNED_OUT", 401)).toEqual({ kind: "signed-out" });
    expect(await f("UNAUTHORIZED", "SESSION_EXPIRED", 401)).toEqual({ kind: "expired" });
    expect(await f("FORBIDDEN", "NO_HOUSEHOLD", 403)).toEqual({ kind: "denied" });
    expect(await f("FORBIDDEN", "SOMETHING_ELSE", 403)).toEqual({ kind: "unknown" });
    expect(mapApiError(new Error("x"))).toEqual({ kind: "unknown" });
    expect(mapApiError(new TypeError("x"))).toEqual({ kind: "offline" });
  });
});

describe("AC9: the network surface is the allow-list", () => {
  it("a full scripted session calls only the four allowed procedures, and only bootstrap mutates", async () => {
    const t = setup([
      json(200, ok({ householdId: "h" })),
      json(200, ok([])),
      json(200, ok({ suggestions: [] })),
      json(200, ok({ measurementSystem: "metric", items: [] })),
    ]);
    await t.api.account.bootstrap();
    await t.api.pantry.list();
    await t.api.suggestions.list();
    await t.api.shopping.get();
    const seen = t.calls.flatMap((c) => paths(c.url));
    expect(seen).toEqual(["account.bootstrap", "pantry.list", "suggestions.list", "shopping.get"]);
    // Only the bootstrap is a write (POST); every read is a GET.
    expect(t.methods).toEqual(["POST", "GET", "GET", "GET"]);
    expect(new Set(seen)).toEqual(
      new Set(["account.bootstrap", "pantry.list", "suggestions.list", "shopping.get"]),
    );
  });
  it("sends the fixed default inputs", async () => {
    const t = setup([json(200, ok([])), json(200, ok({}))]);
    await t.api.pantry.list();
    await t.api.suggestions.list();
    expect(decodeURIComponent(new URL(t.calls[0]!.url).search)).toContain('{"0":{}}');
    expect(decodeURIComponent(new URL(t.calls[1]!.url).search)).toContain('{"0":{}}');
  });
});

describe("request deadline (T013-D4, QA-8)", () => {
  const never = () => new Promise<Response>(() => undefined);
  function timed(
    fetchImpl: (i: string | URL | Request, init?: RequestInit) => Promise<Response>,
    tokens: Partial<TokenSource> = {},
  ) {
    const lost = jest.fn();
    const source: TokenSource = {
      getAccessToken: async () => "t",
      refresh: async () => ({ kind: "token", token: "t2" }),
      onSessionLost: lost,
      ...tokens,
    };
    const api = createAllowedApi(createApiClient("http://localhost:3000", source, fetchImpl));
    return { api, lost };
  }
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("14 999 ms succeeds; 15 000 ms ends as No connection", async () => {
    const ok200 = timed(() => new Promise((r) => setTimeout(() => r(json(200, ok([]))), 14_999)));
    const p1 = ok200.api.pantry.list();
    await jest.advanceTimersByTimeAsync(14_999);
    await expect(p1).resolves.toEqual([]);

    const slow = timed(() => new Promise((r) => setTimeout(() => r(json(200, ok([]))), 15_000)));
    const p2 = slow.api.pantry.list().catch((x: unknown) => x);
    await jest.advanceTimersByTimeAsync(15_000);
    expect(mapApiError(await p2)).toEqual({ kind: "offline" });
  });
  it("a fetch that ignores abort still ends, and the request is aborted", async () => {
    let signal: AbortSignal | undefined;
    const t = timed((_i, init) => {
      signal = init?.signal ?? undefined;
      return never();
    });
    const p = t.api.pantry.list().catch((x: unknown) => x);
    await jest.advanceTimersByTimeAsync(15_000);
    expect(mapApiError(await p)).toEqual({ kind: "offline" });
    expect(signal?.aborted).toBe(true);
  });
  it("a slow refresh counts toward the same 15 s, and a late refresh dispatches nothing", async () => {
    let resolveRefresh!: (v: { kind: "refused" }) => void;
    const t = timed(async () => json(401, err("UNAUTHORIZED", "SESSION_EXPIRED", 401)), {
      refresh: () => new Promise((r) => (resolveRefresh = r)),
    });
    const p = t.api.pantry.list().catch((x: unknown) => x);
    await jest.advanceTimersByTimeAsync(15_000);
    expect(mapApiError(await p)).toEqual({ kind: "offline" });
    resolveRefresh({ kind: "refused" });
    await jest.advanceTimersByTimeAsync(0);
    expect(t.lost).not.toHaveBeenCalled();
  });
  it("clears the deadline timer on success", async () => {
    const clear = jest.spyOn(globalThis, "clearTimeout");
    const t = timed(async () => json(200, ok([])));
    const p = t.api.pantry.list();
    await jest.advanceTimersByTimeAsync(5);
    await p;
    expect(clear).toHaveBeenCalled();
    // Nothing is left to fire at the deadline.
    const before = jest.getTimerCount();
    await jest.advanceTimersByTimeAsync(15_000);
    expect(before).toBe(0);
    clear.mockRestore();
  });
  it("applies to every procedure including bootstrap", async () => {
    const t = timed(() => never());
    const p = t.api.account.bootstrap().catch((x: unknown) => x);
    await jest.advanceTimersByTimeAsync(15_000);
    expect(mapApiError(await p)).toEqual({ kind: "offline" });
  });
});
