// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { TRPCClientError } from "@trpc/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  preferences: {
    get: { query: vi.fn() },
    setMeasurementSystem: { mutate: vi.fn() },
    addRestriction: { mutate: vi.fn() },
    removeRestriction: { mutate: vi.fn() },
    addDislike: { mutate: vi.fn() },
    removeDislike: { mutate: vi.fn() },
  },
}));

vi.mock("@/lib/trpc-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/trpc-client")>("@/lib/trpc-client");
  return { ...actual, api };
});

import { PreferencesScreen } from "@/components/preferences-screen";

const base = {
  measurementSystem: "us_customary" as const,
  restrictions: [{ id: "r1", kind: "allergy" as const, label: "Peanuts" }],
  dislikes: [{ id: "d1", label: "Olives" }],
};

function apiError(code: string, message: string) {
  return new TRPCClientError(message, {
    result: { error: { message, code: 0, data: { code, httpStatus: 0 } } } as never,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  api.preferences.get.query.mockResolvedValue(base);
  for (const p of [
    "setMeasurementSystem",
    "addRestriction",
    "removeRestriction",
    "addDislike",
    "removeDislike",
  ] as const) {
    api.preferences[p].mutate.mockResolvedValue({});
  }
});
afterEach(cleanup);

describe("PreferencesScreen", () => {
  it("shows a loading state, then hard constraints separate from dislikes", async () => {
    render(<PreferencesScreen />);
    expect(screen.getByRole("status")).toHaveTextContent(/loading/i);
    const hard = await screen.findByRole("list", { name: "Your allergies and exclusions" });
    expect(within(hard).getByText(/Peanuts/)).toBeInTheDocument();
    const soft = screen.getByRole("list", { name: "Your dislikes" });
    expect(within(soft).getByText("Olives")).toBeInTheDocument();
  });

  it("adds an allergy through the keyboard as a hard restriction", async () => {
    const user = userEvent.setup();
    render(<PreferencesScreen />);
    const input = await screen.findByLabelText("Allergy or exclusion");
    await user.click(input);
    await user.keyboard("Shellfish{Enter}");
    await waitFor(() =>
      expect(api.preferences.addRestriction.mutate).toHaveBeenCalledWith({
        label: "Shellfish",
        kind: "allergy",
      }),
    );
    expect(api.preferences.addDislike.mutate).not.toHaveBeenCalled();
  });

  it("adds a dislike as a soft preference only", async () => {
    const user = userEvent.setup();
    render(<PreferencesScreen />);
    await user.type(await screen.findByLabelText("Disliked food"), "Cilantro{Enter}");
    await waitFor(() =>
      expect(api.preferences.addDislike.mutate).toHaveBeenCalledWith({ label: "Cilantro" }),
    );
    expect(api.preferences.addRestriction.mutate).not.toHaveBeenCalled();
  });

  it("announces a validation error for an empty value", async () => {
    const user = userEvent.setup();
    render(<PreferencesScreen />);
    await screen.findByLabelText("Disliked food");
    await user.click(screen.getAllByRole("button", { name: "Add" })[1]!);
    expect(await screen.findByRole("alert")).toHaveTextContent(/enter a value/i);
  });

  it("saves the measurement system and lets items be removed by labelled buttons", async () => {
    const user = userEvent.setup();
    render(<PreferencesScreen />);
    await user.selectOptions(await screen.findByLabelText("Show quantities in"), "metric");
    expect(api.preferences.setMeasurementSystem.mutate).toHaveBeenCalledWith({
      measurementSystem: "metric",
    });
    await user.click(screen.getByRole("button", { name: "Remove Peanuts" }));
    expect(api.preferences.removeRestriction.mutate).toHaveBeenCalledWith({ id: "r1" });
  });

  it.each([
    ["UNAUTHORIZED", "SESSION_EXPIRED", /session expired/i],
    ["UNAUTHORIZED", "SIGNED_OUT", /signed out/i],
    ["FORBIDDEN", "NO_HOUSEHOLD", /do not have access/i],
  ])("shows a clear message for %s/%s without server details", async (code, message, text) => {
    api.preferences.get.query.mockRejectedValue(apiError(code, message));
    render(<PreferencesScreen />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(text);
    expect(alert).not.toHaveTextContent(/NO_HOUSEHOLD|SESSION_EXPIRED|SIGNED_OUT/);
  });

  it("offers a retry when the network fails", async () => {
    const user = userEvent.setup();
    api.preferences.get.query.mockRejectedValueOnce(new TypeError("fetch failed"));
    render(<PreferencesScreen />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the server/i);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Measurement system" })).toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(
      <main>
        <PreferencesScreen />
      </main>,
    );
    await screen.findByRole("heading", { name: "Dislikes" });
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});
