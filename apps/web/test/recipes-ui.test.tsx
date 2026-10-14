// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { TRPCClientError } from "@trpc/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeRecipeAmount, parseRecipeAmount } from "@smartpantry/domain";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const api = vi.hoisted(() => ({
  recipes: {
    list: { query: vi.fn() },
    get: { query: vi.fn() },
    versions: { query: vi.fn() },
    create: { mutate: vi.fn() },
    update: { mutate: vi.fn() },
    copy: { mutate: vi.fn() },
    archive: { mutate: vi.fn() },
  },
}));
vi.mock("@/lib/trpc-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/trpc-client")>("@/lib/trpc-client");
  return { ...actual, api };
});

import { RecipeDetail } from "@/components/recipe-detail";
import { RecipeForm } from "@/components/recipe-form";
import { RecipeLibrary } from "@/components/recipe-library";

/** Builds an API-shaped ingredient the same way the server stores it. */
function line(position: number, amount: string, name: string, extra: Record<string, unknown> = {}) {
  const parsed = parseRecipeAmount(amount);
  if (!parsed.ok) throw new Error(amount);
  const a = parsed.value;
  void normalizeRecipeAmount(a);
  return {
    position,
    amountText: amount,
    amountKind: a.kind,
    amountLow: a.low,
    amountHigh: a.high,
    amountUnit: a.unit,
    unitWord: a.unitWord,
    amountApproximate: a.approximate,
    name,
    preparation: null,
    ingredientId: "x",
    linked: true,
    ...extra,
  };
}

const recipe = (over: Record<string, unknown> = {}) => ({
  id: "r1",
  visibility: "curated",
  canEdit: false,
  archived: false,
  measurementSystem: "us_customary",
  versionNumber: 1,
  isCurrentVersion: true,
  title: "Fluffy Pancakes",
  description: "Tender stovetop pancakes.",
  baseServings: 4,
  prepMinutes: 10,
  cookMinutes: 15,
  toolsNote: "Skillet",
  sourceLabel: "Smart Pantry internal prototype content",
  sourceAttribution: "Written by the Smart Pantry project. Original text.",
  dietaryTags: ["vegetarian"],
  isPrototypeContent: true,
  equipment: [],
  ingredients: [
    line(1, "1 1/2 cups", "all-purpose flour"),
    line(2, "2-3 tbsp", "honey"),
    line(3, "3", "eggs"),
    line(4, "to taste", "salt"),
    line(5, "2 cups, divided", "mystery blend", { linked: false, ingredientId: null }),
  ],
  steps: [
    { position: 1, instruction: "Whisk {i1} with {i2}." },
    { position: 2, instruction: "Beat in {i3}, then season with {i4}." },
  ],
  ...over,
});

function apiError(code: string, message: string) {
  return new TRPCClientError(message, {
    result: { error: { message, code: 0, data: { code, httpStatus: 0 } } } as never,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  api.recipes.get.query.mockResolvedValue(recipe());
  api.recipes.versions.query.mockResolvedValue([
    { versionNumber: 1, title: "Fluffy Pancakes", createdAt: "x", current: true },
  ]);
  api.recipes.copy.mutate.mockResolvedValue({ id: "copy1", versionNumber: 1 });
});
afterEach(cleanup);

describe("RecipeDetail", () => {
  it("shows loading, then the recipe with real lists and honest labels", async () => {
    render(<RecipeDetail id="r1" />);
    expect(screen.getByRole("status")).toHaveTextContent(/loading/i);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Fluffy Pancakes" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Internal prototype content/)).toBeInTheDocument();
    expect(screen.getByText(/author-supplied, not verified/i)).toBeInTheDocument();
    expect(screen.getByText(/Original text/)).toBeInTheDocument();
    const ingredients = within(screen.getByRole("region", { name: "Ingredients" })).getByRole(
      "list",
    );
    expect(within(ingredients).getAllByRole("listitem")).toHaveLength(5);
    const steps = within(screen.getByRole("region", { name: "Instructions" })).getByRole("list");
    expect(steps.tagName).toBe("OL"); // step order is conveyed semantically
    expect(screen.getByText("1 1/2 cups all-purpose flour")).toBeInTheDocument(); // author's text at base servings
    expect(
      within(steps).getByText("Whisk 1 1/2 cups all-purpose flour with 2-3 tbsp honey."),
    ).toBeInTheDocument();
  });

  it("scales every numeric ingredient 4 -> 6 and leaves text lines alone", async () => {
    const user = userEvent.setup();
    render(<RecipeDetail id="r1" />);
    const input = await screen.findByLabelText("Number of servings");
    await user.clear(input);
    await user.type(input, "6");
    const list = within(screen.getByRole("region", { name: "Ingredients" }));
    expect(list.getByText("2 1/4 cups all-purpose flour")).toBeInTheDocument();
    expect(list.getByText("3–4 1/2 tbsp honey")).toBeInTheDocument();
    expect(list.getByText("4 1/2 eggs")).toBeInTheDocument();
    expect(list.getByText("salt to taste")).toBeInTheDocument();
    expect(list.getByText(/mystery blend 2 cups, divided/)).toBeInTheDocument();
    expect(list.getByText(/\(not scaled\)/)).toBeInTheDocument();
    expect(
      screen.getByText("Whisk 2 1/4 cups all-purpose flour with 3–4 1/2 tbsp honey."),
    ).toBeInTheDocument();
    expect(screen.getByText("Servings set to 6. Ingredient amounts updated.")).toHaveAttribute(
      "role",
      "status",
    );
  });

  it("scales down too, with exact fractions", async () => {
    const user = userEvent.setup();
    render(<RecipeDetail id="r1" />);
    const input = await screen.findByLabelText("Number of servings");
    await user.clear(input);
    await user.type(input, "1");
    const list = within(screen.getByRole("region", { name: "Ingredients" }));
    expect(list.getByText("3/8 cup all-purpose flour")).toBeInTheDocument();
    expect(list.getByText("1 1/2–2 1/4 tsp honey")).toBeInTheDocument();
    expect(list.getByText("3/4 eggs")).toBeInTheDocument();
  });

  it("supports the +/- buttons, arrow keys, and reset from the keyboard", async () => {
    const user = userEvent.setup();
    render(<RecipeDetail id="r1" />);
    await user.click(await screen.findByRole("button", { name: "Increase servings" }));
    expect(screen.getByLabelText("Number of servings")).toHaveValue("5");
    await user.click(screen.getByRole("button", { name: "Decrease servings" }));
    screen.getByLabelText("Number of servings").focus();
    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(screen.getByLabelText("Number of servings")).toHaveValue("6");
    await user.keyboard("{ArrowDown}");
    expect(screen.getByLabelText("Number of servings")).toHaveValue("5");
    await user.click(screen.getByRole("button", { name: "Reset to 4" }));
    expect(screen.getByLabelText("Number of servings")).toHaveValue("4");
    expect(screen.queryByRole("button", { name: /Reset/ })).toBeNull();
  });

  it.each([
    ["0", /at least 1/],
    ["2.5", /whole number/],
    ["1/2", /whole number/],
    ["abc", /whole number/],
    ["101", /at most 100/],
  ])(
    "rejects %s with an announced message and keeps the last valid amounts",
    async (value, message) => {
      const user = userEvent.setup();
      render(<RecipeDetail id="r1" />);
      const input = await screen.findByLabelText("Number of servings");
      await user.clear(input);
      await user.type(input, "6");
      fireEvent.change(input, { target: { value } }); // one whole entry, as from a paste
      expect(await screen.findByRole("alert")).toHaveTextContent(message);
      expect(screen.getByRole("alert")).toHaveTextContent("still shown for 6 servings");
      expect(input).toHaveAttribute("aria-invalid", "true");
      expect(screen.getByText("2 1/4 cups all-purpose flour")).toBeInTheDocument();
    },
  );

  it("makes a curated recipe read-only and copies it into a private one", async () => {
    const user = userEvent.setup();
    render(<RecipeDetail id="r1" />);
    await screen.findByText("Fluffy Pancakes");
    expect(screen.queryByRole("link", { name: "Edit recipe" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Archive recipe" })).toBeNull();
    expect(screen.getByText(/read-only/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Copy to my recipes" }));
    expect(api.recipes.copy.mutate).toHaveBeenCalledWith({ id: "r1" });
    await waitFor(() => expect(push).toHaveBeenCalledWith("/recipes/copy1"));
  });

  it("offers edit and archive for a private recipe and notes older versions", async () => {
    api.recipes.get.query.mockResolvedValue(
      recipe({ visibility: "private", canEdit: true, versionNumber: 2, isPrototypeContent: false }),
    );
    api.recipes.versions.query.mockResolvedValue([
      { versionNumber: 2, title: "v2", createdAt: "x", current: true },
      { versionNumber: 1, title: "v1", createdAt: "x", current: false },
    ]);
    render(<RecipeDetail id="r1" />);
    expect(await screen.findByRole("link", { name: "Edit recipe" })).toHaveAttribute(
      "href",
      "/recipes/r1/edit",
    );
    expect(screen.getByRole("link", { name: "Version 1" })).toHaveAttribute(
      "href",
      "/recipes/r1?version=1",
    );
  });

  it("shows a banner for an earlier version without edit actions", async () => {
    api.recipes.get.query.mockResolvedValue(
      recipe({ visibility: "private", canEdit: true, isCurrentVersion: false, versionNumber: 1 }),
    );
    render(<RecipeDetail id="r1" versionNumber={1} />);
    expect(await screen.findByRole("note")).toHaveTextContent(/earlier version/);
    expect(screen.queryByRole("link", { name: "Edit recipe" })).toBeNull();
  });

  it("shows metric amounts for metric users", async () => {
    const user = userEvent.setup();
    api.recipes.get.query.mockResolvedValue(recipe({ measurementSystem: "metric" }));
    render(<RecipeDetail id="r1" />);
    expect(await screen.findByText("355 ml all-purpose flour")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Increase servings" }));
    expect(screen.getByText("444 ml all-purpose flour")).toBeInTheDocument();
  });

  it("explains not-found and offline problems", async () => {
    api.recipes.get.query.mockRejectedValueOnce(apiError("NOT_FOUND", "NOT_FOUND"));
    const { unmount } = render(<RecipeDetail id="nope" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/no longer exists/);
    unmount();
    const user = userEvent.setup();
    api.recipes.get.query.mockRejectedValueOnce(new TypeError("fetch failed"));
    render(<RecipeDetail id="r1" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the server/i);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(
      <main>
        <RecipeDetail id="r1" />
      </main>,
    );
    await screen.findByRole("heading", { level: 1 });
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe("RecipeLibrary", () => {
  const summary = (over: Record<string, unknown> = {}) => ({
    id: "r1",
    visibility: "curated",
    title: "Fluffy Pancakes",
    description: "Tender pancakes.",
    baseServings: 4,
    prepMinutes: 10,
    cookMinutes: 15,
    dietaryTags: ["vegetarian"],
    isPrototypeContent: true,
    versionNumber: 1,
    updatedAt: "x",
    ...over,
  });

  it("shows loading, then recipes with links and labels", async () => {
    api.recipes.list.query.mockResolvedValue([
      summary(),
      summary({ id: "r2", title: "Black Bean Quesadillas" }),
    ]);
    render(<RecipeLibrary />);
    expect(screen.getByRole("status")).toHaveTextContent(/loading/i);
    expect(await screen.findByRole("link", { name: "Fluffy Pancakes" })).toHaveAttribute(
      "href",
      "/recipes/r1",
    );
    expect(screen.getAllByText(/Internal prototype content/)).toHaveLength(2);
    expect(screen.getAllByText(/author-supplied/)).toHaveLength(2);
  });

  it("shows an empty library and an error with retry", async () => {
    const user = userEvent.setup();
    api.recipes.list.query.mockResolvedValueOnce([]);
    render(<RecipeLibrary />);
    expect(await screen.findByText(/No recipes found/)).toBeInTheDocument();
    api.recipes.list.query.mockRejectedValueOnce(new TypeError("fetch failed"));
    await user.selectOptions(screen.getByLabelText("Show"), "mine");
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the server/i);
    api.recipes.list.query.mockResolvedValueOnce([]);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/You have no recipes yet/)).toBeInTheDocument();
    expect(api.recipes.list.query).toHaveBeenLastCalledWith({ scope: "mine" });
  });
});

describe("RecipeForm", () => {
  async function fill(user: ReturnType<typeof userEvent.setup>) {
    await user.type(await screen.findByLabelText("Title"), "My stew");
    await user.clear(screen.getByLabelText("Servings this recipe makes"));
    await user.type(screen.getByLabelText("Servings this recipe makes"), "6");
    await user.type(screen.getByLabelText("Amount for ingredient 1"), "2 cups");
    await user.type(screen.getByLabelText("Name for ingredient 1"), "stock");
    await user.type(screen.getByLabelText("Step 1"), "Simmer {{i1}.");
  }

  it("creates a recipe from labelled fields and goes to it", async () => {
    const user = userEvent.setup();
    api.recipes.create.mutate.mockResolvedValue({ id: "new1", versionNumber: 1 });
    render(<RecipeForm />);
    await fill(user);
    await user.click(screen.getByLabelText("Vegan"));
    await user.click(screen.getByRole("button", { name: "Save recipe" }));
    await waitFor(() =>
      expect(api.recipes.create.mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "My stew",
          baseServings: 6,
          dietaryTags: ["vegan"],
          sourceLabel: null,
          sourceAttribution: null, // a private recipe needs no source
          ingredients: [{ amount: "2 cups", name: "stock", preparation: null }],
          steps: ["Simmer {i1}."],
        }),
      ),
    );
    await waitFor(() => expect(push).toHaveBeenCalledWith("/recipes/new1"));
  });

  it("validates locally with announced messages", async () => {
    const user = userEvent.setup();
    render(<RecipeForm />);
    await user.click(await screen.findByRole("button", { name: "Save recipe" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a title.");
    await user.type(screen.getByLabelText("Title"), "x");
    await user.clear(screen.getByLabelText("Servings this recipe makes"));
    await user.type(screen.getByLabelText("Servings this recipe makes"), "2.5");
    await user.click(screen.getByRole("button", { name: "Save recipe" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/whole number/);
    expect(api.recipes.create.mutate).not.toHaveBeenCalled();
  });

  it("names the ingredient line when an amount is ambiguous and keeps everything typed", async () => {
    const user = userEvent.setup();
    api.recipes.create.mutate.mockRejectedValue(apiError("BAD_REQUEST", "AMOUNT_AMBIGUOUS_UNIT:1"));
    render(<RecipeForm />);
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Save recipe" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Ingredient 1: write “oz wt”/);
    expect(screen.getByLabelText("Title")).toHaveValue("My stew");
    expect(screen.getByLabelText("Step 1")).toHaveValue("Simmer {i1}.");
    expect(push).not.toHaveBeenCalled();
  });

  it("loads an existing recipe for editing and saves a new version", async () => {
    const user = userEvent.setup();
    api.recipes.get.query.mockResolvedValue(
      recipe({
        visibility: "private",
        canEdit: true,
        ingredients: [line(1, "1 cup", "oats")],
        steps: [{ position: 1, instruction: "Cook {i1}." }],
      }),
    );
    api.recipes.update.mutate.mockResolvedValue({ id: "r1", versionNumber: 2, changed: true });
    render(<RecipeForm recipeId="r1" />);
    expect(screen.getByRole("status")).toHaveTextContent(/loading/i);
    expect(await screen.findByLabelText("Title")).toHaveValue("Fluffy Pancakes");
    await user.type(screen.getByLabelText("Title"), " v2");
    await user.click(screen.getByRole("button", { name: "Save new version" }));
    await waitFor(() =>
      expect(api.recipes.update.mutate).toHaveBeenCalledWith(
        expect.objectContaining({ id: "r1", title: "Fluffy Pancakes v2" }),
      ),
    );
  });

  it("refuses to edit a curated recipe", async () => {
    api.recipes.get.query.mockResolvedValue(recipe());
    render(<RecipeForm recipeId="r1" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/read-only/);
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(
      <main>
        <RecipeForm />
      </main>,
    );
    await screen.findByLabelText("Title");
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});
