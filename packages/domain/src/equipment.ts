import { err, ok, type Result } from "./result";

// Equipment: a shared list of project-authored types, what a household says about each, what a
// recipe version needs, and the pure check that joins them. Pure: no I/O. Equipment filtering is an
// availability filter only; it says nothing about whether a recipe is safe or suits a diet.

export const EQUIPMENT_GROUPS = ["heat_and_appliances", "cookware", "bakeware", "tools"] as const;
export type EquipmentGroup = (typeof EQUIPMENT_GROUPS)[number];

export const EQUIPMENT_GROUP_LABELS: Record<EquipmentGroup, string> = {
  heat_and_appliances: "Heat sources and appliances",
  cookware: "Cookware",
  bakeware: "Bakeware",
  tools: "Tools",
};

export interface EquipmentType {
  /** Stable slug; also the database primary key. */
  id: string;
  name: string;
  group: EquipmentGroup;
  /** Gapped (10, 20, ...) so a later type can be inserted without renumbering. */
  sortOrder: number;
}

const type = (n: number, id: string, name: string, group: EquipmentGroup): EquipmentType => ({
  id,
  name,
  group,
  sortOrder: n * 10,
});

/** Names and groups only: no brand, model, size, or capability claim. */
export const EQUIPMENT_TYPES: readonly EquipmentType[] = [
  type(1, "oven", "Oven", "heat_and_appliances"),
  type(2, "stovetop", "Stovetop", "heat_and_appliances"),
  type(3, "microwave", "Microwave", "heat_and_appliances"),
  type(4, "toaster", "Toaster", "heat_and_appliances"),
  type(5, "toaster-oven", "Toaster oven", "heat_and_appliances"),
  type(6, "grill", "Grill", "heat_and_appliances"),
  type(7, "slow-cooker", "Slow cooker", "heat_and_appliances"),
  type(8, "pressure-cooker", "Pressure cooker", "heat_and_appliances"),
  type(9, "rice-cooker", "Rice cooker", "heat_and_appliances"),
  type(10, "air-fryer", "Air fryer", "heat_and_appliances"),
  type(11, "blender", "Blender", "heat_and_appliances"),
  type(12, "immersion-blender", "Immersion blender", "heat_and_appliances"),
  type(13, "food-processor", "Food processor", "heat_and_appliances"),
  type(14, "mixer", "Stand or hand mixer", "heat_and_appliances"),
  type(15, "large-pot", "Large pot", "cookware"),
  type(16, "saucepan", "Saucepan", "cookware"),
  type(17, "skillet", "Skillet or frying pan", "cookware"),
  type(18, "dutch-oven", "Dutch oven", "cookware"),
  type(19, "baking-sheet", "Baking sheet", "bakeware"),
  type(20, "baking-dish", "Baking dish", "bakeware"),
  type(21, "colander", "Colander", "tools"),
  type(22, "mixing-bowls", "Mixing bowls", "tools"),
  type(23, "instant-read-thermometer", "Instant-read thermometer", "tools"),
  type(24, "cutting-board-and-knife", "Cutting board and knife", "tools"),
];

export const EQUIPMENT_TYPE_IDS: readonly string[] = EQUIPMENT_TYPES.map((t) => t.id);
export const MAX_EQUIPMENT_REQUIREMENTS = 20;

const ORDER = new Map(EQUIPMENT_TYPES.map((t, i) => [t.id, i] as const));
const byOrder = (a: string, b: string) => {
  const x = ORDER.get(a) ?? Number.MAX_SAFE_INTEGER;
  const y = ORDER.get(b) ?? Number.MAX_SAFE_INTEGER;
  return x !== y ? x - y : a < b ? -1 : a > b ? 1 : 0;
};

export const isEquipmentTypeId = (id: string): boolean => ORDER.has(id);

/** The display name of a type; an unknown id is returned unchanged. */
export function equipmentName(id: string): string {
  const i = ORDER.get(id);
  return i === undefined ? id : EQUIPMENT_TYPES[i]!.name;
}

// ---- Household state --------------------------------------------------------

/** "Not sure" is the ABSENCE of a record, never stored and never treated as lacking. */
export type HouseholdEquipmentState = "have" | "unavailable";
export interface HouseholdEquipmentEntry {
  typeId: string;
  state: HouseholdEquipmentState;
  preferred: boolean;
}
export type EquipmentChoiceState = HouseholdEquipmentState | "unsure";
export interface EquipmentChoice {
  state: EquipmentChoiceState;
  /** Omitted means false. */
  preferred?: boolean;
}
export type EquipmentChoiceError = "EQUIPMENT_PREFERRED_REQUIRES_HAVE";

/** Validates one explicit choice. Preferred is only possible while the type is Have. */
export function chooseEquipmentState(
  choice: EquipmentChoice,
): Result<{ state: EquipmentChoiceState; preferred: boolean }, EquipmentChoiceError> {
  const preferred = choice.preferred === true;
  if (preferred && choice.state !== "have") return err("EQUIPMENT_PREFERRED_REQUIRES_HAVE");
  return ok({ state: choice.state, preferred });
}

// ---- Recipe requirements ----------------------------------------------------

export type EquipmentRequirementLevel = "required" | "optional";
export interface EquipmentRequirement {
  typeId: string;
  requirement: EquipmentRequirementLevel;
}
export type RequirementsError = "EQUIPMENT_UNKNOWN_TYPE" | "EQUIPMENT_TOO_MANY";

/**
 * One entry per type (required wins over optional), sorted by the catalog order so the result does
 * not depend on input order. Unknown types and more than 20 distinct types are refused.
 */
export function normalizeRequirements(
  list: readonly EquipmentRequirement[],
): Result<EquipmentRequirement[], RequirementsError> {
  const merged = new Map<string, EquipmentRequirementLevel>();
  for (const r of list) {
    if (!isEquipmentTypeId(r.typeId)) return err("EQUIPMENT_UNKNOWN_TYPE");
    if (merged.get(r.typeId) !== "required") merged.set(r.typeId, r.requirement);
  }
  if (merged.size > MAX_EQUIPMENT_REQUIREMENTS) return err("EQUIPMENT_TOO_MANY");
  return ok(
    [...merged.entries()]
      .sort(([a], [b]) => byOrder(a, b))
      .map(([typeId, requirement]) => ({ typeId, requirement })),
  );
}

export type EquipmentStatus = "blocked" | "unknown" | "ok" | "no_data";
export interface EquipmentVerdict {
  status: EquipmentStatus;
  /** Required types the household marked Don't have (set only when blocked). */
  missing: string[];
  /** Required types the household has not answered about (set only when unknown). */
  unknown: string[];
  /** Optional types the household lacks or has not answered about. */
  optionalLacking: string[];
  /** Types, required or optional, the household marked Have and preferred. */
  preferredUsed: string[];
}

/**
 * Joins a recipe version's requirements with a household's records. Only an explicit Don't have on
 * a REQUIRED type blocks a recipe; an unanswered type never does, and an empty household never
 * blocks anything. Optional and preferred equipment only add notes. Deterministic and
 * order-independent.
 */
export function checkEquipment(
  requirements: readonly EquipmentRequirement[],
  household: readonly HouseholdEquipmentEntry[],
): EquipmentVerdict {
  const level = new Map<string, EquipmentRequirementLevel>();
  for (const r of requirements)
    if (level.get(r.typeId) !== "required") level.set(r.typeId, r.requirement);
  const state = new Map(household.map((h) => [h.typeId, h] as const));
  const sorted = (ids: string[]) => ids.sort(byOrder);
  const ids = [...level.keys()];
  const required = ids.filter((i) => level.get(i) === "required");
  const optional = ids.filter((i) => level.get(i) === "optional");
  const missing = sorted(required.filter((i) => state.get(i)?.state === "unavailable"));
  const unknown = sorted(required.filter((i) => !state.has(i)));
  const optionalLacking = sorted(optional.filter((i) => state.get(i)?.state !== "have"));
  const preferredUsed = sorted(
    ids.filter((i) => state.get(i)?.state === "have" && state.get(i)?.preferred === true),
  );
  if (ids.length === 0)
    return { status: "no_data", missing: [], unknown: [], optionalLacking: [], preferredUsed: [] };
  if (missing.length > 0)
    return { status: "blocked", missing, unknown: [], optionalLacking, preferredUsed };
  if (unknown.length > 0)
    return { status: "unknown", missing: [], unknown, optionalLacking, preferredUsed };
  return { status: "ok", missing: [], unknown: [], optionalLacking, preferredUsed };
}

// ---- Wording (fixed constants, asserted verbatim by tests) -------------------

export const EQUIPMENT_DISCLAIMER =
  "Equipment filtering only reflects what you told us you have. It says nothing about whether a recipe is safe or suits your diet.";
export const EQUIPMENT_UNREVIEWED_NOTE =
  "Equipment tags on the starter recipes were written by the Smart Pantry project and are not yet reviewed.";
export const EQUIPMENT_NOT_GIVEN = "equipment not given";
export const EQUIPMENT_ALL_HIDDEN = "every recipe is hidden by your equipment";
export const EQUIPMENT_NO_RECIPES = "No recipes to show.";

export const needsLabel = (name: string) => `needs ${name}, which you haven't said you have`;
export const blockedLabel = (name: string) => `needs ${name}, which you said you don't have`;
export const worksWithoutLabel = (name: string) => `works without ${name}`;
export const preferredLabel = (name: string) => `uses your preferred ${name}`;
export const hiddenCountLabel = (n: number) =>
  `${n} ${n === 1 ? "recipe" : "recipes"} hidden by your equipment`;

export const EQUIPMENT_STATE_WORDS = {
  have: "Have",
  preferred: "Preferred",
  unavailable: "Don't have",
  unsure: "Not sure",
} as const;

/** The household's answer for one type, in words. */
export function equipmentStateWord(entry: {
  state: EquipmentChoiceState;
  preferred: boolean;
}): string {
  if (entry.state === "have")
    return entry.preferred ? EQUIPMENT_STATE_WORDS.preferred : EQUIPMENT_STATE_WORDS.have;
  return EQUIPMENT_STATE_WORDS[entry.state];
}

/** The ordered label lines for one recipe. Names a type "works without" even if merely unanswered (intentional). */
export function describeEquipment(v: EquipmentVerdict): string[] {
  if (v.status === "no_data") return [EQUIPMENT_NOT_GIVEN];
  return [
    ...v.missing.map((i) => blockedLabel(equipmentName(i))),
    ...v.unknown.map((i) => needsLabel(equipmentName(i))),
    ...v.optionalLacking.map((i) => worksWithoutLabel(equipmentName(i))),
    ...v.preferredUsed.map((i) => preferredLabel(equipmentName(i))),
  ];
}

// ---- Curated tags (T010-D2) --------------------------------------------------

export interface CuratedEquipmentTag {
  /** 1 to 12, matching the position in `CURATED_RECIPES`. */
  position: number;
  title: string;
  required: readonly string[];
  optional: readonly string[];
}

/**
 * Project-authored, UNREVIEWED tags, derived by hand from each recipe's authored tools note and
 * steps. Where a note says "X or Y" the alternatives are optional (there are no any-of groups).
 * Not founder-reviewed content: this does not satisfy the D6 review gate.
 */
export const CURATED_EQUIPMENT_TAGS: readonly CuratedEquipmentTag[] = [
  {
    position: 1,
    title: "Garlic Butter Spaghetti",
    required: ["stovetop", "large-pot", "skillet"],
    optional: ["colander"],
  },
  { position: 2, title: "Black Bean Quesadillas", required: ["stovetop", "skillet"], optional: [] },
  {
    position: 3,
    title: "Sheet-Pan Lemon Chicken and Potatoes",
    required: ["oven", "baking-sheet"],
    optional: ["instant-read-thermometer"],
  },
  {
    position: 4,
    title: "Weeknight Tomato Soup",
    required: ["stovetop", "large-pot"],
    optional: ["blender", "immersion-blender"],
  },
  { position: 5, title: "Veggie Fried Rice", required: ["stovetop"], optional: ["skillet"] },
  {
    position: 6,
    title: "Fluffy Pancakes",
    required: ["stovetop"],
    optional: ["skillet", "mixing-bowls"],
  },
  {
    position: 7,
    title: "Chickpea and Spinach Curry",
    required: ["stovetop"],
    optional: ["saucepan", "skillet"],
  },
  { position: 8, title: "Baked Apple Oatmeal", required: ["oven", "baking-dish"], optional: [] },
  {
    position: 9,
    title: "Simple Three-Bean Chili",
    required: ["stovetop", "large-pot"],
    optional: [],
  },
  { position: 10, title: "Cucumber Tomato Feta Salad", required: [], optional: ["mixing-bowls"] },
  {
    position: 11,
    title: "Soft Scrambled Eggs on Toast",
    required: ["stovetop", "skillet"],
    optional: ["toaster"],
  },
  {
    position: 12,
    title: "Peanut Butter Banana Oat Cookies",
    required: ["oven", "baking-sheet"],
    optional: ["mixing-bowls"],
  },
];
