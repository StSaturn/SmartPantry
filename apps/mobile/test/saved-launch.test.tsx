import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { RECONNECT_HINT, RECONNECT_LABEL, STILL_OFFLINE } from "../src/cache/policy";
import { OFFLINE_TEXT } from "../src/features/use-resource";
import { renderApp } from "./support/harness";
import { FLOUR, json, seeded } from "./support/saved";
import { pantryFixture } from "./fixtures/parity";

// Component evidence on fake ports (a fake restore), NOT device evidence (AC27). The R-012-22 cooldown is Not run.
jest.mock("../src/a11y/announce", () => ({ announce: jest.fn(), focusHeading: jest.fn() }));
const offline = { kind: "offline" as const };
const settle = () => new Promise((r) => setTimeout(r, 60));
const tab = (i: number) =>
  fireEvent.press(
    screen.getAllByLabelText(/^(Pantry|Suggestions|Shopping list)$/).filter((n) => n.props.href)[
      i
    ]!,
  );
const callCounts = (m: { mocks: Record<string, jest.Mock> }) =>
  Object.values(m.mocks).map((f) => f.mock.calls.length);

describe("AC2: offline at launch shows saved tabs read-only", () => {
  it("shows both saved views, makes no API call, offers no Account button, Suggestions stays No connection", async () => {
    const cache = await seeded();
    const app = await renderApp({ auth: { restore: async () => offline }, cache });
    expect(await screen.findByText(FLOUR)).toBeTruthy();
    expect(screen.getByText(/^Saved on this device\./)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Account" })).toBeNull();
    expect(screen.getByRole("button", { name: RECONNECT_LABEL })).toBeTruthy();
    expect(screen.getByText(RECONNECT_HINT)).toBeTruthy();
    tab(2);
    expect(await screen.findByText(/Flour/)).toBeTruthy();
    tab(1);
    await screen.findByRole("header", { name: "Suggestions" });
    expect(await screen.findByText(OFFLINE_TEXT)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Account" })).toBeNull();
    await settle();
    expect(callCounts(app)).toEqual([0, 0, 0, 0]);
  });
  it("a ready launch with the same snapshots does call the API (negative control)", async () => {
    const cache = await seeded();
    const app = await renderApp({ auth: { restore: async () => ({ kind: "session" }) }, cache });
    await screen.findByText(FLOUR);
    expect(app.mocks.pantry).toHaveBeenCalled();
  });
  it("both views ineligible shows the existing offline screen unchanged", async () => {
    const cache = await seeded();
    await cache.service.purge("snapshots");
    await renderApp({ auth: { restore: async () => offline }, cache });
    expect(await screen.findByRole("button", { name: "Retry" })).toBeTruthy();
    expect(screen.getByText(RECONNECT_HINT)).toBeTruthy();
    expect(screen.queryByText(/Saved on this device/)).toBeNull();
  });
  it("a view without a snapshot shows No connection with Try to reconnect", async () => {
    const cache = await seeded();
    await cache.service.purge("snapshots");
    await cache.service.bind("SYNTH-HOUSE-1", () => true);
    await cache.service.saveIfCurrent("pantry", cache.service.beginLoad("pantry"), []);
    await renderApp({ auth: { restore: async () => offline }, cache });
    expect(await screen.findByText(/Your pantry was empty/)).toBeTruthy();
    tab(2);
    expect(await screen.findByText(OFFLINE_TEXT)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: RECONNECT_LABEL }).length).toBeGreaterThan(0);
  });
});

describe("AC19: identity proof at offline launch", () => {
  it("shows nothing and purges nothing when the identity cannot be read", async () => {
    const cache = await seeded();
    cache.identity.userId = null;
    await renderApp({ auth: { restore: async () => offline }, cache });
    expect(await screen.findByRole("button", { name: "Retry" })).toBeTruthy();
    expect(screen.queryByText(FLOUR)).toBeNull();
    expect(cache.files.data.size).toBe(2);
    expect(cache.binding.record).not.toBeNull();
  });
  it("shows nothing and purges nothing when the keystore is locked or the binding is absent", async () => {
    for (const hit of [
      (c: Awaited<ReturnType<typeof seeded>>) => (c.binding.locked = true),
      (c: Awaited<ReturnType<typeof seeded>>) => (c.binding.record = null),
    ]) {
      const cache = await seeded();
      hit(cache);
      const view = await renderApp({ auth: { restore: async () => offline }, cache });
      expect(await screen.findByRole("button", { name: "Retry" })).toBeTruthy();
      expect(screen.queryByText(FLOUR)).toBeNull();
      expect(cache.files.data.size).toBe(2);
      view.unmount();
    }
  });
  it("a provably different user sees nothing and the data is purged", async () => {
    const cache = await seeded();
    cache.identity.userId = "SYNTH-USER-2";
    await renderApp({ auth: { restore: async () => offline }, cache });
    expect(await screen.findByRole("button", { name: "Retry" })).toBeTruthy();
    expect(screen.queryByText(FLOUR)).toBeNull();
    await waitFor(() => expect(cache.files.data.size).toBe(0));
    expect(cache.binding.record).toBeNull();
  });
});

describe("AC13: reconnect from offline at launch", () => {
  it("success: the same tabs stay mounted, no launch screen, views load live and replace the snapshot", async () => {
    const cache = await seeded();
    const restore = jest.fn().mockResolvedValueOnce(offline).mockResolvedValue({ kind: "session" });
    const app = await renderApp({
      auth: { restore },
      cache,
      api: { pantry: async () => json(pantryFixture).slice(2) },
    });
    await screen.findByText(FLOUR);
    const before = cache.service.get("pantry").savedAt!;
    cache.clock.advance(5000);
    fireEvent.press(screen.getAllByRole("button", { name: RECONNECT_LABEL })[0]!);
    await waitFor(() => expect(app.controller.state.tag).toBe("ready"));
    await waitFor(() => expect(app.mocks.pantry).toHaveBeenCalled());
    expect(screen.queryByText("Opening…")).toBeNull();
    expect(screen.queryByText(/^Saved on this device\./)).toBeNull();
    expect(screen.getByRole("button", { name: "Account" })).toBeTruthy();
    await waitFor(() => expect(cache.service.get("pantry").savedAt).toBe(before + 5000));
  });
  it("success: while the live load is pending, no saved banner or saved row is shown (final-state guard)", async () => {
    const cache = await seeded();
    const restore = jest.fn().mockResolvedValueOnce(offline).mockResolvedValue({ kind: "session" });
    let release: (v: unknown) => void = () => {};
    const app = await renderApp({
      auth: { restore },
      cache,
      api: { pantry: () => new Promise((r) => (release = r)) as never },
    });
    await screen.findByText(FLOUR);
    fireEvent.press(screen.getAllByRole("button", { name: RECONNECT_LABEL })[0]!);
    await waitFor(() => expect(app.controller.state.tag).toBe("ready"));
    await waitFor(() => expect(app.mocks.pantry).toHaveBeenCalled());
    expect(screen.queryByText(/^Saved on this device\./)).toBeNull();
    expect(screen.queryByText(FLOUR)).toBeNull();
    release(json(pantryFixture));
  });
  it("still offline: the saved views stay with the Still-offline line and the hint", async () => {
    const cache = await seeded();
    const app = await renderApp({ auth: { restore: async () => offline }, cache });
    await screen.findByText(FLOUR);
    const before = cache.service.get("pantry").savedAt;
    fireEvent.press(screen.getAllByRole("button", { name: RECONNECT_LABEL })[0]!);
    expect(await screen.findByText(STILL_OFFLINE)).toBeTruthy();
    expect(screen.getByText(RECONNECT_HINT)).toBeTruthy();
    expect(screen.getByText(FLOUR)).toBeTruthy();
    expect(app.controller.state.tag).toBe("offline-at-launch");
    expect(cache.service.get("pantry").savedAt).toBe(before);
    expect(callCounts(app)).toEqual([0, 0, 0, 0]);
  });
  it("renewal refused: sign-in screen, nothing cached on screen, everything purged", async () => {
    const cache = await seeded();
    const restore = jest.fn().mockResolvedValueOnce(offline).mockResolvedValue({ kind: "expired" });
    await renderApp({ auth: { restore }, cache });
    await screen.findByText(FLOUR);
    fireEvent.press(screen.getAllByRole("button", { name: RECONNECT_LABEL })[0]!);
    expect(await screen.findByRole("header", { name: "Sign in" })).toBeTruthy();
    expect(screen.queryByText(FLOUR)).toBeNull();
    await waitFor(() => expect(cache.files.data.size).toBe(0));
    expect(cache.binding.record).toBeNull();
  });
  it("snapshots that expire while displayed return to the plain offline screen without a restart", async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      const cache = await seeded();
      await renderApp({ auth: { restore: async () => offline }, cache });
      await screen.findByText(FLOUR);
      cache.clock.advance(7 * 86_400_000 + 1);
      await jest.advanceTimersByTimeAsync(300_000);
      expect(await screen.findByRole("button", { name: "Retry" })).toBeTruthy();
      expect(screen.queryByText(FLOUR)).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});
