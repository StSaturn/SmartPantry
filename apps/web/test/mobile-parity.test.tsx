// @vitest-environment jsdom
// Task 012 AC24 / Q6: renders the web components with the shared fixtures and checks the text against
// the committed goldens that the mobile view-model tests also assert. Regenerate with UPDATE_PARITY=1.
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  pantryFixture,
  shoppingFixtures,
  suggestionsFixtures,
} from "../../mobile/test/fixtures/parity";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
const api = vi.hoisted(() => ({
  pantry: { list: { query: vi.fn() } },
  storage: { list: { query: vi.fn() } },
  ingredients: { list: { query: vi.fn() } },
  suggestions: { list: { query: vi.fn() } },
  shopping: { get: { query: vi.fn() } },
}));
vi.mock("@/lib/trpc-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/trpc-client")>("@/lib/trpc-client");
  return { ...actual, api };
});

import { CookTonight } from "@/components/cook-tonight";
import { PantryScreen } from "@/components/pantry-screen";
import { ShoppingListScreen } from "@/components/shopping-list-screen";

// Vitest runs with apps/web as the working directory.
const GOLDEN_URL = resolve(process.cwd(), "../mobile/test/fixtures/parity-goldens.json");
const norm = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
afterEach(cleanup);

const rendered: Record<string, unknown> = {};

describe("web output for the shared fixtures", () => {
  it("pantry rows", async () => {
    api.pantry.list.query.mockResolvedValue(pantryFixture);
    api.storage.list.query.mockResolvedValue([{ id: "l1", kind: "pantry", name: "Pantry" }]);
    api.ingredients.list.query.mockResolvedValue([]);
    render(<PantryScreen />);
    const first = await screen.findByText("Flour");
    const rows = first.closest("ul")!.querySelectorAll(":scope > li");
    rendered.pantry = [...rows].map((li) =>
      [...li.querySelectorAll(":scope > div")]
        .filter((d) => d.getAttribute("role") !== "group")
        .map((d) => norm(d.textContent)),
    );
    expect((rendered.pantry as string[][]).length).toBe(pantryFixture.length);
  });

  it("suggestions rows and notices", async () => {
    const out: Record<string, unknown> = {};
    for (const [name, result] of Object.entries(suggestionsFixtures)) {
      cleanup();
      api.suggestions.list.query.mockResolvedValue(result);
      render(<CookTonight />);
      await screen.findByText(/Substitutions are not included yet/);
      await vi.waitFor(() => expect(screen.queryByText(/Finding recipes/)).toBeNull());
      const list = screen.queryByRole("list", { name: "Recipes ranked by pantry match" });
      const paragraphs = [...document.querySelectorAll("p")].map((p) => norm(p.textContent));
      out[name] = {
        rows: list
          ? [...within(list).getAllByRole("listitem")].map((li) => [
              norm(li.querySelector("h2")?.textContent),
              ...[...li.querySelectorAll("p")].map((p) => norm(p.textContent)),
            ])
          : [],
        notes: paragraphs.filter((p) =>
          /exclusions are hidden|pantry is empty|No recipes|hidden by your|^Sorry|no recipes are hidden|Recipes are ranked|equipment/i.test(
            p,
          ),
        ),
      };
    }
    rendered.suggestions = out;
  });

  it("shopping rows", async () => {
    const out: Record<string, unknown> = {};
    for (const [name, result] of Object.entries(shoppingFixtures)) {
      cleanup();
      api.shopping.get.query.mockResolvedValue(result);
      render(<ShoppingListScreen />);
      await vi.waitFor(() => expect(screen.queryByText(/Loading/)).toBeNull());
      out[name] = [...document.querySelectorAll("li.banner")].map((li) => {
        const label = li.querySelector("label");
        return [
          norm(label?.textContent),
          ...[...li.querySelectorAll(":scope > div.hint")].map((d) => norm(d.textContent)),
        ];
      });
    }
    rendered.shopping = out;
  });

  it("matches the committed goldens", () => {
    if (process.env.UPDATE_PARITY === "1") {
      writeFileSync(GOLDEN_URL, `${JSON.stringify(rendered, null, 2)}\n`);
    }
    expect(rendered).toEqual(JSON.parse(readFileSync(GOLDEN_URL, "utf8")));
  });
});
