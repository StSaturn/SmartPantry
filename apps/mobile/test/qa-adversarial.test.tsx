/**
 * QA-authored adversarial probes for Task 012 (Gate 5). Written by the Independent QA session, not by
 * the implementer. These tests AWAIT SEPARATE-SESSION REVIEW before they count as evidence
 * (docs/delivery/phase-gates.md, Gate 5). They only add coverage; no existing test is changed.
 * `it.failing` marks a probed defect: it passes while the defect exists and goes red when it is fixed,
 * so the fixer removes the marker (see the findings log in docs/tasks/012-mobile-client-foundation.md).
 */
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { TRPCClientError } from "@trpc/client";
import { createAllowedApi } from "../src/api/allowed-api";
import { createApiClient, type TokenSource } from "../src/api/client";
import { mapApiError } from "../src/api/errors";
import {
  AUTH_STORAGE_KEY,
  MAX_CHUNKS,
  StorageWriteError,
  createChunkStore,
} from "../src/auth/secure-chunk-store";
import {
  initialMachine,
  reduce,
  type Machine,
  type SessionEvent,
} from "../src/auth/session-machine";
import { pantryRows } from "../src/features/pantry/view-model";
import { shoppingRows } from "../src/features/shopping/view-model";
import { suggestionsViewModel } from "../src/features/suggestions/view-model";
import { FakeSecureStore } from "./support/fake-secure-store";
import { renderApp } from "./support/harness";
import { pantryFixture, shoppingFixtures, suggestionsFixtures } from "./fixtures/parity";
import { err, json, ok } from "./support/trpc";
import * as announce from "../src/a11y/announce";

jest.mock("../src/a11y/announce", () => ({ announce: jest.fn(), focusHeading: jest.fn() }));
const announced = announce.announce as jest.Mock;
beforeEach(() => announced.mockClear());

const signedIn = { restore: async () => ({ kind: "session" as const }) };
const apiError = (code: string, message: string) =>
  new TRPCClientError(message, {
    result: { error: { message, code: 0, data: { code, httpStatus: 0 } } } as never,
  });

/* ---------- session machine: random walks and sequences ---------- */

const EVENTS: Array<() => SessionEvent> = [
  () => ({ type: "RESTORED", result: { kind: "session" } }),
  () => ({ type: "RESTORED", result: { kind: "offline" } }),
  () => ({ type: "RESTORED", result: { kind: "expired" } }),
  () => ({ type: "RESTORED", result: { kind: "none" } }),
  () => ({ type: "RETRY_LAUNCH" }),
  () => ({ type: "CHOOSE_PROVIDER", provider: "google" }),
  () => ({ type: "CHOOSE_PROVIDER", provider: "apple" }),
  () => ({ type: "RETRY_SETUP" }),
  () => ({ type: "READ_DENIED" }),
  () => ({ type: "SESSION_ENDED" }),
  () => ({ type: "SESSION_ENDED", reason: "needs-sign-in" }),
  () => ({ type: "SIGN_OUT" }),
];

describe("QA: session machine invariants", () => {
  it("random walks never throw, never lower the epoch, and only emit effects that match the new state", () => {
    let seed = 987654321;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let walk = 0; walk < 300; walk++) {
      let m: Machine = initialMachine;
      for (let step = 0; step < 60; step++) {
        const pick = rnd();
        let ev: SessionEvent;
        if (pick < 0.15) {
          // a result for a random (possibly stale) epoch
          const epoch = Math.max(0, m.epoch - Math.floor(rnd() * 3));
          const kinds = ["success", "cancelled", "failed", "offline"] as const;
          ev =
            rnd() < 0.5
              ? { type: "SIGN_IN_RESULT", epoch, result: { kind: kinds[Math.floor(rnd() * 4)]! } }
              : {
                  type: "BOOTSTRAP_RESULT",
                  epoch,
                  result: (["ok", "expired", "offline", "failed"] as const)[Math.floor(rnd() * 4)]!,
                };
        } else if (pick < 0.2) {
          ev = {
            type: "SIGN_OUT_DONE",
            epoch: Math.max(0, m.epoch - Math.floor(rnd() * 2)),
            reachedServer: rnd() < 0.5,
          };
        } else {
          ev = EVENTS[Math.floor(rnd() * EVENTS.length)]!();
        }
        const before = m;
        const { machine, effects } = reduce(m, ev);
        expect(machine.epoch).toBeGreaterThanOrEqual(before.epoch);
        for (const e of effects) {
          if (e.type === "bootstrap") {
            expect(machine.state.tag).toBe("setting-up");
            expect(e.epoch).toBe(machine.epoch);
          }
          if (e.type === "signIn") {
            expect(machine.state.tag).toBe("signing-in");
            expect(e.epoch).toBe(machine.epoch);
          }
          if (e.type === "signOut") expect(machine.state.tag).toBe("signing-out");
        }
        // "ready" is only ever entered from a restored session or a successful bootstrap.
        if (machine.state.tag === "ready" && before.state.tag !== "ready") {
          expect(
            (ev.type === "RESTORED" && ev.result.kind === "session") ||
              (ev.type === "BOOTSTRAP_RESULT" && ev.result === "ok"),
          ).toBe(true);
        }
        m = machine;
      }
    }
  });

  it("a stale result never changes state: late bootstrap ok after sign-out, late sign-in after a newer attempt", () => {
    let m = reduce(initialMachine, { type: "RESTORED", result: { kind: "none" } }).machine;
    m = reduce(m, { type: "CHOOSE_PROVIDER", provider: "google" }).machine;
    const staleEpoch = m.epoch;
    m = reduce(m, {
      type: "SIGN_IN_RESULT",
      epoch: staleEpoch,
      result: { kind: "success" },
    }).machine;
    expect(m.state.tag).toBe("setting-up");
    m = reduce(m, { type: "SIGN_OUT" }).machine; // epoch bumps
    const after = reduce(m, { type: "BOOTSTRAP_RESULT", epoch: staleEpoch, result: "ok" });
    expect(after.machine.state.tag).toBe("signing-out");
    expect(after.effects).toEqual([]);
  });

  it("a stale bootstrap result is discarded even when the machine is in setting-up again (epoch, not only state)", () => {
    let m = reduce(initialMachine, { type: "RESTORED", result: { kind: "none" } }).machine;
    m = reduce(m, { type: "CHOOSE_PROVIDER", provider: "google" }).machine;
    const firstEpoch = m.epoch;
    m = reduce(m, {
      type: "SIGN_IN_RESULT",
      epoch: firstEpoch,
      result: { kind: "success" },
    }).machine;
    m = reduce(m, { type: "SESSION_ENDED" }).machine; // session lost during setup
    m = reduce(m, { type: "CHOOSE_PROVIDER", provider: "google" }).machine;
    m = reduce(m, { type: "SIGN_IN_RESULT", epoch: m.epoch, result: { kind: "success" } }).machine;
    expect(m.state.tag).toBe("setting-up");
    expect(m.epoch).toBeGreaterThan(firstEpoch);
    const late = reduce(m, { type: "BOOTSTRAP_RESULT", epoch: firstEpoch, result: "ok" });
    expect(late.machine.state.tag).toBe("setting-up");
    expect(late.effects).toEqual([]);
  });

  it("double taps emit one effect: provider chosen twice, retry setup twice, sign out twice, session ended twice", () => {
    let m = reduce(initialMachine, { type: "RESTORED", result: { kind: "none" } }).machine;
    const first = reduce(m, { type: "CHOOSE_PROVIDER", provider: "google" });
    const second = reduce(first.machine, { type: "CHOOSE_PROVIDER", provider: "google" });
    expect(first.effects).toHaveLength(1);
    expect(second.effects).toEqual([]);

    m = reduce(first.machine, {
      type: "SIGN_IN_RESULT",
      epoch: first.machine.epoch,
      result: { kind: "success" },
    }).machine;
    m = reduce(m, { type: "BOOTSTRAP_RESULT", epoch: m.epoch, result: "failed" }).machine;
    const r1 = reduce(m, { type: "RETRY_SETUP" });
    const r2 = reduce(r1.machine, { type: "RETRY_SETUP" });
    expect(r1.effects.map((e) => e.type)).toEqual(["bootstrap"]);
    expect(r2.effects).toEqual([]);

    const ready = reduce(r1.machine, {
      type: "BOOTSTRAP_RESULT",
      epoch: r1.machine.epoch,
      result: "ok",
    }).machine;
    const o1 = reduce(ready, { type: "SIGN_OUT" });
    const o2 = reduce(o1.machine, { type: "SIGN_OUT" });
    expect(o1.effects).toHaveLength(1);
    expect(o2.effects).toEqual([]);

    const e1 = reduce(ready, { type: "SESSION_ENDED" });
    const e2 = reduce(e1.machine, { type: "SESSION_ENDED" });
    expect(e1.effects.map((e) => e.type)).toEqual(["purge"]);
    expect(e2.effects).toEqual([]);
  });
});

/* ---------- chunk store: boundaries, corruption, and a read/write interleave ---------- */

const text = (n: number) => "x".repeat(n);

describe("QA: chunk store", () => {
  it("accepts exactly 12 chunks, rejects 12 chunks + 1 char, and keeps the previous value intact on rejection", async () => {
    const fake = new FakeSecureStore();
    const store = createChunkStore(fake);
    const limit = MAX_CHUNKS * 512;
    await store.setItem(AUTH_STORAGE_KEY, text(limit));
    expect(await store.getItem(AUTH_STORAGE_KEY)).toBe(text(limit));
    await store.setItem(AUTH_STORAGE_KEY, "previous");
    await expect(store.setItem(AUTH_STORAGE_KEY, text(limit + 1))).rejects.toBeInstanceOf(
      StorageWriteError,
    );
    expect(await store.getItem(AUTH_STORAGE_KEY)).toBe("previous");
  });

  it("structurally invalid meta (bad slot, negative, fractional, oversized count, array) reads as absent and never throws", async () => {
    for (const meta of [
      '{"slot":2,"count":1}',
      '{"slot":0,"count":-1}',
      '{"slot":0,"count":1.5}',
      '{"slot":0,"count":13}',
      "[]",
      "null",
      '"x"',
      "{}",
    ]) {
      const fake = new FakeSecureStore();
      const store = createChunkStore(fake);
      await store.setItem(AUTH_STORAGE_KEY, text(700));
      fake.data.set(`${AUTH_STORAGE_KEY}.meta`, meta);
      expect(await store.getItem(AUTH_STORAGE_KEY)).toBeNull();
      // orphaned chunks are still removed by a purge, and a fresh write works afterwards
      await store.setItem(AUTH_STORAGE_KEY, "fresh");
      expect(await store.getItem(AUTH_STORAGE_KEY)).toBe("fresh");
      await store.purgeAll();
      expect([...fake.data.keys()]).toEqual([]);
    }
  });

  it("purgeAll keeps going past a failing delete, reports false, and removes everything else", async () => {
    const fake = new FakeSecureStore();
    const store = createChunkStore(fake);
    await store.setItem(AUTH_STORAGE_KEY, text(1500));
    const realDelete = fake.deleteItemAsync.bind(fake);
    fake.deleteItemAsync = async (key: string) => {
      if (key.endsWith(".0.1")) throw new Error("injected");
      return realDelete(key);
    };
    expect(await store.purgeAll()).toBe(false);
    expect([...fake.data.keys()]).toEqual([`${AUTH_STORAGE_KEY}.0.1`]);
  });

  // QA-F1 (Low, latent): a reader that started on the old slot loses a chunk when a writer switches
  // slots and deletes the old one; getItem then treats it as corruption and wipes the NEW value too.
  // The auth library serializes storage access in one process, so this is defense in depth, not a
  // reachable failure today (verified by reading auth-js: getSession, refresh, and save all hold the lock).
  it.failing(
    "QA-F1: a read that overlaps a slot switch must not destroy the freshly written value",
    async () => {
      const fake = new FakeSecureStore();
      const store = createChunkStore(fake);
      await store.setItem(AUTH_STORAGE_KEY, text(1100)); // 3 chunks, slot 0
      let gate!: () => void;
      const held = new Promise<void>((r) => (gate = r));
      const realGet = fake.getItemAsync.bind(fake);
      let blocked = false;
      fake.getItemAsync = async (key: string) => {
        if (!blocked && key === `${AUTH_STORAGE_KEY}.0.1`) {
          blocked = true;
          await held; // the reader pauses between chunk 0 and chunk 1
        }
        return realGet(key);
      };
      const reader = store.getItem(AUTH_STORAGE_KEY);
      await new Promise((r) => setTimeout(r, 0));
      await store.setItem(AUTH_STORAGE_KEY, text(900)); // switches to slot 1, deletes slot 0
      gate();
      await reader;
      expect(await store.getItem(AUTH_STORAGE_KEY)).toBe(text(900));
    },
  );
});

/* ---------- API client races and odd responses ---------- */

function apiSetup(
  responses: Array<Response | Error | (() => Response)>,
  tokens: Partial<TokenSource> = {},
) {
  const queue = [...responses];
  const seen: Array<string | null> = [];
  const fetchImpl = jest.fn(async (_input: string | URL | Request, init?: RequestInit) => {
    seen.push(new Headers(init?.headers).get("authorization"));
    const next = queue.shift();
    if (!next) throw new Error("unexpected extra request");
    if (next instanceof Error) throw next;
    return typeof next === "function" ? next() : next;
  });
  const lost = jest.fn();
  const refresh = jest.fn(
    tokens.refresh ?? (async () => ({ kind: "token", token: "t2" }) as const),
  );
  const source: TokenSource = {
    getAccessToken: tokens.getAccessToken ?? (async () => "t1"),
    refresh,
    onSessionLost: lost,
  };
  return {
    api: createAllowedApi(createApiClient("http://localhost:3000", source, fetchImpl)),
    seen,
    lost,
    refresh,
    fetchImpl,
  };
}
const expired = () => json(401, err("UNAUTHORIZED", "SESSION_EXPIRED", 401));

describe("QA: API client races", () => {
  it("two separate expired requests each retry at most once with the renewed token and never loop", async () => {
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    const t = apiSetup(
      [
        expired(),
        expired(),
        json(200, ok([{ id: "a" }])),
        json(200, ok({ items: [], measurementSystem: "metric" })),
      ],
      { refresh: async () => (await gate, { kind: "token", token: "t2" } as const) },
    );
    const p = t.api.pantry.list();
    await new Promise((r) => setTimeout(r, 10)); // a later tick: tRPC does not merge it into the first batch
    const s = t.api.shopping.get();
    await new Promise((r) => setTimeout(r, 10));
    open();
    const [pr, sr] = await Promise.all([p, s]);
    expect(pr).toEqual([{ id: "a" }]);
    expect(sr).toBeTruthy();
    expect(t.fetchImpl).toHaveBeenCalledTimes(4);
    expect(t.refresh).toHaveBeenCalledTimes(2);
    expect(t.seen.filter((h) => h === "Bearer t2")).toHaveLength(2);
    expect(t.lost).not.toHaveBeenCalled();
  });

  it("a renewed token that is refused again keeps the credentials and does not refresh twice", async () => {
    const t = apiSetup([expired(), expired()]);
    const e = await t.api.pantry.list().catch((x: unknown) => x);
    expect(mapApiError(e)).toEqual({ kind: "unknown" });
    expect(t.refresh).toHaveBeenCalledTimes(1);
    expect(t.lost).not.toHaveBeenCalled();
    expect(t.fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("a 401 with a non-JSON body (captive portal or proxy page) is not treated as a sign-out", async () => {
    const t = apiSetup([new Response("<html>login</html>", { status: 401 })]);
    const e = await t.api.pantry.list().catch((x: unknown) => x);
    expect(t.refresh).not.toHaveBeenCalled();
    expect(t.lost).not.toHaveBeenCalled();
    expect(["unknown", "offline"]).toContain(mapApiError(e).kind);
  });

  it("a 500 whose body claims UNAUTHORIZED does not trigger a refresh", async () => {
    const t = apiSetup([json(500, err("UNAUTHORIZED", "SESSION_EXPIRED", 500))]);
    await t.api.pantry.list().catch(() => undefined);
    expect(t.refresh).not.toHaveBeenCalled();
  });

  it("a token read that rejects is No connection and sends nothing", async () => {
    const t = apiSetup([], { getAccessToken: async () => Promise.reject(new Error("network")) });
    const e = await t.api.pantry.list().catch((x: unknown) => x);
    expect(mapApiError(e)).toEqual({ kind: "offline" });
    expect(t.fetchImpl).not.toHaveBeenCalled();
  });

  it("FORBIDDEN with another message is not 'denied' (only NO_HOUSEHOLD is)", () => {
    expect(mapApiError(apiError("FORBIDDEN", "something else"))).toEqual({ kind: "unknown" });
    expect(mapApiError(apiError("FORBIDDEN", "NO_HOUSEHOLD"))).toEqual({ kind: "denied" });
    expect(mapApiError(apiError("UNAUTHORIZED", "anything"))).toEqual({ kind: "signed-out" });
    expect(mapApiError("string")).toEqual({ kind: "unknown" });
    expect(mapApiError(null)).toEqual({ kind: "unknown" });
  });
});

/* ---------- view models: odd but well-formed payloads ---------- */

describe("QA: view-model odd payloads", () => {
  it("handles whitespace-only original text, very long notes, and unicode names without throwing", () => {
    const rows = pantryRows([
      { ...(pantryFixture[0] as object), name: "Crème fraîche 🧈", notes: "n".repeat(10_000) },
      {
        ...(pantryFixture[3] as object),
        quantity: { ...(pantryFixture[3] as { quantity: object }).quantity, originalText: "   " },
      },
    ] as never);
    expect(rows).toHaveLength(2);
    expect(rows[0]!.lines.join("\n")).toContain("Crème fraîche 🧈");
    expect(rows[1]!.lines.join("\n")).not.toContain("You entered");
  });

  it("keeps API order for reversed scores and shows no 'undefined' for an unknown dietary tag", () => {
    const base = suggestionsFixtures.base.suggestions;
    const vm = suggestionsViewModel({
      ...suggestionsFixtures.base,
      suggestions: [
        { ...base[1]!, scorePercent: 5 },
        { ...base[0]!, scorePercent: 99 },
        { ...base[0]!, recipeId: "rX", dietaryTags: ["not-a-real-tag"] },
      ],
    } as never);
    expect(vm.rows.map((r) => r.id)).toEqual([base[1]!.recipeId, base[0]!.recipeId, "rX"]);
    expect(vm.rows.map((r) => r.lines.join(" "))[2]).not.toMatch(/undefined/);
  });

  it("shopping: an edited item without sources is labelled, and a null measurement system does not crash", () => {
    const rows = shoppingRows({
      measurementSystem: "us_customary",
      items: [{ ...(shoppingFixtures.us.items[1] as object), sources: [] }],
    } as never);
    expect(rows[0]!.lines.join(" ")).toContain("edited");
    expect(() =>
      shoppingRows({ ...shoppingFixtures.metric, measurementSystem: null } as never),
    ).not.toThrow();
  });
});

/* ---------- components: races, stale data, expiry mid-session, cross-user leakage ---------- */

describe("QA: screens under races and failures", () => {
  it("a failed refresh after a good load shows the error and removes the earlier rows (AC20, no stale data)", async () => {
    const pantry = jest
      .fn()
      .mockResolvedValueOnce(pantryFixture)
      .mockRejectedValue(new TypeError("Network request failed"));
    await renderApp({ auth: signedIn, api: { pantry } });
    await screen.findByText("Flour 2 lb · 907.18 g");
    fireEvent.press(screen.getByRole("button", { name: "Refresh" }));
    expect(
      await screen.findByText("No connection. Check your connection and try again."),
    ).toBeTruthy();
    expect(screen.queryByText(/Flour/)).toBeNull();
    expect(screen.queryByText(/Rice/)).toBeNull();
  });

  it("the session ending during a refresh shows sign-in with no rows left and purges the credential", async () => {
    const purge = jest.fn(async () => undefined);
    const pantry = jest
      .fn()
      .mockResolvedValueOnce(pantryFixture)
      .mockRejectedValue(apiError("UNAUTHORIZED", "SESSION_EXPIRED"));
    await renderApp({ auth: { ...signedIn, purge }, api: { pantry } });
    await screen.findByText("Flour 2 lb · 907.18 g");
    fireEvent.press(screen.getByRole("button", { name: "Refresh" }));
    expect(
      await screen.findByText("Your session expired. Sign in again to continue."),
    ).toBeTruthy();
    expect(screen.queryByText(/Flour/)).toBeNull();
    expect(purge).toHaveBeenCalledTimes(1);
  });

  it("losing the household during a refresh shows the setup message and zero rows (AC8)", async () => {
    const pantry = jest
      .fn()
      .mockResolvedValueOnce(pantryFixture)
      .mockRejectedValue(apiError("FORBIDDEN", "NO_HOUSEHOLD"));
    await renderApp({ auth: signedIn, api: { pantry } });
    await screen.findByText("Flour 2 lb · 907.18 g");
    fireEvent.press(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByText(/You do not have access to this household/)).toBeTruthy();
    expect(screen.queryByText(/Flour/)).toBeNull();
  });

  it("after sign-out and a new sign-in, the previous user's rows never reappear before the new load answers", async () => {
    let n = 0;
    let release!: (v: unknown) => void;
    const pantry = jest.fn(() => {
      n += 1;
      return n === 1 ? Promise.resolve(pantryFixture) : new Promise<unknown>((r) => (release = r));
    });
    await renderApp({ auth: signedIn, api: { pantry } });
    await screen.findByText("Flour 2 lb · 907.18 g");
    fireEvent.press(screen.getByRole("button", { name: "Account" }));
    fireEvent.press(await screen.findByRole("button", { name: "Sign out" }));
    await screen.findByText("You signed out.");
    fireEvent.press(screen.getByRole("button", { name: "Continue with Google" }));
    expect(await screen.findByText("Loading your pantry…")).toBeTruthy();
    expect(screen.queryByText(/Flour/)).toBeNull();
    await act(async () => release([]));
    expect(await screen.findByText(/Your pantry is empty/)).toBeTruthy();
  });

  it("a hung account.bootstrap keeps 'Setting up' and offers no write or data controls", async () => {
    await renderApp({ api: { bootstrap: () => new Promise(() => undefined) } });
    fireEvent.press(await screen.findByRole("button", { name: "Continue with Google" }));
    expect(await screen.findByText("Setting up your account…")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: /add|edit|delete|check|archive|deduct/i }),
    ).toBeNull();
  });

  it("an older, slower response never overwrites a newer one after repeated Refresh presses", async () => {
    const resolvers: Array<(v: unknown) => void> = [];
    const pantry = jest.fn(() =>
      resolvers.length === 0
        ? Promise.resolve(pantryFixture)
        : new Promise<unknown>((r) => resolvers.push(r)),
    );
    // the first call answers at once; every later call is held so the test controls the order
    pantry.mockImplementationOnce(async () => {
      resolvers.push(() => undefined);
      return pantryFixture;
    });
    await renderApp({ auth: signedIn, api: { pantry } });
    await screen.findByText("Flour 2 lb · 907.18 g");
    fireEvent.press(screen.getByRole("button", { name: "Refresh" }));
    fireEvent.press(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(resolvers.length).toBeGreaterThanOrEqual(2));
    const issued = resolvers.slice(1);
    const named = issued.map((_, i) => [{ ...(pantryFixture[2] as object), name: `RICE-${i}` }]);
    // answer in reverse order: the last issued request must win
    for (let i = issued.length - 1; i >= 0; i--) await act(async () => issued[i]!(named[i]));
    expect(await screen.findByText(new RegExp(`RICE-${issued.length - 1}`))).toBeTruthy();
    for (let i = 0; i < issued.length - 1; i++)
      expect(screen.queryByText(new RegExp(`RICE-${i}`))).toBeNull();
  });
});
