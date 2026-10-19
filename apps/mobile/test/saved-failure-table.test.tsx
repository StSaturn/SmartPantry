import { screen, waitFor } from "@testing-library/react-native";
import { SessionRejectedError } from "../src/api/errors";
import { COULDNT_REFRESH } from "../src/cache/policy";
import { ERROR_TEXT, OFFLINE_TEXT } from "../src/features/use-resource";
import { renderApp } from "./support/harness";
import { FLOUR, apiError, offlineError, seeded, signedIn } from "./support/saved";

// Component evidence, one test per row of the AC3 table (NOT device evidence).
jest.mock("../src/a11y/announce", () => ({ announce: jest.fn(), focusHeading: jest.fn() }));
const fail = (e: unknown) => ({ pantry: async () => Promise.reject(e) });

describe("AC3 failure classification, one row each", () => {
  it("success: live data, no banner, snapshot replaced", async () => {
    const cache = await seeded();
    cache.clock.advance(1000);
    await renderApp({ auth: signedIn, cache });
    await screen.findByText(FLOUR);
    expect(screen.queryByText(/^Saved on this device\./)).toBeNull();
    await waitFor(() => expect(cache.service.get("pantry").savedAt).toBe(cache.clock.t));
  });
  it("offline and timeout (a NetworkError-shaped failure): saved view, snapshot and session kept", async () => {
    const cache = await seeded();
    const app = await renderApp({ auth: signedIn, cache, api: fail(offlineError()) });
    await screen.findByText(FLOUR);
    expect(app.controller.state.tag).toBe("ready");
    expect(cache.files.data.size).toBe(2);
    expect(cache.binding.record).not.toBeNull();
  });
  it.each([
    ["a server error", apiError("INTERNAL_SERVER_ERROR", "boom")],
    ["a 429 answer", apiError("TOO_MANY_REQUESTS", "slow down")],
    ["a malformed response", null],
  ])("%s: saved view with the Couldn't refresh line, snapshot kept", async (_n, error) => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const cache = await seeded();
    await renderApp({
      auth: signedIn,
      cache,
      api: error ? fail(error) : { pantry: async () => ({}) as never },
    });
    expect(await screen.findByText(COULDNT_REFRESH)).toBeTruthy();
    expect(screen.getByText(FLOUR)).toBeTruthy();
    expect(cache.files.data.size).toBe(2);
  });
  it("without a snapshot a server error is the existing error with Retry", async () => {
    const cache = await seeded();
    await cache.service.purge("snapshots");
    await renderApp({ auth: signedIn, cache, api: fail(apiError("INTERNAL_SERVER_ERROR", "x")) });
    expect(await screen.findByText(ERROR_TEXT)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  });
  it("SessionRejectedError: plain error, saved data hidden and purged, session and credentials kept", async () => {
    const cache = await seeded();
    const purge = jest.fn(async () => undefined);
    const app = await renderApp({
      auth: { ...signedIn, purge },
      cache,
      api: fail(new SessionRejectedError()),
    });
    expect(await screen.findByText(ERROR_TEXT)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
    expect(screen.queryByText(FLOUR)).toBeNull();
    expect(screen.queryByText(/Saved on this device/)).toBeNull();
    await waitFor(() => expect(cache.files.data.size).toBe(0));
    expect(app.controller.state.tag).toBe("ready"); // no sign-out, no machine event
    expect(purge).not.toHaveBeenCalled(); // credentials untouched
    expect(cache.binding.record).not.toBeNull(); // the session and household are not refuted
  });
  it("UNAUTHORIZED: sign-in screen, nothing cached shown, everything purged", async () => {
    const cache = await seeded();
    await renderApp({
      auth: signedIn,
      cache,
      api: fail(apiError("UNAUTHORIZED", "SESSION_EXPIRED")),
    });
    expect(await screen.findByRole("header", { name: "Sign in" })).toBeTruthy();
    expect(screen.queryByText(FLOUR)).toBeNull();
    await waitFor(() => expect(cache.files.data.size).toBe(0));
    expect(cache.binding.record).toBeNull();
  });
  it("NO_HOUSEHOLD: needs-setup screen, snapshots purged, the session and binding kept", async () => {
    const cache = await seeded();
    const app = await renderApp({
      auth: signedIn,
      cache,
      api: fail(apiError("FORBIDDEN", "NO_HOUSEHOLD")),
    });
    expect(await screen.findByRole("header", { name: "Account setup" })).toBeTruthy();
    expect(screen.queryByText(FLOUR)).toBeNull();
    await waitFor(() => expect(cache.files.data.size).toBe(0));
    expect(cache.binding.record).not.toBeNull();
    expect(app.controller.state.tag).toBe("needs-setup");
  });
  it("without a snapshot an offline failure is the existing No connection state", async () => {
    const cache = await seeded();
    await cache.service.purge("snapshots");
    await renderApp({ auth: signedIn, cache, api: fail(offlineError()) });
    expect(await screen.findByText(OFFLINE_TEXT)).toBeTruthy();
  });
});
