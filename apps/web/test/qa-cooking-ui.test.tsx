// @vitest-environment jsdom
// Independent QA probes for Task 008 web screens (owner: Independent QA).
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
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
const line = (over: Record<string, unknown> = {}) => ({
  position: 1,
  name: "rice",
  ingredientId: "white-rice",
  kind: "deduct",
  required: "500 g",
  note: "Uses 500 g of Rice.",
  preselected: true,
  allocations: [
    {
      pantryItemId: RICE,
      name: "Rice",
      value: "500",
      unit: "g",
      display: "500 g",
      expiryDate: null,
    },
  ],
  blocked: [],
  ...over,
});
const preview = (over: Record<string, unknown> = {}) => ({
  recipeId: "r1",
  recipeVersionId: "33333333-3333-4333-8333-333333333333",
  title: "Rice bowl",
  baseServings: 4,
  servings: 4,
  measurementSystem: "metric",
  lines: [line()],
  items: [{ id: RICE, name: "Rice", unit: "g", available: "2000", display: "2 kg" }],
  summary: "1 to deduct.",
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  api.cooking.preview.query.mockResolvedValue(preview());
  api.cooking.confirm.mutate.mockResolvedValue({
    replayed: false,
    record: { id: "cook1", deductions: [{ pantryItemId: RICE }] },
  });
});
afterEach(cleanup);

describe("QA web: permission-denied, signed-out, and empty states (AC17)", () => {
  it("shows the denied state on the review page and offers a way back, never a retry loop", async () => {
    api.cooking.preview.query.mockRejectedValueOnce(apiError("FORBIDDEN", "NO_HOUSEHOLD"));
    render(<CookReview recipeId="r1" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/do not have access/i);
    expect(screen.getByRole("link", { name: "Back to recipes" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /Confirm and deduct/ })).not.toBeInTheDocument();
  });

  it("shows the denied and signed-out states on the confirmation screen", async () => {
    api.cooking.get.query.mockRejectedValueOnce(apiError("FORBIDDEN", "NO_HOUSEHOLD"));
    render(<CookConfirmation id="cook1" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/do not have access/i);
    cleanup();
    api.cooking.get.query.mockRejectedValueOnce(apiError("UNAUTHORIZED", "SIGNED_OUT"));
    render(<CookConfirmation id="cook1" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/signed out/i);
  });

  it("keeps the selection and edit when the confirm itself is denied or the session expires", async () => {
    const user = userEvent.setup();
    render(<CookReview recipeId="r1" />);
    const amount = await screen.findByLabelText("Amount to deduct");
    await user.clear(amount);
    await user.type(amount, "300 g");
    api.cooking.confirm.mutate.mockRejectedValueOnce(apiError("FORBIDDEN", "NO_HOUSEHOLD"));
    await user.click(screen.getByRole("button", { name: /Confirm and deduct/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/do not have access/i);
    expect(screen.getByLabelText("Amount to deduct")).toHaveValue("300 g");
    expect(screen.getByRole("checkbox", { name: "Deduct Rice for rice" })).toBeChecked();
    api.cooking.confirm.mutate.mockRejectedValueOnce(apiError("UNAUTHORIZED", "SESSION_EXPIRED"));
    await user.click(screen.getByRole("button", { name: /Confirm and deduct/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/session expired/i);
    expect(screen.getByLabelText("Amount to deduct")).toHaveValue("300 g");
  });

  it("shows an honest empty state with no confirm control when nothing can be deducted", async () => {
    api.cooking.preview.query.mockResolvedValue(
      preview({
        lines: [
          line({ kind: "none", preselected: false, allocations: [], note: "Not in your pantry." }),
        ],
        summary: "0 to deduct.",
      }),
    );
    const { container } = render(
      <main>
        <CookReview recipeId="r1" />
      </main>,
    );
    expect(await screen.findByText(/Nothing in your pantry can be deducted/)).toBeVisible();
    expect(screen.queryByRole("button", { name: /Confirm and deduct/ })).not.toBeInTheDocument();
    expect(api.cooking.confirm.mutate).not.toHaveBeenCalled();
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe("QA web: crafted interactions", () => {
  it("a double click or Enter-spam sends one request while saving", async () => {
    const user = userEvent.setup();
    let release: (v: unknown) => void = () => undefined;
    api.cooking.confirm.mutate.mockImplementationOnce(
      () => new Promise((resolve) => (release = resolve)),
    );
    render(<CookReview recipeId="r1" />);
    const button = await screen.findByRole("button", { name: /Confirm and deduct/ });
    await user.dblClick(button);
    await user.keyboard("{Enter}{Enter}");
    expect(api.cooking.confirm.mutate).toHaveBeenCalledTimes(1);
    release({ record: { id: "c", deductions: [] } });
    await screen.findByText(/Deducted from 0 pantry items/);
    expect(api.cooking.confirm.mutate).toHaveBeenCalledTimes(1);
  });

  it("converts an edited metric amount to base units and refuses cross-dimension or empty edits", async () => {
    const user = userEvent.setup();
    render(<CookReview recipeId="r1" />);
    const amount = await screen.findByLabelText("Amount to deduct");
    await user.clear(amount);
    await user.type(amount, "0.3 kg");
    await user.click(screen.getByRole("button", { name: /Confirm and deduct/ }));
    await waitFor(() => expect(api.cooking.confirm.mutate).toHaveBeenCalledTimes(1));
    expect(api.cooking.confirm.mutate.mock.calls[0]![0].allocations).toEqual([
      { position: 1, pantryItemId: RICE, value: "300", unit: "g" },
    ]);
    cleanup();
    vi.clearAllMocks();
    api.cooking.preview.query.mockResolvedValue(preview());
    render(<CookReview recipeId="r1" />);
    const a2 = await screen.findByLabelText("Amount to deduct");
    for (const bad of ["2 cups", "", "-5 g", "0 g", "abc", "3000 g", "1e3 g"]) {
      await user.clear(a2);
      if (bad !== "") await user.type(a2, bad);
      await user.click(screen.getByRole("button", { name: /Confirm and deduct/ }));
    }
    expect(api.cooking.confirm.mutate).not.toHaveBeenCalled();
  });

  it("unchecking every line leaves nothing to send and an inert confirm control", async () => {
    const user = userEvent.setup();
    render(<CookReview recipeId="r1" />);
    await user.click(await screen.findByRole("checkbox", { name: "Deduct Rice for rice" }));
    const button = screen.getByRole("button", { name: /Confirm and deduct/ });
    await user.click(button);
    expect(api.cooking.confirm.mutate).not.toHaveBeenCalled();
  });

  it("conveys short and cannot-deduct status as text, not only as color", async () => {
    api.cooking.preview.query.mockResolvedValue(
      preview({
        lines: [
          line({
            kind: "short",
            preselected: false,
            note: "The recipe needs 2 kg, but your pantry holds only 500 g.",
          }),
          line({
            position: 2,
            name: "sugar",
            kind: "uncertain",
            preselected: false,
            allocations: [],
            blocked: [
              {
                pantryItemId: "x",
                name: "Sugar",
                reason: "approximate_amount",
                display: "half a bag",
              },
            ],
          }),
        ],
      }),
    );
    render(<CookReview recipeId="r1" />);
    expect(await screen.findByText(/Less in the pantry than needed/)).toBeVisible();
    expect(screen.getByRole("heading", { name: "Cannot be deducted" })).toBeVisible();
    expect(screen.getByText(/Sugar \(half a bag\)/)).toBeVisible();
    expect(screen.getByRole("checkbox", { name: "Deduct Rice for rice" })).not.toBeChecked();
  });
});
