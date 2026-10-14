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

const api = vi.hoisted(() => ({
  pantry: {
    list: { query: vi.fn() },
    create: { mutate: vi.fn() },
    update: { mutate: vi.fn() },
    adjust: { mutate: vi.fn() },
    archive: { mutate: vi.fn() },
    restore: { mutate: vi.fn() },
    undo: { mutate: vi.fn() },
  },
  storage: { list: { query: vi.fn() } },
  ingredients: { list: { query: vi.fn() } },
}));

vi.mock("@/lib/trpc-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/trpc-client")>("@/lib/trpc-client");
  return { ...actual, api };
});

import { PantryScreen } from "@/components/pantry-screen";

const locations = [
  { id: "l1", kind: "pantry", name: "Pantry" },
  { id: "l2", kind: "refrigerator", name: "Refrigerator" },
  { id: "l3", kind: "freezer", name: "Freezer" },
];
const ingredients = [
  { id: "all-purpose-flour", name: "All-purpose flour", category: "baking", aliases: ["flour"] },
  { id: "white-rice", name: "White rice", category: "grains_pasta", aliases: ["rice"] },
];
const item = (over: Record<string, unknown> = {}) => ({
  id: "i1",
  name: "Flour",
  category: "baking",
  locationId: "l1",
  ingredientId: "all-purpose-flour",
  linked: true,
  quantity: toStoredQuantity(parseQuantity("2 lb")),
  expiryDate: null,
  notes: null,
  archived: false,
  packageSize: null,
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...over,
});
const sizeOf = (text: string) => {
  const r = parsePackageSize(text);
  if (!r.ok) throw new Error(text);
  return r.value;
};

function apiError(code: string, message: string) {
  return new TRPCClientError(message, {
    result: { error: { message, code: 0, data: { code, httpStatus: 0 } } } as never,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  api.pantry.list.query.mockResolvedValue([item()]);
  api.storage.list.query.mockResolvedValue(locations);
  api.ingredients.list.query.mockResolvedValue(ingredients);
  api.pantry.create.mutate.mockResolvedValue({ item: item(), eventId: "e1" });
  api.pantry.adjust.mutate.mockResolvedValue({ item: item(), eventId: "e2" });
  api.pantry.archive.mutate.mockResolvedValue({ item: item({ archived: true }), eventId: "e3" });
  api.pantry.restore.mutate.mockResolvedValue({ item: item(), eventId: "e4" });
  api.pantry.undo.mutate.mockResolvedValue({ item: item(), eventId: "e5" });
  api.pantry.update.mutate.mockResolvedValue({ item: item(), eventId: "e6" });
});
afterEach(cleanup);

describe("PantryScreen states", () => {
  it("shows loading, then items grouped by location with normalized and original amounts", async () => {
    render(<PantryScreen />);
    expect(screen.getByRole("status", { name: "" })).toHaveTextContent(/loading/i);
    const pantry = await screen.findByRole("region", { name: /Pantry/ });
    expect(within(pantry).getByText("Flour")).toBeInTheDocument();
    expect(within(pantry).getByText("2 lb")).toBeInTheDocument();
    expect(within(pantry).getByText(/907\.18 g/)).toBeInTheDocument();
    expect(within(pantry).getByText(/You entered: “2 lb”/)).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: /Freezer/ })).getByText("Nothing here yet."),
    ).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    api.pantry.list.query.mockResolvedValue([]);
    render(<PantryScreen />);
    expect(await screen.findByText(/Your pantry is empty/)).toBeInTheDocument();
  });

  it("shows an error with retry, and recovers", async () => {
    const user = userEvent.setup();
    api.pantry.list.query.mockRejectedValueOnce(new TypeError("fetch failed"));
    render(<PantryScreen />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the server/i);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Flour")).toBeInTheDocument();
  });

  it.each([
    ["UNAUTHORIZED", "SESSION_EXPIRED", /session expired/i],
    ["FORBIDDEN", "NO_HOUSEHOLD", /do not have access/i],
  ])("handles %s on load", async (code, message, text) => {
    api.pantry.list.query.mockRejectedValue(apiError(code, message));
    render(<PantryScreen />);
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
  });

  it("describes an approximate item without inventing a number", async () => {
    api.pantry.list.query.mockResolvedValue([
      item({ id: "i2", name: "Rice", quantity: toStoredQuantity(parseQuantity("half a bag")) }),
    ]);
    render(<PantryScreen />);
    const row = (await screen.findByText("Rice")).closest("li")!;
    expect(row).toHaveTextContent("About half full");
    expect(row).toHaveTextContent("(approximate)");
    expect(row).toHaveTextContent("You entered: “half a bag”");
    expect(row.textContent).not.toMatch(/\d+\s?(lb|g|oz|cup)/);
  });
});

describe("adding items", () => {
  it("submits the exact text the user typed and announces success", async () => {
    const user = userEvent.setup();
    render(<PantryScreen />);
    await user.type(await screen.findByLabelText("Name"), "flour");
    await user.type(screen.getByLabelText("Amount"), "2 lb");
    await user.click(screen.getByRole("button", { name: "Add item" }));
    await waitFor(() =>
      expect(api.pantry.create.mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "flour",
          amount: "2 lb",
          locationId: "l1",
          expiryDate: null,
          notes: null,
        }),
      ),
    );
    expect(
      await screen.findByText("Flour added to Pantry.", { selector: "#pantry-status" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue(""); // cleared only after success
  });

  it("keeps the user's input when saving fails", async () => {
    const user = userEvent.setup();
    api.pantry.create.mutate.mockRejectedValue(new TypeError("fetch failed"));
    render(<PantryScreen />);
    await user.type(await screen.findByLabelText("Name"), "olive oil");
    await user.type(screen.getByLabelText("Amount"), "1 liter");
    await user.type(screen.getByLabelText("Notes"), "top shelf");
    await user.click(screen.getByRole("button", { name: "Add item" }));
    expect(await screen.findByText(/could not reach the server/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("olive oil");
    expect(screen.getByLabelText("Amount")).toHaveValue("1 liter");
    expect(screen.getByLabelText("Notes")).toHaveValue("top shelf");
  });

  it("requires a name and announces the problem", async () => {
    const user = userEvent.setup();
    render(<PantryScreen />);
    await screen.findByLabelText("Name");
    await user.click(screen.getByRole("button", { name: "Add item" }));
    expect(await screen.findByText("Enter a name for the item.")).toHaveAttribute("role", "alert");
    expect(api.pantry.create.mutate).not.toHaveBeenCalled();
  });

  it("offers ingredient suggestions, lets the user link, and flags unlinked names", async () => {
    const user = userEvent.setup();
    render(<PantryScreen />);
    const name = await screen.findByLabelText("Name");
    await user.type(name, "whi");
    await user.click(screen.getByRole("button", { name: "Link to White rice" }));
    expect(screen.getByText("White rice", { selector: "strong" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add item" }));
    await waitFor(() =>
      expect(api.pantry.create.mutate).toHaveBeenCalledWith(
        expect.objectContaining({ ingredientId: "white-rice", category: "grains_pasta" }),
      ),
    );
    await user.type(name, "Grandma's rub");
    expect(screen.getByText(/Not linked to a known ingredient/)).toBeInTheDocument();
  });

  it("shows an ignorable duplicate hint", async () => {
    const user = userEvent.setup();
    render(<PantryScreen />);
    await user.type(await screen.findByLabelText("Name"), "flour");
    expect(screen.getByRole("note")).toHaveTextContent("You already have Flour");
    await user.click(screen.getByRole("button", { name: "Add item" }));
    await waitFor(() => expect(api.pantry.create.mutate).toHaveBeenCalled()); // not blocked
  });

  it("asks which kind of ounce when the unit is ambiguous", async () => {
    const user = userEvent.setup();
    render(<PantryScreen />);
    await user.type(await screen.findByLabelText("Amount"), "8 oz");
    await user.selectOptions(await screen.findByLabelText("Ounces are"), "mass");
    await user.type(screen.getByLabelText("Name"), "cheese");
    await user.click(screen.getByRole("button", { name: "Add item" }));
    await waitFor(() =>
      expect(api.pantry.create.mutate).toHaveBeenCalledWith(
        expect.objectContaining({ ounceKind: "mass", amount: "8 oz" }),
      ),
    );
  });
});

describe("adjust, archive, undo, restore", () => {
  it("adjusts with labelled buttons operable from the keyboard", async () => {
    const user = userEvent.setup();
    render(<PantryScreen />);
    const plus = await screen.findByRole("button", { name: "Increase Flour" });
    plus.focus();
    await user.keyboard("{Enter}");
    expect(api.pantry.adjust.mutate).toHaveBeenCalledWith({ id: "i1", direction: "up" });
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Decrease Flour" }));
    expect(api.pantry.adjust.mutate).toHaveBeenCalledWith({ id: "i1", direction: "down" });
  });

  it("disables adjusting an unknown amount", async () => {
    api.pantry.list.query.mockResolvedValue([
      item({ quantity: toStoredQuantity(parseQuantity("a handful")) }),
    ]);
    render(<PantryScreen />);
    expect(await screen.findByRole("button", { name: "Increase Flour" })).toBeDisabled();
  });

  it("archives with an announced, undoable result", async () => {
    const user = userEvent.setup();
    render(<PantryScreen />);
    await user.click(await screen.findByRole("button", { name: "Archive Flour" }));
    const status = await screen.findByText("Flour archived.", { selector: "#pantry-status" });
    expect(status).toHaveAttribute("role", "status"); // announced politely to screen readers
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(api.pantry.undo.mutate).toHaveBeenCalledWith({ eventId: "e3" });
    expect(await screen.findByText(/Undone:/, { selector: "#pantry-status" })).toBeInTheDocument();
  });

  it("explains a stale undo", async () => {
    const user = userEvent.setup();
    api.pantry.undo.mutate.mockRejectedValue(apiError("CONFLICT", "NOT_LATEST"));
    render(<PantryScreen />);
    await user.click(await screen.findByRole("button", { name: "Archive Flour" }));
    await user.click(await screen.findByRole("button", { name: "Undo" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/can no longer be undone/);
  });

  it("restores an archived item", async () => {
    const user = userEvent.setup();
    api.pantry.list.query.mockResolvedValue([item({ archived: true })]);
    render(<PantryScreen />);
    await user.click(await screen.findByRole("button", { name: /Show archived/ }));
    await user.click(screen.getByRole("button", { name: "Restore Flour" }));
    expect(api.pantry.restore.mutate).toHaveBeenCalledWith({ id: "i1" });
  });

  it("edits an item and sends only changed amount data", async () => {
    const user = userEvent.setup();
    render(<PantryScreen />);
    await user.click(await screen.findByRole("button", { name: "Edit Flour" }));
    const form = screen.getByRole("form", { name: "Edit item" });
    await user.type(within(form).getByLabelText("Notes"), "bread flour too");
    await user.click(within(form).getByRole("button", { name: "Save changes" }));
    const call = api.pantry.update.mutate.mock.calls[0]![0];
    expect(call).toMatchObject({ id: "i1", notes: "bread flour too" });
    expect(call).not.toHaveProperty("amount"); // untouched amount keeps its exact stored value
  });
});

describe("accessibility", () => {
  it("has no detectable violations and labels every control", async () => {
    api.pantry.list.query.mockResolvedValue([
      item(),
      item({ id: "i2", name: "Rice", locationId: "l2", archived: false }),
    ]);
    const { container } = render(
      <main>
        <PantryScreen />
      </main>,
    );
    await screen.findAllByText("Rice");
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe("known-empty wording (Task 009 reopened, Low finding 1)", () => {
  it("shows a known-empty item as Empty without 'approximate', and a plain fullness as approximate", async () => {
    api.pantry.list.query.mockResolvedValue([
      item({
        id: "i1",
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
      }),
      item({ id: "i2", name: "Beans", quantity: toStoredQuantity(parseQuantity("half a bag")) }),
    ]);
    render(<PantryScreen />);
    const oats = (await screen.findByText("Oats")).closest("li")!;
    expect(oats.textContent).toMatch(/Empty/);
    expect(oats.textContent).not.toMatch(/approximate/i);
    expect(screen.getByText("Beans").closest("li")!.textContent).toMatch(/approximate/);
  });
});

describe("package size and fullness estimates (Task 009)", () => {
  it("has a labelled, optional package size field with help, and sends it on add", async () => {
    const user = userEvent.setup();
    render(<PantryScreen />);
    await screen.findByRole("heading", { name: "Add an item" });
    const form = screen.getByRole("form", { name: "Add an item" });
    const field = within(form).getByLabelText("Package size (optional)");
    expect(field).toBeInTheDocument();
    expect(within(form).getByText(/How much a full package holds/)).toBeInTheDocument();
    await user.type(within(form).getByLabelText("Name"), "Oats");
    await user.selectOptions(within(form).getByLabelText("Approximate fullness"), "half");
    await user.type(field, "1 kg");
    await user.click(within(form).getByRole("button", { name: "Add item" }));
    await waitFor(() => expect(api.pantry.create.mutate).toHaveBeenCalledTimes(1));
    expect(api.pantry.create.mutate.mock.calls[0]![0]).toMatchObject({
      name: "Oats",
      fullness: "half",
      packageSize: "1 kg",
    });
  });

  it("saves without a package size and does not send one", async () => {
    const user = userEvent.setup();
    render(<PantryScreen />);
    const form = await screen.findByRole("form", { name: "Add an item" });
    await user.type(within(form).getByLabelText("Name"), "Salt");
    await user.click(within(form).getByRole("button", { name: "Add item" }));
    await waitFor(() => expect(api.pantry.create.mutate).toHaveBeenCalledTimes(1));
    expect(api.pantry.create.mutate.mock.calls[0]![0]).not.toHaveProperty("packageSize");
  });

  it("asks which kind of ounce the package size means", async () => {
    const user = userEvent.setup();
    render(<PantryScreen />);
    const form = await screen.findByRole("form", { name: "Add an item" });
    await user.type(within(form).getByLabelText("Package size (optional)"), "5 oz");
    expect(within(form).getByLabelText("Ounces in the package size are")).toBeInTheDocument();
  });

  it("words an estimate and a number-less band in the list", async () => {
    api.pantry.list.query.mockResolvedValue([
      item({
        id: "i1",
        name: "Oats",
        quantity: estimateFromFullness("half", sizeOf("1 kg")),
        packageSize: sizeOf("1 kg"),
      }),
      item({ id: "i2", name: "Beans", quantity: toStoredQuantity(parseQuantity("half a bag")) }),
    ]);
    render(<PantryScreen />);
    expect(await screen.findByText("Estimated from About half full")).toBeInTheDocument();
    expect(screen.getByText("Package size: 1 kg")).toBeInTheDocument();
    expect(
      screen.getByText("About half full. Add a package size to estimate an amount."),
    ).toBeInTheDocument();
  });

  it("states plainly, before saving, that a fullness choice replaces an exact amount, and sends the acknowledgement", async () => {
    const user = userEvent.setup();
    api.pantry.list.query.mockResolvedValue([
      item({
        name: "Flour",
        quantity: toStoredQuantity(parseQuantity("700 g")),
        packageSize: sizeOf("1 kg"),
      }),
    ]);
    api.pantry.update.mutate.mockResolvedValue({ item: item(), eventId: "e9" });
    render(<PantryScreen />);
    await user.click(await screen.findByRole("button", { name: "Edit Flour" }));
    const form = screen.getByRole("form", { name: "Edit item" });
    expect(within(form).queryByRole("note")).not.toBeInTheDocument();
    await user.selectOptions(within(form).getByLabelText("Approximate fullness"), "half");
    expect(within(form).getByRole("note")).toHaveTextContent(
      /replace the exact amount with an estimate/,
    );
    await user.click(within(form).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(api.pantry.update.mutate).toHaveBeenCalledTimes(1));
    expect(api.pantry.update.mutate.mock.calls[0]![0]).toMatchObject({
      id: "i1",
      fullness: "half",
      acknowledgeReplaceExact: true,
    });
  });

  it("does not claim a replacement when none would happen", async () => {
    const user = userEvent.setup();
    api.pantry.list.query.mockResolvedValue([
      item({ name: "Beans", quantity: toStoredQuantity(parseQuantity("half a bag")) }),
    ]);
    render(<PantryScreen />);
    await user.click(await screen.findByRole("button", { name: "Edit Beans" }));
    const form = screen.getByRole("form", { name: "Edit item" });
    await user.selectOptions(within(form).getByLabelText("Approximate fullness"), "low");
    expect(within(form).queryByRole("note")).not.toBeInTheDocument();
  });

  it("explains a refused package size in plain words", async () => {
    const user = userEvent.setup();
    api.pantry.create.mutate.mockRejectedValue(apiError("BAD_REQUEST", "PACKAGE_SIZE_NOT_EXACT"));
    render(<PantryScreen />);
    const form = await screen.findByRole("form", { name: "Add an item" });
    await user.type(within(form).getByLabelText("Name"), "Oats");
    await user.type(within(form).getByLabelText("Package size (optional)"), "about 1 kg");
    await user.click(within(form).getByRole("button", { name: "Add item" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent(/must be exact/);
    expect(within(form).getByLabelText("Package size (optional)")).toHaveValue("about 1 kg");
  });

  it("shows no reconciliation prompt anywhere on the pantry screen (T009-D2)", async () => {
    api.pantry.list.query.mockResolvedValue([
      item({ id: "i1", name: "A", quantity: toStoredQuantity(parseQuantity("about 1 kg")) }),
      item({ id: "i2", name: "B", quantity: toStoredQuantity(parseQuantity("half a bag")) }),
    ]);
    const { container } = render(<PantryScreen />);
    await screen.findByText("A");
    expect(container.textContent ?? "").not.toMatch(
      /review|reconcil|approximate amounts?\b.*\d+ items/i,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("only the pantry page links to the review page, so no other page can prompt for it (QA-6, design A10)", async () => {
    const { readFileSync, readdirSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const root = join(__dirname, "..");
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => {
        const full = join(dir, f);
        return statSync(full).isDirectory() ? walk(full) : [full];
      });
    const sources = [
      ...walk(join(root, "app")),
      ...walk(join(root, "components")),
      ...walk(join(root, "lib")),
    ].filter((f) => /\.(tsx|ts)$/.test(f));
    const linking = sources.filter((f) => /pantry\/review/.test(readFileSync(f, "utf8")));
    expect(linking.map((f) => f.replace(root, "")).sort()).toEqual(["/app/pantry/page.tsx"]);
  });

  it("adds no timers, notifications, badges, or reminders for reconciliation (source scan)", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const { join } = await import("node:path");
    const root = join(__dirname, "..");
    const files = [
      ...readdirSync(join(root, "components")).map((f) => join(root, "components", f)),
      join(root, "app", "pantry", "page.tsx"),
      join(root, "app", "pantry", "review", "page.tsx"),
    ].filter((f) => /\.(tsx|ts)$/.test(f));
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      expect(src, f).not.toMatch(
        /setInterval|new Notification|Notification\.request|serviceWorker|badge/i,
      );
    }
  });
});
