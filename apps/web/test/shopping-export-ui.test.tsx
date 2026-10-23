// @vitest-environment jsdom
// Task 014 slice B (web). Component and unit evidence with fake ports, not device or browser evidence.
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatShoppingListText } from "@smartpantry/domain";
import { shoppingFixtures } from "../../mobile/test/fixtures/parity";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
const api = vi.hoisted(() => ({
  shopping: { get: { query: vi.fn() }, setChecked: { mutate: vi.fn() } },
}));
vi.mock("@/lib/trpc-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/trpc-client")>("@/lib/trpc-client");
  return { ...actual, api };
});

import { ShoppingListScreen } from "@/components/shopping-list-screen";
import type { ExportPorts, ShareResult } from "@/lib/shopping-export-ports";

const NOW = new Date(2026, 9, 20, 12).getTime(); // device-local noon, so the local date is 2026-10-20
const TODAY = "2026-10-20";
const GOLDEN_US = "Shopping list, 2026-10-20\n\n- Flour: 16 oz\n- Napkins: 1\n- Eggs: 6";

const qty = (value: string | null, unit: string | null, over: Record<string, unknown> = {}) => ({
  value,
  unit,
  unitWord: null,
  approximate: false,
  originalText: "",
  ...over,
});
const line = (id: string, name: string, over: Record<string, unknown> = {}) => ({
  id,
  name,
  ingredientId: null,
  quantity: qty("2", "each"),
  checked: false,
  edited: false,
  sources: [],
  updatedAt: "x",
  ...over,
});
const listOf = (items: unknown[], measurementSystem = "us_customary") => ({
  measurementSystem,
  items,
});
const THREE = [line("a", "Milk"), line("b", "Rice"), line("c", "Salt", { checked: true })];

function makePorts(over: Partial<ExportPorts> = {}) {
  const copy = vi.fn<(text: string) => Promise<void>>(async () => {});
  const share = vi.fn<(text: string) => Promise<ShareResult>>(async () => "closed");
  return { copy, share, ports: { copy, share, now: () => NOW, ...over } as ExportPorts };
}
const BLOCK = "Exact text that Copy and Share will use";
const textBlock = () => screen.getByRole("textbox", { name: BLOCK });
const exportButton = () => screen.getByRole("button", { name: "Export as text" });
const findShown = (text: string) => screen.findByText(text, { ignore: ".sr-only" });
const liveRegion = () => document.querySelector<HTMLElement>(".sr-only[role=status]")!;

async function openPreview(
  data: unknown,
  ports: ExportPorts,
  user = userEvent.setup(),
): Promise<ReturnType<typeof userEvent.setup>> {
  api.shopping.get.query.mockResolvedValue(data);
  render(<ShoppingListScreen exportPorts={ports} />);
  await waitFor(() => expect(exportButton()).toBeEnabled());
  await user.click(exportButton());
  await screen.findByRole("region", { name: "Text version of your list" });
  return user;
}

beforeEach(() => {
  vi.clearAllMocks();
  api.shopping.setChecked.mutate.mockResolvedValue({});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("export control and preview", () => {
  it("AC1: shows the formatter output for the shared fixtures (web golden)", async () => {
    const { ports } = makePorts();
    await openPreview(shoppingFixtures.us, ports);
    expect(textBlock()).toHaveValue(GOLDEN_US);
    const expected = formatShoppingListText({
      items: shoppingFixtures.us.items,
      measurementSystem: shoppingFixtures.us.measurementSystem,
      generatedOn: TODAY,
      savedOn: null,
    });
    expect(expected.ok && expected.value.text).toBe(GOLDEN_US);
    cleanup();
    await openPreview(shoppingFixtures.metric, ports);
    expect(textBlock()).toHaveValue("Shopping list, 2026-10-20\n\n- Sugar: 200 g");
  });

  it("AC3 and AC9: scope, content and disclosure wording, disclosure above the buttons", async () => {
    const { ports } = makePorts();
    await openPreview(listOf(THREE), ports);
    const region = screen.getByRole("region", { name: "Text version of your list" });
    const scope = within(region).getByText("Includes 2 open items. Left out: 1 checked item.");
    const content = within(region).getByText(
      "Only item names and amounts are included. Nothing from recipes, your pantry, or your household is added. Anything you typed into an item is included as you wrote it.",
    );
    const notice = within(region).getByText(
      "Once you copy or share this text, it leaves Smart Pantry. Other apps can read copied text, and your device may keep or sync its clipboard. Smart Pantry does not see where it goes.",
    );
    const copy = within(region).getByRole("button", { name: "Copy text" });
    const follows = (a: Node, b: Node) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(scope, content)).toBe(true);
    expect(follows(content, notice)).toBe(true);
    expect(follows(notice, copy)).toBe(true);
    expect(within(region).getByRole("button", { name: "Share" })).toBeInTheDocument();
    expect(within(region).getByRole("button", { name: "Close preview" })).toBeInTheDocument();
    cleanup();
    await openPreview(listOf([line("a", "Milk")]), ports);
    expect(screen.getByText("Includes 1 open item. Nothing is left out.")).toBeInTheDocument();
  });

  it("AC6: no Copy or Share control while closed, and nothing happens before an action", async () => {
    const { copy, share, ports } = makePorts();
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const getItem = vi.spyOn(Storage.prototype, "getItem");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    api.shopping.get.query.mockResolvedValue(listOf(THREE));
    render(<ShoppingListScreen exportPorts={ports} />);
    await waitFor(() => expect(exportButton()).toBeEnabled());
    expect(screen.queryByRole("button", { name: "Copy text" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
    const user = userEvent.setup();
    await user.click(exportButton());
    await screen.findByRole("region", { name: "Text version of your list" });
    for (const spy of [copy, share, setItem, getItem, fetchSpy]) expect(spy).not.toHaveBeenCalled();
    expect(api.shopping.get.query).toHaveBeenCalledTimes(1);
    expect(api.shopping.setChecked.mutate).not.toHaveBeenCalled();
  });

  it("AC7: Copy and Share send exactly the previewed text, nothing else", async () => {
    const { copy, share, ports } = makePorts();
    const user = await openPreview(listOf(THREE), ports);
    const previewed = (textBlock() as HTMLTextAreaElement).value;
    const recomputed = formatShoppingListText({
      items: THREE as never,
      measurementSystem: "us_customary",
      generatedOn: TODAY,
      savedOn: null,
    });
    await user.click(screen.getByRole("button", { name: "Copy text" }));
    expect(
      await screen.findByText("Copied to the clipboard.", { ignore: ".sr-only" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Share" }));
    expect(copy).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledTimes(1);
    expect(copy.mock.calls[0]).toEqual([previewed]);
    expect(share.mock.calls[0]).toEqual([previewed]);
    expect(recomputed.ok && recomputed.value.text).toBe(previewed);
    expect(previewed).toBe("Shopping list, 2026-10-20\n\n- Milk: 2\n- Rice: 2");
  });

  it("AC4: hostile text stays inert", async () => {
    const hostile = "<script>alert(1)</script><img src=x onerror=alert(2)>";
    const { ports } = makePorts();
    await openPreview(listOf([line("h", hostile, { quantity: qty(null, null) })]), ports);
    expect(document.querySelector("script")).toBeNull();
    expect(document.querySelector("img")).toBeNull();
    expect(textBlock()).toHaveValue(`Shopping list, ${TODAY}\n\n- ${hostile}`);
  });
});

describe("states", () => {
  it("AC11: the control is disabled with its reason while the list loads", async () => {
    let resolve!: (v: unknown) => void;
    api.shopping.get.query.mockReturnValue(new Promise((r) => (resolve = r)));
    render(<ShoppingListScreen exportPorts={makePorts().ports} />);
    expect(exportButton()).toBeDisabled();
    const reason = screen.getByText("Export is available once your list has loaded.");
    expect(exportButton()).toHaveAccessibleDescription(reason.textContent!);
    expect(screen.getByText("Loading your list…")).toBeInTheDocument();
    await act(async () => resolve(listOf(THREE)));
    await waitFor(() => expect(exportButton()).toBeEnabled());
    expect(screen.queryByText("Export is available once your list has loaded.")).toBeNull();
  });

  it("AC10: an empty list and an all-checked list have different messages and disabled actions", async () => {
    const { ports } = makePorts();
    await openPreview(listOf([]), ports);
    expect(
      screen.getByText("Your shopping list is empty. There is nothing to export."),
    ).toBeVisible();
    const reason = "Copy and Share are unavailable until there is something to export.";
    for (const name of ["Copy text", "Share"]) {
      const b = screen.getByRole("button", { name });
      expect(b).toBeDisabled();
      expect(b).toHaveAccessibleDescription(reason);
    }
    expect(screen.queryByRole("textbox", { name: BLOCK })).toBeNull();
    cleanup();
    await openPreview(listOf([line("a", "Milk", { checked: true })]), ports);
    expect(
      screen.getByText("Your 1 item is checked off, so there is nothing left to export."),
    ).toBeVisible();
    expect(screen.queryByText(/shopping list is empty/)).toBeNull();
    cleanup();
    await openPreview(
      listOf([line("a", "Milk", { checked: true }), line("b", "Rice", { checked: true })]),
      ports,
    );
    expect(
      screen.getByText("All 2 items are checked off, so there is nothing left to export."),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Copy text" })).toBeDisabled();
    expect(ports.copy).not.toHaveBeenCalled();
  });

  it("AC11: a refresh while open keeps the text, Copy and Share, and offers Refresh preview", async () => {
    const { copy, share, ports } = makePorts();
    const user = await openPreview(listOf(THREE), ports);
    const old = "Shopping list, 2026-10-20\n\n- Milk: 2\n- Rice: 2";
    const changed = listOf([THREE[0], line("b", "Rice", { checked: true }), THREE[2]]);
    api.shopping.get.query.mockResolvedValue(changed);
    await user.click(screen.getByRole("checkbox", { name: /Rice/ }));
    expect(
      await findShown("Your list changed. Refresh the preview to see the update."),
    ).toBeInTheDocument();
    expect(textBlock()).toHaveValue(old);
    await user.click(screen.getByRole("button", { name: "Copy text" }));
    await user.click(screen.getByRole("button", { name: "Share" }));
    expect(copy).toHaveBeenCalledWith(old);
    expect(share).toHaveBeenCalledWith(old);
    await user.click(screen.getByRole("button", { name: "Refresh preview" }));
    expect(textBlock()).toHaveValue("Shopping list, 2026-10-20\n\n- Milk: 2");
    expect(
      screen.getByText("Includes 1 open item. Left out: 2 checked items."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Your list changed/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Refresh preview" })).toBeNull();
    expect(screen.getByRole("region", { name: "Text version of your list" })).toHaveFocus();
  });

  it("AC11: identical text raises no notice, and a notice goes away when the data matches again", async () => {
    const user = await openPreview(listOf(THREE), makePorts().ports);
    const notice = "Your list changed. Refresh the preview to see the update.";
    api.shopping.get.query.mockResolvedValue(
      listOf([line("a", "Milk", { edited: true }), THREE[1], { ...THREE[2], checked: true }]),
    );
    await user.click(screen.getByRole("checkbox", { name: /Milk/ }));
    await waitFor(() => expect(api.shopping.get.query).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(notice, { ignore: ".sr-only" })).toBeNull();
    api.shopping.get.query.mockResolvedValue(listOf([THREE[0], THREE[2]]));
    await user.click(screen.getByRole("checkbox", { name: /Milk/ }));
    expect(await findShown(notice)).toBeInTheDocument();
    api.shopping.get.query.mockResolvedValue(listOf(THREE));
    await user.click(screen.getByRole("checkbox", { name: /Milk/ }));
    await waitFor(() => expect(screen.queryByText(notice, { ignore: ".sr-only" })).toBeNull());
    expect(screen.queryByRole("button", { name: "Refresh preview" })).toBeNull();
  });

  it("AC11 and AC16: the change notice is announced, and a midnight rollover is not a change", async () => {
    let clock = NOW;
    const { ports } = makePorts({ now: () => clock });
    const user = await openPreview(listOf(THREE), ports);
    clock = new Date(2026, 9, 21, 0, 30).getTime(); // past local midnight, same data
    api.shopping.get.query.mockResolvedValue(listOf(THREE));
    await user.click(screen.getByRole("checkbox", { name: /Milk/ }));
    await waitFor(() => expect(api.shopping.get.query).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(/Your list changed/)).toBeNull();
    expect(textBlock()).toHaveValue("Shopping list, 2026-10-20\n\n- Milk: 2\n- Rice: 2");
    api.shopping.get.query.mockResolvedValue(listOf([THREE[0], THREE[2]]));
    await user.click(screen.getByRole("checkbox", { name: /Milk/ }));
    await waitFor(() =>
      expect(liveRegion()).toHaveTextContent(
        "Your list changed. Refresh the preview to see the update.",
      ),
    );
  });

  it("AC11: a refresh to zero exportable items raises the notice, then shows the empty message", async () => {
    const user = await openPreview(listOf(THREE), makePorts().ports);
    api.shopping.get.query.mockResolvedValue(listOf([]));
    await user.click(screen.getByRole("checkbox", { name: /Milk/ }));
    await user.click(await screen.findByRole("button", { name: "Refresh preview" }));
    expect(
      screen.getByText("Your shopping list is empty. There is nothing to export."),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Copy text" })).toBeDisabled();
  });

  it("AC12: Copy failing and Share failing, cancelled or closing leave the preview usable", async () => {
    const { copy, share, ports } = makePorts();
    const user = await openPreview(listOf(THREE), ports);
    const text = (textBlock() as HTMLTextAreaElement).value;
    copy.mockRejectedValueOnce(new Error("denied"));
    await user.click(screen.getByRole("button", { name: "Copy text" }));
    expect(
      await findShown("Couldn't copy. You can select the text above and copy it yourself."),
    ).toBeInTheDocument();
    share.mockRejectedValueOnce(new Error("nope"));
    await user.click(screen.getByRole("button", { name: "Share" }));
    expect(
      await findShown("Couldn't open sharing. You can still copy the text."),
    ).toBeInTheDocument();
    share.mockResolvedValueOnce("cancelled");
    await user.click(screen.getByRole("button", { name: "Share" }));
    expect(await findShown("Sharing cancelled. Nothing was sent.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Share" }));
    expect(
      await findShown("Share menu closed. Smart Pantry can't see whether or where it was shared."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Copy text" }));
    expect(await findShown("Copied to the clipboard.")).toBeInTheDocument();
    expect(textBlock()).toHaveValue(text);
    expect(screen.getByRole("button", { name: "Share" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Copy text" })).toBeEnabled();
  });

  it("AC14: missing copy or share is disabled with its reason; the text can be selected by hand", async () => {
    const { ports } = makePorts({ copy: null, share: null });
    await openPreview(listOf(THREE), ports);
    const copyReason = "Copying isn't available here. Select the text above and copy it yourself.";
    const shareReason =
      "Sharing isn't available on this device or browser. You can copy the text instead.";
    expect(screen.getByRole("button", { name: "Copy text" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Copy text" })).toHaveAccessibleDescription(
      copyReason,
    );
    expect(screen.getByRole("button", { name: "Share" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Share" })).toHaveAccessibleDescription(shareReason);
    const box = textBlock() as HTMLTextAreaElement;
    expect(box).toHaveAttribute("readonly");
    box.select();
    expect(box.selectionEnd - box.selectionStart).toBe(box.value.length);
    expect(screen.getByRole("button", { name: "Close preview" })).toBeEnabled();
  });

  it("AC14: the default ports are built in the panel, and a browser without them disables both", async () => {
    Reflect.deleteProperty(navigator, "clipboard"); // user-event installs a clipboard stub on setup()
    api.shopping.get.query.mockResolvedValue(listOf(THREE));
    render(<ShoppingListScreen />);
    await waitFor(() => expect(exportButton()).toBeEnabled());
    fireEvent.click(exportButton());
    expect(await screen.findByRole("button", { name: "Copy text" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Share" })).toBeDisabled();
  });

  it("AC15: after a failed reload the panel and its text are gone", async () => {
    const user = await openPreview(listOf(THREE), makePorts().ports);
    expect(textBlock()).toBeInTheDocument();
    api.shopping.get.query.mockRejectedValue(new TypeError("fetch failed"));
    await user.click(screen.getByRole("checkbox", { name: /Milk/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the server/i);
    expect(screen.queryByRole("button", { name: "Export as text" })).toBeNull();
    expect(screen.queryByRole("textbox", { name: BLOCK })).toBeNull();
    expect(document.body.textContent).not.toContain("Milk");
  });

  it("AC20: a bad clock gives the preparation message and no preview, and the control stays enabled", async () => {
    const { ports } = makePorts({ now: () => NaN });
    api.shopping.get.query.mockResolvedValue(listOf(THREE));
    render(<ShoppingListScreen exportPorts={ports} />);
    await waitFor(() => expect(exportButton()).toBeEnabled());
    await userEvent.setup().click(exportButton());
    expect(
      screen.getByText("Couldn't prepare the text version of your list.", { ignore: ".sr-only" }),
    ).toBeVisible();
    expect(screen.queryByRole("region", { name: "Text version of your list" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Copy text" })).toBeNull();
    expect(exportButton()).toBeEnabled();
    await waitFor(() =>
      expect(liveRegion()).toHaveTextContent("Couldn't prepare the text version of your list."),
    );
  });
});

describe("accessibility", () => {
  it("AC16: axe passes closed and open, with reasons associated", async () => {
    const opts = { rules: { "color-contrast": { enabled: false } } };
    const { ports } = makePorts({ share: null });
    const user = await openPreview(listOf(THREE), ports);
    const open = await axe.run(document.body, opts);
    expect(open.violations).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Close preview" }));
    expect((await axe.run(document.body, opts)).violations).toEqual([]);
  });

  it("AC16: focus moves to the region on open and back to Export as text on close; keyboard order", async () => {
    const user = await openPreview(listOf(THREE), makePorts().ports);
    const region = screen.getByRole("region", { name: "Text version of your list" });
    expect(region).toHaveFocus();
    for (const name of ["textbox", "Copy text", "Share", "Close preview"]) {
      await user.tab();
      expect(name === "textbox" ? textBlock() : screen.getByRole("button", { name })).toHaveFocus();
    }
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("region", { name: "Text version of your list" })).toBeNull();
    expect(exportButton()).toHaveFocus();
  });

  it("AC16: outcomes are announced in one persistent polite region, repeats included", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    const { ports } = makePorts();
    api.shopping.get.query.mockResolvedValue(listOf(THREE));
    render(<ShoppingListScreen exportPorts={ports} />);
    await waitFor(() => expect(exportButton()).toBeEnabled());
    const region = liveRegion();
    expect(region).toHaveAttribute("aria-live", "polite");
    const seen: string[] = [];
    new MutationObserver(() => seen.push(region.textContent ?? "")).observe(region, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    await user.click(exportButton());
    await waitFor(() => expect(region).toHaveTextContent("Preview opened. 2 items included."));
    await user.click(screen.getByRole("button", { name: "Copy text" }));
    await waitFor(() => expect(region).toHaveTextContent("Copied to the clipboard."));
    await user.click(screen.getByRole("button", { name: "Copy text" }));
    await act(() => vi.advanceTimersByTimeAsync(5));
    await user.click(screen.getByRole("button", { name: "Close preview" }));
    await waitFor(() => expect(region).toHaveTextContent("Preview closed."));
    expect(liveRegion()).toBe(region);
    const copied = seen.reduce(
      (n, t, i) => n + (t === "Copied to the clipboard." && seen[i - 1] !== t ? 1 : 0),
      0,
    );
    expect(copied).toBe(2);
  });

  it("AC19: wording has no order or purchase words", async () => {
    const { ports } = makePorts({ copy: null });
    await openPreview(listOf(THREE), ports);
    expect(
      screen.getByRole("region", { name: "Text version of your list" }).textContent,
    ).not.toMatch(/\border|purchas|bought/i);
  });
});

describe("component evidence, not end-to-end: AC18 journey (step 6)", () => {
  it("previews before any copy or share, and sends exactly the previewed text", async () => {
    const { copy, share, ports } = makePorts();
    api.shopping.get.query.mockResolvedValue(shoppingFixtures.us);
    render(<ShoppingListScreen exportPorts={ports} />);
    await waitFor(() => expect(exportButton()).toBeEnabled());
    expect(screen.queryByRole("button", { name: "Copy text" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
    expect(copy).not.toHaveBeenCalled();
    expect(share).not.toHaveBeenCalled();

    const user = userEvent.setup();
    await user.click(exportButton());
    const region = await screen.findByRole("region", { name: "Text version of your list" });
    expect(
      within(region).getByText("Includes 3 open items. Left out: 1 checked item."),
    ).toBeVisible();
    expect(within(region).getByText(/^Only item names and amounts are included\./)).toBeVisible();
    expect(
      within(region).getByText(/^Once you copy or share this text, it leaves Smart Pantry\./),
    ).toBeVisible();
    expect(copy).not.toHaveBeenCalled();
    expect(share).not.toHaveBeenCalled();

    const previewed = (textBlock() as HTMLTextAreaElement).value;
    const recomputed = formatShoppingListText({
      items: shoppingFixtures.us.items,
      measurementSystem: shoppingFixtures.us.measurementSystem,
      generatedOn: TODAY,
      savedOn: null,
    });
    await user.click(screen.getByRole("button", { name: "Copy text" }));
    await user.click(screen.getByRole("button", { name: "Share" }));
    expect(copy).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledTimes(1);
    expect(copy.mock.calls[0]![0]).toBe(previewed);
    expect(share.mock.calls[0]![0]).toBe(previewed);
    expect(recomputed.ok && recomputed.value.text).toBe(previewed);
    expect(previewed).toBe(GOLDEN_US);
  });
});

describe("privacy seams (AC8)", () => {
  it("logs and errors carry no list content", async () => {
    const secret = "Secret Salsa 9000";
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
    const errors: unknown[] = [];
    const onError = (e: ErrorEvent) => errors.push(e);
    window.addEventListener("error", onError);
    const { ports } = makePorts();
    const user = await openPreview(listOf([line("s", secret)]), ports);
    await user.click(screen.getByRole("button", { name: "Copy text" }));
    await user.click(screen.getByRole("button", { name: "Share" }));
    await user.click(screen.getByRole("button", { name: "Close preview" }));
    window.removeEventListener("error", onError);
    expect(errors).toEqual([]);
    for (const s of spies) expect(JSON.stringify(s.mock.calls)).not.toContain("Salsa");
  });

  it("the web export files use no navigator, clipboard, fetch, analytics or console outside the ports", () => {
    const read = (p: string) => readFileSync(new URL(p, `file://${process.cwd()}/`), "utf8");
    for (const file of [
      "components/shopping-export-panel.tsx",
      "components/shopping-list-screen.tsx",
    ]) {
      expect(read(file)).not.toMatch(/navigator|Clipboard|fetch\(|\bfetch\b/);
    }
    for (const file of ["components/shopping-export-panel.tsx", "lib/shopping-export-ports.ts"]) {
      expect(read(file)).not.toMatch(
        /analytics|console\.|localStorage|sessionStorage|trpc-client/i,
      );
    }
  });
});
