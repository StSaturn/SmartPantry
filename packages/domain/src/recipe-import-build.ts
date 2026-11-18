// Task 016: attribution, the final recipe fields, and the member-facing wording for recipe import.
// Pure and deterministic. The attribution strings are built here and nowhere else.
import { err, ok, type Result } from "./result";
import { normalizeImportText } from "./recipe-import-text";
import { readUrl, type ImportDraft } from "./recipe-import";
import { IMPORT_LIMITS, type ImportRefusal, type ImportRefusalId } from "./recipe-import-select";

/** Provenance marker at the start of every imported attribution; `recipes.update` keeps it in place. */
export const IMPORT_MARKER = "Imported.";
export const IMPORT_OWN_LABEL = "My recipe";
export const IMPORT_NOTICE =
  "Imported as written. Not checked for allergens, nutrition, or food safety.";
export const IMPORT_RESPONSIBILITY =
  "Only import a recipe you created or have permission to store.";
export const IMPORT_LIMITS_ATTRIBUTION = { sourceTitle: 120, noteMin: 10, noteMax: 80 } as const;

export type ImportAttestation =
  | { kind: "own" }
  | {
      kind: "permission";
      sourceTitle: string;
      author?: string | null;
      url?: string | null;
      permissionNote: string;
    };

export interface ImportAttribution {
  sourceLabel: string;
  sourceAttribution: string;
}

export const hasImportMarker = (attribution: string | null | undefined): boolean =>
  typeof attribution === "string" && attribution.startsWith(IMPORT_MARKER);

const fail = (id: ImportRefusalId | ExtraId, field?: string): ImportRefusal =>
  ({ id, ...(field === undefined ? {} : { field }) }) as ImportRefusal;

function field(
  raw: string | null | undefined,
  name: string,
  min: number,
  max: number,
  tooShort: ImportRefusalId | ExtraId,
): Result<string, ImportRefusal> {
  const n = normalizeImportText(raw ?? "");
  if (!n.ok) return err(fail(n.error, name));
  if (n.value.length < min) return err(fail(tooShort, name));
  if (n.value.length > max) return err(fail("FIELD_TOO_LONG", name));
  return ok(n.value);
}

/** Builds the stored source fields. The worst case is exactly 290 of the 300 allowed characters. */
export function composeImportAttribution(
  a: ImportAttestation | null | undefined,
): Result<ImportAttribution, ImportRefusal> {
  if (!a) return err(fail("ATTESTATION_REQUIRED"));
  if (a.kind === "own") {
    return ok({
      sourceLabel: IMPORT_OWN_LABEL,
      sourceAttribution: `${IMPORT_MARKER} Confirmed by the member as their own recipe.`,
    });
  }
  const title = field(
    a.sourceTitle,
    "sourceTitle",
    1,
    IMPORT_LIMITS_ATTRIBUTION.sourceTitle,
    "SOURCE_TITLE_REQUIRED",
  );
  if (!title.ok) return title;
  const note = field(
    a.permissionNote,
    "permissionNote",
    IMPORT_LIMITS_ATTRIBUTION.noteMin,
    IMPORT_LIMITS_ATTRIBUTION.noteMax,
    "NOTE_TOO_SHORT",
  );
  if (!note.ok) return note;
  let author = "";
  if (a.author && a.author.trim() !== "") {
    const r = field(a.author, "author", 1, IMPORT_LIMITS.maxAuthor, "SOURCE_TITLE_REQUIRED");
    if (!r.ok) return r;
    author = r.value;
  }
  let url = "";
  if (a.url && a.url.trim() !== "") {
    const checked = readUrl(a.url);
    if (checked === null) return err(fail("URL_INVALID", "url"));
    url = checked;
  }
  const parts = [IMPORT_MARKER];
  if (author) parts.push(`By ${author}.`);
  if (url) parts.push(`Original: ${url}.`);
  parts.push(`Permission: ${note.value}.`);
  return ok({ sourceLabel: title.value, sourceAttribution: parts.join(" ") });
}

/** The fields `recipeContentInput` expects, with everything import never fills left empty. */
export interface ImportRecipeContent {
  title: string;
  description: null;
  baseServings: number;
  prepMinutes: number | null;
  cookMinutes: number | null;
  toolsNote: null;
  sourceLabel: string;
  sourceAttribution: string;
  dietaryTags: [];
  ingredients: Array<{ amount: string; name: string }>;
  steps: string[];
}

/** Applies the member's title and servings edits and attaches the attribution. */
export function buildImportRecipe(
  draft: ImportDraft,
  edits: { title?: string | null; servings?: number | null },
  attribution: ImportAttribution,
): Result<ImportRecipeContent, ImportRefusal> {
  let title = draft.title;
  if (edits.title !== undefined && edits.title !== null) {
    const t = field(edits.title, "title", 1, IMPORT_LIMITS.maxTitle, "TITLE_REQUIRED");
    if (!t.ok) return t;
    title = t.value;
  }
  const servings = edits.servings ?? draft.servings;
  if (servings === null || !Number.isInteger(servings) || servings < 1 || servings > 100) {
    return err(fail("SERVINGS_REQUIRED", "servings"));
  }
  return ok({
    title,
    description: null,
    baseServings: servings,
    prepMinutes: draft.prepMinutes,
    cookMinutes: draft.cookMinutes,
    toolsNote: null,
    sourceLabel: attribution.sourceLabel,
    sourceAttribution: attribution.sourceAttribution,
    dietaryTags: [],
    ingredients: draft.lines.map((l) => ({ amount: l.amount, name: l.name })),
    steps: [...draft.steps],
  });
}

/** Ids added by the build step and the API layer. */
export type ExtraId =
  | "ATTESTATION_REQUIRED"
  | "SOURCE_TITLE_REQUIRED"
  | "NOTE_TOO_SHORT"
  | "URL_INVALID"
  | "SERVINGS_REQUIRED"
  | "ATTRIBUTION_REQUIRED"
  | "TOO_MANY_REQUESTS"
  | "IMPORT_INVALID"
  | "IMPORT_FAILED";

/** One plain sentence per cause. None contains input; web and mobile show these words. */
export const IMPORT_WORDING: Readonly<Record<ImportRefusalId | ExtraId, string>> = {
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
  URL_INVALID: "The original address must start with http:// or https:// and have no spaces.",
  SERVINGS_REQUIRED: "Enter the number of servings (a whole number from 1 to 100).",
  ATTRIBUTION_REQUIRED: "This recipe came from an import, so its source note has to stay.",
  TOO_MANY_REQUESTS: "Too many tries. Wait a minute and try again.",
  IMPORT_INVALID: "The recipe could not be saved as entered. Check the preview.",
  IMPORT_FAILED: "Something went wrong reading that. Nothing was saved.",
};

/** Wording plus where it happened, for example "An ingredient line is too long. (ingredient 3)". */
export function describeImportRefusal(r: {
  id: ImportRefusalId | ExtraId;
  field?: string;
  index?: number;
}): string {
  const where =
    r.field === undefined
      ? ""
      : r.index === undefined
        ? ` (${r.field})`
        : ` (${r.field} ${r.index})`;
  return `${IMPORT_WORDING[r.id]}${where}`;
}
