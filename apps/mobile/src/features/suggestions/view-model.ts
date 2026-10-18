import {
  DIETARY_TAG_LABELS,
  EQUIPMENT_DISCLAIMER,
  EQUIPMENT_UNREVIEWED_NOTE,
  describeEquipment,
  hiddenCountLabel,
} from "@smartpantry/domain";
import type { SuggestionsResult } from "../../api/allowed-api";
import type { RowViewModel } from "../pantry/view-model";

export const SUGGESTIONS_LOADING = "Finding recipes…";
export const SUGGESTIONS_INTRO =
  "Recipes are ranked by how much of each one you already have. Substitutions are not included yet.";
export const EMPTY_PANTRY_BANNER =
  "Your pantry is empty, so every ingredient shows as missing. Add items on the web to get useful matches.";
export const NO_MATCH = "No recipes match yet.";
export const EXCLUSION_NOTE =
  "Recipes that list an ingredient matching one of your exclusions are hidden. This uses ingredient names only. It cannot see ingredients inside other ingredients (for example wheat in flour or soy sauce) and is not a safety guarantee, so always check labels. Change your exclusions on the web.";

export interface SuggestionsViewModel {
  intro: string;
  equipmentNote: string;
  emptyPantryBanner: string | null;
  exclusion: { note: string; hiddenLine: string } | null;
  equipmentHiddenLine: string | null;
  empty: string | null;
  rows: RowViewModel[];
}

/** Rows and notices in the API's order. No ranking, filtering, or matching happens here (AC22). */
export function suggestionsViewModel(r: SuggestionsResult): SuggestionsViewModel {
  const unreviewed =
    r.suggestions.some((s) => s.equipmentUnreviewed) || r.equipmentHidden.some((h) => h.unreviewed);
  const rows = r.suggestions.map((s) => {
    const lines = [
      `${s.title}`,
      `${s.scorePercent}% match. ${s.summary}`,
      `For ${s.servings} servings · ${s.timeGiven ? `${s.totalMinutes} minutes` : "time not given"}${
        s.visibility === "curated" ? " · internal prototype recipe" : " · your recipe"
      }${
        s.dietaryTags.length > 0
          ? ` · ${s.dietaryTags.map((t) => DIETARY_TAG_LABELS[t]).join(", ")} (author-supplied)`
          : ""
      }`,
    ];
    const equipment = describeEquipment(s.equipment);
    if (equipment.length > 0) lines.push(`Equipment: ${equipment.join("; ")}.`);
    if (s.dislikedIngredients.length > 0) {
      lines.push(
        `Lowered because it includes something you dislike: ${s.dislikedIngredients.join(", ")}.`,
      );
    }
    return { id: s.recipeId, lines, label: lines.join(". ") };
  });
  return {
    intro: SUGGESTIONS_INTRO,
    equipmentNote: `${EQUIPMENT_DISCLAIMER}${unreviewed ? ` ${EQUIPMENT_UNREVIEWED_NOTE}` : ""}`,
    emptyPantryBanner: r.pantryItemCount === 0 ? EMPTY_PANTRY_BANNER : null,
    exclusion:
      r.exclusionCount > 0
        ? {
            note: EXCLUSION_NOTE,
            hiddenLine:
              r.hiddenCount > 0
                ? `${r.hiddenCount} ${r.hiddenCount === 1 ? "recipe is" : "recipes are"} hidden by your exclusions.`
                : "No recipes are hidden right now.",
          }
        : null,
    equipmentHiddenLine:
      r.equipmentHiddenCount > 0 ? hiddenCountLabel(r.equipmentHiddenCount) : null,
    empty: rows.length === 0 ? NO_MATCH : null,
    rows,
  };
}
