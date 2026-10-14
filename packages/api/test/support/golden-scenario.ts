import { createAuthUser, type TestDb } from "@smartpantry/database/testing";
import { createCaller } from "../../src";

/**
 * Deterministic scenario behind the Task 009 -> Task 010 equivalence test (AC17).
 * It exercises `suggestions.list` and `suggestions.explain` over the curated recipes, a private recipe,
 * a dietary exclusion, a dislike, a time limit, a servings override, and the hidden list.
 * The fixture it was captured with is `fixtures/suggestions-task009-golden.json`.
 */
export type Caller = ReturnType<typeof createCaller>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

/** Replaces random ids and timestamps by placeholders numbered in order of first appearance. */
export function normalize(value: unknown): unknown {
  const seen = new Map<string, string>();
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") {
      if (v.startsWith("c0ffee")) return v; // fixed curated ids
      if (UUID.test(v)) {
        if (!seen.has(v)) seen.set(v, `<uuid:${seen.size + 1}>`);
        return seen.get(v);
      }
      if (ISO.test(v)) return "<timestamp>";
      return v;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v !== null && typeof v === "object")
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(value);
}

export async function runGoldenScenario(
  t: TestDb,
  label: string,
  prepare?: (as: Caller, curated: Map<string, string>) => Promise<void>,
): Promise<unknown> {
  const user = await createAuthUser(t.pg, label);
  const as = createCaller({ db: t.db, session: { status: "active", authUserId: user } });
  await as.account.bootstrap();
  const loc = (await as.storage.list())[0]!.id;
  const curated = new Map(
    (await as.recipes.list({ scope: "curated" })).map((r) => [r.title, r.id] as const),
  );
  const add = (name: string, amount: string) =>
    as.pantry.create({ name, amount, locationId: loc } as never);
  await add("Flour", "2 lb");
  await add("Milk", "1 gallon");
  await add("Eggs", "1 dozen");
  await add("Sugar", "1/2 cup");
  await add("Baking powder", "half a bag");
  await add("Salt", "");
  await add("Butter", "1 tbsp");
  await add("Spaghetti", "1 lb");
  await add("Garlic cloves", "6");
  await add("Rolled oats", "2 cups");
  await add("Bananas", "3");
  await as.preferences.addRestriction({ kind: "allergy", label: "Peanuts" });
  await as.preferences.addDislike({ label: "parmesan" });
  await as.recipes.create({
    title: "Peanut noodles",
    baseServings: 2,
    prepMinutes: 5,
    cookMinutes: 5,
    dietaryTags: [],
    ingredients: [
      { amount: "8 oz wt", name: "spaghetti" },
      { amount: "2 tbsp", name: "peanut butter" },
    ],
    steps: ["Boil {i1}.", "Stir in {i2}."],
  } as never);
  await as.recipes.create({
    title: "Plain toast",
    baseServings: 1,
    prepMinutes: 1,
    cookMinutes: 2,
    dietaryTags: [],
    ingredients: [{ amount: "2", name: "bread slices" }],
    steps: ["Toast {i1}."],
  } as never);
  if (prepare) await prepare(as, curated);

  const out: Record<string, unknown> = {};
  out.list = await as.suggestions.list();
  out.listHidden = await as.suggestions.list({ includeHidden: true });
  out.listTime = await as.suggestions.list({ maxMinutes: 20, includeHidden: true });
  out.listServings = await as.suggestions.list({ servings: 2 });
  const titles = [
    "Fluffy Pancakes",
    "Garlic Butter Spaghetti",
    "Peanut Butter Banana Oat Cookies",
    "Cucumber Tomato Feta Salad",
    "Sheet-Pan Lemon Chicken and Potatoes",
  ];
  for (const title of titles)
    out[`explain:${title}`] = await as.suggestions.explain({ id: curated.get(title)! });
  const mine = await as.recipes.list({ scope: "mine" });
  for (const r of mine)
    out[`explain:${r.title}`] = await as.suggestions.explain({ id: r.id, servings: 3 });
  return normalize(out);
}
