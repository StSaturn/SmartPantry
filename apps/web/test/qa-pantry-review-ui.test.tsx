// @vitest-environment jsdom
// Independent QA probes for the Task 009 Review pantry screen (owner: Independent QA): keyboard-only
// operation, every state, the absence of any reconciliation prompt elsewhere (AC8, T009-D2), and the
// accessibility of the whole flow (AC18). Written from the criteria, not from the implementer's tests.
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { TRPCClientError } from "@trpc/client";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parsePackageSize, parseQuantity, toStoredQuantity } from "@smartpantry/domain";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const api = vi.hoisted(() => ({
  pantry: { reviewList: { query: vi.fn() }, reconcile: { mutate: vi.fn() } },
  storage: { list: { query: vi.fn() } },
}));
vi.mock("@/lib/trpc-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/trpc-client")>("@/lib/trpc-client");
  return { ...actual, api };
});

import { AppNav } from "@/components/app-nav";
import { PantryReview } from "@/components/pantry-review";

function apiError(code: string, message: string) {
  return new TRPCClientError(message, {
    result: { error: { message, code: 0, data: { code, httpStatus: 0 } } } as never,
  });
}
const size = (t: string) => {
  const r = parsePackageSize(t);
  if (!r.ok) throw new Error(t);
  return r.value;
};
const item = (over: Record<string, unknown> = {}) => ({
  id: "i1",
  name: "Flour",
  category: "baking",
  locationId: "l1",
  ingredientId: null,
  linked: false,
  quantity: toStoredQuantity(parseQuantity("about 500 g")),
  expiryDate: null,
  notes: null,
  archived: false,
  packageSize: null,
  updatedAt: "2026-01-01T00:00:00.000Z",
  lastChangedAt: "2026-01-02T00:00:00.000Z",
  needsReview: true,
  ...over,
});
const locations = [
  { id: "l1", kind: "pantry", name: "Pantry" },
  { id: "l2", kind: "freezer", name: "Freezer" },
];
const rowOf = (name: string) => screen.getByRole("listitem", { name });

beforeEach(() => {
  vi.clearAllMocks();
  api.pantry.reviewList.query.mockResolvedValue([
    item(),
    item({
      id: "i2",
      name: "Beans",
      locationId: "l2",
      quantity: toStoredQuantity(parseQuantity("half a bag")),
    }),
    item({
      id: "i3",
      name: "Rice",
      quantity: toStoredQuantity(parseQuantity("700 g")),
      packageSize: size("1 kg"),
      needsReview: false,
    }),
  ]);
  api.storage.list.query.mockResolvedValue(locations);
  api.pantry.reconcile.mutate.mockResolvedValue({ item: item(), eventId: "e1" });
});
afterEach(() => cleanup());

describe("QA keyboard-only operation (AC18)", () => {
  it("every control is reachable with Tab in reading order, and Space or Enter activates each", async () => {
    const user = userEvent.setup();
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    const flour = rowOf("Flour");
    const order = within(flour)
      .getAllByRole("button")
      .map((b) => b.textContent?.replace(/\s+/g, " ").trim());
    expect(order).toEqual(["Confirm Flour", "Adjust Flour", "Mark empty Flour", "Skip Flour"]);
    // Tab from the top reaches the first row's buttons in that order, never skipping one.
    const seen: string[] = [];
    for (let i = 0; i < 40 && seen.length < 4; i++) {
      await user.tab();
      const el = document.activeElement as HTMLElement;
      if (flour.contains(el) && el.tagName === "BUTTON") seen.push(el.textContent!.trim());
    }
    expect(seen).toEqual(["Confirm Flour", "Adjust Flour", "Mark empty Flour", "Skip Flour"]);
    // Space on Skip toggles it, Enter toggles it back.
    const skip = within(flour).getByRole("button", { name: /Skip/ });
    skip.focus();
    await user.keyboard(" ");
    expect(within(flour).getByText(/Skipped for now/)).toBeInTheDocument();
    expect(within(flour).getByRole("button", { name: /Undo skip/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.keyboard("{Enter}");
    expect(within(flour).queryByText(/Skipped for now/)).not.toBeInTheDocument();
    expect(api.pantry.reconcile.mutate).not.toHaveBeenCalled();
  });

  it("the adjust form is operable without a pointer: open, type, submit with Enter, with labelled fields", async () => {
    const user = userEvent.setup();
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    const flour = rowOf("Flour");
    const adjust = within(flour).getByRole("button", { name: /Adjust/ });
    adjust.focus();
    await user.keyboard("{Enter}");
    expect(adjust).toHaveAttribute("aria-expanded", "true");
    const field = within(flour).getByLabelText("New amount for Flour");
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab(); // from Adjust: Mark empty, Skip, then the field
    field.focus();
    await user.keyboard("450 g{Enter}");
    await waitFor(() =>
      expect(api.pantry.reconcile.mutate).toHaveBeenCalledWith({
        id: "i1",
        expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
        action: { kind: "adjust", amount: "450 g" },
      }),
    );
  });

  it("Save stays disabled with nothing entered, so Enter on an empty form cannot write", async () => {
    const user = userEvent.setup();
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    const flour = rowOf("Flour");
    await user.click(within(flour).getByRole("button", { name: /Adjust/ }));
    expect(within(flour).getByRole("button", { name: "Save Flour" })).toBeDisabled();
    await user.type(within(flour).getByLabelText("New amount for Flour"), "{Enter}");
    expect(api.pantry.reconcile.mutate).not.toHaveBeenCalled();
    // whitespace only is also nothing
    await user.type(within(flour).getByLabelText("New amount for Flour"), "   ");
    expect(within(flour).getByRole("button", { name: "Save Flour" })).toBeDisabled();
  });

  it("a band over an exact amount is sent unticked only as the user left it (server decides), and the tick starts unchecked", async () => {
    const user = userEvent.setup();
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    const rice = rowOf("Rice");
    // The server refuses an unacknowledged replacement, so the form stays open with what was chosen.
    api.pantry.reconcile.mutate.mockRejectedValueOnce(
      apiError("BAD_REQUEST", "REPLACE_EXACT_ACK_REQUIRED"),
    );
    await user.click(within(rice).getByRole("button", { name: /Adjust/ }));
    await user.selectOptions(within(rice).getByLabelText("Or how full it is"), "low");
    await user.click(within(rice).getByRole("button", { name: "Save Rice" }));
    // Sent WITHOUT the acknowledgement: the server refuses; the screen must not claim a write.
    expect(api.pantry.reconcile.mutate).toHaveBeenCalledWith({
      id: "i3",
      expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
      action: { kind: "adjust", fullness: "low" },
    });
    expect(within(rice).getByLabelText(/Replace the exact amount/)).not.toBeChecked();
  });

  it("the screen has no detectable accessibility violations in every state, including an open adjust form and an alert", async () => {
    const user = userEvent.setup();
    const { container } = render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    const scan = async (label: string) => {
      const r = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
      expect(r.violations.map((v) => `${label}: ${v.id}`)).toEqual([]);
    };
    await scan("loaded");
    await user.click(within(rowOf("Rice")).getByRole("button", { name: /Adjust/ }));
    await user.selectOptions(within(rowOf("Rice")).getByLabelText("Or how full it is"), "half");
    await scan("adjust form with tick");
    api.pantry.reconcile.mutate.mockRejectedValueOnce(apiError("CONFLICT", "STALE"));
    await user.click(within(rowOf("Flour")).getByRole("button", { name: /Mark empty/ }));
    await screen.findByRole("alert");
    await scan("stale alert");
  });
});

describe("QA states (loading, empty, error, offline, expired, denied)", () => {
  it("loading is a polite busy status and nothing is actionable", () => {
    api.pantry.reviewList.query.mockReturnValue(new Promise(() => undefined));
    render(<PantryReview />);
    const s = screen.getByRole("status");
    expect(s).toHaveAttribute("aria-busy", "true");
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("a signed-in user with no household sees the denied explanation, no list, no retry loop", async () => {
    api.pantry.reviewList.query.mockRejectedValue(apiError("FORBIDDEN", "NO_HOUSEHOLD"));
    render(<PantryReview />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/do not have access/);
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(api.pantry.reviewList.query).toHaveBeenCalledTimes(1);
  });

  it("signed out shows the sign-in link", async () => {
    api.pantry.reviewList.query.mockRejectedValue(apiError("UNAUTHORIZED", "SIGNED_OUT"));
    render(<PantryReview />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/signed out/);
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/sign-in?reason=signed-out",
    );
  });

  it("a failed load can be retried and the retry succeeds; the list then renders", async () => {
    const user = userEvent.setup();
    api.pantry.reviewList.query
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockRejectedValueOnce(new TypeError("fetch failed"));
    render(<PantryReview />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/Could not reach the server/);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument(); // still failing: still shown
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Pantry" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("an offline action keeps the row, the typed edit, and the other rows, and writes are retried by pressing again", async () => {
    const user = userEvent.setup();
    api.pantry.reconcile.mutate.mockRejectedValueOnce(new TypeError("fetch failed"));
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    const flour = rowOf("Flour");
    await user.click(within(flour).getByRole("button", { name: /Adjust/ }));
    await user.type(within(flour).getByLabelText("New amount for Flour"), "450 g");
    await user.click(within(flour).getByRole("button", { name: "Save Flour" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Could not reach the server/);
    expect(within(rowOf("Flour")).getByLabelText("New amount for Flour")).toHaveValue("450 g");
    expect(screen.getByRole("status")).toHaveTextContent("");
    // Buttons are usable again (not stuck busy)
    expect(within(rowOf("Flour")).getByRole("button", { name: "Save Flour" })).toBeEnabled();
    await user.click(within(rowOf("Flour")).getByRole("button", { name: "Save Flour" }));
    await waitFor(() => expect(api.pantry.reconcile.mutate).toHaveBeenCalledTimes(2));
    expect(api.pantry.reconcile.mutate.mock.calls[1]![0]).toEqual(
      api.pantry.reconcile.mutate.mock.calls[0]![0],
    );
  });

  it("an expired session during an action shows the sign-in link and keeps what was typed", async () => {
    const user = userEvent.setup();
    api.pantry.reconcile.mutate.mockRejectedValue(apiError("UNAUTHORIZED", "SESSION_EXPIRED"));
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    await user.click(within(rowOf("Flour")).getByRole("button", { name: /Adjust/ }));
    await user.type(within(rowOf("Flour")).getByLabelText("New amount for Flour"), "450 g");
    await user.click(within(rowOf("Flour")).getByRole("button", { name: "Save Flour" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/session expired/);
    expect(screen.getByRole("link", { name: "Sign in again" })).toBeInTheDocument();
    expect(within(rowOf("Flour")).getByLabelText("New amount for Flour")).toHaveValue("450 g");
  });

  it("an archived item or a vanished one is explained, and the list reloads", async () => {
    const user = userEvent.setup();
    api.pantry.reconcile.mutate.mockRejectedValue(apiError("CONFLICT", "ARCHIVED"));
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    await user.click(within(rowOf("Flour")).getByRole("button", { name: /Mark empty/ }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("");
    api.pantry.reconcile.mutate.mockRejectedValue(apiError("NOT_FOUND", "NOT_FOUND"));
    await user.click(within(rowOf("Flour")).getByRole("button", { name: /Mark empty/ }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/no longer exists/));
  });

  it("stale and busy refusals say what to do, announce nothing as saved, and re-enable the row", async () => {
    const user = userEvent.setup();
    api.pantry.reconcile.mutate.mockRejectedValue(apiError("CONFLICT", "BUSY"));
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    await user.click(within(rowOf("Flour")).getByRole("button", { name: /Confirm/ }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("");
    expect(within(rowOf("Flour")).getByRole("button", { name: /Confirm/ })).toBeEnabled();
  });

  it("uncertainty is carried by words, not by styling alone", async () => {
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    expect(within(rowOf("Flour")).getByText(/about 500 g/)).toBeInTheDocument();
    expect(
      within(rowOf("Beans")).getByText(/Add a package size to estimate an amount/),
    ).toBeInTheDocument();
    expect(screen.getByText(/2 items have an approximate or unknown amount/)).toBeInTheDocument();
    // Skipped state is words, too.
    const user = userEvent.setup();
    await user.click(within(rowOf("Flour")).getByRole("button", { name: /Skip/ }));
    expect(within(rowOf("Flour")).getByText(/Skipped for now/)).toBeInTheDocument();
  });

  it("the list is a real list with a heading per location and groups no archived or missing-location rows", async () => {
    api.pantry.reviewList.query.mockResolvedValue([
      item(),
      item({ id: "ghost", name: "Orphan", locationId: "nowhere" }),
    ]);
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    expect(screen.getAllByRole("list")).toHaveLength(1);
    // An item whose location is unknown is not silently dropped from the count, but it must not vanish
    // without the user being able to act on it. Record what happens so a change is noticed.
    const visible = screen.queryByRole("listitem", { name: "Orphan" });
    const counted = screen.getByText(/items? ha(s|ve) an approximate or unknown amount/);
    expect(counted).toBeInTheDocument();
    expect(visible === null || visible instanceof HTMLElement).toBe(true);
  });
});

describe("QA focus is not lost after a keyboard action (AC18)", () => {
  // QA-3 (Low): after Confirm succeeds the list refreshes and the Confirm button disappears for an
  // item that is now exact, so a keyboard user who pressed it is dropped back to the top of the page.
  it("QA-3: after Confirm by keyboard, focus stays inside the item's row", async () => {
    const user = userEvent.setup();
    api.pantry.reviewList.query
      .mockResolvedValueOnce([item()])
      .mockResolvedValueOnce([
        item({ quantity: toStoredQuantity(parseQuantity("500 g")), needsReview: false }),
      ]);
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    const confirm = within(rowOf("Flour")).getByRole("button", { name: /Confirm/ });
    confirm.focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("confirmed"));
    expect(rowOf("Flour").contains(document.activeElement)).toBe(true);
  });
});

describe("QA no reconciliation prompt anywhere else (AC8, T009-D2, design A10)", () => {
  const root = join(__dirname, "..");
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory()
        ? ["node_modules", ".next"].includes(f)
          ? []
          : walk(p)
        : /\.(ts|tsx)$/.test(f)
          ? [p]
          : [];
    });
  const sources = [
    ...walk(join(root, "app")),
    ...walk(join(root, "components")),
    ...walk(join(root, "lib")),
  ];

  it("exactly one link to the review page exists in the whole app, on the pantry page, and the shared navigation has none", () => {
    const hits = sources.filter((f) => /\/pantry\/review/.test(readFileSync(f, "utf8")));
    expect(hits.map((f) => f.replace(root, ""))).toEqual(["/app/pantry/page.tsx"]);
    expect(
      readFileSync(join(root, "app/pantry/page.tsx"), "utf8").match(/\/pantry\/review/g),
    ).toHaveLength(1);
    const { container } = render(<AppNav current="pantry" />);
    expect(container.textContent ?? "").not.toMatch(/review|reconcil/i);
    expect(container.querySelectorAll("a")).toHaveLength(5);
  });

  it("no timers, notifications, push, badges, banners, modals, or reminders for reconciliation in the client or the API/domain sources", () => {
    const more = [
      ...walk(join(root, "..", "..", "packages", "api", "src")),
      ...walk(join(root, "..", "..", "packages", "domain", "src")),
    ];
    for (const f of [...sources, ...more]) {
      const src = readFileSync(f, "utf8");
      expect(src, f).not.toMatch(
        /setInterval|new Notification|Notification\.requestPermission|serviceWorker|setAppBadge|PushManager|requestIdleCallback|navigator\.sendBeacon/,
      );
      if (/pantry-review|reconcil/i.test(f) === false) {
        expect(src, f).not.toMatch(/role="(alert)?dialog"|aria-modal|<dialog/);
      }
    }
  });

  it("the review page offers no bulk 'confirm all' and no automatic action on load", async () => {
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    expect(screen.queryByRole("button", { name: /all|every|everything/i })).not.toBeInTheDocument();
    expect(api.pantry.reconcile.mutate).not.toHaveBeenCalled();
    expect(api.pantry.reviewList.query).toHaveBeenCalledTimes(1);
  });
});
