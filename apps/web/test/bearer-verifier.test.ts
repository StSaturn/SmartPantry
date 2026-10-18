import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  classifyUserResponse,
  createBearerVerifier,
  type FetchUserResult,
} from "@/lib/auth/bearer-verifier";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const rejected = async (): Promise<FetchUserResult> => ({ kind: "rejected" });

describe("bearer verifier hardening (Q2)", () => {
  it("makes one vendor call for repeated junk (a cache hit)", async () => {
    const fetchUser = vi.fn(rejected);
    const v = createBearerVerifier({ fetchUser });
    for (let i = 0; i < 5; i++) expect(await v.verify("same.token.here")).toEqual({ ok: false });
    expect(fetchUser).toHaveBeenCalledTimes(1);
  });
  it("expires a cached failure after 60 seconds", async () => {
    let t = 1_000_000;
    const fetchUser = vi.fn(rejected);
    const v = createBearerVerifier({ fetchUser, now: () => t });
    await v.verify("a.b.c");
    t += 59_999;
    await v.verify("a.b.c");
    expect(fetchUser).toHaveBeenCalledTimes(1);
    t += 1;
    await v.verify("a.b.c");
    expect(fetchUser).toHaveBeenCalledTimes(2);
  });
  it("evicts the oldest entry at 1000 cached failures", async () => {
    const fetchUser = vi.fn(rejected);
    const v = createBearerVerifier({ fetchUser });
    for (let i = 0; i < 1001; i++) await v.verify(`t.${i}.x`);
    expect(v.stats().cached).toBe(1000);
    fetchUser.mockClear();
    await v.verify("t.1000.x"); // newest, still cached
    expect(fetchUser).not.toHaveBeenCalled();
    await v.verify("t.0.x"); // oldest, evicted
    expect(fetchUser).toHaveBeenCalledTimes(1);
  });
  it("answers the 17th concurrent call as a failure with no vendor call", async () => {
    const release: Array<(r: FetchUserResult) => void> = [];
    const fetchUser = vi.fn(() => new Promise<FetchUserResult>((res) => release.push(res)));
    const v = createBearerVerifier({ fetchUser });
    const first = Array.from({ length: 16 }, (_, i) => v.verify(`c.${i}.x`));
    expect(fetchUser).toHaveBeenCalledTimes(16);
    expect(await v.verify("c.17.x")).toEqual({ ok: false });
    expect(fetchUser).toHaveBeenCalledTimes(16);
    release.forEach((r) => r({ kind: "user", userId: "u" }));
    expect((await Promise.all(first)).every((r) => r.ok)).toBe(true);
    // Slots are free again.
    const next = v.verify("c.18.x");
    release.at(-1)!({ kind: "user", userId: "u" });
    expect(await next).toEqual({ ok: true, userId: "u" });
  });
  it("treats a 3 second timeout as a failure and does not cache it", async () => {
    let resolve!: (r: FetchUserResult) => void;
    const fetchUser = vi.fn(() => new Promise<FetchUserResult>((r) => (resolve = r)));
    const v = createBearerVerifier({ fetchUser });
    const pending = v.verify("slow.tok.en");
    await vi.advanceTimersByTimeAsync(2999);
    let done = false;
    void pending.then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toEqual({ ok: false });
    expect(v.stats().cached).toBe(0);
    expect(v.stats().inFlight).toBe(1); // the slot is held until the vendor call really settles
    resolve({ kind: "user", userId: "late" }); // the late answer is ignored
    await vi.advanceTimersByTimeAsync(0);
    expect(v.stats().inFlight).toBe(0);
  });
  it("never caches a success, and returns the vendor's id", async () => {
    const fetchUser = vi.fn(async (): Promise<FetchUserResult> => ({ kind: "user", userId: "u1" }));
    const v = createBearerVerifier({ fetchUser });
    expect(await v.verify("ok.tok.en")).toEqual({ ok: true, userId: "u1" });
    expect(await v.verify("ok.tok.en")).toEqual({ ok: true, userId: "u1" });
    expect(fetchUser).toHaveBeenCalledTimes(2);
    expect(v.stats().cached).toBe(0);
  });
  it("does not cache an unavailable vendor, a thrown error, or an empty id", async () => {
    for (const answer of [
      async (): Promise<FetchUserResult> => ({ kind: "unavailable" }),
      async (): Promise<FetchUserResult> => {
        throw new Error("boom");
      },
      async (): Promise<FetchUserResult> => ({ kind: "user", userId: "" }),
    ]) {
      const fetchUser = vi.fn(answer);
      const v = createBearerVerifier({ fetchUser });
      expect(await v.verify("x.y.z")).toEqual({ ok: false });
      expect(await v.verify("x.y.z")).toEqual({ ok: false });
      expect(fetchUser).toHaveBeenCalledTimes(2);
    }
  });
  it("survives a synchronous throw from the vendor call", async () => {
    const v = createBearerVerifier({
      fetchUser: () => {
        throw new Error("sync");
      },
    });
    expect(await v.verify("x.y.z")).toEqual({ ok: false });
    expect(v.stats().inFlight).toBe(0);
  });
  it("reset clears the cache", async () => {
    const fetchUser = vi.fn(rejected);
    const v = createBearerVerifier({ fetchUser });
    await v.verify("a.b.c");
    v.reset();
    await v.verify("a.b.c");
    expect(fetchUser).toHaveBeenCalledTimes(2);
  });
});

describe("classifyUserResponse", () => {
  it("accepts only a user with a non-empty id", () => {
    expect(classifyUserResponse({ data: { user: { id: "abc" } }, error: null })).toEqual({
      kind: "user",
      userId: "abc",
    });
    expect(classifyUserResponse({ data: { user: null }, error: null })).toEqual({
      kind: "rejected",
    });
    expect(classifyUserResponse({ data: { user: { id: "" } } })).toEqual({ kind: "rejected" });
    expect(classifyUserResponse({ data: { user: { id: 5 } } })).toEqual({ kind: "rejected" });
    expect(classifyUserResponse({})).toEqual({ kind: "rejected" });
  });
  it("treats 4xx errors as definitive rejections and network or 5xx errors as unavailable", () => {
    expect(classifyUserResponse({ error: { status: 401, name: "AuthApiError" } })).toEqual({
      kind: "rejected",
    });
    expect(classifyUserResponse({ error: { status: 403, name: "AuthApiError" } })).toEqual({
      kind: "rejected",
    });
    for (const status of [408, 429, 418]) {
      expect(
        classifyUserResponse({ error: { status, name: "AuthApiError" } }),
        String(status),
      ).toEqual({
        kind: "unavailable",
      });
    }
    expect(classifyUserResponse({ error: { status: 500, name: "AuthApiError" } })).toEqual({
      kind: "unavailable",
    });
    expect(classifyUserResponse({ error: { name: "AuthRetryableFetchError", status: 0 } })).toEqual(
      { kind: "unavailable" },
    );
    expect(classifyUserResponse({ error: { name: "AuthSessionMissingError" } })).toEqual({
      kind: "unavailable",
    });
  });
});
