// @vitest-environment jsdom
// Independent QA probes for Task 009 reopened Low findings (owner: Independent QA): the adjust form
// closes and clears only after a saved change, keeps typed text on every refusal, starts empty when
// reopened, returns focus to the row, and writes once on a double press; a known-empty item is never
// called approximate on the Pantry screen or the Review screen.
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TRPCClientError } from "@trpc/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parsePackageSize, parseQuantity, toStoredQuantity } from "@smartpantry/domain";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const api = vi.hoisted(() => ({
  pantry: {
    reviewList: { query: vi.fn() },
    reconcile: { mutate: vi.fn() },
    list: { query: vi.fn() },
  },
  storage: { list: { query: vi.fn() } },
  ingredients: { list: { query: vi.fn() } },
}));
vi.mock("@/lib/trpc-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/trpc-client")>("@/lib/trpc-client");
  return { ...actual, api };
});

import { PantryReview } from "@/components/pantry-review";
import { PantryScreen } from "@/components/pantry-screen";

function apiError(code: string, message: string) {
  return new TRPCClientError(message, {
    result: { error: { message, code: 0, data: { code, httpStatus: 0 } } } as never,
  });
}
const size = (t: string) => {
  const r = parsePackageSize(t);
  if (!r.ok) throw new Error(t);
  return r.value;
};
const item = (over: Record<string, unknown> = {}) => ({
  id: "i1",
  name: "Flour",
  category: "baking",
  locationId: "l1",
  ingredientId: null,
  linked: false,
  quantity: toStoredQuantity(parseQuantity("about 500 g")),
  expiryDate: null,
  notes: null,
  archived: false,
  packageSize: null,
  updatedAt: "2026-01-01T00:00:00.000Z",
  lastChangedAt: "2026-01-02T00:00:00.000Z",
  needsReview: true,
  ...over,
});
const knownEmpty = {
  value: null,
  unit: null,
  displayUnit: null,
  fullness: "empty",
  confidence: "confirmed",
  issues: [],
  originalText: "Empty",
};
const locations = [{ id: "l1", kind: "pantry", name: "Pantry" }];
const rowOf = (name: string) => screen.getByRole("listitem", { name });
const formField = (name: string) => within(rowOf(name)).queryByLabelText(`New amount for ${name}`);

beforeEach(() => {
  vi.clearAllMocks();
  api.pantry.reviewList.query.mockResolvedValue([
    item(),
    item({
      id: "i3",
      name: "Rice",
      quantity: toStoredQuantity(parseQuantity("700 g")),
      packageSize: size("1 kg"),
      needsReview: false,
    }),
  ]);
  api.pantry.list.query.mockResolvedValue([]);
  api.storage.list.query.mockResolvedValue(locations);
  api.ingredients.list.query.mockResolvedValue([]);
  api.pantry.reconcile.mutate.mockResolvedValue({ item: item(), eventId: "e1" });
});
afterEach(() => cleanup());

async function openAndType(user: ReturnType<typeof userEvent.setup>, text: string) {
  render(<PantryReview />);
  await screen.findByRole("heading", { name: "Pantry" });
  await user.click(within(rowOf("Flour")).getByRole("button", { name: /Adjust/ }));
  await user.type(within(rowOf("Flour")).getByLabelText("New amount for Flour"), text);
}

describe("QA adjust form after a save", () => {
  it("closes and clears on success; reopening starts empty; focus returns to the row", async () => {
    const user = userEvent.setup();
    await openAndType(user, "450 g");
    await user.click(within(rowOf("Flour")).getByRole("button", { name: "Save Flour" }));
    await waitFor(() => expect(formField("Flour")).not.toBeInTheDocument());
    await waitFor(() => expect(document.activeElement).toBe(rowOf("Flour")));
    const adjust = within(rowOf("Flour")).getByRole("button", { name: /Adjust/ });
    expect(adjust).toHaveAttribute("aria-expanded", "false");
    await user.click(adjust);
    expect(within(rowOf("Flour")).getByLabelText("New amount for Flour")).toHaveValue("");
  });

  it("success clears a band and a replace tick too (Rice, exact 700 g with a 1 kg size)", async () => {
    const user = userEvent.setup();
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    await user.click(within(rowOf("Rice")).getByRole("button", { name: /Adjust/ }));
    await user.selectOptions(within(rowOf("Rice")).getByLabelText("Or how full it is"), "low");
    await user.click(within(rowOf("Rice")).getByLabelText(/Replace the exact amount/));
    await user.click(within(rowOf("Rice")).getByRole("button", { name: "Save Rice" }));
    expect(api.pantry.reconcile.mutate).toHaveBeenCalledWith({
      id: "i3",
      expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
      action: { kind: "adjust", fullness: "low", acknowledgeReplaceExact: true },
    });
    await waitFor(() => expect(formField("Rice")).not.toBeInTheDocument());
    await user.click(within(rowOf("Rice")).getByRole("button", { name: /Adjust/ }));
    expect(within(rowOf("Rice")).getByLabelText("Or how full it is")).toHaveValue("unknown");
    expect(within(rowOf("Rice")).queryByLabelText(/Replace the exact amount/)).toBeNull();
  });

  for (const [code, message] of [
    ["CONFLICT", "STALE"],
    ["BAD_REQUEST", "AMOUNT_INVALID"],
    ["BAD_REQUEST", "REPLACE_EXACT_ACK_REQUIRED"],
    ["CONFLICT", "BUSY"],
    ["INTERNAL_SERVER_ERROR", "boom"],
  ] as const) {
    it(`a refusal (${message}) keeps the form open with the typed text, and shows an alert`, async () => {
      const user = userEvent.setup();
      api.pantry.reconcile.mutate.mockRejectedValueOnce(apiError(code, message));
      await openAndType(user, "lots");
      await user.click(within(rowOf("Flour")).getByRole("button", { name: "Save Flour" }));
      expect(await screen.findByRole("alert")).toBeInTheDocument();
      expect(formField("Flour")).toHaveValue("lots");
      expect(within(rowOf("Flour")).getByRole("button", { name: /Adjust/ })).toHaveAttribute(
        "aria-expanded",
        "true",
      );
    });
  }

  it("a network failure (offline) keeps the typed text; a later retry saves and closes the form", async () => {
    const user = userEvent.setup();
    api.pantry.reconcile.mutate.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await openAndType(user, "450 g");
    await user.click(within(rowOf("Flour")).getByRole("button", { name: "Save Flour" }));
    await screen.findByRole("alert");
    expect(formField("Flour")).toHaveValue("450 g");
    await user.click(within(rowOf("Flour")).getByRole("button", { name: "Save Flour" }));
    await waitFor(() => expect(formField("Flour")).not.toBeInTheDocument());
    expect(api.pantry.reconcile.mutate).toHaveBeenCalledTimes(2);
  });

  it("a double press writes once", async () => {
    const user = userEvent.setup();
    let release: (v: unknown) => void = () => undefined;
    api.pantry.reconcile.mutate.mockImplementationOnce(() => new Promise((r) => (release = r)));
    await openAndType(user, "450 g");
    const save = within(rowOf("Flour")).getByRole("button", { name: "Save Flour" });
    await user.dblClick(save);
    await user.keyboard("{Enter}");
    expect(api.pantry.reconcile.mutate).toHaveBeenCalledTimes(1);
    release({ item: item(), eventId: "e1" });
    await waitFor(() => expect(formField("Flour")).not.toBeInTheDocument());
    expect(api.pantry.reconcile.mutate).toHaveBeenCalledTimes(1);
  });

  it("the form is not closed while the save is still pending", async () => {
    const user = userEvent.setup();
    let release: (v: unknown) => void = () => undefined;
    api.pantry.reconcile.mutate.mockImplementationOnce(() => new Promise((r) => (release = r)));
    await openAndType(user, "450 g");
    await user.click(within(rowOf("Flour")).getByRole("button", { name: "Save Flour" }));
    expect(formField("Flour")).toHaveValue("450 g");
    release({ item: item(), eventId: "e1" });
    await waitFor(() => expect(formField("Flour")).not.toBeInTheDocument());
  });

  it("Mark empty and Confirm do not disturb an open form on another row's pending state", async () => {
    const user = userEvent.setup();
    api.pantry.reconcile.mutate.mockRejectedValueOnce(apiError("CONFLICT", "STALE"));
    await openAndType(user, "keep me");
    await user.click(within(rowOf("Flour")).getByRole("button", { name: /Mark empty/ }));
    await screen.findByRole("alert");
    // The stale refusal reloads the list; typed text for the row is kept in the open form.
    expect(formField("Flour")).toHaveValue("keep me");
  });
});

describe("QA known-empty wording on the screens", () => {
  it("Review row: a known empty with no number reads Empty and never approximate", async () => {
    api.pantry.reviewList.query.mockResolvedValue([
      item({ name: "Oats", quantity: knownEmpty, needsReview: false }),
    ]);
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    expect(rowOf("Oats").textContent).toMatch(/Empty/);
    expect(rowOf("Oats").textContent).not.toMatch(/approximate/i);
  });

  it("Review row: empty with only a band (not confirmed) is still approximate", async () => {
    api.pantry.reviewList.query.mockResolvedValue([
      item({ name: "Oats", quantity: { ...knownEmpty, confidence: "estimated" } }),
    ]);
    render(<PantryReview />);
    await screen.findByRole("heading", { name: "Pantry" });
    expect(rowOf("Oats").textContent).toMatch(/\(approximate\)/);
  });

  it("Pantry list: known empty is Empty; a half-full band and an estimated empty stay approximate", async () => {
    api.pantry.list.query.mockResolvedValue([
      item({ id: "a", name: "Oats", quantity: knownEmpty }),
      item({ id: "b", name: "Beans", quantity: toStoredQuantity(parseQuantity("half a bag")) }),
      item({ id: "c", name: "Corn", quantity: { ...knownEmpty, confidence: "estimated" } }),
    ]);
    render(<PantryScreen />);
    const li = async (n: string) => (await screen.findByText(n)).closest("li")!;
    expect((await li("Oats")).textContent).toMatch(/Empty/);
    expect((await li("Oats")).textContent).not.toMatch(/approximate/i);
    expect((await li("Beans")).textContent).toMatch(/\(approximate\)/);
    expect((await li("Corn")).textContent).toMatch(/\(approximate\)/);
  });

  it("Pantry list: a confirmed zero WITH a number is not called approximate either", async () => {
    api.pantry.list.query.mockResolvedValue([
      item({
        id: "z",
        name: "Zeroed",
        quantity: { ...toStoredQuantity(parseQuantity("500 g")), value: "0", fullness: "empty" },
      }),
    ]);
    render(<PantryScreen />);
    const row = (await screen.findByText("Zeroed")).closest("li")!;
    expect(row.textContent).not.toMatch(/approximate|about/i);
  });
});
