/**
 * QA-authored adversarial probe for Task 012 (Gate 5), AWAITING SEPARATE-SESSION REVIEW. It lives in its
 * own file because the React act environment it drives leaked into later tests in the same file
 * (QA-6); file isolation keeps both files order-independent (checked with --randomize).
 */
import { act, fireEvent, screen } from "@testing-library/react-native";
import { waitFor } from "@testing-library/react-native";
import { renderApp } from "./support/harness";
import { pantryFixture } from "./fixtures/parity";

jest.mock("../src/a11y/announce", () => ({ announce: jest.fn(), focusHeading: jest.fn() }));
const signedIn = { restore: async () => ({ kind: "session" as const }) };

describe("QA: refresh race", () => {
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
    // Leave nothing mounted or pending for the next test (this test used to force a "must run last" order).
    await act(async () => {
      resolvers.forEach((r) => r(pantryFixture));
    });
    await screen.unmount();
  });
});
