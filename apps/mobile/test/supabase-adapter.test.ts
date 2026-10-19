import { createSupabaseAuthPort, type SupabaseAuthPort } from "../src/auth/supabase-port";
import {
  AUTH_STORAGE_KEY,
  PROVIDER_HINT_KEY,
  createChunkStore,
} from "../src/auth/secure-chunk-store";
import { FakeSecureStore } from "./support/fake-secure-store";

const SENTINEL_EMAIL = "sentinel-person@example.test";
const OLD_ACCESS = "old.access.token";
const OLD_REFRESH = "old-refresh-token";

const user = {
  id: "00000000-0000-4000-8000-0000000000aa",
  email: SENTINEL_EMAIL,
  app_metadata: { provider: "email" },
  user_metadata: {},
  aud: "authenticated",
  created_at: "2026-01-01T00:00:00Z",
};
const sessionJson = (expiresAt: number, refresh = OLD_REFRESH, access = OLD_ACCESS) =>
  JSON.stringify({
    access_token: access,
    refresh_token: refresh,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: expiresAt,
    user,
  });
const nowSec = () => Math.floor(Date.now() / 1000);
const reply = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

interface Net {
  urls: string[];
  handler: (url: URL, init?: RequestInit) => Promise<Response>;
}

function build(opts: { expiresAt?: number; seed?: boolean; signOutTimeoutMs?: number } = {}) {
  const fake = new FakeSecureStore();
  const chunks = createChunkStore(fake);
  const net: Net = { urls: [], handler: async () => reply(500) };
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    net.urls.push(`${url.pathname}${url.search}`);
    return net.handler(url, init);
  }) as typeof fetch;
  const port = createSupabaseAuthPort({
    config: {
      supabaseUrl: "https://project.example.test",
      supabasePublishableKey: "publishable",
      apiBaseUrl: "http://localhost:3000",
    },
    chunks,
    store: fake,
    apple: null,
    google: { openAuthSession: async () => ({ type: "cancel" }) },
    appState: { current: "active", addListener: () => () => undefined },
    fetchImpl,
    signOutTimeoutMs: opts.signOutTimeoutMs ?? 50,
    waitMs: 50,
  });
  const ready = (async () => {
    if (opts.seed !== false)
      await chunks.setItem(AUTH_STORAGE_KEY, sessionJson(opts.expiresAt ?? nowSec() - 100));
  })();
  return { fake, chunks, net, port, ready };
}

let live: SupabaseAuthPort | null = null;
afterEach(async () => {
  await live?.client.auth.stopAutoRefresh();
  live = null;
});
const open = async (opts?: Parameters<typeof build>[0]) => {
  const b = build(opts);
  await b.ready;
  live = b.port;
  return b;
};

/**
 * The library retries a failed refresh with back-off for up to 30 s. The port stops waiting after
 * `waitMs`; this runs the work under fake timers, then lets the library's background retry finish.
 */
async function whileOffline<T>(b: { net: Net }, work: () => Promise<T>): Promise<T> {
  jest.useFakeTimers();
  try {
    b.net.handler = async () => {
      throw new TypeError("Network request failed");
    };
    const p = work().then(
      (value) => ({ value }),
      (error: unknown) => ({ error }),
    );
    await jest.advanceTimersByTimeAsync(1000);
    const outcome = await p;
    b.net.handler = async () => reply(400, { code: "refresh_token_not_found", message: "gone" });
    await jest.advanceTimersByTimeAsync(120_000);
    if ("error" in outcome) throw outcome.error;
    return outcome.value;
  } finally {
    jest.useRealTimers();
  }
}

const refreshedOk = (n: number) =>
  reply(200, {
    access_token: `new.access.${n}`,
    refresh_token: `new-refresh-${n}`,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: nowSec() + 3600,
    user,
  });

describe("real supabase-js with the chunk store and a stub network (Q5)", () => {
  it("two concurrent token reads on an expired session make exactly one refresh request", async () => {
    const b = await open();
    b.net.handler = async () => refreshedOk(1);
    const [a, c] = await Promise.all([b.port.getAccessToken(), b.port.getAccessToken()]);
    expect(a).toBe("new.access.1");
    expect(c).toBe("new.access.1");
    expect(b.net.urls.filter((u) => u.includes("grant_type=refresh_token"))).toHaveLength(1);
  });
  it("concurrent forced refreshes share one request", async () => {
    const b = await open({ expiresAt: nowSec() + 3000 });
    let n = 0;
    b.net.handler = async () => refreshedOk(++n);
    const [x, y] = await Promise.all([b.port.refresh(), b.port.refresh()]);
    expect(x).toEqual({ kind: "token", token: "new.access.1" });
    expect(y).toEqual(x);
    expect(b.net.urls.filter((u) => u.includes("grant_type=refresh_token"))).toHaveLength(1);
  });
  it("restore: a valid session, none, offline (kept), refused (cleared), unreadable storage (kept)", async () => {
    const ok = await open({ expiresAt: nowSec() + 3000 });
    expect(await ok.port.restore()).toEqual({ kind: "session" });
    await live!.client.auth.stopAutoRefresh();

    const none = await open({ seed: false });
    expect(await none.port.restore()).toEqual({ kind: "none" });
    await live!.client.auth.stopAutoRefresh();

    const off = await open();
    expect(await whileOffline(off, () => off.port.restore())).toEqual({ kind: "offline" });
    await live!.client.auth.stopAutoRefresh();

    const refused = await open();
    refused.net.handler = async () =>
      reply(400, {
        code: "refresh_token_not_found",
        message: "Invalid Refresh Token: Refresh Token Not Found",
      });
    expect(await refused.port.restore()).toEqual({ kind: "expired" });
    expect(await refused.chunks.getItem(AUTH_STORAGE_KEY)).toBeNull();
    await live!.client.auth.stopAutoRefresh();

    const locked = await open();
    locked.fake.readFails = true;
    expect(await locked.port.restore()).toEqual({ kind: "none" });
    locked.fake.readFails = false;
    expect(await locked.chunks.getItem(AUTH_STORAGE_KEY)).not.toBeNull();
  });
  it("a retryable refresh failure never signs the user out; a refusal reports refused", async () => {
    const b = await open({ expiresAt: nowSec() + 3000 });
    expect(await whileOffline(b, () => b.port.refresh())).toEqual({ kind: "offline" });
    // The offline failure kept the session while the access token is still valid.
    expect(await b.chunks.getItem(AUTH_STORAGE_KEY)).not.toBeNull();
    const gone = await open({ expiresAt: nowSec() + 3000 });
    gone.net.handler = async () =>
      reply(400, {
        code: "refresh_token_already_used",
        message: "Invalid Refresh Token: Already Used",
      });
    expect(await gone.port.refresh()).toEqual({ kind: "refused" });
  });
  it("localIdentity returns the stored user id after a retryable refresh failure with an elapsed token (D14, AC19)", async () => {
    const off = await open();
    jest.useFakeTimers();
    try {
      off.net.handler = async () => {
        throw new TypeError("Network request failed");
      };
      const restoring = off.port.restore();
      await jest.advanceTimersByTimeAsync(1000);
      expect(await restoring).toEqual({ kind: "offline" });
      // Let the library's own retries run out while still offline: a retryable failure keeps the record.
      await jest.advanceTimersByTimeAsync(120_000);
      expect(await off.port.localIdentity()).toEqual({ userId: user.id });
      expect(await off.chunks.peekItem(AUTH_STORAGE_KEY)).not.toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
  it("localIdentity is null for no record, a record without a user, a removed record, and a locked keystore", async () => {
    const none = await open({ seed: false });
    expect(await none.port.localIdentity()).toBeNull();
    const noUser = await open({ seed: false });
    await noUser.chunks.setItem(AUTH_STORAGE_KEY, JSON.stringify({ access_token: "a" }));
    expect(await noUser.port.localIdentity()).toBeNull();
    await noUser.chunks.setItem(AUTH_STORAGE_KEY, JSON.stringify({ user: { id: "x".repeat(65) } }));
    expect(await noUser.port.localIdentity()).toBeNull();
    const refused = await open();
    refused.net.handler = async () => reply(400, { code: "refresh_token_not_found", message: "x" });
    expect(await refused.port.restore()).toEqual({ kind: "expired" });
    expect(await refused.port.localIdentity()).toBeNull();
    const locked = await open();
    locked.fake.readFails = true;
    expect(await locked.port.localIdentity()).toBeNull();
    locked.fake.readFails = false;
    expect(await locked.chunks.getItem(AUTH_STORAGE_KEY)).not.toBeNull();
  });
  it("localIdentity returns only the id: no token, email or other field", async () => {
    const b = await open({ expiresAt: nowSec() + 3000 });
    const id = await b.port.localIdentity();
    expect(Object.keys(id!)).toEqual(["userId"]);
    expect(JSON.stringify(id)).not.toContain(SENTINEL_EMAIL);
    expect(JSON.stringify(id)).not.toContain(OLD_ACCESS);
  });
  it("sign-out requests scope=local, then purges every key, whatever the network says", async () => {
    const b = await open({ expiresAt: nowSec() + 3000 });
    await b.fake.setItemAsync(PROVIDER_HINT_KEY, "google");
    b.net.handler = async () => reply(204);
    expect(await b.port.signOut()).toEqual({ reachedServer: true, purged: true });
    expect(
      b.net.urls.some((u) => u.startsWith("/auth/v1/logout") && u.includes("scope=local")),
    ).toBe(true);
    expect(b.fake.data.size).toBe(0);
  });
  it("offline and timed-out sign-out still purge and report the request did not reach the server", async () => {
    const off = await open({ expiresAt: nowSec() + 3000 });
    off.net.handler = async () => {
      throw new TypeError("Network request failed");
    };
    expect(await off.port.signOut()).toEqual({ reachedServer: false, purged: true });
    expect(off.fake.data.size).toBe(0);
    await live!.client.auth.stopAutoRefresh();

    const slow = await open({ expiresAt: nowSec() + 3000, signOutTimeoutMs: 20 });
    slow.net.handler = () => new Promise<Response>(() => undefined);
    expect(await slow.port.signOut()).toEqual({ reachedServer: false, purged: true });
    expect(slow.fake.data.size).toBe(0);
  });
  it("a token read that fails for a network reason throws instead of reporting no session", async () => {
    const b = await open();
    await expect(whileOffline(b, () => b.port.getAccessToken())).rejects.toThrow("network");
  });
  it("account info comes from the stored provider hint and the on-device session only", async () => {
    const b = await open({ expiresAt: nowSec() + 3000 });
    await b.fake.setItemAsync(PROVIDER_HINT_KEY, "google");
    expect(await b.port.accountInfo()).toEqual({
      provider: "google",
      email: SENTINEL_EMAIL,
      privateEmail: false,
      separateAccount: false,
    });
    expect(b.net.urls).toEqual([]);
  });
  it("writes session data only through the keystore fake (no other store exists in the adapter)", async () => {
    const b = await open({ expiresAt: nowSec() + 3000 });
    b.net.handler = async () => refreshedOk(1);
    await b.port.refresh();
    expect([...b.fake.data.keys()].every((k) => k.startsWith("sp.auth.v1"))).toBe(true);
  });
});

describe("no token, email, or content is logged on error branches (AC12, Q13)", () => {
  it("refused refresh, offline refresh, failed sign-out", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      jest.spyOn(console, m).mockImplementation(() => undefined),
    );
    const refused = await open();
    refused.net.handler = async () =>
      reply(400, { code: "refresh_token_not_found", message: "Invalid Refresh Token" });
    await refused.port.restore();
    await live!.client.auth.stopAutoRefresh();
    const off = await open({ expiresAt: nowSec() + 3000 });
    await whileOffline(off, () => off.port.refresh());
    await live!.client.auth.stopAutoRefresh();
    const failing = await open({ expiresAt: nowSec() + 3000 });
    failing.net.handler = async () => reply(500, { message: "server exploded" });
    await failing.port.signOut();
    const logged = spies
      .flatMap((s) => s.mock.calls)
      .flat()
      .map((a) => (a instanceof Error ? `${a.name} ${a.message} ${JSON.stringify(a)}` : String(a)))
      .join("\n");
    for (const secret of [SENTINEL_EMAIL, OLD_ACCESS, OLD_REFRESH])
      expect(logged).not.toContain(secret);
    spies.forEach((s) => s.mockRestore());
  });
});

describe("no token, email, or content is logged (AC12, Q13)", () => {
  it("across restore, refresh, account info, and sign-out", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      jest.spyOn(console, m).mockImplementation(() => undefined),
    );
    const b = await open();
    b.net.handler = async () => refreshedOk(1);
    await b.port.restore();
    await b.port.refresh();
    await b.port.accountInfo();
    b.net.handler = async () => reply(204);
    await b.port.signOut();
    const logged = spies
      .flatMap((s) => s.mock.calls)
      .flat()
      .map(String)
      .join("\n");
    for (const secret of [SENTINEL_EMAIL, OLD_ACCESS, OLD_REFRESH, "new.access", "new-refresh"]) {
      expect(logged).not.toContain(secret);
    }
    spies.forEach((s) => s.mockRestore());
  });
});
