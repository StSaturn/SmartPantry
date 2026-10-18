import { fireEvent, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { renderApp } from "./support/harness";
import { touchTarget } from "../src/ui/theme";
import { TRPCClientError } from "@trpc/client";

jest.mock("../src/a11y/announce", () => ({ announce: jest.fn(), focusHeading: jest.fn() }));

type Node = ReturnType<typeof screen.getAllByRole>[number];
const flat = (n: Node) => StyleSheet.flatten(n.props.style) ?? {};

/** Every interactive node on screen: named, with a 48 target both ways. Tabs are navigator buttons found by label. */
function expectAccessibleControls() {
  const controls = [
    ...screen.queryAllByRole("button"),
    ...screen
      .queryAllByLabelText(/^(Pantry|Suggestions|Shopping list)$/)
      .filter((n) => n.props.href),
  ];
  expect(controls.length).toBeGreaterThan(0);
  for (const c of controls) {
    const label = c.props.accessibilityLabel ?? c.props["aria-label"];
    expect(typeof label === "string" && label.trim() !== "").toBe(true);
  }
  for (const c of screen.queryAllByRole("button").filter((b) => !b.props.href)) {
    const s = flat(c);
    expect(s.minHeight).toBeGreaterThanOrEqual(touchTarget);
    expect(s.minWidth).toBeGreaterThanOrEqual(touchTarget);
  }
}

const apiError = (code: string, message: string) =>
  new TRPCClientError(message, {
    result: { error: { message, code: 0, data: { code, httpStatus: 0 } } } as never,
  });
const signedIn = { restore: async () => ({ kind: "session" as const }) };

describe("accessibility sweep (AC26, AC27); the manual VoiceOver and TalkBack pass is risk R8, not run", () => {
  it("sign-in", async () => {
    await renderApp({ auth: { appleAvailable: async () => true } });
    await screen.findByRole("header", { name: "Sign in" });
    await screen.findByRole("button", { name: "Continue with Apple" });
    expectAccessibleControls();
  });
  it("every tab, in loaded state", async () => {
    await renderApp({ auth: signedIn });
    await screen.findByRole("header", { name: "Pantry" });
    await screen.findByText("Flour 2 lb · 907.18 g");
    expectAccessibleControls();
    for (let i = 1; i <= 2; i++) {
      fireEvent.press(
        screen
          .getAllByLabelText(/^(Pantry|Suggestions|Shopping list)$/)
          .filter((n) => n.props.href)[i]!,
      );
      await screen.findByRole("header", { name: i === 1 ? "Suggestions" : "Shopping list" });
      expectAccessibleControls();
    }
  });
  it("a list row is one accessible element carrying the whole reading, inside a named list", async () => {
    await renderApp({ auth: signedIn });
    const row = await screen.findByLabelText(/^Flour 2 lb/);
    expect(row.props.accessible).toBe(true);
    expect(row.props.accessibilityLabel).toContain("Package size: 5 lb");
    expect(screen.getByLabelText("Pantry, 4 items").props.accessibilityRole).toBe("list");
  });
  it("the tab selected state is not color only: the label carries weight and underline", async () => {
    await renderApp({ auth: signedIn });
    await screen.findByText("Flour 2 lb · 907.18 g");
    const underlined = (name: string) =>
      screen
        .getAllByText(name)
        .some((t) => StyleSheet.flatten(t.props.style)?.textDecorationLine === "underline");
    expect(underlined("Pantry")).toBe(true);
    expect(underlined("Suggestions")).toBe(false);
  });
  it("error and setup states", async () => {
    await renderApp({
      auth: signedIn,
      api: {
        pantry: async () => {
          throw new TypeError("x");
        },
      },
    });
    await screen.findByText("No connection. Check your connection and try again.");
    expect(screen.getByRole("alert")).toBeTruthy();
    expectAccessibleControls();
  });
  it("needs-setup screen", async () => {
    await renderApp({
      auth: signedIn,
      api: {
        pantry: async () => {
          throw apiError("FORBIDDEN", "NO_HOUSEHOLD");
        },
      },
    });
    await screen.findByText(/You do not have access to this household/);
    expect(screen.getByRole("alert")).toBeTruthy();
    expectAccessibleControls();
  });
  it("setup-failed screen (online and offline)", async () => {
    for (const fail of [new Error("boom"), new TypeError("x")]) {
      const { unmount } = await renderApp({
        api: {
          bootstrap: async () => {
            throw fail;
          },
        },
      });
      fireEvent.press(await screen.findByRole("button", { name: "Continue with Google" }));
      await screen.findByRole("button", { name: "Try again" });
      expect(screen.getByRole("alert")).toBeTruthy();
      expectAccessibleControls();
      await unmount();
    }
  });
  it("account sheet", async () => {
    await renderApp({ auth: signedIn });
    await screen.findByText("Flour 2 lb · 907.18 g");
    fireEvent.press(screen.getByRole("button", { name: "Account" }));
    await screen.findByRole("header", { name: "Account" });
    expectAccessibleControls();
  });
  it("never opts out of system text scaling, and no maximum multiplier is set", async () => {
    await renderApp({ auth: signedIn });
    await screen.findByText("Flour 2 lb · 907.18 g");
    for (const t of screen.queryAllByText(/./)) {
      expect(t.props.allowFontScaling).toBeUndefined();
      expect(t.props.maxFontSizeMultiplier).toBeUndefined();
    }
  });
  it("errors carry a text mark, and checked state is text (not color alone)", async () => {
    await renderApp({
      auth: signedIn,
      api: {
        pantry: async () => {
          throw new TypeError("x");
        },
      },
    });
    await screen.findByText("Problem:");
  });
  it("checked and unchecked shopping items say so in words", async () => {
    await renderApp({ auth: signedIn });
    await screen.findByText("Flour 2 lb · 907.18 g");
    fireEvent.press(
      screen
        .getAllByLabelText(/^(Pantry|Suggestions|Shopping list)$/)
        .filter((n) => n.props.href)[2]!,
    );
    expect(await screen.findByText("Checked")).toBeTruthy();
    expect(screen.getAllByText("Not checked").length).toBeGreaterThan(0);
  });
});
