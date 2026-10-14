// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { TRPCClientError } from "@trpc/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  estimateFromFullness,
  parsePackageSize,
  parseQuantity,
  toStoredQuantity,
} from "@smartpantry/domain";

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

beforeEach(() => {
  vi.clearAllMocks();
  api.pantry.reviewList.query.mockResolvedValue([
    item(),
    item({ id: "i2", name: "Beans", quantity: toStoredQuantity(parseQuantity("half a bag")) }),
    item({
      id: "i3",
      name: "Salt",
      quantity: toStoredQuantity(parseQuantity("1 kg")),
      needsReview: false,
    }),
  ]);
  api.storage.list.query.mockResolvedValue(locations);
  api.pantry.reconcile.mutate.mockResolvedValue({
    item: item({ quantity: toStoredQuantity(parseQuantity("500 g")) }),
    eventId: "e1",
  });
});
afterEach(() => cleanup());

describe("PantryReview", () => {
  it("shows loading, then a real list grouped by location with uncertainty in words, and writes nothing", async () => {
    render(<PantryReview />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading your pantry");
    expect(await screen.findByRole("heading", { name: "Pantry" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Freezer" })).not.toBeInTheDocument();
    const list = screen.getByRole("list");
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText(/Nothing changes until you press a button/)).toBeInTheDocument();
    expect(screen.getByText(/2 items have an approximate or unknown amount/)).toBeInTheDocument();
    expect(screen.getByText(/about 500 g/)).toBeInTheDocument();
    expect(
      screen.getByText(/About half full\. Add a package size to estimate an amount\./),
    ).toBeInTheDocument();
    expect(api.pantry.reconcile.mutate).not.toHaveBeenCalled();
  });

  it("words an estimate from a fullness band and shows the package size and last change", async () => {
    api.pantry.reviewList.query.mockResolvedValue([
      item({ quantity: estimateFromFullness("half", size("1 kg")), packageSize: size("1 kg") }),
    ]);
    render(<PantryReview />);
    expect(await screen.findByText("Estimated from About half full")).toBeInTheDocument();
    expect(screen.getByText(/Package size: 1 kg\./)).toBeInTheDocument();
    expect(screen.getByText(/Last changed/)).toBeInTheDocument();
  });

  it("Confirm sends exactly the item, the token it was loaded with, and a confirm action, then announces", async () => {
    const user = userEvent.setup();
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    const row = screen.getByRole("listitem", { name: "Flour" });
    await user.click(within(row).getByRole("button", { name: /Confirm/ }));
    await waitFor(() => expect(api.pantry.reconcile.mutate).toHaveBeenCalledTimes(1));
    expect(api.pantry.reconcile.mutate).toHaveBeenCalledWith({
      id: "i1",
      expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
      action: { kind: "confirm" },
    });
    expect(await screen.findByText(/Flour confirmed/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Flour confirmed");
  });

  it("offers no Confirm for an item without a number and unit", async () => {
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    const beans = screen.getByRole("listitem", { name: "Beans" });
    expect(within(beans).queryByRole("button", { name: /Confirm/ })).not.toBeInTheDocument();
    const salt = screen.getByRole("listitem", { name: "Salt" });
    expect(within(salt).queryByRole("button", { name: /Confirm/ })).not.toBeInTheDocument();
  });

  it("Mark empty and Adjust each send one explicit action; Skip sends nothing", async () => {
    const user = userEvent.setup();
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    const row = screen.getByRole("listitem", { name: "Flour" });
    await user.click(within(row).getByRole("button", { name: /Skip/ }));
    expect(within(row).getByText(/Skipped for now/)).toBeInTheDocument();
    expect(api.pantry.reconcile.mutate).not.toHaveBeenCalled();
    await user.click(within(row).getByRole("button", { name: /Adjust/ }));
    await user.type(within(row).getByLabelText("New amount for Flour"), "450 g");
    await user.click(within(row).getByRole("button", { name: "Save Flour" }));
    await waitFor(() =>
      expect(api.pantry.reconcile.mutate).toHaveBeenCalledWith({
        id: "i1",
        expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
        action: { kind: "adjust", amount: "450 g" },
      }),
    );
    await user.click(
      within(screen.getByRole("listitem", { name: "Beans" })).getByRole("button", {
        name: /Mark empty/,
      }),
    );
    await waitFor(() =>
      expect(api.pantry.reconcile.mutate).toHaveBeenLastCalledWith({
        id: "i2",
        expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
        action: { kind: "empty" },
      }),
    );
  });

  it("a band over an exact amount needs an explicit tick before it is sent", async () => {
    const user = userEvent.setup();
    api.pantry.reviewList.query.mockResolvedValue([
      item({ quantity: toStoredQuantity(parseQuantity("700 g")), packageSize: size("1 kg") }),
    ]);
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    await user.click(screen.getByRole("button", { name: /Adjust/ }));
    await user.selectOptions(screen.getByLabelText("Or how full it is"), "half");
    const tick = screen.getByLabelText(/Replace the exact amount with an estimate/);
    await user.click(tick);
    await user.click(screen.getByRole("button", { name: "Save Flour" }));
    await waitFor(() =>
      expect(api.pantry.reconcile.mutate).toHaveBeenCalledWith({
        id: "i1",
        expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
        action: { kind: "adjust", fullness: "half", acknowledgeReplaceExact: true },
      }),
    );
  });

  it("disables every action while one is saving, so a double press writes once", async () => {
    const user = userEvent.setup();
    let release!: (v: unknown) => void;
    api.pantry.reconcile.mutate.mockReturnValue(new Promise((r) => (release = r)));
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    const confirm = within(screen.getByRole("listitem", { name: "Flour" })).getByRole("button", {
      name: /Confirm/,
    });
    await user.dblClick(confirm);
    expect(api.pantry.reconcile.mutate).toHaveBeenCalledTimes(1);
    for (const b of screen.getAllByRole("button", { name: /Mark empty/ })) expect(b).toBeDisabled();
    release({ item: item(), eventId: "e1" });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("confirmed"));
  });

  it("a write that committed is reported as saved even if the refresh then fails, and the tick resets with the fullness", async () => {
    const user = userEvent.setup();
    api.pantry.reviewList.query
      .mockResolvedValueOnce([item()])
      .mockRejectedValueOnce(new TypeError("fetch failed"));
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    await user.click(screen.getByRole("button", { name: /Confirm/ }));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        /Flour confirmed.*could not be refreshed/,
      ),
    );
    cleanup();
    api.pantry.reviewList.query.mockResolvedValue([
      item({ quantity: toStoredQuantity(parseQuantity("700 g")), packageSize: size("1 kg") }),
    ]);
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    await user.click(screen.getByRole("button", { name: /Adjust/ }));
    await user.selectOptions(screen.getByLabelText("Or how full it is"), "half");
    await user.click(screen.getByLabelText(/Replace the exact amount/));
    await user.selectOptions(screen.getByLabelText("Or how full it is"), "low");
    expect(screen.getByLabelText(/Replace the exact amount/)).not.toBeChecked();
  });

  it("explains a stale row with an alert, reloads, and nothing is announced as saved", async () => {
    const user = userEvent.setup();
    api.pantry.reconcile.mutate.mockRejectedValue(apiError("CONFLICT", "STALE"));
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    await user.click(
      within(screen.getByRole("listitem", { name: "Flour" })).getByRole("button", {
        name: /Confirm/,
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(/changed since you loaded it/);
    expect(api.pantry.reviewList.query).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("status")).toHaveTextContent("");
  });

  it("explains a refused value without losing the screen", async () => {
    const user = userEvent.setup();
    api.pantry.reconcile.mutate.mockRejectedValue(
      apiError("BAD_REQUEST", "PACKAGE_SIZE_UNIT_MISMATCH"),
    );
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    await user.click(
      within(screen.getByRole("listitem", { name: "Flour" })).getByRole("button", {
        name: /Mark empty/,
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /weight, both volume, or both counts/,
    );
    expect(screen.getByRole("listitem", { name: "Flour" })).toBeInTheDocument();
  });

  it("shows the empty state, an error with retry, offline, and an expired session", async () => {
    api.pantry.reviewList.query.mockResolvedValueOnce([]);
    const { unmount } = render(<PantryReview />);
    expect(await screen.findByText(/Nothing to review/)).toBeInTheDocument();
    unmount();

    api.pantry.reviewList.query.mockRejectedValueOnce(new TypeError("fetch failed"));
    const user = userEvent.setup();
    render(<PantryReview />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/Could not reach the server/);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Pantry" })).toBeInTheDocument();
    cleanup();

    api.pantry.reviewList.query.mockRejectedValueOnce(apiError("UNAUTHORIZED", "SESSION_EXPIRED"));
    render(<PantryReview />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/session expired/);
    expect(screen.getByRole("link", { name: "Sign in again" })).toHaveAttribute(
      "href",
      "/sign-in?reason=expired",
    );
  });

  it("says nothing needs review when every amount is exact", async () => {
    api.pantry.reviewList.query.mockResolvedValue([
      item({ quantity: toStoredQuantity(parseQuantity("1 kg")), needsReview: false }),
    ]);
    render(<PantryReview />);
    expect(await screen.findByText(/Nothing needs review right now/)).toBeInTheDocument();
  });

  it("is fully keyboard operable and has no detectable accessibility violations", async () => {
    const user = userEvent.setup();
    const { container } = render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations.map((v) => v.id)).toEqual([]);
    await user.tab();
    await user.tab();
    expect(document.activeElement?.tagName).toBeDefined();
    const confirm = within(screen.getByRole("listitem", { name: "Flour" })).getByRole("button", {
      name: /Confirm/,
    });
    confirm.focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(api.pantry.reconcile.mutate).toHaveBeenCalledTimes(1));
  });
});

describe("the adjust form after a save (Task 009 reopened, Low finding 2)", () => {
  it("closes and clears after a successful adjustment, so no stale text or tick is left", async () => {
    const user = userEvent.setup();
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    const row = () => screen.getByRole("listitem", { name: "Flour" });
    await user.click(within(row()).getByRole("button", { name: /Adjust/ }));
    await user.type(within(row()).getByLabelText("New amount for Flour"), "450 g");
    await user.click(within(row()).getByRole("button", { name: "Save Flour" }));
    await waitFor(() => expect(api.pantry.reconcile.mutate).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(within(row()).queryByLabelText("New amount for Flour")).not.toBeInTheDocument(),
    );
    expect(within(row()).getByRole("button", { name: /Adjust/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    // Opening it again starts empty.
    await user.click(within(row()).getByRole("button", { name: /Adjust/ }));
    expect(within(row()).getByLabelText("New amount for Flour")).toHaveValue("");
  });

  it("keeps the form and what was typed when the save is refused, so it can be corrected", async () => {
    const user = userEvent.setup();
    api.pantry.reconcile.mutate.mockRejectedValueOnce(apiError("BAD_REQUEST", "AMOUNT_INVALID"));
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    const row = screen.getByRole("listitem", { name: "Flour" });
    await user.click(within(row).getByRole("button", { name: /Adjust/ }));
    await user.type(within(row).getByLabelText("New amount for Flour"), "lots");
    await user.click(within(row).getByRole("button", { name: "Save Flour" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Enter an amount/);
    expect(within(row).getByLabelText("New amount for Flour")).toHaveValue("lots");
  });

  it("describes a known-empty item as empty, never approximate, in the review list", async () => {
    api.pantry.reviewList.query.mockResolvedValue([
      item({
        name: "Oats",
        quantity: {
          value: null,
          unit: null,
          displayUnit: null,
          fullness: "empty",
          confidence: "confirmed",
          issues: [],
          originalText: "Empty",
        },
        needsReview: false,
      }),
    ]);
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    const row = screen.getByRole("listitem", { name: "Oats" });
    expect(row).toHaveTextContent(/Empty/);
    expect(row).not.toHaveTextContent(/approximate/i);
  });
});
