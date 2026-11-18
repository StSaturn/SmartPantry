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

  it("keeps the pasted text and explains a refusal in plain words", async () => {
    const user = userEvent.setup();
    api.recipes.importPreview.mutate.mockRejectedValueOnce(
      apiError("BAD_REQUEST", "NOT_DATA_PAGE"),
    );
    render(<RecipeImport />);
    await paste(user);
    await user.click(screen.getByRole("button", { name: "Preview" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/looks like a web page/);
    expect(screen.getByLabelText("Recipe data")).toHaveValue('{"@type":"Recipe"}');
  });

  it("blocks Save when anything changed since the preview", async () => {
    const user = userEvent.setup();
    render(<RecipeImport />);
    await paste(user);
    await user.click(screen.getByRole("button", { name: "Preview" }));
    await screen.findByRole("heading", { name: "Preview" });
    fireEvent.change(screen.getByLabelText("Recipe data"), {
      target: { value: '{"@type":"Recipe","x":1}' },
    });
    const save = screen.getByRole("button", { name: "Save recipe" });
    expect(save).toHaveAttribute("aria-disabled", "true");
    expect(save).toHaveAccessibleDescription(/Preview again/);
    await user.click(save);
    expect(api.recipes.importConfirm.mutate).not.toHaveBeenCalled();
  });
});
