// Task 016: attribution, the final recipe fields, and the member-facing wording for recipe import.
// Pure and deterministic. The attribution strings are built here and nowhere else. Every input is treated
// as untrusted: a value of the wrong type is a refusal, never a throw.
import { err, ok, type Result } from "./result";
import { normalizeImportText } from "./recipe-import-text";
import { readUrl, type ImportDraft } from "./recipe-import";
import { IMPORT_LIMITS, type ImportRefusalId } from "./recipe-import-select";

/** Provenance marker at the start of every imported attribution; `recipes.update` keeps it in place. */
export const IMPORT_MARKER = "Imported.";
export const IMPORT_OWN_LABEL = "My recipe";
export const IMPORT_NOTICE =
  "Imported as written. Not checked for allergens, nutrition, or food safety.";
export const IMPORT_RESPONSIBILITY =
  "Only import a recipe you created or have permission to store.";
/** Limits of the member-typed attribution parts, for counters in clients. */
export const IMPORT_ATTRIBUTION_LIMITS = {
  sourceTitle: 120,
  author: IMPORT_LIMITS.maxAuthor,
  url: IMPORT_LIMITS.maxUrl,
  noteMin: 10,
  noteMax: 80,
} as const;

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

/** Ids added by the build step and the API layer. */
export type ImportBuildRefusalId =
  | "ATTESTATION_REQUIRED"
  | "SOURCE_TITLE_REQUIRED"
  | "NOTE_TOO_SHORT"
  | "URL_INVALID"
  | "SERVINGS_REQUIRED"
  | "ATTRIBUTION_REQUIRED"
  | "TOO_MANY_REQUESTS"
  | "IMPORT_INVALID"
  | "IMPORT_FAILED";

/** A refusal from any import step. Never holds input text. */
export interface BuildRefusal {
  id: ImportRefusalId | ImportBuildRefusalId;
  field?: string;
  index?: number;
}

export const hasImportMarker = (attribution: string | null | undefined): boolean =>
  typeof attribution === "string" && attribution.startsWith(IMPORT_MARKER);

const fail = (id: BuildRefusal["id"], field?: string): BuildRefusal => ({
  id,
  ...(field === undefined ? {} : { field }),
});

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
/** An own property read as text; anything else (missing, inherited, wrong type) is undefined. */
const text = (o: Record<string, unknown>, key: string): string | undefined => {
  const v = Object.hasOwn(o, key) ? o[key] : undefined;
  return typeof v === "string" ? v : undefined;
};

function normalized(raw: string | undefined, name: string): Result<string, BuildRefusal> {
  const n = normalizeImportText(raw ?? "");
  return n.ok ? ok(n.value) : err(fail(n.error, name));
}

function bounded(
  raw: string | undefined,
  name: string,
  min: number,
  max: number,
  tooShort: BuildRefusal["id"],
): Result<string, BuildRefusal> {
  const n = normalized(raw, name);
  if (!n.ok) return n;
  if (n.value.length < min) return err(fail(tooShort, name));
  if (n.value.length > max) return err(fail("FIELD_TOO_LONG", name));
  return n;
}

/** Builds the stored source fields. The worst case is exactly 290 of the 300 allowed characters. */
export function composeImportAttribution(a: unknown): Result<ImportAttribution, BuildRefusal> {
  if (!isRecord(a)) return err(fail("ATTESTATION_REQUIRED"));
  const kind = text(a, "kind");
  if (kind === "own") {
    return ok({
      sourceLabel: IMPORT_OWN_LABEL,
      sourceAttribution: `${IMPORT_MARKER} Confirmed by the member as their own recipe.`,
    });
  }
  if (kind !== "permission") return err(fail("ATTESTATION_REQUIRED"));
  const limits = IMPORT_ATTRIBUTION_LIMITS;
  const title = bounded(
    text(a, "sourceTitle"),
    "sourceTitle",
    1,
    limits.sourceTitle,
    "SOURCE_TITLE_REQUIRED",
  );
  if (!title.ok) return title;
  const note = bounded(
    text(a, "permissionNote"),
    "permissionNote",
    limits.noteMin,
    limits.noteMax,
    "NOTE_TOO_SHORT",
  );
  if (!note.ok) return note;
  const author = normalized(text(a, "author"), "author");
  if (!author.ok) return author;
  if (author.value.length > limits.author) return err(fail("FIELD_TOO_LONG", "author"));
  const url = normalized(text(a, "url"), "url");
  if (!url.ok) return url;
  if (url.value !== "" && (url.value !== text(a, "url") || readUrl(url.value) === null)) {
    return err(fail("URL_INVALID", "url"));
  }
  const parts = [IMPORT_MARKER];
  if (author.value) parts.push(`By ${author.value}.`);
  if (url.value) parts.push(`Original: ${url.value}.`);
  // One trailing period is dropped so the sentence does not end in two.
  parts.push(`Permission: ${note.value.replace(/\.$/, "")}.`);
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
  edits: { title?: unknown; servings?: unknown },
  attribution: ImportAttribution | null | undefined,
): Result<ImportRecipeContent, BuildRefusal> {
  if (!attribution) return err(fail("ATTESTATION_REQUIRED"));
  let title = draft.title;
  if (edits.title !== undefined && edits.title !== null) {
    if (typeof edits.title !== "string") return err(fail("TITLE_REQUIRED", "title"));
    const t = bounded(edits.title, "title", 1, IMPORT_LIMITS.maxTitle, "TITLE_REQUIRED");
    if (!t.ok) return t;
    title = t.value;
  }
  const servings = edits.servings ?? draft.servings;
  if (
    typeof servings !== "number" ||
    !Number.isInteger(servings) ||
    servings < 1 ||
    servings > 100
  ) {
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
