import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { announce } from "../src/a11y/announce";
import { COULDNT_REFRESH, RECONNECT_LABEL } from "../src/cache/policy";
import { colorPairs, contrastRatio, darkPalette, lightPalette, touchTarget } from "../src/ui/theme";
import { renderApp } from "./support/harness";
import { FLOUR, apiError, offlineError, seeded, signedIn } from "./support/saved";

// Static semantics checks, NOT screen-reader evidence. Manual VoiceOver and TalkBack remain risk R8 (accepted, never a pass).
jest.mock("../src/a11y/announce", () => ({ announce: jest.fn(), focusHeading: jest.fn() }));
const announced = announce as jest.Mock;
const flat = (n: { props: { style?: unknown } }) =>
  StyleSheet.flatten(n.props.style as never) ?? {};
const offlinePantry = { pantry: async () => Promise.reject(offlineError()) };

describe("AC26: the saved view's semantics", () => {
  it("the banner is a polite status with the age in words and a text mark; the refresh failure is an alert", async () => {
    const cache = await seeded();
    await renderApp({
      auth: signedIn,
      cache,
      api: { pantry: async () => Promise.reject(apiError("INTERNAL_SERVER_ERROR", "x")) },
    });
    await screen.findByText(FLOUR);
    const banner = screen.getByText(/^Saved on this device\./);
    expect(banner.props.children).toMatch(/just now/);
    let region = banner.parent;
    while (region && region.props.accessibilityLiveRegion === undefined) region = region.parent;
    expect(region?.props.accessibilityLiveRegion).toBe("polite");
    expect(region?.props.accessibilityRole).toBeUndefined();
    expect(screen.getByText("Note:")).toBeTruthy(); // a text mark, not color alone
    let alert = screen.getByText(COULDNT_REFRESH).parent;
    while (alert && alert.props.accessibilityRole === undefined) alert = alert.parent;
    expect(alert?.props.accessibilityRole).toBe("alert");
    expect(announced).toHaveBeenCalledWith(COULDNT_REFRESH, "assertive");
  });

  it("every control is labelled with a 44 pt target, in banner, controls, items order", async () => {
    const cache = await seeded();
    await renderApp({ auth: signedIn, cache, api: offlinePantry });
    await screen.findByText(FLOUR);
    const buttons = screen.getAllByRole("button").filter((b) => !b.props.href);
    expect(buttons.length).toBeGreaterThan(0);
    for (const b of buttons) {
      expect(String(b.props.accessibilityLabel).trim()).not.toBe("");
      expect(flat(b).minHeight).toBeGreaterThanOrEqual(touchTarget);
      expect(flat(b).minWidth).toBeGreaterThanOrEqual(touchTarget);
    }
    const texts = screen.getAllByText(/./).map((n) => String(n.props.children));
    const at = (re: RegExp) => texts.findIndex((t) => re.test(t));
    expect(at(/^Saved on this device\./)).toBeGreaterThan(-1);
    expect(at(/^Saved on this device\./)).toBeLessThan(at(/^Refresh$/));
    expect(at(/^Retry$/)).toBeLessThan(at(/^Flour/));
  });

  it("offline launch labels Try to reconnect and has no Account control", async () => {
    const cache = await seeded();
    await renderApp({ auth: { restore: async () => ({ kind: "offline" }) }, cache });
    await screen.findByText(FLOUR);
    const reconnect = screen.getAllByRole("button", { name: RECONNECT_LABEL });
    expect(reconnect.length).toBeGreaterThan(0);
    expect(flat(reconnect[0]!).minHeight).toBeGreaterThanOrEqual(touchTarget);
    expect(screen.queryByRole("button", { name: "Account" })).toBeNull();
    fireEvent.press(reconnect[0]!);
  });

  it("the new text never truncates or fixes a height, and the colors it uses meet the contrast checks", () => {
    for (const f of ["features/SavedBanner.tsx", "features/ResourceView.tsx"]) {
      const src = readFileSync(join(__dirname, "..", "src", f), "utf8");
      expect(src).not.toMatch(/numberOfLines|ellipsizeMode|adjustsFontSizeToFit|\bheight:/);
    }
    for (const palette of [lightPalette, darkPalette]) {
      for (const { fg, bg, min } of colorPairs.filter(
        (p) => p.fg === "notice" || p.fg === "text",
      )) {
        expect(contrastRatio(palette[fg], palette[bg])).toBeGreaterThanOrEqual(min);
      }
    }
  });
});
