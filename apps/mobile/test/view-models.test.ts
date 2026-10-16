import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { hiddenCountLabel } from "@smartpantry/domain";
import goldens from "./fixtures/parity-goldens.json";
import { pantryFixture, shoppingFixtures, suggestionsFixtures } from "./fixtures/parity";
import { PANTRY_EMPTY, pantryRows } from "../src/features/pantry/view-model";
import { SHOPPING_EMPTY, shoppingRows } from "../src/features/shopping/view-model";
import {
  EMPTY_PANTRY_BANNER,
  NO_MATCH,
  suggestionsViewModel,
} from "../src/features/suggestions/view-model";
import type { SuggestionsResult } from "../src/api/allowed-api";

describe("AC24 parity with the web (goldens produced by rendering the web components)", () => {
  it("pantry rows equal the web rows line for line, in API order", () => {
    expect(pantryRows(pantryFixture).map((r) => r.lines)).toEqual(goldens.pantry);
  });
  it("suggestion rows equal the web rows line for line", () => {
    for (const [name, result] of Object.entries(suggestionsFixtures)) {
      const golden = goldens.suggestions[name as keyof typeof goldens.suggestions];
      expect(suggestionsViewModel(result).rows.map((r) => r.lines)).toEqual(golden.rows);
    }
  });
  it("suggestion notices use the web's domain wording (deliberate mobile differences listed in the task file)", () => {
    const g = goldens.suggestions;
    const vm = suggestionsViewModel(suggestionsFixtures.exclusions);
    expect(vm.intro).toBe(g.base.notes[0]);
    expect(vm.equipmentNote).toBe(g.base.notes[1]);
    // The web note is the prefix; mobile adds that exclusions are changed on the web.
    expect(vm.exclusion!.note.startsWith(g.exclusions.notes[3]!)).toBe(true);
    expect(g.exclusions.notes[2]).toContain(hiddenCountLabel(1));
    expect(vm.equipmentHiddenLine).toBe(hiddenCountLabel(1));
    const none = suggestionsViewModel(suggestionsFixtures.exclusionsNoneHidden);
    expect(g.exclusionsNoneHidden.notes).toContain(none.exclusion!.hiddenLine);
  });
  it("shopping rows equal the web rows apart from the added Checked / Not checked text line", () => {
    for (const [name, result] of Object.entries(shoppingFixtures)) {
      const golden = goldens.shopping[name as keyof typeof goldens.shopping] as string[][];
      const rows = shoppingRows(result).map((r) => {
        const lines = r.lines.filter((l) => l !== "Checked" && l !== "Not checked");
        return r.checked ? [`${lines[0]} (checked off)`, ...lines.slice(1)] : lines;
      });
      expect(rows).toEqual(golden);
    }
  });
});

describe("pantry view model (AC13, AC14)", () => {
  it("shows what the web row shows and nothing else (no storage location)", () => {
    const rows = pantryRows(pantryFixture);
    expect(rows[0]!.lines).toContain("Package size: 5 lb");
    expect(rows[1]!.lines.join(" ")).toContain("Not linked to an ingredient.");
    expect(rows[0]!.lines.join(" ")).toContain("Expires 2026-12-01.");
    expect(rows[0]!.lines.join(" ")).toContain("Note: Bulk bin");
    expect(rows.flatMap((r) => r.lines).join(" ")).not.toMatch(/Pantry\b.*location/i);
    expect(rows[0]!.label).toBe(rows[0]!.lines.join(". "));
  });
  it("an empty pantry has no rows and the exact guidance", () => {
    expect(pantryRows([])).toEqual([]);
    expect(PANTRY_EMPTY).toBe(
      "Your pantry is empty. Add items on the web; this app cannot add them yet.",
    );
  });
});

describe("suggestions view model (AC15, AC15a, AC16)", () => {
  it("keeps the API order: a reversed-score fixture is not re-sorted", () => {
    const base = suggestionsFixtures.base;
    const reversed = {
      ...base,
      suggestions: [...base.suggestions].sort((a, b) => a.scorePercent - b.scorePercent),
    };
    expect(suggestionsViewModel(reversed).rows.map((r) => r.id)).toEqual(
      reversed.suggestions.map((s) => s.recipeId),
    );
    expect(suggestionsViewModel(reversed).rows[0]!.id).toBe("r2");
  });
  it("AC15a: exclusion notice, hidden count and the not-a-safety-guarantee sentence; equipment-hidden count", () => {
    const vm = suggestionsViewModel(suggestionsFixtures.exclusions);
    expect(vm.exclusion!.note).toMatch(/not a safety guarantee/);
    expect(vm.exclusion!.note).toMatch(/Change your exclusions on the web/);
    expect(vm.exclusion!.hiddenLine).toBe("3 recipes are hidden by your exclusions.");
    expect(vm.equipmentHiddenLine).toBe(hiddenCountLabel(1));
  });
  it("AC15a fixtures cover exclusionCount above zero with hiddenCount zero and above zero", () => {
    const zero = suggestionsViewModel(suggestionsFixtures.exclusionsNoneHidden);
    expect(zero.exclusion!.hiddenLine).toBe("No recipes are hidden right now.");
    const one = suggestionsViewModel({
      ...suggestionsFixtures.exclusions,
      hiddenCount: 1,
    } as SuggestionsResult);
    expect(one.exclusion!.hiddenLine).toBe("1 recipe is hidden by your exclusions.");
  });
  it("shows no exclusion notice when there are no exclusions, and no reveal list", () => {
    const vm = suggestionsViewModel(suggestionsFixtures.base);
    expect(vm.exclusion).toBeNull();
    expect(vm.equipmentHiddenLine).toBeNull();
    expect(Object.keys(vm)).not.toContain("hidden");
  });
  it("AC16: empty pantry banner sits above the API's list, which still renders; an empty result is No recipes match yet", () => {
    const withRows = suggestionsViewModel({
      ...suggestionsFixtures.base,
      pantryItemCount: 0,
    } as SuggestionsResult);
    expect(withRows.emptyPantryBanner).toBe(EMPTY_PANTRY_BANNER);
    expect(withRows.rows).toHaveLength(2);
    expect(withRows.empty).toBeNull();
    const none = suggestionsViewModel(suggestionsFixtures.emptyPantry);
    expect(none.empty).toBe(NO_MATCH);
    expect(none.emptyPantryBanner).toBe(EMPTY_PANTRY_BANNER);
  });
  it("marks tags author-supplied and curated vs own recipes", () => {
    const rows = suggestionsViewModel(suggestionsFixtures.base).rows;
    expect(rows[0]!.lines[2]).toContain("(author-supplied)");
    expect(rows[0]!.lines[2]).toContain("internal prototype recipe");
    expect(rows[1]!.lines[2]).toContain("your recipe");
    expect(rows[1]!.lines[2]).toContain("time not given");
  });
});

describe("shopping view model (AC17)", () => {
  it("uses the list's measurement system for amounts", () => {
    expect(shoppingRows(shoppingFixtures.us)[0]!.lines[0]).toBe("Flour — 16 oz");
    expect(shoppingRows(shoppingFixtures.metric)[0]!.lines[0]).toBe("Sugar — 200 g");
  });
  it("shows checked state as text and the sources and edited note", () => {
    const rows = shoppingRows(shoppingFixtures.us);
    expect(rows[3]!.lines).toContain("Checked");
    expect(rows[0]!.lines).toContain("Not checked");
    expect(rows[2]!.lines.join(" ")).toContain("you edited this amount");
    expect(rows[1]!.lines).toContain("You edited this item");
  });
  it("keeps API order (open before checked) and has the empty text", () => {
    expect(shoppingRows(shoppingFixtures.us).map((r) => r.checked)).toEqual([
      false,
      false,
      false,
      true,
    ]);
    expect(shoppingRows(shoppingFixtures.empty)).toEqual([]);
    expect(SHOPPING_EMPTY).toBe("Your shopping list is empty. Build it from a recipe on the web.");
  });
});

describe("AC22: no business rule in the view models", () => {
  const dir = join(__dirname, "..", "src", "features");
  const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) =>
    /view-model\.ts$/.test(f),
  );
  it("finds the three view models", () => expect(files).toHaveLength(3));
  it("imports no decimal library and does no arithmetic on amounts or scores", () => {
    for (const f of files) {
      const text = readFileSync(join(dir, f), "utf8");
      expect(text).not.toMatch(/decimal\.js/);
      expect(text).not.toMatch(/\.sort\(|\.filter\(\s*\(?\w+\)?\s*=>\s*\w+\.score/);
      expect(text).not.toMatch(/parseFloat|Number\(|Math\./);
    }
  });
});
