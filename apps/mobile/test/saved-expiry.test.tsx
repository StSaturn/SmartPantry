import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { AppStateLike } from "../src/auth/supabase-port";
import { MAX_AGE_MS } from "../src/cache/policy";
import { OFFLINE_TEXT } from "../src/features/use-resource";
import { renderApp } from "./support/harness";
import { FLOUR, offlineError, seeded, signedIn } from "./support/saved";

// Component evidence: one time source (jest fake timers + system time), NOT device evidence (AC27).
jest.mock("../src/a11y/announce", () => ({ announce: jest.fn(), focusHeading: jest.fn() }));
const T0 = 1_700_000_000_000;
const offlinePantry = { pantry: async () => Promise.reject(offlineError()) };

/**
 * The snapshot is saved at T0 on the fake clock, then the clock is moved so the snapshot has the given age.
 * `elapse` moves the clock and the fake timers together, so every boundary is exact on the clock.
 */
async function seededAt(ageMs: number) {
  jest.setSystemTime(T0);
  const cache = await seeded();
  cache.clock.advance(ageMs);
  return cache;
}
const elapse = (cache: Awaited<ReturnType<typeof seeded>>, ms: number) =>
  act(async () => {
    cache.clock.advance(ms);
    if (ms > 0) await jest.advanceTimersByTimeAsync(ms);
  });
beforeAll(() => jest.useFakeTimers({ advanceTimers: true, now: T0 }));
afterAll(() => jest.useRealTimers());

describe("AC14: exact 7-day expiry while displayed (T013-D2, T013-D10)", () => {
  it("only timer advancement flips the view: eligible at exactly 7 days, gone 1 ms later, file deleted", async () => {
    const cache = await seededAt(MAX_AGE_MS - 120_000);
    await renderApp({ auth: signedIn, cache, api: offlinePantry });
    expect(await screen.findByText(FLOUR)).toBeTruthy();
    await elapse(cache, 119_999);
    expect(screen.getByText(FLOUR)).toBeTruthy(); // age 7 d - 1 ms
    await elapse(cache, 1);
    expect(screen.getByText(FLOUR)).toBeTruthy(); // age exactly 7 d is still eligible
    expect(cache.files.data.has("pantry.snap")).toBe(true);
    await elapse(cache, 1); // 7 d + 1 ms: no re-render trigger other than the armed timer
    await waitFor(() => expect(screen.queryByText(FLOUR)).toBeNull());
    expect(await screen.findByText(OFFLINE_TEXT)).toBeTruthy();
    await waitFor(() => expect(cache.files.data.has("pantry.snap")).toBe(false));
  });
  it("foreground re-checks without any timer", async () => {
    let onState!: (s: string) => void;
    const appState: AppStateLike = {
      current: "active",
      addListener: (cb) => {
        onState = cb;
        return () => undefined;
      },
    };
    const cache = await seededAt(0);
    await renderApp({ auth: signedIn, cache, api: offlinePantry, appState });
    await screen.findByText(FLOUR);
    cache.clock.advance(MAX_AGE_MS + 1);
    await act(async () => onState("active"));
    await waitFor(() => expect(screen.queryByText(FLOUR)).toBeNull());
    expect(await screen.findByText(OFFLINE_TEXT)).toBeTruthy();
  });
  it("a clock moved back more than 5 minutes hides and purges; up to 5 minutes reads just now", async () => {
    const cache = await seededAt(-300_000);
    await renderApp({ auth: signedIn, cache, api: offlinePantry });
    expect(await screen.findByText(FLOUR)).toBeTruthy();
    expect(screen.getByText(/just now/)).toBeTruthy();
    await elapse(cache, -1); // 5 minutes and 1 ms behind the saved time
    await act(() => jest.advanceTimersByTimeAsync(300_000));
    await waitFor(() => expect(screen.queryByText(FLOUR)).toBeNull());
    await waitFor(() => expect(cache.files.data.has("pantry.snap")).toBe(false));
  });
  it("an offline launch makes no API call even after more than the 15 s load budget", async () => {
    const cache = await seededAt(0);
    const app = await renderApp({ auth: { restore: async () => ({ kind: "offline" }) }, cache });
    await screen.findByText(FLOUR);
    await act(() => jest.advanceTimersByTimeAsync(20_000));
    expect(Object.values(app.mocks).map((m) => (m as jest.Mock).mock.calls.length)).toEqual([
      0, 0, 0, 0,
    ]);
  });
  it("a late timer is never drawn: the clock jumps 8 days with no timer fired, the next action hides it", async () => {
    const cache = await seededAt(0);
    await renderApp({ auth: signedIn, cache, api: offlinePantry });
    await screen.findByText(FLOUR);
    // The clock moves without any timer callback running.
    cache.clock.advance(8 * 86_400_000);
    // A plain re-render with no action and no timer must already hide it (the render-time guard).
    await act(async () => (cache.service as unknown as { notify(): void }).notify());
    expect(screen.queryByText(FLOUR)).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText(OFFLINE_TEXT)).toBeTruthy();
    expect(screen.queryByText(FLOUR)).toBeNull();
    await waitFor(() => expect(cache.files.data.has("pantry.snap")).toBe(false));
  });
});
