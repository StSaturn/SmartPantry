// Task 016: parses pasted Schema.org Recipe JSON-LD into an import draft. Pure and deterministic: no I/O,
// no clock, no network. The structural checks live in recipe-import-select.ts; this module maps the fields.
import { err, ok, type Result } from "./result";
import { normalizeImportText } from "./recipe-import-text";
import { splitIngredientLine } from "./recipe-import-split";
import {
  IMPORT_LIMITS,
  fail,
  isObj,
  own,
  selectImportRecipe,
  type ImportOptions,
  type ImportRefusal,
  type ImportRefusalId,
  type Json,
} from "./recipe-import-select";

export interface ImportLine {
  amount: string;
  name: string;
  amountRead: boolean;
}

export interface ImportDraft {
  title: string;
  /** A whole number 1 to 100, or null when the data gave none the member can rely on. */
  servings: number | null;
  prepMinutes: number | null;
  cookMinutes: number | null;
  lines: ImportLine[];
  steps: string[];
  author: string | null;
  url: string | null;
  notes: {
    droppedDuration: boolean;
    droppedUrl: boolean;
    /** Allow-listed field names that were present and not imported. */
    ignored: string[];
    /** Count of other present keys that were not imported; never named. */
    otherCount: number;
  };
}

const IGNORED_NAMES = [
  "image",
  "video",
  "description",
  "aggregateRating",
  "review",
  "comment",
  "nutrition",
  "suitableForDiet",
  "keywords",
  "recipeCategory",
  "recipeCuisine",
  "publisher",
  "datePublished",
  "thumbnailUrl",
  "totalTime",
] as const;
const MAPPED_KEYS = new Set([
  "@context",
  "@type",
  "@id",
  "name",
  "recipeYield",
  "prepTime",
  "cookTime",
  "recipeIngredient",
  "recipeInstructions",
  "author",
  "url",
  "mainEntityOfPage",
]);
/** One stored string: pre-limit, hygiene, then the field limit. */
function clean(
  raw: string,
  field: string,
  index: number | undefined,
  max: number,
  tooLong: ImportRefusalId = "FIELD_TOO_LONG",
  pre: number = IMPORT_LIMITS.maxString,
): Result<string, ImportRefusal> {
  if (raw.length > pre) return err(fail(tooLong, field, index));
  const n = normalizeImportText(raw);
  if (!n.ok) return err(fail(n.error, field, index));
  if (n.value.length > max) return err(fail(tooLong, field, index));
  return ok(n.value);
}

/** A string, or the first string of an array. */
const firstString = (v: Json): string | null => {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.find((x): x is string => typeof x === "string") ?? null;
  return null;
};

function readServings(v: Json): number | null {
  const first = Array.isArray(v)
    ? v.find((x) => typeof x === "string" || typeof x === "number")
    : v;
  if (typeof first === "number") {
    return Number.isInteger(first) && first >= 1 && first <= 100 ? first : null;
  }
  if (typeof first !== "string") return null;
  const m = /^\s*(\d{1,3})(?![\d.,/\-–—])/.exec(first);
  const n = m?.[1] === undefined ? NaN : Number(m[1]);
  return n >= 1 && n <= 100 ? n : null;
}

/** Hours and minutes only; null when absent, "bad" when present but not usable. */
function readDuration(v: Json): number | null | "bad" {
  if (v === undefined) return null;
  if (typeof v !== "string") return "bad";
  const m = /^PT(?:(\d{1,3})H)?(?:(\d{1,4})M)?$/.exec(v);
  if (!m || (m[1] === undefined && m[2] === undefined)) return "bad";
  const minutes = Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0);
  return minutes <= 1440 ? minutes : "bad";
}

function readAuthor(v: Json): Result<string | null, ImportRefusal> {
  const first = Array.isArray(v) ? v.find((x) => typeof x === "string" || isObj(x)) : v;
  const raw =
    typeof first === "string" ? first : isObj(first) ? firstString(own(first, "name")) : null;
  if (raw === null || raw.length > IMPORT_LIMITS.maxString) return ok(null);
  const n = normalizeImportText(raw);
  if (!n.ok) return err(fail(n.error, "author"));
  return ok(n.value === "" || n.value.length > IMPORT_LIMITS.maxAuthor ? null : n.value);
}

/** An http or https address with a host, no credentials, no spaces, at most 120 characters; else null. */
export function readUrl(v: Json): string | null {
  if (typeof v !== "string") return null;
  // No whitespace anywhere (a padded address is refused, not trimmed) and a host right after the scheme.
  const s = v;
  if (s.length > IMPORT_LIMITS.maxUrl || /\s/.test(s) || !/^https?:\/\/[^/\s]/i.test(s))
    return null;
  try {
    const u = new URL(s);
    if (u.host === "" || u.username !== "" || u.password !== "") return null;
  } catch {
    return null;
  }
  const n = normalizeImportText(s);
  return n.ok && n.value === s ? s : null;
}

function readSteps(instructions: Json): Result<string[], ImportRefusal> {
  const raw: string[] = [];
  const push = (s: string): ImportRefusal | null => {
    raw.push(s);
    return raw.length > IMPORT_LIMITS.maxSteps ? fail("TOO_MANY_STEPS", "step") : null;
  };
  const fromItem = (item: Json): ImportRefusal | null => {
    if (typeof item === "string") return push(item);
    if (isObj(item)) {
      const text = own(item, "text");
      if (typeof text === "string") return push(text);
    }
    return fail("STEP_NO_TEXT", "step", raw.length + 1);
  };
  if (typeof instructions === "string") {
    if (instructions.length > IMPORT_LIMITS.maxInstructionBlob) {
      return err(fail("FIELD_TOO_LONG", "step"));
    }
    for (const line of instructions.split(/\r?\n/)) {
      if (line.trim() === "") continue;
      const problem = push(line);
      if (problem) return err(problem);
    }
  } else if (Array.isArray(instructions)) {
    for (const item of instructions) {
      const section = isObj(item) ? own(item, "itemListElement") : undefined;
      // A section is only a container; one that also carries text is ambiguous and refused.
      if (isObj(item) && Array.isArray(section) && own(item, "text") !== undefined) {
        return err(fail("STEP_NO_TEXT", "step", raw.length + 1));
      }
      const parts = Array.isArray(section) ? section : [item];
      for (const part of parts) {
        const problem = fromItem(part);
        if (problem) return err(problem);
      }
    }
  }
  if (raw.length === 0) return err(fail("NO_STEPS", "step"));
  const steps: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const c = clean(raw[i] ?? "", "step", i + 1, IMPORT_LIMITS.maxStep, "STEP_TOO_LONG");
    if (!c.ok) return c;
    if (c.value === "") return err(fail("STEP_NO_TEXT", "step", i + 1));
    if (/\{i\d+\}/.test(c.value)) return err(fail("STEP_REF_SYNTAX", "step", i + 1));
    steps.push(c.value);
  }
  return ok(steps);
}

function readLines(v: Json): Result<ImportLine[], ImportRefusal> {
  if (!Array.isArray(v) || v.length === 0) return err(fail("NO_INGREDIENTS", "ingredient"));
  if (v.length > IMPORT_LIMITS.maxIngredients)
    return err(fail("TOO_MANY_INGREDIENTS", "ingredient"));
  const lines: ImportLine[] = [];
  for (let i = 0; i < v.length; i++) {
    const item = v[i];
    if (typeof item !== "string") return err(fail("INGREDIENT_INVALID", "ingredient", i + 1));
    const c = clean(item, "ingredient", i + 1, IMPORT_LIMITS.maxString, "INGREDIENT_TOO_LONG");
    if (!c.ok) return c;
    if (c.value === "") return err(fail("INGREDIENT_INVALID", "ingredient", i + 1));
    const line = splitIngredientLine(c.value);
    if (line.amount.length > IMPORT_LIMITS.maxAmount || line.name.length > IMPORT_LIMITS.maxName) {
      return err(fail("INGREDIENT_TOO_LONG", "ingredient", i + 1));
    }
    lines.push(line);
  }
  return ok(lines);
}

/** Parses pasted text into an import draft: the structural checks, then the field map. */
export function parseRecipeImport(
  text: string,
  opts: ImportOptions = {},
): Result<ImportDraft, ImportRefusal> {
  const selected = selectImportRecipe(text, opts);
  if (!selected.ok) return selected;
  const recipe = selected.value;

  const rawTitle = firstString(own(recipe, "name"));
  if (rawTitle === null) return err(fail("TITLE_REQUIRED", "title"));
  const title = clean(rawTitle, "title", undefined, IMPORT_LIMITS.maxTitle);
  if (!title.ok) return title;
  if (title.value === "") return err(fail("TITLE_REQUIRED", "title"));

  const lines = readLines(own(recipe, "recipeIngredient"));
  if (!lines.ok) return lines;
  const steps = readSteps(own(recipe, "recipeInstructions"));
  if (!steps.ok) return steps;
  const author = readAuthor(own(recipe, "author"));
  if (!author.ok) return author;

  const prep = readDuration(own(recipe, "prepTime"));
  const cook = readDuration(own(recipe, "cookTime"));
  const url = readUrl(own(recipe, "url")) ?? readUrl(own(recipe, "mainEntityOfPage"));
  const urlPresent =
    own(recipe, "url") !== undefined || own(recipe, "mainEntityOfPage") !== undefined;

  const keys = Object.keys(recipe);
  const ignored = IGNORED_NAMES.filter((name) => keys.includes(name));
  const otherCount = keys.filter(
    (k) => !MAPPED_KEYS.has(k) && !(IGNORED_NAMES as readonly string[]).includes(k),
  ).length;

  return ok({
    title: title.value,
    servings: readServings(own(recipe, "recipeYield")),
    prepMinutes: prep === "bad" ? null : prep,
    cookMinutes: cook === "bad" ? null : cook,
    lines: lines.value,
    steps: steps.value,
    author: author.value,
    url,
    notes: {
      droppedDuration: prep === "bad" || cook === "bad",
      droppedUrl: urlPresent && url === null,
      ignored: [...ignored],
      otherCount,
    },
  });
}
