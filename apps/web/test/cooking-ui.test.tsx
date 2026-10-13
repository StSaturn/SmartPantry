// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { TRPCClientError } from "@trpc/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const api = vi.hoisted(() => ({
  cooking: {
    preview: { query: vi.fn() },
    confirm: { mutate: vi.fn() },
    get: { query: vi.fn() },
    undo: { mutate: vi.fn() },
  },
}));
vi.mock("@/lib/trpc-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/trpc-client")>("@/lib/trpc-client");
  return { ...actual, api };
});

import { CookConfirmation } from "@/components/cook-confirmation";
import { CookReview } from "@/components/cook-review";

function apiError(code: string, message: string) {
  return new TRPCClientError(message, {
    result: { error: { message, code: 0, data: { code, httpStatus: 0 } } } as never,
  });
}

const RICE = "11111111-1111-4111-8111-111111111111";
const BUTTER = "22222222-2222-4222-8222-222222222222";

const alloc = (over: Record<string, unknown> = {}) => ({
  pantryItemId: RICE,
  name: "Rice",
  value: "500",
  unit: "g",
  display: "500 g",
  expiryDate: null,
  ...over,
});
const line = (over: Record<string, unknown> = {}) => ({
  position: 1,
  name: "rice",
  ingredientId: "white-rice",
  kind: "deduct",
  required: "500 g",
  note: "Uses 500 g of Rice.",
  preselected: true,
  allocations: [alloc()],
  blocked: [],
  ...over,
});
const previewResult = (over: Record<string, unknown> = {}) => ({
  recipeId: "r1",
  recipeVersionId: "33333333-3333-4333-8333-333333333333",
  title: "Rice bowl",
  baseServings: 4,
  servings: 4,
  measurementSystem: "metric",
  lines: [line()],
  items: [
    { id: RICE, name: "Rice", unit: "g", available: "2000", display: "2 kg" },
    { id: BUTTER, name: "Butter", unit: "g", available: "50", display: "50 g" },
  ],
  summary: "1 to deduct.",
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  api.cooking.preview.query.mockResolvedValue(previewResult());
  api.cooking.confirm.mutate.mockResolvedValue({
    replayed: false,
    record: { id: "cook1", deductions: [{ pantryItemId: RICE }] },
  });
});
afterEach(cleanup);

describe("CookReview", () => {
  it("shows loading, then pre-selected exact lines and says nothing is deducted until confirmed", async () => {
    render(<CookReview recipeId="r1" />);
    expect(screen.getByRole("status")).toHaveTextContent("Checking your pantry");
    expect(await screen.findByRole("heading", { name: /I cooked this: Rice bowl/ })).toBeVisible();
    expect(screen.getByText(/Nothing is deducted until you confirm/)).toBeVisible();
    expect(screen.getByRole("checkbox", { name: "Deduct Rice for rice" })).toBeChecked();
    expect(screen.getByLabelText("Amount to deduct")).toHaveValue("500 g");
    expect(api.cooking.confirm.mutate).not.toHaveBeenCalled();
  });

  it("sends exactly the exact proposed values, once, with a key, and announces the result", async () => {
    const user = userEvent.setup();
    render(<CookReview recipeId="r1" />);
    await user.click(await screen.findByRole("button", { name: /Confirm and deduct 1 amount/ }));
    expect(api.cooking.confirm.mutate).toHaveBeenCalledTimes(1);
    const sent = api.cooking.confirm.mutate.mock.calls[0]![0] as Record<string, unknown>;
    expect(sent).toMatchObject({
      recipeVersionId: "33333333-3333-4333-8333-333333333333",
      servings: 4,
      allocations: [{ position: 1, pantryItemId: RICE, value: "500", unit: "g" }],
    });
    expect(sent.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(await screen.findByText(/Deducted from 1 pantry item/)).toBeVisible();
    expect(screen.getByRole("link", { name: "See what changed and undo" })).toHaveAttribute(
      "href",
      "/cooking/cook1",
    );
    expect(screen.getByRole("button", { name: /Confirm and deduct/ })).toBeDisabled();
  });

  it("does not pre-select a short line, and sends nothing without a selection", async () => {
    const user = userEvent.setup();
    api.cooking.preview.query.mockResolvedValue(
      previewResult({
        lines: [
          line({
            kind: "short",
            preselected: false,
            note: "The recipe needs 2 kg, but your pantry holds only 500 g.",
          }),
        ],
      }),
    );
    render(<CookReview recipeId="r1" />);
    const box = await screen.findByRole("checkbox", { name: "Deduct Rice for rice" });
    expect(box).not.toBeChecked();
    expect(screen.getByText(/Less in the pantry than needed/)).toBeVisible();
    expect(screen.getByRole("button", { name: /Confirm and deduct 0 amounts/ })).toBeDisabled();
    await user.click(box);
    expect(screen.getByRole("button", { name: /Confirm and deduct 1 amount/ })).toBeEnabled();
  });

  it("uses an edited amount, and explains a wrong unit, zero, or text without sending", async () => {
    const user = userEvent.setup();
    render(<CookReview recipeId="r1" />);
    const amount = await screen.findByLabelText("Amount to deduct");
    await user.clear(amount);
    await user.type(amount, "1 cup");
    expect(await screen.findByRole("alert")).toHaveTextContent("Use a weight for this item.");
    expect(screen.getByRole("button", { name: /Confirm and deduct/ })).toBeDisabled();
    await user.clear(amount);
    await user.type(amount, "0 g");
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter an amount above zero.");
    await user.clear(amount);
    await user.type(amount, "lots");
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter an amount such as");
    await user.clear(amount);
    await user.type(amount, "250 g");
    await user.click(screen.getByRole("button", { name: /Confirm and deduct/ }));
    expect(api.cooking.confirm.mutate.mock.calls[0]![0]).toMatchObject({
      allocations: [{ value: "250", unit: "g" }],
    });
  });

  it("blocks a selection that together uses more than an item holds", async () => {
    const user = userEvent.setup();
    api.cooking.preview.query.mockResolvedValue(
      previewResult({
        lines: [
          line({ position: 1, allocations: [alloc({ value: "1500", display: "1.5 kg" })] }),
          line({ position: 2, allocations: [alloc({ value: "1000", display: "1 kg" })] }),
        ],
      }),
    );
    render(<CookReview recipeId="r1" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/more Rice than you have/);
    expect(screen.getByRole("button", { name: /Confirm and deduct/ })).toBeDisabled();
    await user.click(screen.getAllByRole("checkbox", { name: "Deduct Rice for rice" })[1]!);
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: /Confirm and deduct 1 amount/ })).toBeEnabled();
  });

  it("lists lines that cannot be deducted with a reason, and gives them no checkbox", async () => {
    api.cooking.preview.query.mockResolvedValue(
      previewResult({
        lines: [
          line({
            position: 1,
            name: "sugar",
            kind: "uncertain",
            preselected: false,
            allocations: [],
            blocked: [
              {
                pantryItemId: BUTTER,
                name: "White sugar",
                reason: "approximate_amount",
                display: "half a bag",
              },
            ],
          }),
          line({
            position: 2,
            name: "salt",
            kind: "none",
            required: "to taste",
            allocations: [],
            note: "The recipe gives no exact amount, so nothing is proposed.",
          }),
        ],
      }),
    );
    render(<CookReview recipeId="r1" />);
    const section = (await screen.findByRole("region", {
      name: "Cannot be deducted",
    })) as HTMLElement;
    expect(
      within(section).getByText(/White sugar \(half a bag\) has an approximate amount/),
    ).toBeVisible();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Nothing to deduct" })).toBeVisible();
    expect(screen.getByText(/Nothing in your pantry can be deducted/)).toBeVisible();
    expect(screen.queryByRole("button", { name: /Confirm and deduct/ })).not.toBeInTheDocument();
  });

  it("keeps the selection and edits on failure, reuses the key for the same retry, and uses a new key after a change", async () => {
    const user = userEvent.setup();
    api.cooking.confirm.mutate.mockRejectedValueOnce(new TypeError("fetch failed"));
    render(<CookReview recipeId="r1" />);
    const amount = await screen.findByLabelText("Amount to deduct");
    await user.clear(amount);
    await user.type(amount, "300 g");
    await user.click(screen.getByRole("button", { name: /Confirm and deduct/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the server/i);
    expect(screen.getByLabelText("Amount to deduct")).toHaveValue("300 g");
    expect(screen.getByRole("button", { name: /Confirm and deduct/ })).toBeEnabled();

    api.cooking.confirm.mutate.mockRejectedValueOnce(apiError("CONFLICT", "KEY_REUSED"));
    await user.click(screen.getByRole("button", { name: /Confirm and deduct/ }));
    await screen.findAllByRole("alert");
    const first = api.cooking.confirm.mutate.mock.calls[0]![0].idempotencyKey;
    const second = api.cooking.confirm.mutate.mock.calls[1]![0].idempotencyKey;
    expect(second).toBe(first);

    await user.clear(screen.getByLabelText("Amount to deduct"));
    await user.type(screen.getByLabelText("Amount to deduct"), "200 g");
    await user.click(screen.getByRole("button", { name: /Confirm and deduct/ }));
    await waitFor(() => expect(api.cooking.confirm.mutate).toHaveBeenCalledTimes(3));
    expect(api.cooking.confirm.mutate.mock.calls[2]![0].idempotencyKey).not.toBe(first);
  });

  it("does not allow a refresh while a confirmation is saving", async () => {
    const user = userEvent.setup();
    let release: (v: unknown) => void = () => undefined;
    api.cooking.confirm.mutate.mockImplementationOnce(
      () => new Promise((resolve) => (release = resolve)),
    );
    render(<CookReview recipeId="r1" />);
    await user.click(await screen.findByRole("button", { name: /Confirm and deduct/ }));
    expect(screen.getByRole("button", { name: "Refresh pantry check" })).toBeDisabled();
    release({ record: { id: "c", deductions: [] } });
    await screen.findByText(/Deducted from 0 pantry items/);
  });

  it("explains a pantry that changed, a busy pantry, and disables the button while saving", async () => {
    const user = userEvent.setup();
    let release: (v: unknown) => void = () => undefined;
    api.cooking.confirm.mutate.mockImplementationOnce(
      () => new Promise((resolve) => (release = resolve)),
    );
    render(<CookReview recipeId="r1" />);
    await user.click(await screen.findByRole("button", { name: /Confirm and deduct/ }));
    expect(screen.getByRole("button", { name: "Deducting…" })).toBeDisabled();
    release({ record: { id: "c", deductions: [] } });
    await screen.findByText(/Deducted from 0 pantry items/);
    cleanup();

    api.cooking.confirm.mutate.mockRejectedValueOnce(apiError("BAD_REQUEST", "EXCEEDS_QUANTITY"));
    render(<CookReview recipeId="r1" />);
    await user.click(await screen.findByRole("button", { name: /Confirm and deduct/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /pantry has changed.*nothing was deducted/i,
    );
    api.cooking.confirm.mutate.mockRejectedValueOnce(apiError("CONFLICT", "BUSY"));
    await user.click(screen.getByRole("button", { name: /Confirm and deduct/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/being updated/i);
  });

  it("refreshes the pantry check on request", async () => {
    const user = userEvent.setup();
    render(<CookReview recipeId="r1" />);
    await screen.findByRole("heading", { name: /I cooked this/ });
    expect(api.cooking.preview.query).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Refresh pantry check" }));
    await waitFor(() => expect(api.cooking.preview.query).toHaveBeenCalledTimes(2));
  });

  it("explains an amount too small to count", async () => {
    const user = userEvent.setup();
    api.cooking.confirm.mutate.mockRejectedValueOnce(apiError("BAD_REQUEST", "AMOUNT_TOO_PRECISE"));
    render(<CookReview recipeId="r1" />);
    await user.click(await screen.findByRole("button", { name: /Confirm and deduct/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/too small to count/);
  });

  it("recomputes for new servings and rejects invalid entries with an announced message", async () => {
    const user = userEvent.setup();
    render(<CookReview recipeId="r1" initialServings={4} />);
    const servings = await screen.findByLabelText("Servings");
    await user.clear(servings);
    await user.type(servings, "2.5");
    expect(await screen.findByRole("alert")).toHaveTextContent(/whole number/i);
    await user.clear(servings);
    await user.type(servings, "6");
    await waitFor(() =>
      expect(api.cooking.preview.query).toHaveBeenLastCalledWith({ recipeId: "r1", servings: 6 }),
    );
  });

  it("handles not-found, expired sessions, and offline with retry", async () => {
    const user = userEvent.setup();
    api.cooking.preview.query.mockRejectedValueOnce(apiError("NOT_FOUND", "NOT_FOUND"));
    render(<CookReview recipeId="gone" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/no longer exists/);
    cleanup();
    api.cooking.preview.query.mockRejectedValueOnce(apiError("UNAUTHORIZED", "SESSION_EXPIRED"));
    render(<CookReview recipeId="r1" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/session expired/i);
    cleanup();
    api.cooking.preview.query.mockRejectedValueOnce(new TypeError("fetch failed"));
    render(<CookReview recipeId="r1" />);
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: /I cooked this/ })).toBeVisible();
  });

  it("is fully keyboard operable", async () => {
    const user = userEvent.setup();
    render(<CookReview recipeId="r1" />);
    await screen.findByRole("heading", { name: /I cooked this/ });
    await user.tab();
    expect(screen.getByLabelText("Servings")).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Refresh pantry check" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("checkbox", { name: "Deduct Rice for rice" })).toHaveFocus();
    await user.keyboard(" ");
    expect(screen.getByRole("checkbox", { name: "Deduct Rice for rice" })).not.toBeChecked();
    await user.keyboard(" ");
    await user.tab();
    await user.tab();
    expect(screen.getByRole("button", { name: /Confirm and deduct/ })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(api.cooking.confirm.mutate).toHaveBeenCalledTimes(1);
  });

  it("has no detectable accessibility violations", async () => {
    api.cooking.preview.query.mockResolvedValue(
      previewResult({
        lines: [
          line(),
          line({
            position: 2,
            name: "salt",
            kind: "none",
            required: "to taste",
            allocations: [],
            note: "x",
          }),
          line({
            position: 3,
            name: "sugar",
            kind: "uncertain",
            preselected: false,
            allocations: [],
            blocked: [
              { pantryItemId: BUTTER, name: "Sugar", reason: "cannot_compare", display: "2 lb" },
            ],
          }),
        ],
      }),
    );
    const { container } = render(
      <main>
        <CookReview recipeId="r1" />
      </main>,
    );
    await screen.findByRole("region", { name: "What to deduct" });
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe("CookConfirmation", () => {
  const record = (over: Record<string, unknown> = {}) => ({
    id: "cook1",
    recipeVersionId: "v",
    recipeId: "r1",
    title: "Rice bowl",
    servings: 4,
    cookedAt: "2026-10-13T00:00:00.000Z",
    undone: false,
    undoneAt: null,
    deductions: [
      {
        pantryItemId: RICE,
        name: "Rice",
        eventId: "e1",
        amount: "500 g",
        before: "2 kg",
        after: "1.5 kg",
      },
    ],
    canUndo: true,
    undoBlockedReason: null,
    ...over,
  });
  beforeEach(() => {
    api.cooking.get.query.mockResolvedValue(record());
  });

  it("shows loading, then exactly what changed as a real list", async () => {
    render(<CookConfirmation id="cook1" />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading what changed");
    expect(await screen.findByRole("heading", { name: "Cooked: Rice bowl" })).toBeVisible();
    const list = screen.getByRole("list");
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    expect(list).toHaveTextContent("Rice: used 500 g. Before 2 kg, now 1.5 kg.");
  });

  it("words an undone cook in the right direction", async () => {
    api.cooking.get.query.mockResolvedValue(
      record({ undone: true, canUndo: false, undoBlockedReason: "undone" }),
    );
    render(<CookConfirmation id="cook1" />);
    expect(await screen.findByRole("list")).toHaveTextContent(
      "Rice: used 500 g. Was 1.5 kg, back to 2 kg.",
    );
  });

  it("undoes the whole cook and announces it", async () => {
    const user = userEvent.setup();
    api.cooking.undo.mutate.mockResolvedValue({
      changed: true,
      record: record({ undone: true, canUndo: false, undoBlockedReason: "undone" }),
    });
    render(<CookConfirmation id="cook1" />);
    await user.click(await screen.findByRole("button", { name: "Undo this cook" }));
    expect(api.cooking.undo.mutate).toHaveBeenCalledWith({ id: "cook1" });
    expect(await screen.findByText(/back to what it was before you cooked/)).toBeVisible();
    expect(screen.getByRole("heading", { name: "Undone: Rice bowl" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Undo this cook" })).not.toBeInTheDocument();
  });

  it("explains why undo is unavailable, and an undo that is refused", async () => {
    const user = userEvent.setup();
    api.cooking.get.query.mockResolvedValueOnce(
      record({ canUndo: false, undoBlockedReason: "changed" }),
    );
    render(<CookConfirmation id="cook1" />);
    expect(await screen.findByRole("button", { name: "Undo this cook" })).toBeDisabled();
    expect(screen.getByText(/Undo is not available because a pantry item changed/)).toBeVisible();
    cleanup();

    api.cooking.undo.mutate.mockRejectedValueOnce(apiError("CONFLICT", "NOT_LATEST"));
    render(<CookConfirmation id="cook1" />);
    await user.click(await screen.findByRole("button", { name: "Undo this cook" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/can no longer be undone/);
  });

  it("handles not-found and offline with retry, and has no accessibility violations", async () => {
    const user = userEvent.setup();
    api.cooking.get.query.mockRejectedValueOnce(new TypeError("fetch failed"));
    const { container } = render(
      <main>
        <CookConfirmation id="cook1" />
      </main>,
    );
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", { name: "Cooked: Rice bowl" });
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
    cleanup();
    api.cooking.get.query.mockRejectedValueOnce(apiError("NOT_FOUND", "NOT_FOUND"));
    render(<CookConfirmation id="nope" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/no longer exists/);
  });
});
