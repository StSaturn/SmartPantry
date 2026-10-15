// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { TRPCClientError } from "@trpc/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseQuantity, toStoredQuantity } from "@smartpantry/domain";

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
  catalog: { lookup: { mutate: vi.fn() } },
}));

vi.mock("@/lib/trpc-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/trpc-client")>("@/lib/trpc-client");
  return { ...actual, api };
});

import { PantryScreen } from "@/components/pantry-screen";

const locations = [{ id: "l1", kind: "pantry", name: "Pantry" }];
const savedItem = {
  id: "i1",
  name: "Flour",
  category: "baking",
  locationId: "l1",
  ingredientId: null,
  linked: false,
  quantity: toStoredQuantity(parseQuantity("2 lb")),
  expiryDate: null,
  notes: null,
  archived: false,
  packageSize: null,
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const product = (over: Record<string, unknown> = {}) => ({
  gtin14: "00016000275287",
  name: "Cheerios Cereal",
  brand: "General Mills",
  packageSize: { text: "18 oz", ounceKind: "mass" as const },
  source: {
    provider: "usda_fdc",
    label: "USDA FoodData Central",
    citation: "Source: USDA FoodData Central",
    sourceId: "2517161",
    observedAt: "2026-10-15T10:00:00.000Z",
    sourceModifiedOn: "2019-04-24",
  },
  limitations: ["MANUFACTURER_SUPPLIED", "MAY_BE_STALE", "US_MARKET_ONLY"],
  ...over,
});
const found = (over: Record<string, unknown> = {}) => ({
  status: "found" as const,
  cached: false,
  product: product(over),
});

function apiError(code: string, message: string) {
  return new TRPCClientError(message, {
    result: { error: { message, code: 0, data: { code, httpStatus: 0 } } } as never,
  });
}
const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
};

const UPC = "016000275287";
const NOT_FOUND_MSG = "No product found for this barcode. You can enter it yourself.";
const UNAVAILABLE_MSG =
  "Barcode lookup is not available right now. You can enter the item yourself.";

beforeEach(() => {
  vi.clearAllMocks();
  api.pantry.list.query.mockResolvedValue([savedItem]);
  api.storage.list.query.mockResolvedValue(locations);
  api.ingredients.list.query.mockResolvedValue([]);
  api.pantry.create.mutate.mockResolvedValue({ item: savedItem, eventId: "e1" });
  api.catalog.lookup.mutate.mockResolvedValue(found());
  Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
});
afterEach(cleanup);

async function setup() {
  const user = userEvent.setup();
  render(<PantryScreen />);
  const barcode = await screen.findByLabelText("Barcode (optional)");
  const name = screen.getByLabelText("Name");
  return { user, barcode, name };
}
const lookUp = () => screen.getByRole("button", { name: "Look up" });
const status = () =>
  screen
    .getAllByRole("status")
    .find((n) => n.getAttribute("aria-live") === "polite" && n.closest('[role="group"]'))!;

describe("barcode lookup: prefill (AC1, AC5, AC6)", () => {
  it("fills the name and package size, labels them, and saves nothing", async () => {
    const { user, barcode, name } = await setup();
    await user.type(screen.getByLabelText("Amount"), "2 boxes");
    await user.type(barcode, UPC);
    await user.click(lookUp());
    await waitFor(() => expect(name).toHaveValue("Cheerios Cereal"));
    expect(api.catalog.lookup.mutate).toHaveBeenCalledExactlyOnceWith({ barcode: UPC });
    expect(screen.getByLabelText("Package size (optional)")).toHaveValue("18 oz");
    expect(screen.getByLabelText("Ounces in the package size are")).toHaveValue("mass");
    expect(screen.getByLabelText("Amount")).toHaveValue("2 boxes"); // never set from a barcode
    expect(status()).toHaveTextContent(/Found: Cheerios Cereal/);
    const group = screen.getByRole("group", { name: "Look up by barcode" });
    expect(group).toHaveTextContent("From a product database, not confirmed");
    expect(group).toHaveTextContent("USDA FoodData Central");
    expect(group).toHaveTextContent("observed 2026-10-15");
    expect(group).toHaveTextContent("Source: USDA FoodData Central");
    expect(group).toHaveTextContent(
      "Product details come from a public database and may be wrong. Check the package.",
    );
    expect(api.pantry.create.mutate).not.toHaveBeenCalled();
  });

  it("leaves the package size alone when the provider gives none", async () => {
    api.catalog.lookup.mutate.mockResolvedValue(found({ packageSize: null }));
    const { user, barcode, name } = await setup();
    await user.type(barcode, UPC);
    await user.click(lookUp());
    await waitFor(() => expect(name).toHaveValue("Cheerios Cereal"));
    expect(screen.getByLabelText("Package size (optional)")).toHaveValue("");
  });

  it("keeps every prefilled field editable and saves the user's final values through the unchanged path", async () => {
    const { user, barcode, name } = await setup();
    await user.type(barcode, UPC);
    await user.click(lookUp());
    await waitFor(() => expect(name).toHaveValue("Cheerios Cereal"));
    await user.clear(name);
    await user.type(name, "Plain oat rings");
    await user.clear(screen.getByLabelText("Package size (optional)"));
    await user.click(screen.getByRole("button", { name: "Add item" }));
    await waitFor(() => expect(api.pantry.create.mutate).toHaveBeenCalledTimes(1));
    const sent = api.pantry.create.mutate.mock.calls[0]![0];
    expect(sent.name).toBe("Plain oat rings");
    expect(sent).not.toHaveProperty("packageSize");
    expect(JSON.stringify(sent)).not.toMatch(/00016000275287|barcode|gtin/i);
  });

  it("never overwrites a field the user typed in, even if they cleared it", async () => {
    const { user, barcode, name } = await setup();
    await user.type(name, "Mine");
    await user.clear(name); // blank but touched
    await user.type(screen.getByLabelText("Package size (optional)"), "1 kg");
    await user.type(barcode, UPC);
    await user.click(lookUp());
    await waitFor(() =>
      expect(status()).toHaveTextContent("Found: Cheerios Cereal. Your entries were kept."),
    );
    expect(name).toHaveValue("");
    expect(screen.getByLabelText("Package size (optional)")).toHaveValue("1 kg");
    const group = screen.getByRole("group", { name: "Look up by barcode" });
    expect(group).toHaveTextContent("Source: USDA FoodData Central");
    expect(group).not.toHaveTextContent("From a product database, not confirmed");
  });

  it("fills only the untouched field when one is already typed", async () => {
    const { user, barcode, name } = await setup();
    await user.type(screen.getByLabelText("Package size (optional)"), "1 kg");
    await user.type(barcode, UPC);
    await user.click(lookUp());
    await waitFor(() => expect(name).toHaveValue("Cheerios Cereal"));
    expect(screen.getByLabelText("Package size (optional)")).toHaveValue("1 kg");
  });

  it("does not replace a prefilled name on a second lookup", async () => {
    const { user, barcode, name } = await setup();
    await user.type(barcode, UPC);
    await user.click(lookUp());
    await waitFor(() => expect(name).toHaveValue("Cheerios Cereal"));
    api.catalog.lookup.mutate.mockResolvedValue(found({ name: "Other thing" }));
    await user.click(lookUp());
    await waitFor(() => expect(status()).toHaveTextContent("Your entries were kept"));
    expect(name).toHaveValue("Cheerios Cereal");
  });

  it("renders a second provider's own label and citation (AC12)", async () => {
    api.catalog.lookup.mutate.mockResolvedValue(
      found({
        source: {
          provider: "fake_off",
          label: "Fake Open Source",
          citation: "Source: Fake Open Source",
          sourceId: "9",
          observedAt: "2026-10-15T10:00:00.000Z",
          sourceModifiedOn: null,
        },
      }),
    );
    const { user, barcode } = await setup();
    await user.type(barcode, UPC);
    await user.click(lookUp());
    const group = await screen.findByRole("group", { name: "Look up by barcode" });
    await waitFor(() => expect(group).toHaveTextContent("Fake Open Source"));
    expect(group).not.toHaveTextContent("USDA");
  });

  it("clears the provenance and the barcode after Save", async () => {
    const { user, barcode } = await setup();
    await user.type(barcode, UPC);
    await user.click(lookUp());
    await screen.findByText(/From a product database, not confirmed/);
    await user.click(screen.getByRole("button", { name: "Add item" }));
    await waitFor(() =>
      expect(screen.queryByText(/From a product database/)).not.toBeInTheDocument(),
    );
    expect(screen.getByLabelText("Barcode (optional)")).toHaveValue("");
    expect(screen.getByLabelText("Name")).toHaveValue("");
  });
});

describe("barcode lookup: validation sends nothing (AC2)", () => {
  it.each([
    ["", "Enter a barcode"],
    ["12ab", "Enter the digits only"],
    ["12345", "A barcode has 8, 12, 13, or 14 digits"],
    ["016000275288", "That barcode's check digit is wrong"],
  ])("%j shows %j and makes no request", async (text, message) => {
    const { user, barcode } = await setup();
    if (text) await user.type(barcode, text);
    await user.click(lookUp());
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(api.catalog.lookup.mutate).not.toHaveBeenCalled();
    expect(barcode).toHaveAttribute("aria-invalid", "true");
  });

  it("accepts spaces and hyphens", async () => {
    const { user, barcode } = await setup();
    await user.type(barcode, "0 16000-275287");
    await user.click(lookUp());
    await waitFor(() => expect(api.catalog.lookup.mutate).toHaveBeenCalledTimes(1));
  });
});

describe("barcode lookup: miss and failure never block entry (AC3, AC4)", () => {
  it("shows the miss message, leaves the form unchanged, and entry still works", async () => {
    api.catalog.lookup.mutate.mockResolvedValue({ status: "not_found", cached: false });
    const { user, barcode, name } = await setup();
    await user.type(barcode, UPC);
    await user.click(lookUp());
    await waitFor(() => expect(status()).toHaveTextContent(NOT_FOUND_MSG));
    expect(name).toHaveValue("");
    expect(screen.getByRole("group", { name: "Look up by barcode" })).not.toHaveTextContent(
      /USDA|provider/i,
    );
    await user.type(name, "Oat rings");
    await user.click(screen.getByRole("button", { name: "Add item" }));
    await waitFor(() => expect(api.pantry.create.mutate).toHaveBeenCalledTimes(1));
  });

  it.each([
    [
      "unavailable status",
      () => api.catalog.lookup.mutate.mockResolvedValueOnce({ status: "unavailable" }),
    ],
    [
      "network error",
      () => api.catalog.lookup.mutate.mockRejectedValueOnce(new TypeError("fetch failed")),
    ],
    [
      "server error",
      () =>
        api.catalog.lookup.mutate.mockRejectedValueOnce(apiError("INTERNAL_SERVER_ERROR", "boom")),
    ],
    ["unknown error", () => api.catalog.lookup.mutate.mockRejectedValueOnce(new Error("x"))],
  ])(
    "%s: shows the plain message with Try again, no partial prefill, then recovers",
    async (_n, arrange) => {
      arrange();
      const { user, barcode, name } = await setup();
      await user.type(barcode, UPC);
      await user.click(lookUp());
      await waitFor(() => expect(status()).toHaveTextContent(UNAVAILABLE_MSG));
      expect(screen.queryByRole("alert")).not.toBeInTheDocument(); // a failure is polite, not an alert
      expect(name).toHaveValue("");
      expect(screen.getByLabelText("Package size (optional)")).toHaveValue("");
      await user.click(screen.getByRole("button", { name: "Try again" }));
      await waitFor(() => expect(name).toHaveValue("Cheerios Cereal"));
      expect(api.catalog.lookup.mutate).toHaveBeenCalledTimes(2);
    },
  );

  it("sends no request when the browser is offline", async () => {
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    const { user, barcode } = await setup();
    await user.type(barcode, UPC);
    await user.click(lookUp());
    await waitFor(() => expect(status()).toHaveTextContent(UNAVAILABLE_MSG));
    expect(api.catalog.lookup.mutate).not.toHaveBeenCalled();
  });

  it.each([
    ["UNAUTHORIZED", "SESSION_EXPIRED", /session expired/i],
    ["UNAUTHORIZED", "SIGNED_OUT", /signed out/i],
    ["FORBIDDEN", "NO_HOUSEHOLD", /do not have access/i],
  ])("permission denied: %s %s uses the existing messages", async (code, message, text) => {
    api.catalog.lookup.mutate.mockRejectedValue(apiError(code, message));
    const { user, barcode } = await setup();
    await user.type(barcode, UPC);
    await user.click(lookUp());
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(screen.queryByText(UNAVAILABLE_MSG)).not.toBeInTheDocument();
  });
});

describe("barcode lookup: loading and stale responses (QA H2, M4, L6)", () => {
  it("announces loading politely, keeps the form usable and focus on the control, and ignores a second click", async () => {
    const d = deferred<ReturnType<typeof found>>();
    api.catalog.lookup.mutate.mockReturnValue(d.promise);
    const { user, barcode, name } = await setup();
    await user.type(barcode, UPC);
    await user.click(lookUp());
    const button = screen.getByRole("button", { name: "Looking up…" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toBeDisabled();
    expect(status()).toHaveTextContent("Looking up the barcode…");
    expect(document.activeElement).toBe(button);
    await user.click(button);
    expect(api.catalog.lookup.mutate).toHaveBeenCalledTimes(1);
    await user.type(name, "Typed meanwhile"); // the form stays usable
    d.resolve(found());
    await waitFor(() =>
      expect(status()).toHaveTextContent("Found: Cheerios Cereal. Filled in the package size"),
    );
    expect(name).toHaveValue("Typed meanwhile"); // the name was typed meanwhile, so it is kept
  });

  it("Enter in the barcode field runs one lookup and never saves the form", async () => {
    const { user, barcode, name } = await setup();
    await user.type(name, "Already named");
    await user.type(barcode, `${UPC}{Enter}`);
    await waitFor(() => expect(api.catalog.lookup.mutate).toHaveBeenCalledTimes(1));
    expect(api.pantry.create.mutate).not.toHaveBeenCalled();
  });

  it("discards a response that arrives after the barcode text was edited", async () => {
    const d = deferred<ReturnType<typeof found>>();
    api.catalog.lookup.mutate.mockReturnValue(d.promise);
    const { user, barcode, name } = await setup();
    await user.type(barcode, UPC);
    await user.click(lookUp());
    await user.type(barcode, "9");
    d.resolve(found());
    await new Promise((r) => setTimeout(r, 20));
    expect(name).toHaveValue("");
    expect(screen.queryByText(/From a product database/)).not.toBeInTheDocument();
  });

  it("recovers after the barcode is edited while a lookup is in flight", async () => {
    const d = deferred<ReturnType<typeof found>>();
    api.catalog.lookup.mutate.mockReturnValueOnce(d.promise);
    const { user, barcode, name } = await setup();
    await user.type(barcode, UPC);
    await user.click(lookUp());
    await user.type(barcode, "9");
    await user.clear(barcode);
    await user.type(barcode, UPC);
    expect(lookUp()).toHaveAttribute("aria-disabled", "false");
    await user.click(lookUp());
    await waitFor(() => expect(name).toHaveValue("Cheerios Cereal"));
    d.resolve(found({ name: "Stale" }));
    await new Promise((r) => setTimeout(r, 20));
    expect(name).toHaveValue("Cheerios Cereal");
  });

  it("discards a response that arrives after the form was saved", async () => {
    const d = deferred<ReturnType<typeof found>>();
    api.catalog.lookup.mutate.mockReturnValue(d.promise);
    const { user, barcode, name } = await setup();
    await user.type(name, "Saved item");
    await user.type(barcode, UPC);
    await user.click(lookUp());
    await user.click(screen.getByRole("button", { name: "Add item" }));
    await waitFor(() => expect(name).toHaveValue(""));
    d.resolve(found());
    await new Promise((r) => setTimeout(r, 20));
    expect(name).toHaveValue("");
    expect(screen.queryByText(/From a product database/)).not.toBeInTheDocument();
  });

  it("discards a stale response even when the barcode text is edited back to the same value", async () => {
    const first = deferred<ReturnType<typeof found>>();
    const second = deferred<ReturnType<typeof found>>();
    api.catalog.lookup.mutate
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const { user, barcode, name } = await setup();
    await user.type(barcode, UPC);
    await user.click(lookUp());
    await user.type(name, "x"); // touched
    await user.clear(name);
    // The save/reset path bumps the request counter; the stale first response must not apply.
    await user.type(name, "Saved");
    await user.click(screen.getByRole("button", { name: "Add item" }));
    await waitFor(() => expect(name).toHaveValue(""));
    await user.type(barcode, UPC);
    await user.click(lookUp());
    first.resolve(found({ name: "Stale one" }));
    await new Promise((r) => setTimeout(r, 20));
    expect(name).toHaveValue(""); // the stale answer (same text, older request) was ignored
    second.resolve(found({ name: "Fresh one" }));
    await waitFor(() => expect(name).toHaveValue("Fresh one"));
  });
});

describe("barcode lookup: dirty flags (QA M2)", () => {
  it("does not fill a package size the user typed in and then cleared", async () => {
    const { user, barcode } = await setup();
    const size = screen.getByLabelText("Package size (optional)");
    await user.type(size, "1 kg");
    await user.clear(size);
    await user.type(barcode, UPC);
    await user.click(lookUp());
    await waitFor(() => expect(status()).toHaveTextContent(/Found: Cheerios Cereal/));
    expect(size).toHaveValue("");
    expect(screen.getByLabelText("Name")).toHaveValue("Cheerios Cereal");
  });

  it("clears both flags after Save, so the next lookup fills again", async () => {
    const { user, name } = await setup();
    await user.type(name, "First");
    await user.type(screen.getByLabelText("Package size (optional)"), "2 kg");
    await user.click(screen.getByRole("button", { name: "Add item" }));
    await waitFor(() => expect(name).toHaveValue(""));
    await user.type(screen.getByLabelText("Barcode (optional)"), UPC);
    await user.click(lookUp());
    await waitFor(() => expect(name).toHaveValue("Cheerios Cereal"));
    expect(screen.getByLabelText("Package size (optional)")).toHaveValue("18 oz");
  });
});

describe("barcode lookup: accessibility (AC15)", () => {
  it("labels the controls, offers a keyboard path, and passes axe in the found and failed states", async () => {
    const { user, barcode } = await setup();
    expect(barcode).toHaveAccessibleName("Barcode (optional)");
    expect(lookUp()).toHaveAccessibleName("Look up");
    expect(lookUp()).toHaveAttribute("type", "button");
    await user.click(screen.getByLabelText("Name"));
    await user.tab(); // name -> (ingredient chips none) -> barcode
    expect(document.activeElement).toBe(barcode);
    await user.keyboard(UPC);
    await user.tab();
    expect(document.activeElement).toBe(lookUp());
    await user.keyboard("{Enter}");
    await screen.findByText(/From a product database, not confirmed/);
    const run = async () => {
      const results = await axe.run(document.body, {
        rules: { "color-contrast": { enabled: false } },
      });
      expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
    };
    await run();
    api.catalog.lookup.mutate.mockResolvedValue({ status: "unavailable" });
    await user.click(lookUp());
    await waitFor(() => expect(status()).toHaveTextContent(UNAVAILABLE_MSG));
    await run();
  });

  it("is not offered when editing an existing item", async () => {
    const user = userEvent.setup();
    render(<PantryScreen />);
    await screen.findByLabelText("Barcode (optional)");
    await user.click(await screen.findByRole("button", { name: "Edit Flour" }));
    expect(screen.getAllByLabelText("Barcode (optional)")).toHaveLength(1); // only the add form
  });
});
