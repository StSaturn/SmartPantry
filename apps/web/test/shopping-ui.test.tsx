// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
  shopping: {
    get: { query: vi.fn() },
    preview: { query: vi.fn() },
    addFromRecipe: { mutate: vi.fn() },
    addManual: { mutate: vi.fn() },
    updateItem: { mutate: vi.fn() },
    setChecked: { mutate: vi.fn() },
    removeItem: { mutate: vi.fn() },
    clearChecked: { mutate: vi.fn() },
  },
}));
vi.mock("@/lib/trpc-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/trpc-client")>("@/lib/trpc-client");
  return { ...actual, api };
});

import { ShoppingListScreen } from "@/components/shopping-list-screen";
import { ShortfallReview } from "@/components/shortfall-review";

function apiError(code: string, message: string) {
  return new TRPCClientError(message, {
    result: { error: { message, code: 0, data: { code, httpStatus: 0 } } } as never,
  });
}

const qty = (value: string | null, unit: string | null, over: Record<string, unknown> = {}) => ({
  value,
  unit,
  unitWord: null,
  approximate: false,
  originalText: "",
  ...over,
});
const item = (over: Record<string, unknown> = {}) => ({
  id: "i1",
  name: "milk",
  ingredientId: "milk",
  quantity: qty("295.7352956", "ml"),
  checked: false,
  edited: false,
  sources: [{ recipeId: "r1", title: "Fluffy Pancakes", servings: 4 }],
  updatedAt: "x",
  ...over,
});
const getResult = (items: unknown[], system = "us_customary") => ({
  measurementSystem: system,
  items,
});

beforeEach(() => {
  vi.clearAllMocks();
  api.shopping.get.query.mockResolvedValue(
    getResult([
      item(),
      item({
        id: "i2",
        name: "paper towels",
        ingredientId: null,
        quantity: qty(null, null),
        sources: [],
      }),
    ]),
  );
  for (const k of ["updateItem", "setChecked", "removeItem", "addManual"] as const)
    api.shopping[k].mutate.mockResolvedValue({});
  api.shopping.clearChecked.mutate.mockResolvedValue({ removed: 1 });
});
afterEach(cleanup);

describe("ShoppingListScreen", () => {
  it("shows loading, then open items as a real list with amounts and sources", async () => {
    render(<ShoppingListScreen />);
    // Task 014: the export control adds a second (screen-reader-only) status region.
    expect(screen.getByText("Loading your list…")).toHaveAttribute("role", "status");
    const open = await screen.findByRole("region", { name: /To buy/ });
    const items = within(open).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("milk — 1 1/4 cups");
    expect(items[0]).toHaveTextContent("For Fluffy Pancakes (4 servings)");
    expect(items[1]).toHaveTextContent("paper towels");
  });

  it("shows metric amounts for metric users", async () => {
    api.shopping.get.query.mockResolvedValue(getResult([item()], "metric"));
    render(<ShoppingListScreen />);
    expect(await screen.findByText(/milk/)).toBeInTheDocument();
    expect(screen.getByText(/— 296 ml/)).toBeInTheDocument();
  });

  it("shows an empty state, an error with retry, and a permission-denied message", async () => {
    const user = userEvent.setup();
    api.shopping.get.query.mockResolvedValueOnce(getResult([]));
    const { unmount } = render(<ShoppingListScreen />);
    expect(await screen.findByText(/Your list is empty/)).toBeInTheDocument();
    unmount();
    api.shopping.get.query.mockRejectedValueOnce(new TypeError("fetch failed"));
    const second = render(<ShoppingListScreen />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the server/i);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("region", { name: /To buy/ })).toBeInTheDocument();
    second.unmount();
    api.shopping.get.query.mockRejectedValue(apiError("FORBIDDEN", "NO_HOUSEHOLD"));
    render(<ShoppingListScreen />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/do not have access/i);
  });

  it("checks an item with the keyboard and announces it", async () => {
    const user = userEvent.setup();
    render(<ShoppingListScreen />);
    const box = await screen.findByRole("checkbox", { name: /milk/ });
    box.focus();
    await user.keyboard(" ");
    expect(api.shopping.setChecked.mutate).toHaveBeenCalledWith({ id: "i1", checked: true });
    expect(await screen.findByText("milk checked off.")).toHaveAttribute("role", "status");
  });

  it("separates checked items, says check-off does not change the pantry, and clears only those", async () => {
    const user = userEvent.setup();
    api.shopping.get.query.mockResolvedValue(
      getResult([item(), item({ id: "i3", name: "rice", checked: true, sources: [] })]),
    );
    render(<ShoppingListScreen />);
    const done = await screen.findByRole("region", { name: /Checked off/ });
    expect(within(done).getByText(/does not change your pantry/)).toBeInTheDocument();
    expect(within(done).getByText(/\(checked off\)/)).toBeInTheDocument();
    await user.click(within(done).getByRole("button", { name: "Clear 1 checked item" }));
    expect(api.shopping.clearChecked.mutate).toHaveBeenCalled();
    expect(await screen.findByText("1 checked item cleared.")).toBeInTheDocument();
  });

  it("removes an item with a labelled button", async () => {
    const user = userEvent.setup();
    render(<ShoppingListScreen />);
    await user.click(await screen.findByRole("button", { name: "Remove milk" }));
    expect(api.shopping.removeItem.mutate).toHaveBeenCalledWith({ id: "i1" });
    expect(await screen.findByText("milk removed.")).toBeInTheDocument();
  });

  it("edits name and amount in a labelled form", async () => {
    const user = userEvent.setup();
    render(<ShoppingListScreen />);
    await user.click(await screen.findByRole("button", { name: "Edit paper towels" }));
    const form = screen.getByRole("form", { name: "Edit item" });
    await user.clear(within(form).getByLabelText("Amount (optional)"));
    await user.type(within(form).getByLabelText("Amount (optional)"), "3");
    await user.click(within(form).getByRole("button", { name: "Save" }));
    expect(api.shopping.updateItem.mutate).toHaveBeenCalledWith({
      id: "i2",
      name: "paper towels",
      amount: "3",
    });
    expect(await screen.findByText("paper towels updated.")).toBeInTheDocument();
  });

  it("adds a manual item, clears the form on success, and keeps input on failure", async () => {
    const user = userEvent.setup();
    render(<ShoppingListScreen />);
    const form = await screen.findByRole("form", { name: "Add an item" });
    await user.type(within(form).getByLabelText("Item"), "limes");
    await user.type(within(form).getByLabelText("Amount (optional)"), "4");
    await user.click(within(form).getByRole("button", { name: "Add item" }));
    expect(api.shopping.addManual.mutate).toHaveBeenCalledWith({ name: "limes", amount: "4" });
    await waitFor(() => expect(within(form).getByLabelText("Item")).toHaveValue(""));

    api.shopping.addManual.mutate.mockRejectedValueOnce(new TypeError("fetch failed"));
    await user.type(within(form).getByLabelText("Item"), "olive oil");
    await user.click(within(form).getByRole("button", { name: "Add item" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent(/could not reach the server/i);
    expect(within(form).getByLabelText("Item")).toHaveValue("olive oil");
  });

  it("explains an unreadable amount without the word ingredient and requires a name", async () => {
    const user = userEvent.setup();
    api.shopping.addManual.mutate.mockRejectedValueOnce(
      apiError("BAD_REQUEST", "AMOUNT_AMBIGUOUS_UNIT:0"),
    );
    render(<ShoppingListScreen />);
    const form = await screen.findByRole("form", { name: "Add an item" });
    await user.click(within(form).getByRole("button", { name: "Add item" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent("Enter a name for the item.");
    await user.type(within(form).getByLabelText("Item"), "cheese");
    await user.type(within(form).getByLabelText("Amount (optional)"), "8 oz");
    await user.click(within(form).getByRole("button", { name: "Add item" }));
    const alert = await within(form).findByRole("alert");
    expect(alert).toHaveTextContent(/^Amount: write “oz wt”/);
    expect(alert).not.toHaveTextContent(/Ingredient/);
  });

  it("has no detectable accessibility violations", async () => {
    api.shopping.get.query.mockResolvedValue(
      getResult([item(), item({ id: "i3", name: "rice", checked: true })]),
    );
    const { container } = render(
      <main>
        <ShoppingListScreen />
      </main>,
    );
    await screen.findByRole("region", { name: /To buy/ });
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe("ShortfallReview", () => {
  const line = (over: Record<string, unknown> = {}) => ({
    position: 1,
    name: "all-purpose flour",
    ingredientId: "all-purpose-flour",
    kind: "short",
    amount: { value: "354.88", unit: "ml" },
    unitWord: null,
    display: "1 1/2 cups",
    note: "Not in your pantry. Needs 1 1/2 cups.",
    preselected: true,
    required: "1 1/2 cups",
    ...over,
  });
  const previewResult = (over: Record<string, unknown> = {}) => ({
    recipeId: "r1",
    title: "Fluffy Pancakes",
    baseServings: 4,
    servings: 4,
    measurementSystem: "us_customary",
    offered: [
      line(),
      line({
        position: 2,
        name: "milk",
        kind: "short",
        display: "1 1/4 cups",
        note: "Needs 1 1/4 cups, but you have none.",
      }),
      line({
        position: 3,
        name: "rice",
        kind: "approximate",
        display: "up to 1 cup",
        preselected: false,
        note: "Your pantry has this, but without an exact amount. You may not need all of this.",
      }),
      line({
        position: 4,
        name: "salt",
        kind: "text",
        amount: null,
        display: "to taste",
        preselected: false,
        note: "Not in your pantry. The recipe gives no exact amount.",
      }),
    ],
    covered: [
      line({
        position: 5,
        name: "egg",
        kind: "covered",
        amount: null,
        display: "1",
        note: "Enough: needs 1, you have 6.",
        preselected: false,
      }),
    ],
    summary: "2 to buy, 2 to check, 1 covered by your pantry.",
    ...over,
  });
  beforeEach(() => {
    api.shopping.preview.query.mockResolvedValue(previewResult());
    api.shopping.addFromRecipe.mutate.mockResolvedValue({ added: 2, merged: 0 });
  });

  it("shows loading, then sections: to buy preselected, uncertain unselected, covered without checkboxes", async () => {
    render(<ShortfallReview recipeId="r1" />);
    expect(screen.getByRole("status")).toHaveTextContent(/checking your pantry/i);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Check what to buy: Fluffy Pancakes" }),
    ).toBeInTheDocument();
    const buy = within(screen.getByRole("region", { name: "To buy" }));
    expect(buy.getByRole("checkbox", { name: "1 1/2 cups all-purpose flour" })).toBeChecked();
    expect(buy.getByRole("checkbox", { name: "1 1/4 cups milk" })).toBeChecked();
    const check = within(screen.getByRole("region", { name: "Check these" }));
    expect(check.getByRole("checkbox", { name: "up to 1 cup rice" })).not.toBeChecked();
    expect(check.getByRole("checkbox", { name: "salt to taste" })).not.toBeChecked();
    expect(check.getByText(/may not need all of this/i)).toBeInTheDocument();
    const covered = within(screen.getByRole("region", { name: "Covered by your pantry" }));
    expect(covered.queryByRole("checkbox")).toBeNull();
    expect(covered.getByText(/Enough: needs 1, you have 6/)).toBeInTheDocument();
    expect(screen.getByText(/Nothing is added until you confirm/)).toBeInTheDocument();
    expect(screen.getByText(/Substitutions are not included yet/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add 2 selected items to shopping list" }),
    ).toBeEnabled();
  });

  it("adds only the confirmed lines and announces the result with a link to the list", async () => {
    const user = userEvent.setup();
    api.shopping.addFromRecipe.mutate.mockResolvedValue({ added: 2, merged: 1 });
    render(<ShortfallReview recipeId="r1" />);
    await user.click(await screen.findByRole("checkbox", { name: "up to 1 cup rice" }));
    await user.click(screen.getByRole("checkbox", { name: "1 1/4 cups milk" })); // deselect
    await user.click(screen.getByRole("button", { name: "Add 2 selected items to shopping list" }));
    expect(api.shopping.addFromRecipe.mutate).toHaveBeenCalledWith({
      idempotencyKey: expect.stringMatching(/^[0-9a-f-]{36}$/),
      recipeId: "r1",
      servings: 4,
      positions: [1, 3],
    });
    expect(
      await screen.findByText("Added 2 items and merged 1 into existing items."),
    ).toHaveAttribute("role", "status");
    expect(screen.getByRole("link", { name: "View shopping list" })).toHaveAttribute(
      "href",
      "/shopping",
    );
    expect(screen.getByRole("button", { name: /Add 2 selected/ })).toBeDisabled(); // no accidental double add
  });

  it("does nothing without a selection", async () => {
    const user = userEvent.setup();
    render(<ShortfallReview recipeId="r1" />);
    await user.click(await screen.findByRole("checkbox", { name: "1 1/2 cups all-purpose flour" }));
    await user.click(screen.getByRole("checkbox", { name: "1 1/4 cups milk" }));
    const button = screen.getByRole("button", { name: "Add 0 selected items to shopping list" });
    expect(button).toBeDisabled();
    expect(api.shopping.addFromRecipe.mutate).not.toHaveBeenCalled();
  });

  it("keeps the selection and explains a failed save", async () => {
    const user = userEvent.setup();
    api.shopping.addFromRecipe.mutate.mockRejectedValueOnce(new TypeError("fetch failed"));
    render(<ShortfallReview recipeId="r1" />);
    await user.click(await screen.findByRole("checkbox", { name: "up to 1 cup rice" }));
    await user.click(screen.getByRole("button", { name: "Add 3 selected items to shopping list" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the server/i);
    expect(screen.getByRole("checkbox", { name: "up to 1 cup rice" })).toBeChecked();
    expect(
      screen.getByRole("button", { name: "Add 3 selected items to shopping list" }),
    ).toBeEnabled();
  });

  describe("idempotency key lifecycle (task 019, AC12 and AC13)", () => {
    const keyOf = (n: number) => api.shopping.addFromRecipe.mutate.mock.calls[n]![0].idempotencyKey;

    it("sends one request for two quick activations, and the same key on retry after an error", async () => {
      const user = userEvent.setup();
      let reject: (e: unknown) => void = () => undefined;
      api.shopping.addFromRecipe.mutate.mockReturnValueOnce(
        new Promise((_, r) => {
          reject = r;
        }),
      );
      render(<ShortfallReview recipeId="r1" />);
      const button = await screen.findByRole("button", { name: /Add 2 selected/ });
      fireEvent.click(button);
      fireEvent.click(button);
      expect(api.shopping.addFromRecipe.mutate).toHaveBeenCalledTimes(1);
      reject(new TypeError("fetch failed"));
      expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the server/i);
      await user.click(screen.getByRole("button", { name: /Add 2 selected/ }));
      expect(api.shopping.addFromRecipe.mutate).toHaveBeenCalledTimes(2);
      expect(keyOf(1)).toBe(keyOf(0));
      expect(screen.getByRole("checkbox", { name: "1 1/4 cups milk" })).toBeChecked();
    });

    it("uses a new key when the selection changes after a failure", async () => {
      const user = userEvent.setup();
      api.shopping.addFromRecipe.mutate.mockRejectedValueOnce(new TypeError("fetch failed"));
      render(<ShortfallReview recipeId="r1" />);
      await user.click(await screen.findByRole("button", { name: /Add 2 selected/ }));
      await screen.findByRole("alert");
      await user.click(screen.getByRole("checkbox", { name: "up to 1 cup rice" }));
      await user.click(screen.getByRole("button", { name: /Add 3 selected/ }));
      expect(keyOf(1)).not.toBe(keyOf(0));
    });

    it("uses a new key after the review reloads for other servings", async () => {
      const user = userEvent.setup();
      api.shopping.addFromRecipe.mutate.mockRejectedValueOnce(new TypeError("fetch failed"));
      render(<ShortfallReview recipeId="r1" />);
      await user.click(await screen.findByRole("button", { name: /Add 2 selected/ }));
      await screen.findByRole("alert");
      const input = screen.getByLabelText("Servings");
      await user.clear(input);
      await user.type(input, "8");
      await waitFor(() =>
        expect(api.shopping.preview.query).toHaveBeenLastCalledWith({
          recipeId: "r1",
          servings: 8,
        }),
      );
      await user.click(await screen.findByRole("button", { name: /Add 2 selected/ }));
      expect(keyOf(1)).not.toBe(keyOf(0));
    });

    it("shows the same status for a replayed response", async () => {
      const user = userEvent.setup();
      api.shopping.addFromRecipe.mutate.mockResolvedValue({ added: 2, merged: 0, replayed: true });
      render(<ShortfallReview recipeId="r1" />);
      await user.click(await screen.findByRole("button", { name: /Add 2 selected/ }));
      expect(await screen.findByText("Added 2 items.")).toHaveAttribute("role", "status");
    });

    it("explains KEY_REUSED, BUSY, and an expired session, keeping the selection and the key", async () => {
      const user = userEvent.setup();
      api.shopping.addFromRecipe.mutate
        .mockRejectedValueOnce(apiError("CONFLICT", "KEY_REUSED"))
        .mockRejectedValueOnce(apiError("CONFLICT", "BUSY"))
        .mockRejectedValueOnce(apiError("UNAUTHORIZED", "SESSION_EXPIRED"));
      render(<ShortfallReview recipeId="r1" />);
      const click = async () =>
        user.click(await screen.findByRole("button", { name: /Add 2 selected/ }));
      await click();
      expect(await screen.findByRole("alert")).toHaveTextContent(/Reload the review and try again/);
      await click();
      await waitFor(() =>
        expect(screen.getByRole("alert")).toHaveTextContent(/Another change is in progress/),
      );
      expect(screen.getByRole("alert")).not.toHaveTextContent(/deducted/);
      await click();
      await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/sign/i));
      expect(keyOf(1)).toBe(keyOf(0));
      expect(keyOf(2)).toBe(keyOf(0));
      expect(screen.getByRole("checkbox", { name: "1 1/4 cups milk" })).toBeChecked();
    });

    it("has no axe violations in the saving, success, and replayed states", async () => {
      const user = userEvent.setup();
      let resolve: (v: unknown) => void = () => undefined;
      api.shopping.addFromRecipe.mutate.mockReturnValueOnce(
        new Promise((r) => {
          resolve = r;
        }),
      );
      const { container } = render(
        <main>
          <ShortfallReview recipeId="r1" />
        </main>,
      );
      await user.click(await screen.findByRole("button", { name: /Add 2 selected/ }));
      const opts = { rules: { "color-contrast": { enabled: false } } };
      expect((await axe.run(container, opts)).violations).toEqual([]); // saving
      resolve({ added: 2, merged: 0, replayed: true });
      await screen.findByText("Added 2 items.");
      expect((await axe.run(container, opts)).violations).toEqual([]); // success and replayed
    });

    it("has no axe violations in the error state", async () => {
      api.shopping.addFromRecipe.mutate.mockRejectedValueOnce(apiError("CONFLICT", "BUSY"));
      const user = userEvent.setup();
      const { container } = render(
        <main>
          <ShortfallReview recipeId="r1" />
        </main>,
      );
      await user.click(await screen.findByRole("button", { name: /Add 2 selected/ }));
      await screen.findByRole("alert");
      const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
      expect(results.violations).toEqual([]);
    });
  });

  it("recomputes for new servings and rejects invalid entries with an announced message", async () => {
    const user = userEvent.setup();
    render(<ShortfallReview recipeId="r1" initialServings={6} />);
    await screen.findByRole("heading", { level: 1 });
    expect(api.shopping.preview.query).toHaveBeenCalledWith({ recipeId: "r1", servings: 6 });
    const input = screen.getByLabelText("Servings");
    const calls = api.shopping.preview.query.mock.calls.length;
    fireEvent.change(input, { target: { value: "2.5" } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/whole number/);
    expect(api.shopping.preview.query.mock.calls.length).toBe(calls);
    await user.clear(input);
    await user.type(input, "8");
    await waitFor(() =>
      expect(api.shopping.preview.query).toHaveBeenLastCalledWith({ recipeId: "r1", servings: 8 }),
    );
  });

  it("says when nothing is needed, and handles not-found and offline", async () => {
    const user = userEvent.setup();
    api.shopping.preview.query.mockResolvedValueOnce(
      previewResult({ offered: [], summary: "0 to buy, 5 covered by your pantry." }),
    );
    const { unmount } = render(<ShortfallReview recipeId="r1" />);
    expect(
      await screen.findByText(/Nothing to buy: your pantry covers every ingredient/),
    ).toBeInTheDocument();
    unmount();
    api.shopping.preview.query.mockRejectedValueOnce(apiError("NOT_FOUND", "NOT_FOUND"));
    const second = render(<ShortfallReview recipeId="gone" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/no longer exists/);
    second.unmount();
    api.shopping.preview.query.mockRejectedValueOnce(new TypeError("fetch failed"));
    render(<ShortfallReview recipeId="r1" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the server/i);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(
      <main>
        <ShortfallReview recipeId="r1" />
      </main>,
    );
    await screen.findByRole("heading", { level: 1 });
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});
