// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { TRPCClientError } from "@trpc/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EQUIPMENT_ALL_HIDDEN,
  EQUIPMENT_DISCLAIMER,
  EQUIPMENT_TYPES,
  EQUIPMENT_UNREVIEWED_NOTE,
} from "@smartpantry/domain";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const api = vi.hoisted(() => ({
  equipment: { list: { query: vi.fn() }, set: { mutate: vi.fn() } },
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
import { EquipmentSection } from "@/components/equipment-section";
import { RecipeDetail } from "@/components/recipe-detail";

type Entry = { id: string; name: string; group: string; state: string; preferred: boolean };
const fresh = (over: Record<string, Partial<Entry>> = {}): Entry[] =>
  EQUIPMENT_TYPES.map((e) => ({
    id: e.id,
    name: e.name,
    group: e.group,
    state: "unsure",
    preferred: false,
    ...over[e.id],
  }));

function apiError(code: string, message: string) {
  return new TRPCClientError(message, {
    result: { error: { message, code: 0, data: { code, httpStatus: 0 } } } as never,
  });
}
const noEquipment = {
  status: "no_data",
  missing: [],
  unknown: [],
  optionalLacking: [],
  preferredUsed: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  api.equipment.list.query.mockResolvedValue(fresh());
  api.equipment.set.mutate.mockImplementation(
    async (i: { typeId: string; state: string; preferred: boolean }) => ({
      ...fresh().find((e) => e.id === i.typeId)!,
      state: i.state,
      preferred: i.preferred,
    }),
  );
});
afterEach(cleanup);

const radio = (name: string, label: string) =>
  within(screen.getByRole("group", { name })).getByRole("radio", {
    name: new RegExp(`^${label}`),
  });

describe("EquipmentSection", () => {
  it("loads, lists every type in groups as real lists, and states the disclaimer", async () => {
    render(<EquipmentSection />);
    expect(screen.getByText(/loading your equipment/i)).toBeInTheDocument();
    expect(screen.getAllByRole("status")).toHaveLength(1); // one live region only
    expect(await screen.findByRole("heading", { level: 3, name: "Cookware" })).toBeInTheDocument();
    for (const g of ["Heat sources and appliances", "Cookware", "Bakeware", "Tools"]) {
      const list = screen.getByRole("list", { name: g });
      expect(within(list).getAllByRole("listitem").length).toBeGreaterThan(0);
    }
    expect(screen.getAllByRole("group")).toHaveLength(24);
    expect(screen.getAllByRole("radio")).toHaveLength(72);
    expect(screen.getByText(new RegExp(EQUIPMENT_DISCLAIMER.slice(0, 40)))).toBeInTheDocument();
    // Everything starts as Not sure, which is the checked radio of every group.
    for (const g of screen.getAllByRole("group"))
      expect(within(g).getByRole("radio", { name: /^Not sure/ })).toBeChecked();
  });

  it("saves one explicit choice, announces it politely, and keeps the status node", async () => {
    const user = userEvent.setup();
    render(<EquipmentSection />);
    await screen.findByRole("group", { name: "Oven" });
    const statusNode = document.getElementById("equipment-status")!;
    expect(statusNode).toHaveAttribute("role", "status");
    expect(statusNode).toHaveTextContent("");
    await user.click(radio("Oven", "Have"));
    await waitFor(() =>
      expect(api.equipment.set.mutate).toHaveBeenCalledWith({
        typeId: "oven",
        state: "have",
        preferred: false,
      }),
    );
    await waitFor(() => expect(statusNode).toHaveTextContent("Oven saved as Have."));
    expect(document.getElementById("equipment-status")).toBe(statusNode);
    expect(radio("Oven", "Have")).toBeChecked();
    await user.click(radio("Oven", "Don't have"));
    await waitFor(() => expect(statusNode).toHaveTextContent("Oven saved as Don't have."));
    expect(document.getElementById("equipment-status")).toBe(statusNode);
  });

  it("enables Preferred only while Have is chosen, and Don't have sends preferred false", async () => {
    api.equipment.list.query.mockResolvedValue(fresh({ oven: { state: "have", preferred: true } }));
    const user = userEvent.setup();
    render(<EquipmentSection />);
    const oven = await screen.findByRole("group", { name: "Oven" });
    const pref = within(oven).getByRole("checkbox", { name: /Preferred/ });
    expect(pref).toBeChecked();
    expect(pref).toBeEnabled();
    const grill = screen.getByRole("group", { name: "Grill" });
    expect(within(grill).getByRole("checkbox", { name: /Preferred/ })).toBeDisabled();
    await user.click(radio("Oven", "Don't have"));
    await waitFor(() =>
      expect(api.equipment.set.mutate).toHaveBeenLastCalledWith({
        typeId: "oven",
        state: "unavailable",
        preferred: false,
      }),
    );
    await waitFor(() =>
      expect(within(oven).getByRole("checkbox", { name: /Preferred/ })).toBeDisabled(),
    );
    expect(within(oven).getByRole("checkbox", { name: /Preferred/ })).not.toBeChecked();
  });

  it("marks Have and preferred with the checkbox, in words", async () => {
    api.equipment.list.query.mockResolvedValue(fresh({ grill: { state: "have" } }));
    const user = userEvent.setup();
    render(<EquipmentSection />);
    const grill = await screen.findByRole("group", { name: "Grill" });
    await user.click(within(grill).getByRole("checkbox", { name: /Preferred/ }));
    await waitFor(() =>
      expect(api.equipment.set.mutate).toHaveBeenCalledWith({
        typeId: "grill",
        state: "have",
        preferred: true,
      }),
    );
    await waitFor(() =>
      expect(document.getElementById("equipment-status")).toHaveTextContent(
        "Grill saved as Have, preferred.",
      ),
    );
  });

  it("re-shows the saved value after a failed choice, announces the failure, and allows a retry", async () => {
    const user = userEvent.setup();
    render(<EquipmentSection />);
    await screen.findByRole("group", { name: "Oven" });
    api.equipment.set.mutate.mockRejectedValueOnce(new TypeError("fetch failed"));
    await user.click(radio("Oven", "Have"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the server/i);
    expect(radio("Oven", "Not sure")).toBeChecked();
    expect(radio("Oven", "Have")).not.toBeChecked();
    expect(document.getElementById("equipment-status")).toHaveTextContent("");
    await user.click(radio("Oven", "Have"));
    await waitFor(() => expect(radio("Oven", "Have")).toBeChecked());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.getElementById("equipment-status")).toHaveTextContent("Oven saved as Have.");
  });

  it("blocks a second choice while one is being saved", async () => {
    let finish!: () => void;
    api.equipment.set.mutate.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ ...fresh()[0], state: "have", preferred: false });
        }),
    );
    const user = userEvent.setup();
    render(<EquipmentSection />);
    await screen.findByRole("group", { name: "Oven" });
    await user.click(radio("Oven", "Have"));
    // Busy: controls stay focusable (so keyboard focus is never lost) but changes are ignored.
    expect(radio("Oven", "Have")).toHaveAttribute("aria-disabled", "true");
    expect(radio("Stovetop", "Have")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("group", { name: "Oven" })).toHaveAttribute("aria-busy", "true");
    expect(radio("Oven", "Have")).not.toBeDisabled();
    await user.click(radio("Stovetop", "Have"));
    expect(api.equipment.set.mutate).toHaveBeenCalledTimes(1);
    expect(radio("Stovetop", "Not sure")).toBeChecked();
    finish();
    await waitFor(() => expect(radio("Stovetop", "Have")).not.toHaveAttribute("aria-disabled"));
  });

  it("works by keyboard alone: tab to a group, arrow to change the choice", async () => {
    const user = userEvent.setup();
    render(<EquipmentSection />);
    await screen.findByRole("group", { name: "Oven" });
    await user.tab(); // the first control is the Oven group's checked radio, Not sure
    expect(radio("Oven", "Not sure")).toHaveFocus();
    await user.keyboard("{ArrowUp}"); // Not sure -> Don't have
    await waitFor(() =>
      expect(api.equipment.set.mutate).toHaveBeenCalledWith({
        typeId: "oven",
        state: "unavailable",
        preferred: false,
      }),
    );
    await waitFor(() => expect(radio("Oven", "Don't have")).toBeChecked());
    // Keyboard focus stays on the radio that was changed (it is never disabled while saving).
    expect(radio("Oven", "Don't have")).toHaveFocus();
    // A second arrow press keeps working from there.
    await user.keyboard("{ArrowUp}"); // Don't have -> Have
    await waitFor(() => expect(radio("Oven", "Have")).toBeChecked());
    expect(radio("Oven", "Have")).toHaveFocus();
  });

  it("shows every state as words, never color alone", async () => {
    api.equipment.list.query.mockResolvedValue(
      fresh({ oven: { state: "have", preferred: true }, grill: { state: "unavailable" } }),
    );
    render(<EquipmentSection />);
    await screen.findByRole("group", { name: "Oven" });
    expect(radio("Oven", "Have")).toBeChecked();
    expect(
      within(screen.getByRole("group", { name: "Oven" })).getByText("Preferred"),
    ).toBeVisible();
    expect(radio("Grill", "Don't have")).toBeChecked();
  });

  it("shows an error with a retry when loading fails, and a sign-in link when expired or denied", async () => {
    const user = userEvent.setup();
    api.equipment.list.query.mockRejectedValueOnce(new TypeError("fetch failed"));
    render(<EquipmentSection />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the server/i);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("group", { name: "Oven" })).toBeInTheDocument();
    cleanup();
    api.equipment.list.query.mockRejectedValueOnce(apiError("UNAUTHORIZED", "SESSION_EXPIRED"));
    render(<EquipmentSection />);
    expect(await screen.findByRole("link", { name: "Sign in again" })).toBeInTheDocument();
    cleanup();
    api.equipment.list.query.mockRejectedValueOnce(apiError("FORBIDDEN", "NO_HOUSEHOLD"));
    render(<EquipmentSection />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /do not have access to this household/i,
    );
  });

  it("has no detectable accessibility violations", async () => {
    api.equipment.list.query.mockResolvedValue(
      fresh({ oven: { state: "have", preferred: true }, grill: { state: "unavailable" } }),
    );
    const { container } = render(
      <main>
        <h1>Preferences</h1>
        <EquipmentSection />
      </main>,
    );
    await screen.findByRole("group", { name: "Oven" });
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });

  it("makes no safety or allergen claim outside the disclaimer", async () => {
    render(<EquipmentSection />);
    const section = (await screen.findByRole("heading", { name: "Cooking equipment" })).closest(
      "section",
    )!;
    const text = section.textContent!.replace(EQUIPMENT_DISCLAIMER, "");
    expect(text).not.toMatch(/safe|allerg/i);
  });
});

describe("the app stylesheet", () => {
  it("defines a visible focus ring", () => {
    const css = readFileSync(join(process.cwd(), "app", "globals.css"), "utf8");
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline/);
  });
});

const suggestion = (over: Record<string, unknown> = {}) => ({
  recipeId: "r1",
  visibility: "curated",
  title: "Fluffy Pancakes",
  description: null,
  dietaryTags: [],
  baseServings: 4,
  servings: 4,
  totalMinutes: 25,
  timeGiven: true,
  score: 0.75,
  scorePercent: 75,
  counts: { available: 6, uncertain: 1, missing: 1, total: 8 },
  summary: "6 of 8 ingredients available, 1 uncertain, 1 missing.",
  dislikedIngredients: [],
  equipment: noEquipment,
  equipmentUnreviewed: false,
  ...over,
});
const listResult = (over: Record<string, unknown> = {}) => ({
  suggestions: [suggestion()],
  hiddenCount: 0,
  hidden: [],
  equipmentHiddenCount: 0,
  equipmentHidden: [],
  pantryItemCount: 5,
  exclusionCount: 0,
  ...over,
});

describe("CookTonight and equipment", () => {
  it("labels each recipe: not given, needs an unanswered type, works without, uses your preferred", async () => {
    api.suggestions.list.query.mockResolvedValue(
      listResult({
        suggestions: [
          suggestion({ recipeId: "a", title: "Nothing known" }),
          suggestion({
            recipeId: "b",
            title: "Needs gear",
            equipment: { ...noEquipment, status: "unknown", unknown: ["oven"] },
          }),
          suggestion({
            recipeId: "c",
            title: "Soft gear",
            equipment: {
              ...noEquipment,
              status: "ok",
              optionalLacking: ["blender"],
              preferredUsed: ["skillet"],
            },
          }),
        ],
      }),
    );
    render(<CookTonight />);
    const list = await screen.findByRole("list", { name: "Recipes ranked by pantry match" });
    const [a, b, c] = within(list).getAllByRole("listitem");
    expect(a).toHaveTextContent("equipment not given");
    expect(b).toHaveTextContent("needs Oven, which you haven't said you have");
    expect(c).toHaveTextContent("works without Blender");
    expect(c).toHaveTextContent("uses your preferred Skillet or frying pan");
  });

  it("shows the disclaimer and the unreviewed note only when starter tags are involved", async () => {
    api.suggestions.list.query.mockResolvedValue(listResult());
    render(<CookTonight />);
    await screen.findByRole("list", { name: "Recipes ranked by pantry match" });
    expect(screen.getByText(new RegExp(EQUIPMENT_DISCLAIMER.slice(0, 30)))).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(EQUIPMENT_UNREVIEWED_NOTE.slice(0, 30)))).toBeNull();
    cleanup();
    api.suggestions.list.query.mockResolvedValue(
      listResult({ suggestions: [suggestion({ equipmentUnreviewed: true })] }),
    );
    render(<CookTonight />);
    await screen.findByRole("list", { name: "Recipes ranked by pantry match" });
    expect(
      screen.getByText(new RegExp(EQUIPMENT_UNREVIEWED_NOTE.slice(0, 30))),
    ).toBeInTheDocument();
    // The note never says the tags were founder-reviewed.
    expect(document.body.textContent).not.toMatch(/founder/i);
  });

  it("offers the hidden-by-equipment list inline, with the missing equipment, and asks for it", async () => {
    const user = userEvent.setup();
    api.suggestions.list.query.mockResolvedValue(listResult({ equipmentHiddenCount: 2 }));
    render(<CookTonight />);
    const toggle = await screen.findByRole("button", {
      name: /2 recipes hidden by your equipment/,
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("list", { name: "Recipes hidden by your equipment" })).toBeNull();
    api.suggestions.list.query.mockResolvedValue(
      listResult({
        equipmentHiddenCount: 2,
        equipmentHidden: [
          { recipeId: "h1", title: "Baked Apple Oatmeal", missing: ["oven"], unreviewed: true },
          { recipeId: "h2", title: "Chili", missing: ["large-pot", "stovetop"], unreviewed: false },
        ],
      }),
    );
    await user.click(toggle);
    const hidden = await screen.findByRole("list", { name: "Recipes hidden by your equipment" });
    expect(within(hidden).getAllByRole("listitem")).toHaveLength(2);
    expect(hidden).toHaveTextContent(
      "Baked Apple Oatmeal: needs Oven, which you said you don't have",
    );
    expect(hidden).toHaveTextContent("needs Large pot, Stovetop");
    expect(within(hidden).getByRole("link", { name: "Chili" })).toHaveAttribute(
      "href",
      "/recipes/h2",
    );
    expect(api.suggestions.list.query).toHaveBeenLastCalledWith({ includeHidden: true });
    expect(screen.getByRole("button", { name: /Hide: 2 recipes hidden/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("says plainly when equipment hides every recipe, and never shows an empty hidden list", async () => {
    api.suggestions.list.query.mockResolvedValue(
      listResult({ suggestions: [], equipmentHiddenCount: 3 }),
    );
    render(<CookTonight />);
    expect(await screen.findByText(new RegExp(EQUIPMENT_ALL_HIDDEN))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Preferences page" })).toHaveAttribute(
      "href",
      "/preferences",
    );
    expect(screen.queryByRole("list", { name: "Recipes hidden by your equipment" })).toBeNull();
    expect(screen.queryByText(/No recipes match your filters/)).toBeNull();
  });

  it("does not claim 'every recipe' when exclusions or a time limit account for the rest", async () => {
    api.suggestions.list.query.mockResolvedValue(
      listResult({ suggestions: [], equipmentHiddenCount: 3, hiddenCount: 1, exclusionCount: 1 }),
    );
    render(<CookTonight />);
    const banner = await screen.findByText(/No recipes to show\./);
    expect(banner).toHaveTextContent("3 recipes hidden by your equipment");
    expect(banner).not.toHaveTextContent(EQUIPMENT_ALL_HIDDEN);
  });

  it("does not claim 'every recipe' when a time limit is active", async () => {
    const user = userEvent.setup();
    api.suggestions.list.query.mockResolvedValue(listResult({ equipmentHiddenCount: 0 }));
    render(<CookTonight />);
    await screen.findByRole("list", { name: "Recipes ranked by pantry match" });
    api.suggestions.list.query.mockResolvedValue(
      listResult({ suggestions: [], equipmentHiddenCount: 2 }),
    );
    await user.selectOptions(screen.getByLabelText("Time available"), "30");
    const banner = await screen.findByText(/No recipes to show\./);
    expect(banner).toHaveTextContent("2 recipes hidden by your equipment");
    expect(banner).not.toHaveTextContent(EQUIPMENT_ALL_HIDDEN);
  });

  it("shows an error with a retry, and a sign-in link when the session expired", async () => {
    const user = userEvent.setup();
    api.suggestions.list.query.mockRejectedValueOnce(new TypeError("fetch failed"));
    render(<CookTonight />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the server/i);
    api.suggestions.list.query.mockResolvedValue(listResult());
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("list", { name: "Recipes ranked by pantry match" }),
    ).toBeInTheDocument();
    cleanup();
    api.suggestions.list.query.mockRejectedValueOnce(apiError("UNAUTHORIZED", "SESSION_EXPIRED"));
    render(<CookTonight />);
    expect(await screen.findByRole("link", { name: "Sign in again" })).toBeInTheDocument();
  });

  it("keeps the existing empty message when nothing is hidden by equipment", async () => {
    api.suggestions.list.query.mockResolvedValue(listResult({ suggestions: [] }));
    render(<CookTonight />);
    expect(await screen.findByText(/No recipes match your filters/)).toBeInTheDocument();
  });

  it("announces the equipment count in the polite status", async () => {
    api.suggestions.list.query.mockResolvedValue(listResult({ equipmentHiddenCount: 1 }));
    render(<CookTonight />);
    await screen.findByRole("list", { name: "Recipes ranked by pantry match" });
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("status")
          .some((s) => /1 recipe hidden by your equipment/.test(s.textContent ?? "")),
      ).toBe(true),
    );
  });

  it("makes no safety or allergen claim in the equipment text", async () => {
    api.suggestions.list.query.mockResolvedValue(
      listResult({
        suggestions: [
          suggestion({
            equipment: {
              ...noEquipment,
              status: "ok",
              optionalLacking: ["blender"],
              preferredUsed: ["oven"],
            },
            equipmentUnreviewed: true,
          }),
        ],
        equipmentHiddenCount: 1,
      }),
    );
    render(<CookTonight />);
    await screen.findByRole("list", { name: "Recipes ranked by pantry match" });
    const mine = [
      ...screen.getAllByText(/^Equipment:/),
      screen.getByRole("button", { name: /hidden by your equipment/ }),
    ]
      .map((n) => n.textContent)
      .join(" ");
    expect(mine).not.toMatch(/safe|allerg/i);
  });

  it("has no detectable accessibility violations with equipment content", async () => {
    api.suggestions.list.query.mockResolvedValue(
      listResult({
        equipmentHiddenCount: 1,
        equipmentHidden: [{ recipeId: "h1", title: "X", missing: ["oven"], unreviewed: true }],
      }),
    );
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

describe("RecipeDetail and equipment", () => {
  const recipe = (over: Record<string, unknown> = {}) => ({
    id: "r1",
    visibility: "curated",
    canEdit: false,
    archived: false,
    measurementSystem: "us_customary",
    versionNumber: 1,
    isCurrentVersion: true,
    title: "Sheet-Pan Chicken",
    description: null,
    baseServings: 4,
    prepMinutes: 10,
    cookMinutes: 30,
    toolsNote: "Large rimmed sheet pan, instant-read thermometer",
    sourceLabel: null,
    sourceAttribution: null,
    dietaryTags: [],
    isPrototypeContent: true,
    ingredients: [],
    steps: [{ position: 1, instruction: "Roast." }],
    equipment: [],
    ...over,
  });
  beforeEach(() => {
    api.recipes.versions.query.mockResolvedValue([
      { versionNumber: 1, title: "Sheet-Pan Chicken", createdAt: "x", current: true },
    ]);
  });

  it("lists required and optional equipment with the household's state in words, and keeps the tools note", async () => {
    api.recipes.get.query.mockResolvedValue(
      recipe({
        equipment: [
          {
            typeId: "oven",
            name: "Oven",
            requirement: "required",
            source: "curated_unreviewed",
            state: "have",
            preferred: true,
          },
          {
            typeId: "baking-sheet",
            name: "Baking sheet",
            requirement: "required",
            source: "curated_unreviewed",
            state: "unavailable",
            preferred: false,
          },
          {
            typeId: "instant-read-thermometer",
            name: "Instant-read thermometer",
            requirement: "optional",
            source: "curated_unreviewed",
            state: "unsure",
            preferred: false,
          },
          {
            typeId: "grill",
            name: "Grill",
            requirement: "optional",
            source: "curated_unreviewed",
            state: "have",
            preferred: false,
          },
        ],
      }),
    );
    render(<RecipeDetail id="r1" />);
    const list = await screen.findByRole("list", { name: "Equipment this recipe uses" });
    const items = within(list).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Oven: required · you: Preferred");
    expect(items[1]).toHaveTextContent("Baking sheet: required · you: Don't have");
    expect(items[2]).toHaveTextContent("Instant-read thermometer: optional · you: Not sure");
    expect(items[3]).toHaveTextContent("Grill: optional · you: Have");
    expect(
      screen.getByText(/Tools: Large rimmed sheet pan, instant-read thermometer\./),
    ).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(EQUIPMENT_UNREVIEWED_NOTE.slice(0, 30))),
    ).toBeInTheDocument();
  });

  it("says 'equipment not given' for a recipe without requirements, with no unreviewed note", async () => {
    api.recipes.get.query.mockResolvedValue(recipe({ visibility: "private", equipment: [] }));
    render(<RecipeDetail id="r1" />);
    await screen.findByRole("heading", { name: "Equipment" });
    expect(screen.getByText("equipment not given")).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(EQUIPMENT_UNREVIEWED_NOTE.slice(0, 30)))).toBeNull();
    expect(screen.getByText(new RegExp(EQUIPMENT_DISCLAIMER.slice(0, 30)))).toBeInTheDocument();
  });

  it("shows a copied recipe's requirements without the unreviewed note", async () => {
    api.recipes.get.query.mockResolvedValue(
      recipe({
        visibility: "private",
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
      }),
    );
    render(<RecipeDetail id="r1" />);
    await screen.findByRole("list", { name: "Equipment this recipe uses" });
    expect(screen.queryByText(new RegExp(EQUIPMENT_UNREVIEWED_NOTE.slice(0, 30)))).toBeNull();
  });

  it("explains the equipment for a suggestion, in words", async () => {
    api.recipes.get.query.mockResolvedValue(recipe());
    api.suggestions.explain.query.mockResolvedValue({
      recipeId: "r1",
      title: "Sheet-Pan Chicken",
      baseServings: 4,
      servings: 4,
      score: 0.5,
      scorePercent: 50,
      counts: { available: 0, uncertain: 0, missing: 0, total: 0 },
      summary: "0 of 0",
      lines: [],
      exclusionHits: [],
      dislikedIngredients: [],
      exclusionCount: 0,
      equipment: { ...noEquipment, status: "blocked", missing: ["oven"] },
      equipmentUnreviewed: true,
    });
    render(<RecipeDetail id="r1" showMatch />);
    expect(
      await screen.findByText(/needs Oven, which you said you don't have/),
    ).toBeInTheDocument();
  });

  it("makes no safety or allergen claim in its equipment text", async () => {
    api.recipes.get.query.mockResolvedValue(
      recipe({
        equipment: [
          {
            typeId: "oven",
            name: "Oven",
            requirement: "required",
            source: "curated_unreviewed",
            state: "have",
            preferred: true,
          },
        ],
      }),
    );
    render(<RecipeDetail id="r1" />);
    const section = (await screen.findByRole("heading", { name: "Equipment" })).closest("section")!;
    expect(section.textContent!.replace(EQUIPMENT_DISCLAIMER, "")).not.toMatch(/safe|allerg/i);
  });

  it("shows an error with a retry when the recipe cannot load, and a sign-in link when expired", async () => {
    const user = userEvent.setup();
    api.recipes.get.query.mockRejectedValueOnce(new TypeError("fetch failed"));
    render(<RecipeDetail id="r1" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the server/i);
    api.recipes.get.query.mockResolvedValue(recipe());
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Equipment" })).toBeInTheDocument();
    cleanup();
    api.recipes.get.query.mockRejectedValueOnce(apiError("UNAUTHORIZED", "SESSION_EXPIRED"));
    render(<RecipeDetail id="r1" />);
    expect(await screen.findByRole("link", { name: "Sign in again" })).toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    api.recipes.get.query.mockResolvedValue(
      recipe({
        equipment: [
          {
            typeId: "oven",
            name: "Oven",
            requirement: "required",
            source: "curated_unreviewed",
            state: "have",
            preferred: false,
          },
        ],
      }),
    );
    const { container } = render(
      <main>
        <RecipeDetail id="r1" />
      </main>,
    );
    await screen.findByRole("list", { name: "Equipment this recipe uses" });
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});
