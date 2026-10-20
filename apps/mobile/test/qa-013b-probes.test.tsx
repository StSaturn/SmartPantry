import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { announce } from "../src/a11y/announce";
import { MAX_AGE_MS, RECONNECT_LABEL, STILL_OFFLINE } from "../src/cache/policy";
import type { AppStateLike } from "../src/auth/supabase-port";
import { OFFLINE_TEXT } from "../src/features/use-resource";
import { SessionRejectedError } from "../src/api/errors";
import { pantryFixture } from "./fixtures/parity";
import { bound, cacheEnv, type CacheEnv } from "./support/cache-env";
import { renderApp } from "./support/harness";
import { captureSinks } from "./support/log-capture";
import { FLOUR, apiError, json, offlineError, seeded, signedIn } from "./support/saved";

// Task 013b independent QA probes (QA-authored). Component evidence on fake storage, fake clock and
// fake session/auth ports: unit/component evidence, NOT device evidence (AC27).
jest.mock("../src/a11y/announce", () => ({ announce: jest.fn(), focusHeading: jest.fn() }));
const announced = announce as jest.Mock;
beforeEach(() => announced.mockClear());
afterEach(() => jest.restoreAllMocks());

/** A fresh service over the same disk, binding, clock and identity: what an app relaunch sees. */
function restarted(old: CacheEnv): CacheEnv {
  const env = cacheEnv();
  old.files.data.forEach((v, k) => env.files.data.set(k, v));
  env.binding.record = old.binding.record;
  env.clock.t = old.clock.t;
  env.identity.userId = old.identity.userId;
  return env;
}

const offline = { kind: "offline" as const };
const offlineBoth = {
  pantry: async () => Promise.reject(offlineError()),
  shopping: async () => Promise.reject(offlineError()),
};
const tab = (i: number) =>
  fireEvent.press(
    screen.getAllByLabelText(/^(Pantry|Suggestions|Shopping list)$/).filter((n) => n.props.href)[
      i
    ]!,
  );
const settle = () => new Promise((r) => setTimeout(r, 60));

describe("QA AC17/AC18 cross-user and cross-household, at the screen", () => {
  it("a different household id at bind time leaves nothing readable offline", async () => {
    const cache = await seeded();
    expect(await cache.service.bind("SYNTH-HOUSE-2", () => true)).toBe(true);
    await renderApp({ auth: signedIn, cache, api: offlineBoth });
    expect(await screen.findByText(OFFLINE_TEXT)).toBeTruthy();
    expect(screen.queryByText(FLOUR)).toBeNull();
    expect(cache.files.data.size).toBe(0);
  });
  it("a different signed-in user sees neither view and the files are gone, even with the session ready", async () => {
    const cache = await seeded();
    cache.identity.userId = "SYNTH-USER-2";
    const relaunched = restarted(cache);
    await renderApp({ auth: signedIn, cache: relaunched, api: offlineBoth });
    expect(await screen.findByText(OFFLINE_TEXT)).toBeTruthy();
    expect(screen.queryByText(/Saved on this device/)).toBeNull();
    tab(2);
    expect(await screen.findByText(OFFLINE_TEXT)).toBeTruthy();
    await waitFor(() => expect(relaunched.files.data.size).toBe(0));
  });
  it("a different user at offline launch sees the existing offline screen and the data is purged", async () => {
    const cache = await seeded();
    cache.identity.userId = "SYNTH-USER-2";
    const relaunched = restarted(cache);
    await renderApp({ auth: { restore: async () => offline }, cache: relaunched });
    expect(await screen.findByRole("button", { name: "Retry" })).toBeTruthy();
    expect(screen.queryByText(FLOUR)).toBeNull();
    await waitFor(() => expect(relaunched.files.data.size).toBe(0));
  });
});

describe("QA AC20 corrupt files at the screen never throw, never show partial data", () => {
  const spyErr = () => jest.spyOn(console, "error").mockImplementation(() => undefined);
  it.each([
    ["random bytes", () => "Zm9vYmFyIG5vdCBhIHJlYWwgc25hcHNob3Q="],
    ["truncated", (v: string) => v.slice(0, Math.floor(v.length / 2))],
    ["empty", () => ""],
    ["not base64 at all", () => "\u0000\u0001{{{ not a record"],
  ])(
    "pantry file replaced by %s: No connection, other view still saved, file deleted",
    async (_n, mutate) => {
      const err = spyErr();
      const cache = await seeded();
      cache.files.data.set("pantry.snap", mutate(cache.files.data.get("pantry.snap")!));
      const relaunched = restarted(cache);
      await renderApp({ auth: signedIn, cache: relaunched, api: offlineBoth });
      expect(await screen.findByText(OFFLINE_TEXT)).toBeTruthy();
      expect(screen.queryByText(FLOUR)).toBeNull();
      await waitFor(() => expect(relaunched.files.data.has("pantry.snap")).toBe(false));
      tab(2);
      expect(await screen.findByText(/Napkins/)).toBeTruthy();
      expect(relaunched.files.data.has("shopping.snap")).toBe(true);
      expect(
        err.mock.calls.filter(
          (c) =>
            !/inside a test was not wrapped in act|not configured to support act/.test(
              String(c[0]),
            ),
        ),
      ).toEqual([]);
      err.mockRestore();
    },
  );
  it("one view's snapshot copied over the other view's file is rejected (cross-view copy)", async () => {
    const cache = await seeded();
    cache.files.data.set("pantry.snap", cache.files.data.get("shopping.snap")!);
    await renderApp({ auth: signedIn, cache: restarted(cache), api: offlineBoth });
    expect(await screen.findByText(OFFLINE_TEXT)).toBeTruthy();
    expect(screen.queryByText(/Napkins/)).toBeNull();
  });
});

describe("QA AC24 in-flight loads cannot write after the world changed", () => {
  it("positive control: the same held load with nothing changed does write the snapshot", async () => {
    const cache = cacheEnv();
    await bound(cache);
    let finish!: (v: unknown) => void;
    await renderApp({
      auth: signedIn,
      cache,
      api: { pantry: () => new Promise((r) => (finish = r)) },
    });
    await screen.findByText("Loading your pantry…");
    await act(async () => finish(json(pantryFixture)));
    expect(await screen.findByText(FLOUR)).toBeTruthy();
    await waitFor(() => expect(cache.files.data.has("pantry.snap")).toBe(true));
  });
  it("a load that resolves after the session ended writes nothing", async () => {
    const cache = cacheEnv();
    await bound(cache);
    let finish!: (v: unknown) => void;
    const app = await renderApp({
      auth: signedIn,
      cache,
      api: { pantry: () => new Promise((r) => (finish = r)) },
    });
    await screen.findByText("Loading your pantry…");
    await act(async () => app.controller.dispatch({ type: "SESSION_ENDED", reason: "expired" }));
    await act(async () => finish(json(pantryFixture)));
    await settle();
    expect(cache.files.data.size).toBe(0);
    expect(screen.queryByText(FLOUR)).toBeNull();
  });
  it("a load that resolves after another user took over the device writes nothing", async () => {
    const cache = cacheEnv();
    await bound(cache);
    let finish!: (v: unknown) => void;
    await renderApp({
      auth: signedIn,
      cache,
      api: { pantry: () => new Promise((r) => (finish = r)) },
    });
    await screen.findByText("Loading your pantry…");
    cache.identity.userId = "SYNTH-USER-2";
    await act(async () => finish(json(pantryFixture)));
    await settle();
    expect(cache.files.data.has("pantry.snap")).toBe(false);
  });
});

describe("QA AC3 SessionRejectedError hides every snapshot, not only the failing view", () => {
  it("shopping rejected: pantry's saved copy is also gone, session stays ready, no sign-out", async () => {
    const cache = await seeded();
    const app = await renderApp({
      auth: signedIn,
      cache,
      api: {
        pantry: async () => Promise.reject(offlineError()),
        shopping: async () => Promise.reject(new SessionRejectedError()),
      },
    });
    expect(await screen.findByText(FLOUR)).toBeTruthy();
    tab(2);
    await screen.findByRole("header", { name: "Shopping list" });
    expect(await screen.findByText(/Something went wrong/)).toBeTruthy();
    expect(screen.queryByText(/Saved on this device/)).toBeNull();
    await waitFor(() => expect(cache.files.data.size).toBe(0));
    expect(app.controller.state.tag).toBe("ready");
    tab(0);
    await screen.findByRole("header", { name: "Pantry" });
    fireEvent.press(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByText(OFFLINE_TEXT)).toBeTruthy();
    expect(screen.queryByText(FLOUR)).toBeNull();
  });
  it("a malformed server answer and a 429 keep the snapshot and never purge it", async () => {
    const err = jest.spyOn(console, "error").mockImplementation(() => undefined);
    for (const failing of [
      async () => Promise.reject(apiError("TOO_MANY_REQUESTS", "slow down")),
      async () => ({ not: "a list" }),
    ]) {
      const cache = await seeded();
      const view = await renderApp({ auth: signedIn, cache, api: { pantry: failing } });
      expect(await screen.findByText(FLOUR)).toBeTruthy();
      expect(cache.files.data.has("pantry.snap")).toBe(true);
      expect(view.controller.state.tag).toBe("ready");
      view.unmount();
    }
    err.mockRestore();
  });
});

describe("QA AC2 offline launch makes no API call under any interaction", () => {
  it("tab hopping, pull to refresh and three failed reconnects call restore only", async () => {
    const cache = await seeded();
    const restore = jest.fn(async () => offline);
    const app = await renderApp({ auth: { restore }, cache });
    expect(await screen.findByText(FLOUR)).toBeTruthy();
    for (const i of [2, 1, 0, 2]) {
      tab(i);
      await settle();
    }
    for (let n = 0; n < 3; n++) {
      fireEvent.press(screen.getAllByRole("button", { name: RECONNECT_LABEL })[0]!);
      await settle();
    }
    expect(restore.mock.calls.length).toBeGreaterThanOrEqual(4);
    expect(Object.values(app.mocks).map((m) => m.mock.calls.length)).toEqual([0, 0, 0, 0]);
    expect(screen.queryByText(/Something went wrong/)).toBeNull();
    app.unmount();
  });
});

describe("QA AC4/AC26 the age words on screen", () => {
  it.each([
    [90_000, "1 minute ago", false],
    [3 * 3_600_000, "3 hours ago", false],
    [25 * 3_600_000, "1 day ago", true],
    [MAX_AGE_MS, "7 days ago", true],
  ])(
    "age %d ms shows %s with the old warning %s and no forbidden word",
    async (age, label, old) => {
      const cache = await seeded();
      cache.clock.advance(age);
      await renderApp({ auth: signedIn, cache, api: offlineBoth });
      const banner = await screen.findByText(/^Saved on this device\./);
      const text = String(banner.props.children);
      expect(text).toContain(label);
      expect(text.includes("This is more than a day old.")).toBe(old);
      expect(text).not.toMatch(/\b(current|latest|live|synced|up to date)\b/i);
    },
  );
  it("a tick of the saved clock does not announce the banner a second time", async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      const cache = await seeded();
      await renderApp({ auth: signedIn, cache, api: offlineBoth });
      await screen.findByText(/^Saved on this device\./);
      const first = announced.mock.calls.filter((c) => /^Saved on this device\./.test(c[0])).length;
      expect(first).toBe(1);
      for (let n = 0; n < 4; n++) {
        await act(async () => {
          cache.clock.advance(60_000);
          await jest.advanceTimersByTimeAsync(60_000);
        });
      }
      expect(screen.getByText(/4 minutes ago/)).toBeTruthy();
      expect(announced.mock.calls.filter((c) => /^Saved on this device\./.test(c[0])).length).toBe(
        1,
      );
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("QA AC11 read-only control inventory by accessible name", () => {
  const WRITE = /\b(add|edit|delete|remove|buy|bought|mark|save|check off|undo)\b/i;
  it("no button in any tab of a saved view or the offline-launch view can add, edit, delete, buy or save", async () => {
    for (const [auth, expected] of [
      [signedIn, "Refresh"],
      [{ restore: async () => offline }, RECONNECT_LABEL],
    ] as const) {
      const cache = await seeded();
      const view = await renderApp({ auth, cache, api: offlineBoth });
      await screen.findByText(FLOUR);
      for (const i of [0, 1, 2]) {
        tab(i);
        await settle();
        const named = screen.getAllByRole("button");
        expect(named.length).toBeGreaterThan(0);
        expect(screen.getAllByRole("button", { name: expected }).length).toBeGreaterThan(0);
        expect(screen.queryAllByRole("button", { name: WRITE })).toEqual([]);
      }
      expect(view.mocks.bootstrap).not.toHaveBeenCalled();
      view.unmount();
    }
  });
});

describe("QA AC25 synthetic markers never reach a sink on the display paths", () => {
  it("rendering the marker offline, then purging on a rejection and a corrupt file, leaks nothing to any sink", async () => {
    const sinks = captureSinks();
    try {
      const marker = "ZZQA-MARKER-ITEM";
      const rows = json(pantryFixture);
      (rows[0] as { name?: string }).name = marker;
      const cache = await seeded(rows);
      let reject = false;
      const app = await renderApp({
        auth: signedIn,
        cache,
        api: {
          pantry: async () => Promise.reject(reject ? new SessionRejectedError() : offlineError()),
        },
      });
      expect(await screen.findByText(new RegExp(marker))).toBeTruthy(); // the marker is on screen
      reject = true;
      fireEvent.press(screen.getAllByRole("button", { name: "Retry" })[0]!);
      await waitFor(() => expect(screen.queryByText(new RegExp(marker))).toBeNull());
      await waitFor(() => expect(cache.files.data.size).toBe(0));
      app.unmount();
      const again = await seeded(rows);
      again.files.tamper("pantry.snap");
      const relaunched = restarted(again);
      await renderApp({ auth: signedIn, cache: relaunched, api: offlineBoth });
      await settle();
      await act(async () => relaunched.service.onForeground());
      await settle();
      expect(sinks.leaked([marker, "SYNTH-USER-1", "SYNTH-HOUSE-1", "token"])).toEqual([]);
    } finally {
      sinks.restore();
    }
  });
});

describe("QA AC14/T013-D10 retention does not depend on what is displayed", () => {
  it("a foreground event deletes expired snapshot files although no saved view is on screen", async () => {
    const listeners = new Set<(s: string) => void>();
    const onState = (s: string) => listeners.forEach((l) => l(s));
    const appState: AppStateLike = {
      current: "active",
      addListener: (cb) => {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
    };
    const cache = await seeded();
    await renderApp({ auth: signedIn, cache, appState });
    expect(await screen.findByText(FLOUR)).toBeTruthy(); // live data: no banner, no saved clock armed
    expect(screen.queryByText(/Saved on this device/)).toBeNull();
    expect(cache.files.data.size).toBeGreaterThan(0);
    cache.files.data.set("pantry.tmp", "stray"); // an interrupted write left behind
    cache.clock.advance(MAX_AGE_MS + 1);
    await act(async () => onState("active"));
    await waitFor(() => expect(cache.files.data.size).toBe(0));
  });
});

describe("QA AC6 positive control for the Still-offline announcement", () => {
  it("a failed Try to reconnect does announce Still offline (so the negative test above can fail)", async () => {
    const cache = await seeded();
    await renderApp({ auth: { restore: async () => offline }, cache });
    expect(await screen.findByText(FLOUR)).toBeTruthy();
    fireEvent.press(screen.getAllByRole("button", { name: RECONNECT_LABEL })[0]!);
    await waitFor(() =>
      expect(announced.mock.calls.some((c) => c[0] === STILL_OFFLINE)).toBe(true),
    );
  });
});

describe("QA AC25 control: the sink capture really captures", () => {
  it("a marker written to console.error reaches the capture", () => {
    const sinks = captureSinks();
    try {
      console.error("ZZQA-CONTROL");
      expect(sinks.leaked(["ZZQA-CONTROL"])).toEqual(["ZZQA-CONTROL"]);
    } finally {
      sinks.restore();
    }
  });
});

describe("QA AC9/AC26 a successful reconnect never announces a saved-view failure line", () => {
  it("the transition to ready does not flash Still offline (observable through the announcement)", async () => {
    const cache = await seeded();
    let online = false;
    await renderApp({
      auth: { restore: async () => (online ? { kind: "session" } : offline) },
      cache,
    });
    expect(await screen.findByText(FLOUR)).toBeTruthy();
    online = true;
    fireEvent.press(screen.getAllByRole("button", { name: RECONNECT_LABEL })[0]!);
    await waitFor(() => expect(screen.queryByText(/Saved on this device\./)).toBeNull());
    expect(await screen.findByText(FLOUR)).toBeTruthy(); // live
    await settle();
    expect(announced.mock.calls.some((c) => c[0] === STILL_OFFLINE)).toBe(false);
  });
});
