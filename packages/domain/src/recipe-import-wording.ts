// Task 016: member-facing wording for recipe import refusals. One plain sentence per cause, shared by web
// and mobile. None contains input.
import { IMPORT_LIMITS } from "./recipe-import-select";
import { IMPORT_ATTRIBUTION_LIMITS, type BuildRefusal } from "./recipe-import-build";

export const IMPORT_NOTICE =
  "Imported as written. Not checked for allergens, nutrition, or food safety.";
export const IMPORT_RESPONSIBILITY =
  "Only import a recipe you created or have permission to store.";
/** One plain sentence per cause. None contains input; web and mobile show these words. */
export const IMPORT_WORDING: Readonly<Record<BuildRefusal["id"], string>> = {
  HYGIENE_CONTROL: "This contains a control character. Remove it and try again.",
  HYGIENE_SURROGATE: "This contains a broken character. Retype that part and try again.",
  HYGIENE_INVISIBLE:
    "This contains an invisible or direction-changing character. Retype that part.",
  HYGIENE_MARKUP:
    "This looks like web page code (a less-than sign followed by a letter). Reword it.",
  HYGIENE_SCHEME: "This contains a link-style word such as javascript: or data:. Reword it.",
  EMPTY: "Paste the recipe data first.",
  TOO_LARGE: "That is too large. Paste only the recipe data (at most 100 KB).",
  NOT_DATA_PAGE: "That looks like a web page. Paste only the recipe data, not the page.",
  NOT_DATA: "That is not recipe data. Paste the JSON of one recipe, starting with { or [.",
  NOT_JSON: "That is not valid recipe data.",
  TOO_DEEP: "That is nested too deeply to read. Paste only the Recipe object.",
  TOO_MUCH_DATA: "That contains too much unrelated data. Paste only the Recipe object.",
  FORBIDDEN_KEY: "That contains a field name that is not allowed.",
  TOO_MANY_GRAPH_MEMBERS: "That lists too many items. Paste only the Recipe object.",
  NO_RECIPE: "No recipe was found in that data.",
  MANY_RECIPES: "More than one recipe was found. Paste one recipe at a time.",
  ARRAY_NOT_SINGLE: "Paste a single recipe, not a list with other items.",
  GRAPH_IN_ARRAY: "That wraps the recipe in a list. Paste the Recipe object itself.",
  UNSUPPORTED_TYPE: "The recipe type is written in a form this import does not read.",
  TITLE_REQUIRED: "The recipe needs a name.",
  FIELD_TOO_LONG: "A value is too long.",
  NO_INGREDIENTS: "The recipe needs a list of ingredients.",
  TOO_MANY_INGREDIENTS: "The recipe has too many ingredients (at most 60).",
  INGREDIENT_INVALID: "An ingredient line could not be read.",
  INGREDIENT_TOO_LONG: "An ingredient line is too long.",
  NO_STEPS: "The recipe needs steps.",
  TOO_MANY_STEPS: "The recipe has too many steps (at most 40).",
  STEP_NO_TEXT: "A step has no readable text.",
  STEP_TOO_LONG: "A step is too long (at most 1,000 characters).",
  STEP_REF_SYNTAX: "A step contains text that looks like {i1}, which this app reserves. Reword it.",
  ATTESTATION_REQUIRED: "Say whether this is your own recipe or you have permission to import it.",
  SOURCE_TITLE_REQUIRED: "Enter where the recipe comes from.",
  NOTE_TOO_SHORT: "Describe your permission in 10 to 80 characters.",
  URL_INVALID:
    "The original address must start with http:// or https://, have no spaces, and be at most 120 characters.",
  SERVINGS_REQUIRED: "Enter the number of servings (a whole number from 1 to 100).",
  ATTRIBUTION_REQUIRED: "This recipe came from an import, so its source note has to stay.",
  TOO_MANY_REQUESTS: "Too many tries. Wait a minute and try again.",
  IMPORT_INVALID: "The recipe could not be saved as entered. Check the preview.",
  IMPORT_FAILED: "Something went wrong reading that. Nothing was saved.",
};

const FIELD_LABELS: Readonly<Record<string, { label: string; max?: number }>> = {
  title: { label: "Title", max: IMPORT_LIMITS.maxTitle },
  servings: { label: "Servings" },
  ingredient: { label: "Ingredient" },
  step: { label: "Step", max: IMPORT_LIMITS.maxStep },
  author: { label: "Author", max: IMPORT_ATTRIBUTION_LIMITS.author },
  url: { label: "Original address", max: IMPORT_ATTRIBUTION_LIMITS.url },
  sourceTitle: { label: "Source title", max: IMPORT_ATTRIBUTION_LIMITS.sourceTitle },
  permissionNote: { label: "Permission note", max: IMPORT_ATTRIBUTION_LIMITS.noteMax },
};

/** Wording plus where it happened, for example "An ingredient line is too long. (Ingredient 3)". */
export function describeImportRefusal(r: BuildRefusal): string {
  const known = r.field === undefined ? undefined : FIELD_LABELS[r.field];
  const label = known?.label ?? r.field;
  if (label === undefined) return IMPORT_WORDING[r.id];
  const where = r.index === undefined ? label : `${label} ${r.index}`;
  const limit =
    r.id === "FIELD_TOO_LONG" && known?.max !== undefined
      ? `, at most ${known.max} characters`
      : "";
  return `${IMPORT_WORDING[r.id]} (${where}${limit})`;
}
