// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { TRPCClientError } from "@trpc/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EQUIPMENT_DISCLAIMER } from "@smartpantry/domain";

// Slice B (T010-D3): the optional Equipment field of the recipe form. All of this file is new.

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const api = vi.hoisted(() => ({
  recipes: {
    get: { query: vi.fn() },
    create: { mutate: vi.fn() },
    update: { mutate: vi.fn() },
  },
}));
vi.mock("@/lib/trpc-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/trpc-client")>("@/lib/trpc-client");
  return { ...actual, api };
});

import { RecipeForm } from "@/components/recipe-form";

function apiError(code: string, message: string) {
  return new TRPCClientError(message, {
    result: { error: { message, code: 0, data: { code, httpStatus: 0 } } } as never,
  });
}
async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText("Title"), "My stew");
  await user.type(screen.getByLabelText("Amount for ingredient 1"), "2 cups");
  await user.type(screen.getByLabelText("Name for ingredient 1"), "stock");
  await user.type(screen.getByLabelText("Step 1"), "Simmer {{i1}.");
}
const choose = (name: string, value: string) =>
  userEvent.selectOptions(screen.getByLabelText(`${name} for this recipe`), value);

beforeEach(() => {
  vi.clearAllMocks();
  api.recipes.create.mutate.mockResolvedValue({ id: "new1", versionNumber: 1 });
  api.recipes.update.mutate.mockResolvedValue({ id: "r1", versionNumber: 2, changed: true });
});
afterEach(cleanup);

describe("RecipeForm equipment field", () => {
  it("is optional and collapsed, with grouped, labelled choices and the disclaimer", async () => {
    render(<RecipeForm />);
    const summary = await screen.findByText("Equipment (optional)");
    expect(summary.tagName).toBe("SUMMARY");
    for (const g of ["Heat sources and appliances", "Cookware", "Bakeware", "Tools"])
      expect(screen.getByRole("group", { name: g })).toBeInTheDocument();
    const oven = screen.getByLabelText("Oven for this recipe") as HTMLSelectElement;
    expect([...oven.options].map((o) => o.textContent)).toEqual([
      "Not needed",
      "Required",
      "Optional",
    ]);
    expect(oven.value).toBe("none");
    expect(screen.getByText(new RegExp(EQUIPMENT_DISCLAIMER.slice(0, 30)))).toBeInTheDocument();
  });

  it("sends nothing when the field is left alone", async () => {
    const user = userEvent.setup();
    render(<RecipeForm />);
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Save recipe" }));
    await waitFor(() => expect(api.recipes.create.mutate).toHaveBeenCalled());
    expect(api.recipes.create.mutate.mock.calls[0]![0]).not.toHaveProperty("equipment");
  });

  it("sends the chosen requirements on create, in catalog order", async () => {
    const user = userEvent.setup();
    render(<RecipeForm />);
    await fill(user);
    await choose("Baking sheet", "required");
    await choose("Oven", "required");
    await choose("Mixing bowls", "optional");
    await user.click(screen.getByRole("button", { name: "Save recipe" }));
    await waitFor(() =>
      expect(api.recipes.create.mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: [
            { typeId: "oven", requirement: "required" },
            { typeId: "baking-sheet", requirement: "required" },
            { typeId: "mixing-bowls", requirement: "optional" },
          ],
        }),
      ),
    );
    await waitFor(() => expect(push).toHaveBeenCalledWith("/recipes/new1"));
  });

  it("loads an existing recipe's requirements, keeps them when untouched, and clears them on request", async () => {
    const stored = {
      id: "r1",
      visibility: "private",
      canEdit: true,
      title: "Roast",
      description: null,
      baseServings: 2,
      prepMinutes: null,
      cookMinutes: null,
      toolsNote: null,
      sourceLabel: null,
      sourceAttribution: null,
      dietaryTags: [],
      ingredients: [
        { position: 1, amountText: "1 cup", name: "oats", preparation: null, ingredientId: null },
      ],
      steps: [{ position: 1, instruction: "Cook {i1}." }],
      equipment: [
        {
          typeId: "oven",
          name: "Oven",
          requirement: "required",
          source: "user",
          state: "unsure",
          preferred: false,
        },
      ],
    };
    api.recipes.get.query.mockResolvedValue(stored);
    const user = userEvent.setup();
    render(<RecipeForm recipeId="r1" />);
    expect(await screen.findByLabelText("Oven for this recipe")).toHaveValue("required");
    await user.click(screen.getByRole("button", { name: "Save new version" }));
    await waitFor(() => expect(api.recipes.update.mutate).toHaveBeenCalledTimes(1));
    expect(api.recipes.update.mutate.mock.calls[0]![0]).not.toHaveProperty("equipment");
    cleanup();
    render(<RecipeForm recipeId="r1" />);
    await screen.findByLabelText("Oven for this recipe");
    await choose("Oven", "none");
    await user.click(screen.getByRole("button", { name: "Save new version" }));
    await waitFor(() => expect(api.recipes.update.mutate).toHaveBeenCalledTimes(2));
    expect(api.recipes.update.mutate.mock.calls[1]![0]).toMatchObject({ equipment: [] });
  });

  it("shows a specific message for an invalid choice and keeps everything typed", async () => {
    api.recipes.create.mutate.mockRejectedValue(apiError("BAD_REQUEST", "EQUIPMENT_UNKNOWN_TYPE"));
    const user = userEvent.setup();
    render(<RecipeForm />);
    await fill(user);
    await choose("Oven", "required");
    await user.click(screen.getByRole("button", { name: "Save recipe" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose equipment from the list.");
    expect(screen.getByLabelText("Title")).toHaveValue("My stew");
    expect(screen.getByLabelText("Oven for this recipe")).toHaveValue("required");
    expect(push).not.toHaveBeenCalled();
    api.recipes.create.mutate.mockRejectedValue(apiError("BAD_REQUEST", "EQUIPMENT_TOO_MANY"));
    await user.click(screen.getByRole("button", { name: "Save recipe" }));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("at most 20 pieces of equipment"),
    );
  });

  it("makes no safety or allergen claim in the field text", async () => {
    render(<RecipeForm />);
    const details = (await screen.findByText("Equipment (optional)")).closest("details")!;
    expect(details.textContent!.replace(EQUIPMENT_DISCLAIMER, "")).not.toMatch(/safe|allerg/i);
  });

  it("shows a sign-in link when saving after the session expired, keeping what was typed", async () => {
    api.recipes.create.mutate.mockRejectedValue(apiError("UNAUTHORIZED", "SESSION_EXPIRED"));
    const user = userEvent.setup();
    render(<RecipeForm />);
    await fill(user);
    await choose("Oven", "required");
    await user.click(screen.getByRole("button", { name: "Save recipe" }));
    expect(await screen.findByRole("link", { name: "Sign in again" })).toBeInTheDocument();
    expect(screen.getByLabelText("Oven for this recipe")).toHaveValue("required");
  });

  it("works by keyboard alone and has no detectable accessibility violations", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <main>
        <RecipeForm />
      </main>,
    );
    const oven = await screen.findByLabelText("Oven for this recipe");
    oven.focus();
    expect(oven).toHaveFocus();
    await user.selectOptions(oven, "required");
    expect(oven).toHaveValue("required");
    const group = screen.getByRole("group", { name: "Heat sources and appliances" });
    expect(within(group).getAllByRole("combobox").length).toBeGreaterThan(5);
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});
