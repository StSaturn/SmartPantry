// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { TRPCClientError } from "@trpc/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseRecipeAmount } from "@smartpantry/domain";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const api = vi.hoisted(() => ({
  suggestions: { list: { query: vi.fn() }, explain: { query: vi.fn() } },
  recipes: {
    get: { query: vi.fn() },
    versions: { query: vi.fn() },
    copy: { mutate: vi.fn() },
    archive: { mutate: vi.fn() },
  },
}));
vi.mock("@/lib/trpc-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/trpc-client")>("@/lib/trpc-client");
  return { ...actual, api };
});

import { CookTonight } from "@/components/cook-tonight";
import { RecipeDetail } from "@/components/recipe-detail";

const counts = (available: number, uncertain: number, missing: number) => ({
  available,
  uncertain,
  missing,
  total: available + uncertain + missing,
});
const suggestion = (over: Record<string, unknown> = {}) => ({
  recipeId: "r1",
  visibility: "curated",
  title: "Fluffy Pancakes",
  description: null,
  dietaryTags: ["vegetarian"],
  baseServings: 4,
  servings: 4,
  totalMinutes: 25,
  timeGiven: true,
  score: 0.75,
  scorePercent: 75,
  counts: counts(6, 1, 1),
  summary: "6 of 8 ingredients available, 1 uncertain, 1 missing.",
  dislikedIngredients: [],
  equipment: {
    status: "no_data",
    missing: [],
    unknown: [],
    optionalLacking: [],
    preferredUsed: [],
  },
  equipmentUnreviewed: false,
  ...over,
});
const listResult = (over: Record<string, unknown> = {}) => ({
  suggestions: [
    suggestion(),
    suggestion({
      recipeId: "r2",
      title: "Quick Eggs",
      scorePercent: 40,
      summary: "2 of 5 ingredients available, 3 missing.",
      timeGiven: false,
      totalMinutes: null,
      dislikedIngredients: ["parmesan"],
    }),
  ],
  hiddenCount: 0,
  hidden: [],
  equipmentHiddenCount: 0,
  equipmentHidden: [],
  pantryItemCount: 7,
  exclusionCount: 0,
  ...over,
});

function apiError(code: string, message: string) {
  return new TRPCClientError(message, {
    result: { error: { message, code: 0, data: { code, httpStatus: 0 } } } as never,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  api.suggestions.list.query.mockResolvedValue(listResult());
});
afterEach(cleanup);

describe("CookTonight", () => {
  it("shows loading, then a ranked list with the reason and time for each recipe", async () => {
    render(<CookTonight />);
    expect(
      screen.getAllByRole("status").some((s) => /finding recipes/i.test(s.textContent ?? "")),
    ).toBe(true);
    const list = await screen.findByRole("list", { name: "Recipes ranked by pantry match" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("75% match.");
    expect(items[0]).toHaveTextContent("6 of 8 ingredients available, 1 uncertain, 1 missing.");
    expect(items[0]).toHaveTextContent("25 minutes");
    expect(items[0]).toHaveTextContent("Vegetarian (author-supplied)");
    expect(items[1]).toHaveTextContent("time not given");
    expect(items[1]).toHaveTextContent(
      "Lowered because it includes something you dislike: parmesan.",
    );
    expect(within(items[0]!).getByRole("link", { name: "Fluffy Pancakes" })).toHaveAttribute(
      "href",
      "/recipes/r1?match=1&servings=4",
    );
    expect(screen.getByText(/Substitutions are not included yet/)).toBeInTheDocument();
    expect(screen.getByText("2 recipes found.")).toBeInTheDocument();
  });

  it("says when the pantry is empty and when nothing matches the filters", async () => {
    api.suggestions.list.query.mockResolvedValueOnce(
      listResult({ pantryItemCount: 0, suggestions: [] }),
    );
    render(<CookTonight />);
    expect(await screen.findByText(/Your pantry is empty/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add pantry items" })).toHaveAttribute(
      "href",
      "/pantry",
    );
    expect(screen.getByText(/No recipes match your filters/)).toBeInTheDocument();
  });

  it("shows an error with retry and a permission-denied message", async () => {
    const user = userEvent.setup();
    api.suggestions.list.query.mockRejectedValueOnce(new TypeError("fetch failed"));
    const { unmount } = render(<CookTonight />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the server/i);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("list", { name: "Recipes ranked by pantry match" }),
    ).toBeInTheDocument();
    unmount();
    api.suggestions.list.query.mockRejectedValue(apiError("FORBIDDEN", "NO_HOUSEHOLD"));
    render(<CookTonight />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/do not have access/i);
  });

  it("passes a valid servings value and time limit to the API and into the recipe links", async () => {
    const user = userEvent.setup();
    render(<CookTonight />);
    await screen.findByRole("list");
    await user.type(screen.getByLabelText("Servings (optional)"), "6");
    await waitFor(() =>
      expect(api.suggestions.list.query).toHaveBeenLastCalledWith({
        servings: 6,
        includeHidden: false,
      }),
    );
    await user.selectOptions(screen.getByLabelText("Time available"), "30");
    await waitFor(() =>
      expect(api.suggestions.list.query).toHaveBeenLastCalledWith({
        servings: 6,
        maxMinutes: 30,
        includeHidden: false,
      }),
    );
  });

  it.each([
    ["0", /at least 1/],
    ["2.5", /whole number/],
    ["abc", /whole number/],
  ])(
    "rejects servings %s with an announced message and does not call the API",
    async (value, message) => {
      render(<CookTonight />);
      const input = await screen.findByLabelText("Servings (optional)");
      await screen.findByRole("list");
      const calls = api.suggestions.list.query.mock.calls.length;
      fireEvent.change(input, { target: { value } });
      expect(await screen.findByRole("alert")).toHaveTextContent(message);
      expect(input).toHaveAttribute("aria-invalid", "true");
      expect(api.suggestions.list.query.mock.calls.length).toBe(calls);
    },
  );

  it("discloses what exclusions can and cannot do and reveals hidden recipes on request", async () => {
    const user = userEvent.setup();
    api.suggestions.list.query.mockResolvedValueOnce(
      listResult({ exclusionCount: 2, hiddenCount: 3 }),
    );
    render(<CookTonight />);
    expect(await screen.findByText(/ingredient names only/)).toBeInTheDocument();
    expect(screen.getByText(/not a safety guarantee/)).toBeInTheDocument();
    expect(screen.getByText("2 recipes found, 3 hidden by your exclusions.")).toBeInTheDocument();
    api.suggestions.list.query.mockResolvedValueOnce(
      listResult({
        exclusionCount: 2,
        hiddenCount: 1,
        hidden: [
          {
            recipeId: "r9",
            title: "Peanut Cookies",
            hits: [{ label: "Peanuts", ingredient: "peanut butter" }],
          },
        ],
      }),
    );
    const toggle = screen.getByRole("button", { name: /Show the 3 recipes hidden/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);
    expect(await screen.findByText(/Peanuts \(in “peanut butter”\)/)).toBeInTheDocument();
    expect(api.suggestions.list.query).toHaveBeenLastCalledWith({ includeHidden: true });
  });

  it("has no detectable accessibility violations", async () => {
    api.suggestions.list.query.mockResolvedValue(listResult({ exclusionCount: 1, hiddenCount: 1 }));
    const { container } = render(
      <main>
        <CookTonight />
      </main>,
    );
    await screen.findByRole("list", { name: "Recipes ranked by pantry match" });
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe("recipe detail opened from a suggestion", () => {
  const line = (position: number, amount: string, name: string) => {
    const p = parseRecipeAmount(amount);
    if (!p.ok) throw new Error(amount);
    return {
      position,
      amountText: amount,
      amountKind: p.value.kind,
      amountLow: p.value.low,
      amountHigh: p.value.high,
      amountUnit: p.value.unit,
      unitWord: p.value.unitWord,
      amountApproximate: false,
      name,
      preparation: null,
      ingredientId: "x",
      linked: true,
    };
  };
  const recipe = {
    id: "r1",
    visibility: "curated",
    canEdit: false,
    archived: false,
    measurementSystem: "us_customary",
    versionNumber: 1,
    isCurrentVersion: true,
    title: "Fluffy Pancakes",
    description: null,
    baseServings: 4,
    prepMinutes: 10,
    cookMinutes: 15,
    toolsNote: null,
    sourceLabel: null,
    sourceAttribution: null,
    dietaryTags: [],
    isPrototypeContent: true,
    equipment: [],
    ingredients: [line(1, "1 1/2 cups", "all-purpose flour"), line(2, "to taste", "salt")],
    steps: [{ position: 1, instruction: "Mix {i1}." }],
  };
  const explain = (servings: number, over: Record<string, unknown> = {}) => ({
    recipeId: "r1",
    title: "Fluffy Pancakes",
    baseServings: 4,
    servings,
    score: 0.5,
    scorePercent: 50,
    counts: counts(1, 1, 0),
    summary: "1 of 2 ingredients available, 1 uncertain.",
    equipment: {
      status: "no_data",
      missing: [],
      unknown: [],
      optionalLacking: [],
      preferredUsed: [],
    },
    equipmentUnreviewed: false,
    lines: [
      {
        position: 1,
        name: "all-purpose flour",
        status: "available",
        reason: "enough",
        message: "Enough: needs 1 1/2 cups, you have 2 cups.",
        required: "1 1/2 cups",
        matchedBy: "ingredient",
        isText: false,
        pantryItemIds: [],
      },
      {
        position: 2,
        name: "salt",
        status: "uncertain",
        reason: "name_match_only",
        message:
          "Something with this name is in your pantry. Matched by name only, so it is not confirmed to be the same ingredient.",
        required: "to taste",
        matchedBy: "name",
        isText: true,
        pantryItemIds: [],
      },
    ],
    exclusionHits: [],
    dislikedIngredients: [],
    exclusionCount: 0,
    ...over,
  });
  beforeEach(() => {
    api.recipes.get.query.mockResolvedValue(recipe);
    api.recipes.versions.query.mockResolvedValue([
      { versionNumber: 1, title: "x", createdAt: "x", current: true },
    ]);
    api.suggestions.explain.query.mockImplementation(({ servings }: { servings: number }) =>
      Promise.resolve(explain(servings)),
    );
  });

  it("shows a text status and reason on every ingredient, never color alone", async () => {
    render(<RecipeDetail id="r1" showMatch initialServings={6} />);
    expect(await screen.findByText(/Pantry match for 6 servings:/)).toBeInTheDocument();
    expect(api.suggestions.explain.query).toHaveBeenCalledWith({ id: "r1", servings: 6 });
    const items = within(screen.getByRole("region", { name: "Ingredients" })).getAllByRole(
      "listitem",
    );
    expect(items[0]).toHaveTextContent("Available. Enough: needs 1 1/2 cups, you have 2 cups.");
    expect(items[1]).toHaveTextContent("Uncertain.");
    expect(items[1]).toHaveTextContent("Matched by name only");
    expect(screen.getByText(/Substitutions are not included yet/)).toBeInTheDocument();
  });

  it("recomputes the match when the servings change", async () => {
    const user = userEvent.setup();
    render(<RecipeDetail id="r1" showMatch />);
    await screen.findByText(/Pantry match for 4 servings:/);
    await user.click(screen.getByRole("button", { name: "Increase servings" }));
    await waitFor(() =>
      expect(api.suggestions.explain.query).toHaveBeenLastCalledWith({ id: "r1", servings: 5 }),
    );
    expect(await screen.findByText(/Pantry match for 5 servings:/)).toBeInTheDocument();
  });

  it("warns when an ingredient matches an exclusion, with the names-only caveat", async () => {
    api.suggestions.explain.query.mockResolvedValue(
      explain(4, {
        exclusionHits: [{ label: "peanuts", ingredient: "peanut butter" }],
        exclusionCount: 1,
      }),
    );
    render(<RecipeDetail id="r1" showMatch />);
    const note = await screen.findByRole("note");
    expect(note).toHaveTextContent("peanut butter (peanuts)");
    expect(note).toHaveTextContent("ingredient names only");
    expect(note).toHaveTextContent("not a safety guarantee");
  });

  it("does not ask for a match unless opened from a suggestion", async () => {
    render(<RecipeDetail id="r1" />);
    await screen.findByRole("heading", { level: 1 });
    expect(api.suggestions.explain.query).not.toHaveBeenCalled();
    expect(screen.queryByText(/Pantry match/)).toBeNull();
  });

  it("keeps the recipe readable if the match fails", async () => {
    api.suggestions.explain.query.mockRejectedValue(new TypeError("fetch failed"));
    render(<RecipeDetail id="r1" showMatch />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the server/i);
    expect(screen.getByRole("heading", { level: 1, name: "Fluffy Pancakes" })).toBeInTheDocument();
  });
});
