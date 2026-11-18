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
      author?: string | null | undefined;
      url?: string | null | undefined;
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
