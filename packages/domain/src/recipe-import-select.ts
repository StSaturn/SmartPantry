// Task 016: finds the one Recipe in pasted Schema.org JSON-LD, under the size, depth, and node limits. Pure and deterministic: no I/O,
// no clock, no network. Order of checks and limits are fixed by the Task 016 Specification and never echo
// any part of the input in a refusal.
import { err, ok, type Result } from "./result";
import type { HygieneRefusal } from "./recipe-import-text";

export const IMPORT_LIMITS = {
  maxBytes: 102_400,
  maxDepth: 10,
  maxNodes: 5_000,
  maxGraphMembers: 50,
  maxString: 2_000,
  maxInstructionBlob: 41_000,
  maxTitle: 120,
  maxIngredients: 60,
  maxAmount: 100,
  maxName: 120,
  maxSteps: 40,
  maxStep: 1_000,
  maxAuthor: 50,
  maxUrl: 120,
} as const;

export type ImportRefusalId =
  | HygieneRefusal
  | "EMPTY"
  | "TOO_LARGE"
  | "NOT_DATA_PAGE"
  | "NOT_DATA"
  | "NOT_JSON"
  | "TOO_DEEP"
  | "TOO_MUCH_DATA"
  | "FORBIDDEN_KEY"
  | "TOO_MANY_GRAPH_MEMBERS"
  | "NO_RECIPE"
  | "MANY_RECIPES"
  | "ARRAY_NOT_SINGLE"
  | "GRAPH_IN_ARRAY"
  | "UNSUPPORTED_TYPE"
  | "TITLE_REQUIRED"
  | "FIELD_TOO_LONG"
  | "NO_INGREDIENTS"
  | "TOO_MANY_INGREDIENTS"
  | "INGREDIENT_INVALID"
  | "INGREDIENT_TOO_LONG"
  | "NO_STEPS"
  | "TOO_MANY_STEPS"
  | "STEP_NO_TEXT"
  | "STEP_TOO_LONG"
  | "STEP_REF_SYNTAX";

/** A refusal names the cause and, when useful, the field and its 1-based position. Never input text. */
export interface ImportRefusal {
  id: ImportRefusalId;
  field?: string;
  index?: number;
}

/** Test seam: reports the Recipe-walk node count and the graph member count as they grow. */
export interface ImportOptions {
  onNode?: (kind: "node" | "graph_member", count: number) => void;
}

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const RECIPE_TYPES = new Set(["Recipe", "https://schema.org/Recipe", "http://schema.org/Recipe"]);

export type Json = unknown;
export type Obj = Record<string, Json>;
export const isObj = (v: Json): v is Obj =>
  typeof v === "object" && v !== null && !Array.isArray(v);
export const own = (o: Obj, key: string): Json =>
  Object.prototype.hasOwnProperty.call(o, key) ? o[key] : undefined;
export const fail = (id: ImportRefusalId, field?: string, index?: number): ImportRefusal => ({
  id,
  ...(field === undefined ? {} : { field }),
  ...(index === undefined ? {} : { index }),
});

/** Bracket nesting outside strings, without parsing; the root is depth 1. */
function nestingTooDeep(text: string, max: number): boolean {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{" || ch === "[") {
      depth++;
      if (depth > max) return true;
    } else if (ch === "}" || ch === "]") depth--;
  }
  return false;
}

type RecipeKind = "yes" | "prefixed" | "no";
function recipeKind(o: Obj): RecipeKind {
  const t = own(o, "@type");
  const types = Array.isArray(t) ? t : [t];
  let prefixed = false;
  for (const x of types) {
    if (typeof x !== "string") continue;
    if (RECIPE_TYPES.has(x)) return "yes";
    // A prefixed form such as "schema:Recipe"; "MyRecipe" is just another type.
    if (/[:/#]Recipe$/.test(x)) prefixed = true;
  }
  return prefixed ? "prefixed" : "no";
}

function selectRecipe(root: Json, opts: ImportOptions): Result<Obj, ImportRefusal> {
  if (Array.isArray(root)) {
    // Elements are examined shallowly (their @type and a @graph key only); none is walked here.
    let recipes = 0;
    let prefixed = false;
    let graphInside = false;
    for (const el of root) {
      if (!isObj(el)) continue;
      const kind = recipeKind(el);
      if (kind === "yes") recipes++;
      else if (kind === "prefixed") prefixed = true;
      else if (Array.isArray(own(el, "@graph"))) graphInside = true;
    }
    if (recipes > 1) return err(fail("MANY_RECIPES"));
    if (recipes === 1) {
      const only = root[0];
      if (root.length === 1 && isObj(only)) return ok(only);
      return err(fail("ARRAY_NOT_SINGLE"));
    }
    if (graphInside) return err(fail("GRAPH_IN_ARRAY"));
    return err(fail(prefixed ? "UNSUPPORTED_TYPE" : "NO_RECIPE"));
  }
  if (!isObj(root)) return err(fail("NO_RECIPE"));
  const kind = recipeKind(root);
  if (kind === "yes") return ok(root);
  const graph = own(root, "@graph");
  if (!Array.isArray(graph))
    return err(fail(kind === "prefixed" ? "UNSUPPORTED_TYPE" : "NO_RECIPE"));
  if (graph.length > IMPORT_LIMITS.maxGraphMembers) return err(fail("TOO_MANY_GRAPH_MEMBERS"));
  const found: Obj[] = [];
  let prefixed = false;
  graph.forEach((member, i) => {
    opts.onNode?.("graph_member", i + 1);
    if (!isObj(member)) return;
    const k = recipeKind(member);
    if (k === "yes") found.push(member);
    else if (k === "prefixed") prefixed = true;
  });
  if (found.length > 1) return err(fail("MANY_RECIPES"));
  const recipe = found[0];
  if (recipe) return ok(recipe);
  return err(fail(prefixed ? "UNSUPPORTED_TYPE" : "NO_RECIPE"));
}

/** Counts every value and key of the selected Recipe; copies nothing. Refuses forbidden keys and bulk. */
function walk(recipe: Obj, opts: ImportOptions): ImportRefusal | null {
  let count = 0;
  const bump = (): boolean => {
    count++;
    opts.onNode?.("node", count);
    return count > IMPORT_LIMITS.maxNodes;
  };
  const stack: Json[] = [recipe];
  while (stack.length > 0) {
    const v = stack.pop();
    if (bump()) return fail("TOO_MUCH_DATA");
    if (Array.isArray(v)) {
      for (const item of v) stack.push(item);
    } else if (isObj(v)) {
      for (const key of Object.keys(v)) {
        if (FORBIDDEN_KEYS.has(key)) return fail("FORBIDDEN_KEY");
        if (bump()) return fail("TOO_MUCH_DATA");
        stack.push(v[key]);
      }
    }
  }
  return null;
}

/**
 * Applies the structural checks in order (size in bytes, first character, nesting depth, JSON syntax,
 * recipe selection, counted walk) and returns the selected Recipe object. Never echoes input.
 */
export function selectImportRecipe(
  text: string,
  opts: ImportOptions = {},
): Result<Obj, ImportRefusal> {
  if (text.length > IMPORT_LIMITS.maxBytes * 3) return err(fail("TOO_LARGE"));
  if (new TextEncoder().encode(text).length > IMPORT_LIMITS.maxBytes) return err(fail("TOO_LARGE"));
  const trimmed = text.trim();
  if (trimmed === "") return err(fail("EMPTY"));
  if (trimmed[0] === "<") return err(fail("NOT_DATA_PAGE"));
  if (trimmed[0] !== "{" && trimmed[0] !== "[") return err(fail("NOT_DATA"));
  if (nestingTooDeep(trimmed, IMPORT_LIMITS.maxDepth)) return err(fail("TOO_DEEP"));
  let root: Json;
  try {
    root = JSON.parse(trimmed);
  } catch {
    return err(fail("NOT_JSON"));
  }
  const selected = selectRecipe(root, opts);
  if (!selected.ok) return selected;
  const bulk = walk(selected.value, opts);
  return bulk ? err(bulk) : selected;
}
