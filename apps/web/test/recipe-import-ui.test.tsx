// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { TRPCClientError } from "@trpc/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
    importPreview: { mutate: vi.fn() },
    importConfirm: { mutate: vi.fn() },
  },
}));
vi.mock("@/lib/trpc-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/trpc-client")>("@/lib/trpc-client");
  return { ...actual, api };
});

import { RecipeImport } from "@/components/recipe-import";

const apiError = (code: string, message: string) =>
  new TRPCClientError(message, {
    result: { error: { message, code: 0, data: { code, httpStatus: 0 } } } as never,
  });
const draft = {
  title: "Pancakes",
  servings: 4,
  prepMinutes: 10,
  cookMinutes: null,
  lines: [
    { amount: "1 1/2 cups", name: "flour", amountRead: true },
    { amount: "", name: "8 oz cream cheese", amountRead: false },
  ],
  steps: ["Mix.", "Cook."],
  author: "Pat",
  url: null,
  notes: { droppedDuration: false, droppedUrl: false, ignored: ["image", "review"], otherCount: 2 },
};
const previewOk = {
  draft,
  attribution: {
    sourceLabel: "My recipe",
    sourceAttribution: "Imported. Confirmed by the member as their own recipe.",
  },
  attributionRefusal: null,
  buildRefusal: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  api.recipes.list.query.mockResolvedValue([{ title: "Other" }]);
  api.recipes.importPreview.mutate.mockResolvedValue(previewOk);
  api.recipes.importConfirm.mutate.mockResolvedValue({ id: "new1", versionNumber: 1 });
});
afterEach(cleanup);

async function paste(user: ReturnType<typeof userEvent.setup>) {
  fireEvent.change(screen.getByLabelText("Recipe data"), {
    target: { value: '{"@type":"Recipe"}' },
  });
  await user.click(screen.getByLabelText("This is my own recipe"));
}

describe("RecipeImport", () => {
  it("starts empty with Preview unavailable for a stated reason, and no axe violations", async () => {
    const { container } = render(<RecipeImport />);
    const button = screen.getByRole("button", { name: "Preview" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAccessibleDescription("Paste the recipe data first.");
    expect(screen.getByLabelText("Recipe data")).toHaveAttribute("autocomplete", "off");
    await userEvent.setup().click(button);
    expect(api.recipes.importPreview.mutate).not.toHaveBeenCalled();
    expect((await axe.run(container)).violations).toEqual([]);
  });

  it("previews, shows what will and will not be saved, then saves once and leaves the page", async () => {
    const user = userEvent.setup();
    render(<RecipeImport />);
    await paste(user);
    await user.click(screen.getByRole("button", { name: "Preview" }));
    expect(await screen.findByRole("heading", { name: "Preview" })).toHaveFocus();
    expect(screen.getByText(/Imported as written\. Not checked for allergens/)).toBeInTheDocument();
    expect(screen.getByText(/amount not read; fix after saving in Edit/)).toBeInTheDocument();
    expect(screen.getByText(/Source: My recipe — Imported\./)).toBeInTheDocument();
    expect(screen.getByText(/Not imported: photos, reviews, 2 other fields/)).toBeInTheDocument();
    const save = screen.getByRole("button", { name: "Save recipe" });
    await user.dblClick(save);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/recipes/new1"));
    expect(api.recipes.importConfirm.mutate).toHaveBeenCalledTimes(1);
    expect(api.recipes.importConfirm.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ attestation: "own", title: "Pancakes", servings: 4 }),
    );
    expect(screen.getByLabelText("Recipe data")).toHaveValue("");
  });

  it("keeps Save available after the author and address are prefilled from the data", async () => {
    const user = userEvent.setup();
    api.recipes.importPreview.mutate.mockResolvedValue({
      ...previewOk,
      draft: { ...draft, author: "Pat Cook", url: "https://example.com/p" },
    });
    render(<RecipeImport />);
    fireEvent.change(screen.getByLabelText("Recipe data"), { target: { value: "{}" } });
    await user.click(screen.getByLabelText("I have permission to import and store this"));
    fireEvent.change(screen.getByLabelText(/Source title/), { target: { value: "Pat's Book" } });
    fireEvent.change(screen.getByLabelText(/Permission or licence note/), {
      target: { value: "Written permission" },
    });
    await user.click(screen.getByRole("button", { name: "Preview" }));
    await screen.findByRole("heading", { name: "Preview" });
    expect(screen.getByLabelText(/Author/)).toHaveValue("Pat Cook");
    expect(screen.getByRole("button", { name: "Save recipe" })).toHaveAttribute(
      "aria-disabled",
      "false",
    );
  });

  it("does not carry one recipe's title and servings into the next paste", async () => {
    const user = userEvent.setup();
    render(<RecipeImport />);
    await paste(user);
    await user.click(screen.getByRole("button", { name: "Preview" }));
    await screen.findByRole("heading", { name: "Preview" });
    fireEvent.change(screen.getByLabelText("Recipe data"), { target: { value: "{}" } });
    expect(screen.getByLabelText("Title")).toHaveValue("");
    expect(screen.getByLabelText("Servings")).toHaveValue("");
  });

  it("blocks Save when anything changed since the preview, or servings are not usable", async () => {
    const user = userEvent.setup();
    render(<RecipeImport />);
    await paste(user);
    await user.click(screen.getByRole("button", { name: "Preview" }));
    await screen.findByRole("heading", { name: "Preview" });
    fireEvent.change(screen.getByLabelText("Servings"), { target: { value: "2.5" } });
    const save = screen.getByRole("button", { name: "Save recipe" });
    expect(save).toHaveAccessibleDescription(/whole number from 1 to 100/);
    fireEvent.change(screen.getByLabelText("Servings"), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText("Recipe data"), { target: { value: '{"x":1}' } });
    expect(save).toHaveAccessibleDescription(/Preview again/);
    await user.click(save);
    expect(api.recipes.importConfirm.mutate).not.toHaveBeenCalled();
  });

  it.each([
    ["a web page", apiError("BAD_REQUEST", "NOT_DATA_PAGE"), /looks like a web page/],
    [
      "a field problem",
      apiError("BAD_REQUEST", "HYGIENE_MARKUP:ingredient:3"),
      /web page code.*\(Ingredient 3\)/,
    ],
    ["too many tries", apiError("TOO_MANY_REQUESTS", "TOO_MANY_REQUESTS"), /Too many tries/],
    [
      "the source note lock",
      apiError("BAD_REQUEST", "ATTRIBUTION_REQUIRED"),
      /source note has to stay/,
    ],
    ["an expired session", apiError("UNAUTHORIZED", "SESSION_EXPIRED"), /session expired/],
    ["being signed out", apiError("UNAUTHORIZED", "SIGNED_OUT"), /signed out/],
    ["no household", apiError("FORBIDDEN", "NO_HOUSEHOLD"), /do not have access/],
    ["being offline", new TypeError("fetch failed"), /Could not reach the server/],
    [
      "an odd server message",
      apiError("BAD_REQUEST", '[{"code":"unrecognized_keys"}]'),
      /Check the value/,
    ],
  ])("explains %s and keeps the pasted text for a retry", async (_name, failure, words) => {
    const user = userEvent.setup();
    api.recipes.importPreview.mutate.mockRejectedValueOnce(failure);
    render(<RecipeImport />);
    await paste(user);
    await user.click(screen.getByRole("button", { name: "Preview" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(words);
    expect(screen.getByLabelText("Recipe data")).toHaveValue('{"@type":"Recipe"}');
    api.recipes.importPreview.mutate.mockResolvedValueOnce(previewOk);
    await user.click(screen.getByRole("button", { name: "Preview" }));
    expect(await screen.findByRole("heading", { name: "Preview" })).toBeInTheDocument();
  });

  it("keeps the text and the preview when Save is refused", async () => {
    const user = userEvent.setup();
    api.recipes.importConfirm.mutate.mockRejectedValueOnce(
      apiError("BAD_REQUEST", "LIST_LIMIT_REACHED"),
    );
    render(<RecipeImport />);
    await paste(user);
    await user.click(screen.getByRole("button", { name: "Preview" }));
    await user.click(await screen.findByRole("button", { name: "Save recipe" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/reached the limit/);
    expect(screen.getByLabelText("Recipe data")).toHaveValue('{"@type":"Recipe"}');
    expect(push).not.toHaveBeenCalled();
  });

  it("shows hostile text as text and creates no elements from it", async () => {
    const user = userEvent.setup();
    const attack = '<img src=x onerror="alert(1)"><script>alert(2)</script>';
    api.recipes.importPreview.mutate.mockResolvedValueOnce({
      ...previewOk,
      draft: { ...draft, steps: [attack], lines: [{ amount: "", name: attack, amountRead: true }] },
    });
    const { container } = render(<RecipeImport />);
    await paste(user);
    await user.click(screen.getByRole("button", { name: "Preview" }));
    await screen.findByRole("heading", { name: "Preview" });
    expect(container.querySelector("script,img,svg")).toBeNull();
    expect(container.textContent).toContain(attack);
  });

  it("warns, without blocking, about a recipe with the same title (case-insensitive, own list only)", async () => {
    const user = userEvent.setup();
    api.recipes.list.query.mockResolvedValue([{ title: "PANCAKES" }]);
    render(<RecipeImport />);
    await paste(user);
    await user.click(screen.getByRole("button", { name: "Preview" }));
    expect(await screen.findByText(/already have a recipe with this title/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save recipe" })).toHaveAttribute(
      "aria-disabled",
      "false",
    );
  });

  it("uses no browser storage and sets no cookie, and claims nothing outside the fixed lines", async () => {
    const user = userEvent.setup();
    const set = vi.spyOn(Storage.prototype, "setItem");
    const cookie = vi.spyOn(document, "cookie", "set");
    const { container } = render(<RecipeImport />);
    await paste(user);
    await user.click(screen.getByRole("button", { name: "Preview" }));
    await screen.findByRole("heading", { name: "Preview" });
    expect(set).not.toHaveBeenCalled();
    expect(cookie).not.toHaveBeenCalled();
    const visible = (container.textContent ?? "")
      .replace("Imported as written. Not checked for allergens, nutrition, or food safety.", "")
      .replace("Only import a recipe you created or have permission to store.", "")
      .replace("Not imported: photos, reviews, 2 other fields.", "")
      .toLowerCase();
    for (const word of [
      "safe",
      "allergen-free",
      "allergen-friendly",
      "guarantee",
      "verified",
      "gluten-free",
    ]) {
      expect(visible).not.toContain(word);
    }
  });
});
