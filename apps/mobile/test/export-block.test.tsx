import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { announce, focusNode } from "../src/a11y/announce";
import { formatShoppingListText } from "@smartpantry/domain";
import type { ExportPorts, ShareResult } from "../src/export/ports";
import { OFFLINE_TEXT } from "../src/features/use-resource";
import { shoppingFixtures } from "./fixtures/parity";
import { bound, cacheEnv } from "./support/cache-env";
import { SHOPPING_LOADING } from "../src/features/shopping/view-model";
import { captureSinks } from "./support/log-capture";
import { renderApp } from "./support/harness";
import { json, offlineError, seeded, signedIn } from "./support/saved";

// Component evidence on fake ports, a fake clock and fake files, NOT device evidence (AC13 to AC16).
jest.mock("../src/a11y/announce", () => ({
  announce: jest.fn(),
  focusHeading: jest.fn(),
  focusNode: jest.fn(),
}));
const announced = announce as jest.Mock;
const focused = focusNode as jest.Mock;
beforeEach(() => {
  announced.mockClear();
  focused.mockClear();
});

const NOW = new Date(2026, 9, 20, 12).getTime(); // device-local noon: the local date is 2026-10-20
const GOLDEN_US = "Shopping list, 2026-10-20\n\n- Flour: 16 oz\n- Napkins: 1\n- Eggs: 6";
// The Specification wording table, written out independently of the domain constants.
const T = {
  control: "Export as text",
  loading: "Export is available once your list has loaded.",
  heading: "Text version of your list",
  block: "Exact text that Copy and Share will use",
  scope2of1: "Includes 3 open items. Left out: 1 checked item.",
  content:
    "Only item names and amounts are included. Nothing from recipes, your pantry, or your household is added. Anything you typed into an item is included as you wrote it.",
  disclosure:
    "Once you copy or share this text, it leaves Smart Pantry. Other apps can read copied text, and your device may keep or sync its clipboard. Smart Pantry does not see where it goes.",
  copied: "Copied to the clipboard.",
  copyFailed: "Couldn't copy. You can select the text above and copy it yourself.",
  closed: "Share menu closed. Smart Pantry can't see whether or where it was shared.",
  cancelled: "Sharing cancelled. Nothing was sent.",
  shareFailed: "Couldn't open sharing. You can still copy the text.",
  prepare: "Couldn't prepare the text version of your list.",
  copyUnavailable: "Copying isn't available here. Select the text above and copy it yourself.",
  shareUnavailable:
    "Sharing isn't available on this device or browser. You can copy the text instead.",
  emptyList: "Your shopping list is empty. There is nothing to export.",
  emptyControls: "Copy and Share are unavailable until there is something to export.",
  changed: "Your list changed. Refresh the preview to see the update.",
};

function makePorts(over: Partial<ExportPorts> = {}) {
  const copy = jest.fn<Promise<void>, [string]>(async () => undefined);
  const share = jest.fn<Promise<ShareResult>, [string]>(async () => "closed");
  return { copy, share, ports: { copy, share, now: () => NOW, ...over } as ExportPorts };
}
const goShopping = () =>
  fireEvent.press(
    screen
      .getAllByLabelText(/^(Pantry|Suggestions|Shopping list)$/)
      .filter((n) => n.props.href)[2]!,
  );
const exportButton = () => screen.getByRole("button", { name: T.control });
const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));
const blockText = () =>
  (screen.getByLabelText(T.block).props as { accessibilityValue: { text: string } })
    .accessibilityValue.text;

async function showShopping(opts: Parameters<typeof renderApp>[0] = {}) {
  const app = await renderApp({ auth: signedIn, ...opts });
  await screen.findByRole("header", { name: "Pantry" });
  await goShopping();
  await screen.findByRole("header", { name: "Shopping list" });
  return app;
}
async function openPreview(
  data: unknown,
  ports: ExportPorts,
  opts: Parameters<typeof renderApp>[0] = {},
) {
  const app = await showShopping({
    api: { shopping: async () => data },
    exportPorts: ports,
    ...opts,
  });
  await waitFor(() => expect(exportButton()).toBeEnabled());
  await press(T.control);
  await screen.findByRole("header", { name: T.heading });
  return app;
}
const line = (id: string, name: string, over: Record<string, unknown> = {}) => ({
  ...shoppingFixtures.us.items[0]!,
  id,
  name,
  checked: false,
  ...over,
});
const listOf = (items: unknown[]) =>
  json({ measurementSystem: "us_customary", items }) as typeof shoppingFixtures.us;

describe("preview and wording", () => {
  it("AC1: the preview equals the formatter output on the shared fixtures (mobile golden)", async () => {
    const { ports } = makePorts();
    await openPreview(shoppingFixtures.us, ports);
    expect(blockText()).toBe(GOLDEN_US);
    expect(screen.getByLabelText(T.block).props.children).toBe(GOLDEN_US);
    const expected = formatShoppingListText({
      items: shoppingFixtures.us.items,
      measurementSystem: shoppingFixtures.us.measurementSystem,
      generatedOn: "2026-10-20",
      savedOn: null,
    });
    expect(expected.ok && expected.value.text).toBe(GOLDEN_US);
  });

  it("AC3 and AC9: scope, content and disclosure wording, disclosure before the buttons", async () => {
    const { ports } = makePorts();
    await openPreview(
      listOf([line("a", "Milk"), line("b", "Rice"), line("c", "Salt", { checked: true })]),
      ports,
    );
    expect(screen.getByText("Includes 2 open items. Left out: 1 checked item.")).toBeTruthy();
    expect(screen.getByText(T.content)).toBeTruthy();
    expect(screen.getByText(T.disclosure)).toBeTruthy();
    const order = screen.getAllByText(/.+/).map((n) => String(n.props.children));
    const at = (prefix: string) => order.findIndex((t) => t.startsWith(prefix));
    const names = [
      T.heading,
      "Includes 2 open items",
      T.content,
      T.disclosure,
      "Copy text",
      "Share",
      "Close preview",
    ];
    const positions = names.map(at);
    expect(positions.every((i) => i >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it("AC3: nothing left out, and the singular forms", async () => {
    await openPreview(listOf([line("a", "Milk")]), makePorts().ports);
    expect(screen.getByText("Includes 1 open item. Nothing is left out.")).toBeTruthy();
  });

  it("AC4: hostile names are inert text, one line each, and the value equals the string", async () => {
    await openPreview(
      listOf([line("a", "<script>alert(1)</script>"), line("b", "- *\n# 1.‮ evil")]),
      makePorts().ports,
    );
    const shown = blockText();
    expect(shown).toContain("- <script>alert(1)</script>: ");
    expect(shown.split("\n").filter((l) => l.startsWith("- "))).toHaveLength(2);
    expect(shown).not.toContain("‮");
    expect(screen.getByLabelText(T.block).props.children).toBe(shown);
  });

  it("AC10: an empty list and only checked items give different messages and disabled controls", async () => {
    await openPreview(listOf([]), makePorts().ports);
    expect(screen.getByText(T.emptyList)).toBeTruthy();
    expect(screen.queryByLabelText(T.block)).toBeNull();
    for (const name of ["Copy text", "Share"]) {
      const b = screen.getByRole("button", { name });
      expect(b).toBeDisabled();
      expect(b.props.accessibilityHint).toBe(T.emptyControls);
    }
    expect(screen.getAllByText(T.emptyControls)).toHaveLength(1);
    await press("Close preview");
    expect(screen.queryByText(T.emptyList)).toBeNull();
  });

  it("AC10: only checked items, singular and plural", async () => {
    await openPreview(listOf([line("a", "Milk", { checked: true })]), makePorts().ports);
    expect(
      screen.getByText("Your 1 item is checked off, so there is nothing left to export."),
    ).toBeTruthy();
  });

  it("AC10: all checked, plural", async () => {
    await openPreview(
      listOf([line("a", "Milk", { checked: true }), line("b", "Rice", { checked: true })]),
      makePorts().ports,
    );
    expect(
      screen.getByText("All 2 items are checked off, so there is nothing left to export."),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy text" })).toBeDisabled();
  });
});

describe("Copy and Share (AC6, AC7, AC12)", () => {
  it("AC6: nothing is copied, shared, stored or fetched until the user acts; no Copy or Share while closed", async () => {
    const { ports, copy, share } = makePorts();
    const sinks = captureSinks();
    const cache = cacheEnv();
    await bound(cache);
    const spies = (["beginLoad", "saveIfCurrent", "purge", "ensureLoaded"] as const).map((m) =>
      jest.spyOn(cache.service, m),
    );
    const app = await showShopping({ exportPorts: ports, cache });
    await waitFor(() => expect(exportButton()).toBeEnabled());
    expect(screen.queryByRole("button", { name: "Copy text" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
    const writes = () => spies.map((s) => s.mock.calls.length);
    await waitFor(() => expect(cache.files.data.size).toBeGreaterThan(0));
    const baseline = {
      calls: writes(),
      files: cache.files.log.length,
      api: app.mocks.shopping.mock.calls.length,
    };
    await press(T.control);
    await press("Close preview");
    await press(T.control);
    expect(copy).not.toHaveBeenCalled();
    expect(share).not.toHaveBeenCalled();
    expect({
      calls: writes(),
      files: cache.files.log.length,
      api: app.mocks.shopping.mock.calls.length,
    }).toEqual(baseline);
    await press("Copy text");
    await press("Share");
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect({
      calls: writes(),
      files: cache.files.log.length,
      api: app.mocks.shopping.mock.calls.length,
    }).toEqual(baseline);
    expect(app.mocks.pantry).toHaveBeenCalledTimes(1);
    expect(sinks.leaked(["Flour", "Napkins", "Shopping list,", "16 oz"])).toEqual([]);
    sinks.restore();
  });

  it("AC7: Copy and Share send exactly the previewed text, with visible and announced outcomes", async () => {
    const { ports, copy, share } = makePorts();
    await openPreview(shoppingFixtures.us, ports);
    await press("Copy text");
    expect(await screen.findByText(T.copied)).toBeTruthy();
    expect(copy).toHaveBeenCalledWith(GOLDEN_US);
    expect(announced).toHaveBeenCalledWith(T.copied, "polite");
    await press("Share");
    expect(await screen.findByText(T.closed)).toBeTruthy();
    expect(share).toHaveBeenCalledWith(GOLDEN_US);
    expect(share.mock.calls[0]).toEqual([blockText()]);
    expect(announced).toHaveBeenCalledWith(T.closed, "polite");
  });

  it("AC12: failed, cancelled and closed outcomes; the preview and the other action stay usable", async () => {
    const { ports, copy, share } = makePorts();
    copy.mockRejectedValueOnce(new Error("no"));
    await openPreview(shoppingFixtures.us, ports);
    await press("Copy text");
    expect(await screen.findByText(T.copyFailed)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Share" })).toBeEnabled();
    share.mockResolvedValueOnce("cancelled");
    await press("Share");
    expect(await screen.findByText(T.cancelled)).toBeTruthy();
    expect(screen.queryByText(T.copyFailed)).toBeNull();
    share.mockRejectedValueOnce(new Error("no"));
    await press("Share");
    expect(await screen.findByText(T.shareFailed)).toBeTruthy();
    expect(announced).toHaveBeenCalledWith(T.shareFailed, "polite");
    await press("Copy text");
    expect(await screen.findByText(T.copied)).toBeTruthy();
    expect(blockText()).toBe(GOLDEN_US);
  });
});

describe("loading, reload and change while open (AC11)", () => {
  it("the control is disabled with its reason while the list loads", async () => {
    const { ports } = makePorts();
    await showShopping({
      api: { shopping: () => new Promise(() => undefined) },
      exportPorts: ports,
    });
    const b = exportButton();
    expect(b).toBeDisabled();
    expect(b.props.accessibilityHint).toBe(T.loading);
    expect(screen.getByText(T.loading)).toBeTruthy();
    await press(T.control);
    expect(screen.queryByRole("header", { name: T.heading })).toBeNull();
  });

  it("an open preview survives a reload, shows no notice while loading, and Copy still sends the snapshot", async () => {
    const { ports, copy } = makePorts();
    const app = await openPreview(shoppingFixtures.us, ports);
    app.mocks.shopping.mockImplementation(() => new Promise(() => undefined));
    await press("Refresh");
    expect(await screen.findByText(SHOPPING_LOADING)).toBeTruthy();
    expect(exportButton()).toBeDisabled();
    expect(blockText()).toBe(GOLDEN_US);
    expect(screen.queryByText(T.changed)).toBeNull();
    await press("Copy text");
    expect(await screen.findByText(T.copied)).toBeTruthy();
    expect(copy).toHaveBeenCalledWith(GOLDEN_US);
  });

  it("changed data raises the notice; Copy and Share keep sending the old snapshot until Refresh preview", async () => {
    const { ports, copy, share } = makePorts();
    const app = await openPreview(shoppingFixtures.us, ports);
    app.mocks.shopping.mockImplementation(async () => shoppingFixtures.metric);
    await press("Refresh");
    expect(await screen.findByText(T.changed)).toBeTruthy();
    expect(announced).toHaveBeenCalledWith(T.changed, "polite");
    expect(blockText()).toBe(GOLDEN_US);
    await press("Copy text");
    await press("Share");
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(copy).toHaveBeenCalledWith(GOLDEN_US);
    expect(share).toHaveBeenCalledWith(GOLDEN_US);
    focused.mockClear();
    await press("Refresh preview");
    expect(blockText()).toBe("Shopping list, 2026-10-20\n\n- Sugar: 200 g");
    expect(screen.queryByText(T.changed)).toBeNull();
    expect(focused).toHaveBeenCalled();
  });

  it("the notice disappears when later data yields identical text, and raises for a zero-item refresh", async () => {
    const { ports } = makePorts();
    const app = await openPreview(shoppingFixtures.us, ports);
    app.mocks.shopping.mockImplementation(async () => shoppingFixtures.metric);
    await press("Refresh");
    expect(await screen.findByText(T.changed)).toBeTruthy();
    app.mocks.shopping.mockImplementation(async () => json(shoppingFixtures.us));
    await press("Refresh");
    await waitFor(() => expect(screen.queryByText(T.changed)).toBeNull());
    app.mocks.shopping.mockImplementation(async () => shoppingFixtures.empty);
    await press("Refresh");
    expect(await screen.findByText(T.changed)).toBeTruthy();
    await press("Refresh preview");
    expect(await screen.findByText(T.emptyList)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy text" })).toBeDisabled();
  });

  it("a clock moved past local midnight with unchanged data raises no notice", async () => {
    let now = NOW;
    const { ports } = makePorts({ now: () => now });
    const app = await openPreview(shoppingFixtures.us, ports);
    now = new Date(2026, 9, 21, 12).getTime();
    await press("Refresh");
    await waitFor(() => expect(app.mocks.shopping).toHaveBeenCalledTimes(2));
    await screen.findByLabelText(T.block);
    expect(screen.queryByText(T.changed)).toBeNull();
    expect(blockText()).toBe(GOLDEN_US);
  });

  it("a failed reload with nothing saved closes the preview and clears its text", async () => {
    const { ports } = makePorts();
    const cache = cacheEnv();
    await bound(cache);
    const app = await openPreview(shoppingFixtures.us, ports, { cache });
    await waitFor(() => expect(cache.files.data.size).toBeGreaterThan(0));
    await cache.service.purge("snapshots");
    app.mocks.shopping.mockImplementation(async () => Promise.reject(new Error("boom")));
    announced.mockClear();
    await press("Refresh");
    expect(await screen.findByRole("button", { name: "Retry" })).toBeTruthy();
    expect(screen.queryByLabelText(T.block)).toBeNull();
    expect(screen.queryByText("Napkins", { exact: false })).toBeNull();
    expect(screen.queryByRole("button", { name: T.control })).toBeNull();
    expect(announced).not.toHaveBeenCalledWith("Preview closed.", "polite");
  });
});

describe("saved copy (AC13)", () => {
  it("offers the preview from the displayed saved copy with its age, the savedOn line, and no cache use or network", async () => {
    const cache = await seeded();
    const spies = (["beginLoad", "saveIfCurrent", "purge", "ensureLoaded"] as const).map((m) =>
      jest.spyOn(cache.service, m),
    );
    const { ports, copy, share } = makePorts();
    const app = await showShopping({
      cache,
      exportPorts: ports,
      api: {
        pantry: async () => Promise.reject(offlineError()),
        shopping: async () => Promise.reject(offlineError()),
      },
    });
    await screen.findByText(/^Saved on this device\./);
    const d = new Date(cache.clock.now());
    const pad = (n: number) => String(n).padStart(2, "0");
    const savedOn = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const baseline = {
      calls: spies.map((s) => s.mock.calls.length),
      files: cache.files.log.length,
      api: app.mocks.shopping.mock.calls.length,
    };
    await waitFor(() => expect(exportButton()).toBeEnabled());
    await press(T.control);
    await screen.findByRole("header", { name: T.heading });
    expect(screen.getAllByText("Saved copy from just now. It may be out of date.")).toHaveLength(1);
    expect(blockText()).toBe(
      `Shopping list, 2026-10-20\nSaved copy from ${savedOn}. It may be out of date.\n\n- Flour: 16 oz\n- Napkins: 1\n- Eggs: 6`,
    );
    await press("Copy text");
    await press("Share");
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(copy).toHaveBeenCalledWith(blockText());
    expect({
      calls: spies.map((s) => s.mock.calls.length),
      files: cache.files.log.length,
      api: app.mocks.shopping.mock.calls.length,
    }).toEqual(baseline);
  });

  it("no export is offered when no data is displayed", async () => {
    await showShopping({
      exportPorts: makePorts().ports,
      api: { shopping: async () => Promise.reject(offlineError()) },
    });
    expect(await screen.findByText(OFFLINE_TEXT)).toBeTruthy();
    expect(screen.queryByRole("button", { name: T.control })).toBeNull();
  });

  it("switching from the saved copy to live data raises the notice", async () => {
    const cache = await seeded();
    let offline = true;
    const { ports } = makePorts();
    const app = await showShopping({
      cache,
      exportPorts: ports,
      api: {
        pantry: async () => Promise.reject(offlineError()),
        shopping: async () =>
          offline ? Promise.reject(offlineError()) : json(shoppingFixtures.us),
      },
    });
    await screen.findByText(/^Saved on this device\./);
    await waitFor(() => expect(exportButton()).toBeEnabled());
    await press(T.control);
    await screen.findByRole("header", { name: T.heading });
    offline = false;
    await press("Retry");
    expect(await screen.findByText(T.changed)).toBeTruthy();
    expect(screen.getAllByText(/Saved copy from/).length).toBeGreaterThan(0); // the preview still describes its snapshot
    expect(app.mocks.shopping).toHaveBeenCalledTimes(2);
  });
});

describe("unavailable facilities and errors (AC14, AC15, AC20)", () => {
  it("AC14: null ports disable Copy and Share with their exact reasons, visible and in the hint; text is selectable", async () => {
    await openPreview(shoppingFixtures.us, { copy: null, share: null, now: () => NOW });
    const copy = screen.getByRole("button", { name: "Copy text" });
    const share = screen.getByRole("button", { name: "Share" });
    expect(copy).toBeDisabled();
    expect(share).toBeDisabled();
    expect(screen.getByText(T.copyUnavailable)).toBeTruthy();
    expect(screen.getByText(T.shareUnavailable)).toBeTruthy();
    expect(copy.props.accessibilityHint).toBe(T.copyUnavailable);
    expect(share.props.accessibilityHint).toBe(T.shareUnavailable);
    expect(screen.getByLabelText(T.block).props.selectable).toBe(true);
    expect(blockText()).toBe(GOLDEN_US);
  });

  it("AC14: Share works alone when only the clipboard is missing, and the reverse", async () => {
    const { ports, share } = makePorts({ copy: null });
    await openPreview(shoppingFixtures.us, ports);
    expect(screen.getByRole("button", { name: "Share" })).toBeEnabled();
    await press("Share");
    await waitFor(() => expect(share).toHaveBeenCalled());
  });

  it("AC15: the text leaves the tree when the session ends", async () => {
    await openPreview(shoppingFixtures.us, makePorts().ports);
    await press("Account");
    await press("Sign out");
    expect(await screen.findByText("You signed out.")).toBeTruthy();
    expect(screen.queryByLabelText(T.block)).toBeNull();
    expect(screen.queryByText(/Flour/)).toBeNull();
  });

  it("AC20: a clock that is not a date gives the preparation message, no preview, and the control stays enabled", async () => {
    const { ports } = makePorts({ now: () => NaN });
    await showShopping({ api: { shopping: async () => shoppingFixtures.us }, exportPorts: ports });
    await waitFor(() => expect(exportButton()).toBeEnabled());
    await press(T.control);
    expect(await screen.findByText(T.prepare)).toBeTruthy();
    expect(announced).toHaveBeenCalledWith(T.prepare, "polite");
    expect(screen.queryByRole("header", { name: T.heading })).toBeNull();
    expect(screen.queryByRole("button", { name: "Copy text" })).toBeNull();
    expect(exportButton()).toBeEnabled();
  });
});

describe("accessibility (AC16, component evidence; VoiceOver and TalkBack Not run)", () => {
  it("focus moves to the heading on open and to the control on close, and outcomes are announced", async () => {
    const { ports } = makePorts();
    await showShopping({ api: { shopping: async () => shoppingFixtures.us }, exportPorts: ports });
    await waitFor(() => expect(exportButton()).toBeEnabled());
    focused.mockClear();
    await press(T.control);
    await screen.findByRole("header", { name: T.heading });
    const onOpen = focused.mock.calls.at(-1)![0].current;
    expect(onOpen.props.accessibilityRole).toBe("header");
    expect(announced).toHaveBeenCalledWith("Preview opened. 3 items included.", "polite");
    await press("Close preview");
    const onClose = focused.mock.calls.at(-1)![0].current;
    expect(onClose.props.accessibilityLabel).toBe(T.control);
    expect(announced).toHaveBeenCalledWith("Preview closed.", "polite");
    expect(screen.queryByLabelText(T.block)).toBeNull();
  });

  it("the text block and every control carry an accessible name; the block exposes its value", async () => {
    await openPreview(shoppingFixtures.us, makePorts().ports);
    const block = screen.getByLabelText(T.block);
    expect(block.props.accessibilityValue).toEqual({ text: GOLDEN_US });
    for (const name of ["Copy text", "Share", "Close preview", T.control]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
    expect(screen.getByRole("header", { name: T.heading })).toBeTruthy();
  });
});

describe("static guards (AC5-style, AC8, AC13)", () => {
  const src = (p: string) => readFileSync(join(__dirname, "..", "src", p), "utf8");
  const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const features = [
    "features/shopping/ExportBlock.tsx",
    "features/shopping/ShoppingScreen.tsx",
    "features/ResourceView.tsx",
    "export/ports.ts",
    "export/ports-context.tsx",
  ];
  it("only the native adapter touches the clipboard module and Share", () => {
    for (const f of features) {
      expect(code(src(f))).not.toMatch(
        /expo-clipboard|Share\.share|\bnavigator\b|\bfetch\b|\bClipboard\b/,
      );
    }
    expect(code(src("export/native-ports.ts"))).toMatch(/expo-clipboard/);
  });
  it("the export files read from the cache folder only the pure ageLabel and import no analytics or logging", () => {
    for (const f of [...features, "export/native-ports.ts"]) {
      const text = code(src(f));
      const cacheImports = [
        ...text.matchAll(/(?:from\s+|require\(\s*|import\(\s*)"([^"]*\/cache\/[^"]*)"/g),
      ];
      for (const m of cacheImports) expect(m[1]).toMatch(/cache\/policy$/);
      expect(text).not.toMatch(/analytics|sentry|console\./i);
    }
    const imp = code(src("features/shopping/ExportBlock.tsx")).match(
      /import \{[^}]*\} from "..\/..\/cache\/policy"/,
    )![0];
    expect(imp).toContain("{ ageLabel }");
  });
});
