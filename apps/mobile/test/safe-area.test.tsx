import { screen } from "@testing-library/react-native";
import { renderApp } from "./support/harness";

jest.mock("../src/a11y/announce", () => ({ announce: jest.fn(), focusHeading: jest.fn() }));

// Found on a simulator and an emulator run: with headers off, the first heading drew under the
// status bar and notch. Every screen must pad its content by the safe-area insets.
const insets = { top: 59, left: 0, right: 0, bottom: 34 };
type Node = {
  props?: { style?: unknown; contentContainerStyle?: unknown };
  children?: Array<Node | string> | null;
};
// Only the style props are serialized: the full tree holds circular navigation objects.
const styles = (node: Node | Node[] | null): string[] => {
  if (!node) return [];
  if (Array.isArray(node)) return node.flatMap(styles);
  const own = [node.props?.style, node.props?.contentContainerStyle]
    .filter((v) => v !== undefined)
    .map((v) => JSON.stringify(v));
  return [
    ...own,
    ...(node.children ?? []).flatMap((c) => (typeof c === "string" ? [] : styles(c))),
  ];
};
const rendered = () => styles(screen.toJSON() as Node | Node[] | null).join("|");

describe("safe-area insets (AC26, AC27)", () => {
  it("pads the sign-in screen below the status bar and above the home indicator", async () => {
    await renderApp({ insets });
    await screen.findByRole("header", { name: "Sign in" });
    expect(rendered()).toContain('"paddingTop":75,"paddingBottom":50');
  });
  it("pads a tab screen below the status bar; the tab bar covers the bottom inset", async () => {
    await renderApp({ insets, auth: { restore: async () => ({ kind: "session" as const }) } });
    await screen.findByRole("header", { name: "Pantry" });
    expect(rendered()).toContain('"paddingTop":75,"paddingBottom":16');
  });
  it("adds no extra space on a device without insets", async () => {
    await renderApp();
    await screen.findByRole("header", { name: "Sign in" });
    expect(rendered()).toContain('"paddingTop":16,"paddingBottom":16');
  });
});
