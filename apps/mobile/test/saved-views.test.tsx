import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { announce } from "../src/a11y/announce";
import {
  COULDNT_REFRESH,
  SAVED_PANTRY_EMPTY,
  SAVED_SHOPPING_EMPTY,
  STILL_OFFLINE,
} from "../src/cache/policy";
import { pantryRows } from "../src/features/pantry/view-model";
import { OFFLINE_TEXT } from "../src/features/use-resource";
import { pantryFixture, shoppingFixtures } from "./fixtures/parity";
import { cacheEnv } from "./support/cache-env";
import { renderApp } from "./support/harness";
import { FLOUR, apiError, json, offlineError, seeded, signedIn } from "./support/saved";

// Component evidence on fake ports and a fake clock, NOT device evidence (AC27).
jest.mock("../src/a11y/announce", () => ({ announce: jest.fn(), focusHeading: jest.fn() }));
const announced = announce as jest.Mock;
beforeEach(() => announced.mockClear());

const bannerText = () => screen.queryByText(/^Saved on this device\./);
const goShopping = () =>
  fireEvent.press(
    screen
      .getAllByLabelText(/^(Pantry|Suggestions|Shopping list)$/)
      .filter((n) => n.props.href)[2]!,
  );

describe("AC1: offline with a live session shows the saved view", () => {
  it("shows items, banner with age and Retry in place of No connection; views are independent", async () => {
    const cache = await seeded();
    await renderApp({
      auth: signedIn,
      cache,
      api: {
        pantry: async () => Promise.reject(offlineError()),
        shopping: async () => json(shoppingFixtures.metric),
      },
    });
    expect(await screen.findByText(FLOUR)).toBeTruthy();
    expect(bannerText()).toBeTruthy();
    expect(screen.getByText(/just now/)).toBeTruthy();
    expect(screen.getByText(/may be out of date/)).toBeTruthy();
    expect(screen.getByText(/Changes need a connection\./)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
    expect(screen.queryByText(OFFLINE_TEXT)).toBeNull();
    goShopping();
    await screen.findByRole("header", { name: "Shopping list" });
    expect(await screen.findByText(/Sugar/)).toBeTruthy();
    expect(bannerText()).toBeNull(); // Shopping loaded live
  });
  it("the same view without a snapshot shows the existing No connection state (AC7)", async () => {
    const cache = await seeded([], []);
    await cache.service.purge("snapshots");
    await renderApp({
      auth: signedIn,
      cache,
      api: { pantry: async () => Promise.reject(offlineError()) },
    });
    expect(await screen.findByText(OFFLINE_TEXT)).toBeTruthy();
    expect(bannerText()).toBeNull();
    expect(screen.queryByText(/saved/i)).toBeNull();
  });
});

describe("AC8: saved empty is different from nothing saved", () => {
  it("says the pantry and the list were empty when saved", async () => {
    const cache = await seeded([], { measurementSystem: "metric", items: [] });
    await renderApp({
      auth: signedIn,
      cache,
      api: {
        pantry: async () => Promise.reject(offlineError()),
        shopping: async () => Promise.reject(offlineError()),
      },
    });
    expect(await screen.findByText(SAVED_PANTRY_EMPTY)).toBeTruthy();
    goShopping();
    expect(await screen.findByText(SAVED_SHOPPING_EMPTY)).toBeTruthy();
  });
});

describe("AC9: loading never shows old data", () => {
  it("shows the loading state while pending, no banner, then the live result", async () => {
    const cache = await seeded();
    let finish!: (v: unknown) => void;
    await renderApp({
      auth: signedIn,
      cache,
      api: { pantry: () => new Promise((r) => (finish = r)) },
    });
    expect(await screen.findByText("Loading your pantry…")).toBeTruthy();
    expect(screen.queryByText(FLOUR)).toBeNull();
    expect(bannerText()).toBeNull();
    await act(async () => finish([]));
    expect(await screen.findByText(/Your pantry is empty/)).toBeTruthy();
  });
});

describe("AC5: replacement as a whole on success", () => {
  it("shows the server result, drops removed items and moves the saved time", async () => {
    const cache = await seeded();
    const before = cache.service.get("pantry").savedAt!;
    cache.clock.advance(60_000);
    const smaller = json(pantryFixture).slice(2);
    await renderApp({ auth: signedIn, cache, api: { pantry: async () => smaller } });
    expect(await screen.findByText(/^Rice/)).toBeTruthy();
    expect(screen.queryByText(FLOUR)).toBeNull();
    expect(bannerText()).toBeNull();
    await waitFor(() => expect(cache.service.get("pantry").savedAt).toBe(before + 60_000));
    expect((cache.service.get("pantry").payload as unknown[]).length).toBe(2);
  });
  it("a response that cannot produce rows is not saved and keeps the earlier snapshot", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const cache = await seeded();
    const before = cache.service.get("pantry").savedAt;
    await renderApp({ auth: signedIn, cache, api: { pantry: async () => ({}) as never } });
    expect(await screen.findByText(COULDNT_REFRESH)).toBeTruthy();
    expect(cache.service.get("pantry").savedAt).toBe(before);
    expect(screen.getByText(FLOUR)).toBeTruthy();
  });
});

describe("AC6: a failed refresh keeps the copy and says so", () => {
  it("still offline: status line, same saved time, loading state during the attempt", async () => {
    const cache = await seeded();
    const before = cache.service.get("pantry").savedAt;
    let fail = true;
    let release!: () => void;
    const { mocks } = await renderApp({
      auth: signedIn,
      cache,
      api: { pantry: () => (fail ? Promise.reject(offlineError()) : new Promise(() => undefined)) },
    });
    await screen.findByText(FLOUR);
    expect(screen.queryByText(STILL_OFFLINE)).toBeNull(); // the first automatic failure shows no failure line
    announced.mockClear();
    fireEvent.press(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText(STILL_OFFLINE)).toBeTruthy();
    expect(announced).toHaveBeenCalledWith(STILL_OFFLINE, "polite");
    expect(cache.service.get("pantry").savedAt).toBe(before);
    fail = false;
    fireEvent.press(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByText("Loading your pantry…")).toBeTruthy();
    expect(screen.queryByText(FLOUR)).toBeNull();
    expect(mocks.pantry).toHaveBeenCalledTimes(3);
    release?.();
  });
  it("a server error: alert line, announced assertively, snapshot unchanged", async () => {
    const cache = await seeded();
    const before = cache.service.get("pantry").savedAt;
    await renderApp({
      auth: signedIn,
      cache,
      api: { pantry: async () => Promise.reject(apiError("INTERNAL_SERVER_ERROR", "boom")) },
    });
    expect(await screen.findByText(COULDNT_REFRESH)).toBeTruthy();
    expect(announced).toHaveBeenCalledWith(COULDNT_REFRESH, "assertive");
    expect(screen.getByText(FLOUR)).toBeTruthy();
    expect(cache.service.get("pantry").savedAt).toBe(before);
  });
  it("announces the banner politely once when it appears, not the generic No connection alert", async () => {
    const cache = await seeded();
    await renderApp({
      auth: signedIn,
      cache,
      api: { pantry: async () => Promise.reject(offlineError()) },
    });
    await screen.findByText(FLOUR);
    const polite = announced.mock.calls.filter(
      ([t, p]) => /^Saved on this device\./.test(t) && p === "polite",
    );
    expect(polite).toHaveLength(1);
    expect(announced).not.toHaveBeenCalledWith(OFFLINE_TEXT, "assertive");
  });
});

describe("AC10: values preserved exactly", () => {
  it("renders the same rows from a snapshot as from the live response", async () => {
    const live = await renderApp({ auth: signedIn });
    await screen.findByText(FLOUR);
    const liveLabels = screen
      .getAllByLabelText(/^Flour|^Mystery|^Rice|^Salt/)
      .map((n) => n.props.accessibilityLabel);
    live.unmount();
    const cache = await seeded();
    await renderApp({
      auth: signedIn,
      cache,
      api: { pantry: async () => Promise.reject(offlineError()) },
    });
    await screen.findByText(FLOUR);
    const savedLabels = screen
      .getAllByLabelText(/^Flour|^Mystery|^Rice|^Salt/)
      .map((n) => n.props.accessibilityLabel);
    expect(savedLabels).toEqual(liveLabels);
    expect(savedLabels).toEqual(pantryRows(pantryFixture).map((r) => r.label));
  });
});

describe("AC11: read-only", () => {
  it("offers only Account, Refresh and Retry, never calls bootstrap, and says changes need a connection", async () => {
    const cache = await seeded();
    const { mocks } = await renderApp({
      auth: signedIn,
      cache,
      api: { pantry: async () => Promise.reject(offlineError()) },
    });
    await screen.findByText(FLOUR);
    const names = screen
      .getAllByRole("button")
      .filter((b) => !b.props.href)
      .map((b) => b.props.accessibilityLabel)
      .sort();
    expect(names).toEqual(["Account", "Refresh", "Retry"]);
    expect(mocks.bootstrap).not.toHaveBeenCalled();
    expect(screen.getByText(/Changes need a connection\./)).toBeTruthy();
  });
});

describe("AC12: Suggestions are never stored", () => {
  it("a successful Suggestions load leaves only the two view files and no Suggestions plaintext", async () => {
    const cache = cacheEnv();
    const { mocks } = await renderApp({ auth: signedIn, cache });
    await screen.findByText(FLOUR);
    fireEvent.press(
      screen
        .getAllByLabelText(/^(Pantry|Suggestions|Shopping list)$/)
        .filter((n) => n.props.href)[1]!,
    );
    await screen.findByRole("header", { name: "Suggestions" });
    await waitFor(() => expect(mocks.suggestions).toHaveBeenCalled());
    await screen.findByText(/Fluffy Pancakes/);
    await act(async () => undefined);
    const stored = cache.cipher.sealed.join("\n") + JSON.stringify(cache.binding.record);
    expect(stored).not.toContain("Fluffy Pancakes");
    expect(stored).not.toContain("suggestions");
    expect(
      [...cache.files.data.keys()].every((k) => ["pantry.snap", "shopping.snap"].includes(k)),
    ).toBe(true);
  });
});

describe("AC24: only the newest request is displayed and saved", () => {
  it("a slower older load cannot overwrite a newer one on screen or on disk", async () => {
    const { renderHook } = require("@testing-library/react-native");
    const { SessionProvider } = require("../src/navigation/session-context");
    const { SessionController } = require("../src/auth/session-controller");
    const { useSavedResource } = require("../src/features/use-saved-resource");
    const { fakeAuth, fakeApi } = require("./support/harness");
    const cache = await seeded();
    const { api } = fakeApi();
    const controller = new SessionController(fakeAuth(), api, cache.service);
    cache.service.attach({
      tag: () => controller.state.tag,
      epoch: () => controller.epoch,
      isReady: () => controller.state.tag === "ready",
      subscribe: controller.subscribe,
    });
    controller.dispatch({ type: "RESTORED", result: { kind: "session" } });
    const resolvers: Array<(v: unknown) => void> = [];
    const rows = (d: unknown) => d;
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <SessionProvider
        value={{
          controller,
          api,
          auth: fakeAuth(),
          tokensAllowed: true,
          appVersion: "0",
          saved: cache.service,
        }}
      >
        {children}
      </SessionProvider>
    );
    const { result } = await renderHook(
      () =>
        useSavedResource(
          "pantry",
          () => new Promise((r) => resolvers.push(r)),
          "loading",
          () => "ready",
          rows,
        ),
      { wrapper },
    );
    await waitFor(() => expect(resolvers).toHaveLength(1));
    await act(async () => result.current.reload());
    await waitFor(() => expect(resolvers).toHaveLength(2));
    const newer = json(pantryFixture).slice(2, 3);
    await act(async () => resolvers[1]!(newer));
    await act(async () => resolvers[0]!(json(pantryFixture)));
    await waitFor(() => expect(result.current.state.status).toBe("ready"));
    expect(result.current.state.data).toEqual(newer);
    await waitFor(() => expect(cache.service.get("pantry").payload).toEqual(newer));
  });
});
