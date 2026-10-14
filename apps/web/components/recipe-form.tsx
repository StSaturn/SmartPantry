"use client";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type FormEvent } from "react";
import { TRPCClientError } from "@trpc/client";
import {
  DIETARY_TAG_LABELS,
  EQUIPMENT_DISCLAIMER,
  EQUIPMENT_GROUPS,
  EQUIPMENT_GROUP_LABELS,
  EQUIPMENT_TYPES,
  RECIPE_DIETARY_TAGS,
  type RecipeDietaryTag,
} from "@smartpantry/domain";
import { ErrorMessage } from "@/components/error-message";
import { api, toScreenError, type ScreenError } from "@/lib/trpc-client";

interface IngredientRow {
  key: number;
  amount: string;
  name: string;
  preparation: string;
}
interface StepRow {
  key: number;
  text: string;
}

type NeedChoice = "none" | "required" | "optional";
const EQUIPMENT_FIELD_ERRORS: Readonly<Record<string, string>> = {
  EQUIPMENT_UNKNOWN_TYPE: "Choose equipment from the list.",
  EQUIPMENT_TOO_MANY: "Choose at most 20 pieces of equipment for one recipe.",
};

let nextKey = 1;
const newIngredient = (): IngredientRow => ({
  key: nextKey++,
  amount: "",
  name: "",
  preparation: "",
});
const newStep = (): StepRow => ({ key: nextKey++, text: "" });

export function RecipeForm({ recipeId }: { recipeId?: string }) {
  const router = useRouter();
  const id = useId();
  const [loaded, setLoaded] = useState(recipeId === undefined);
  const [loadError, setLoadError] = useState<ScreenError | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [servings, setServings] = useState("4");
  const [prep, setPrep] = useState("");
  const [cook, setCook] = useState("");
  const [tools, setTools] = useState("");
  const [sourceLabel, setSourceLabel] = useState("");
  const [attribution, setAttribution] = useState("");
  const [tags, setTags] = useState<RecipeDietaryTag[]>([]);
  const [ingredients, setIngredients] = useState<IngredientRow[]>([newIngredient()]);
  const [steps, setSteps] = useState<StepRow[]>([newStep()]);
  // Equipment the recipe needs; untouched means "send nothing" (create) or "keep the current" (edit).
  const [needs, setNeeds] = useState<Record<string, NeedChoice>>({});
  const [needsTouched, setNeedsTouched] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<ScreenError | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (recipeId === undefined) return;
    void (async () => {
      try {
        const r = await api.recipes.get.query({ id: recipeId });
        if (!r.canEdit) {
          setLoadError({ kind: "curated" });
          return;
        }
        setTitle(r.title);
        setDescription(r.description ?? "");
        setServings(String(r.baseServings));
        setPrep(r.prepMinutes === null ? "" : String(r.prepMinutes));
        setCook(r.cookMinutes === null ? "" : String(r.cookMinutes));
        setTools(r.toolsNote ?? "");
        setSourceLabel(r.sourceLabel ?? "");
        setAttribution(r.sourceAttribution ?? "");
        setTags(r.dietaryTags);
        setIngredients(
          r.ingredients.map((l) => ({
            key: nextKey++,
            amount: l.amountText,
            name: l.name,
            preparation: l.preparation ?? "",
          })),
        );
        setSteps(r.steps.map((s) => ({ key: nextKey++, text: s.instruction })));
        setNeeds(Object.fromEntries(r.equipment.map((e) => [e.typeId, e.requirement])));
        setLoaded(true);
      } catch (e) {
        setLoadError(toScreenError(e));
      }
    })();
  }, [recipeId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (title.trim() === "") return setFieldError("Enter a title.");
    if (!/^\d+$/.test(servings.trim()) || Number(servings) < 1 || Number(servings) > 100) {
      return setFieldError("Servings must be a whole number from 1 to 100.");
    }
    const cleanIngredients = ingredients.filter((i) => i.name.trim() !== "");
    const cleanSteps = steps.filter((s) => s.text.trim() !== "");
    if (cleanIngredients.length === 0)
      return setFieldError("Add at least one ingredient with a name.");
    if (cleanSteps.length === 0) return setFieldError("Add at least one step.");
    setFieldError(null);

    const minutes = (v: string) => (v.trim() === "" ? null : Number(v));
    const content = {
      title,
      description: description.trim() === "" ? null : description,
      baseServings: Number(servings),
      prepMinutes: minutes(prep),
      cookMinutes: minutes(cook),
      toolsNote: tools.trim() === "" ? null : tools,
      sourceLabel: sourceLabel.trim() === "" ? null : sourceLabel,
      sourceAttribution: attribution.trim() === "" ? null : attribution,
      dietaryTags: tags,
      ingredients: cleanIngredients.map((i) => ({
        amount: i.amount,
        name: i.name,
        preparation: i.preparation.trim() === "" ? null : i.preparation,
      })),
      steps: cleanSteps.map((s) => s.text),
      ...(needsTouched
        ? {
            equipment: EQUIPMENT_TYPES.flatMap((t) => {
              const c = needs[t.id];
              return c === "required" || c === "optional" ? [{ typeId: t.id, requirement: c }] : [];
            }),
          }
        : {}),
    };
    setBusy(true);
    try {
      const saved =
        recipeId === undefined
          ? await api.recipes.create.mutate(content)
          : await api.recipes.update.mutate({ id: recipeId, ...content });
      router.push(`/recipes/${saved.id}`);
    } catch (e) {
      // Everything the person typed stays on screen.
      const specific = e instanceof TRPCClientError ? EQUIPMENT_FIELD_ERRORS[e.message] : undefined;
      if (specific) setFieldError(specific);
      else setError(toScreenError(e));
      setBusy(false);
    }
  }

  if (loadError) return <ErrorMessage error={loadError} />;
  if (!loaded) {
    return (
      <p role="status" aria-busy="true">
        Loading recipe…
      </p>
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-busy={busy}
      aria-label={recipeId ? "Edit recipe" : "New recipe"}
    >
      <div>
        <label htmlFor={`${id}-title`}>Title</label>
        <input
          id={`${id}-title`}
          type="text"
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor={`${id}-desc`}>Description (optional)</label>
        <input
          id={`${id}-desc`}
          type="text"
          maxLength={500}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>
      <div className="row">
        <div>
          <label htmlFor={`${id}-servings`}>Servings this recipe makes</label>
          <input
            id={`${id}-servings`}
            type="text"
            inputMode="numeric"
            value={servings}
            onChange={(e) => setServings(e.target.value)}
            aria-describedby={`${id}-servings-hint`}
            style={{ width: "5rem" }}
          />
          <p id={`${id}-servings-hint`} className="hint">
            Whole numbers only.
          </p>
        </div>
        <div>
          <label htmlFor={`${id}-prep`}>Prep minutes</label>
          <input
            id={`${id}-prep`}
            type="text"
            inputMode="numeric"
            value={prep}
            onChange={(e) => setPrep(e.target.value)}
            style={{ width: "5rem" }}
          />
        </div>
        <div>
          <label htmlFor={`${id}-cook`}>Cook minutes</label>
          <input
            id={`${id}-cook`}
            type="text"
            inputMode="numeric"
            value={cook}
            onChange={(e) => setCook(e.target.value)}
            style={{ width: "5rem" }}
          />
        </div>
      </div>
      <div>
        <label htmlFor={`${id}-tools`}>Tools (optional)</label>
        <input
          id={`${id}-tools`}
          type="text"
          maxLength={200}
          value={tools}
          onChange={(e) => setTools(e.target.value)}
        />
      </div>

      <details>
        <summary>Equipment (optional)</summary>
        <p className="hint">
          Mark the equipment this recipe needs. Leave everything as &ldquo;Not needed&rdquo; to say
          nothing: the recipe then shows &ldquo;equipment not given&rdquo;. A recipe that
          &ldquo;requires&rdquo; something you mark &ldquo;Don&apos;t have&rdquo; is hidden from
          &ldquo;What can I cook tonight?&rdquo;. {EQUIPMENT_DISCLAIMER}
        </p>
        {EQUIPMENT_GROUPS.map((g) => (
          <fieldset key={g}>
            <legend>{EQUIPMENT_GROUP_LABELS[g]}</legend>
            {EQUIPMENT_TYPES.filter((t) => t.group === g).map((t) => (
              <div key={t.id}>
                <label htmlFor={`${id}-eq-${t.id}`}>{t.name} for this recipe</label>
                <select
                  id={`${id}-eq-${t.id}`}
                  value={needs[t.id] ?? "none"}
                  onChange={(e) => {
                    setNeedsTouched(true);
                    setNeeds((p) => ({ ...p, [t.id]: e.target.value as NeedChoice }));
                  }}
                >
                  <option value="none">Not needed</option>
                  <option value="required">Required</option>
                  <option value="optional">Optional</option>
                </select>
              </div>
            ))}
          </fieldset>
        ))}
      </details>

      <fieldset>
        <legend>Dietary tags (your own labels, not verified)</legend>
        {RECIPE_DIETARY_TAGS.map((t) => (
          <label
            key={t}
            style={{ display: "inline-flex", gap: "0.35rem", marginRight: "1rem", fontWeight: 400 }}
          >
            <input
              type="checkbox"
              checked={tags.includes(t)}
              onChange={(e) =>
                setTags((p) => (e.target.checked ? [...p, t] : p.filter((x) => x !== t)))
              }
            />
            {DIETARY_TAG_LABELS[t]}
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>Ingredients</legend>
        <p className="hint">
          Put the number and unit in Amount (for example 1 1/2 cups, 2-3 tbsp, 3, or to taste) and
          the item in Name. Text like “to taste” is never scaled.
        </p>
        <ol style={{ paddingLeft: "1.25rem" }}>
          {ingredients.map((row, n) => (
            <li key={row.key}>
              <div className="row">
                <div>
                  <label htmlFor={`${id}-ia-${row.key}`}>Amount for ingredient {n + 1}</label>
                  <input
                    id={`${id}-ia-${row.key}`}
                    type="text"
                    maxLength={100}
                    value={row.amount}
                    onChange={(e) =>
                      setIngredients((p) =>
                        p.map((r) => (r.key === row.key ? { ...r, amount: e.target.value } : r)),
                      )
                    }
                    style={{ width: "9rem" }}
                  />
                </div>
                <div>
                  <label htmlFor={`${id}-in-${row.key}`}>Name for ingredient {n + 1}</label>
                  <input
                    id={`${id}-in-${row.key}`}
                    type="text"
                    maxLength={120}
                    value={row.name}
                    onChange={(e) =>
                      setIngredients((p) =>
                        p.map((r) => (r.key === row.key ? { ...r, name: e.target.value } : r)),
                      )
                    }
                  />
                </div>
                <div>
                  <label htmlFor={`${id}-ip-${row.key}`}>
                    Preparation for ingredient {n + 1} (optional)
                  </label>
                  <input
                    id={`${id}-ip-${row.key}`}
                    type="text"
                    maxLength={120}
                    value={row.preparation}
                    onChange={(e) =>
                      setIngredients((p) =>
                        p.map((r) =>
                          r.key === row.key ? { ...r, preparation: e.target.value } : r,
                        ),
                      )
                    }
                  />
                </div>
                <button
                  type="button"
                  aria-label={`Remove ingredient ${n + 1}`}
                  disabled={ingredients.length === 1}
                  onClick={() => setIngredients((p) => p.filter((r) => r.key !== row.key))}
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => setIngredients((p) => [...p, newIngredient()])}>
          Add ingredient
        </button>
      </fieldset>

      <fieldset>
        <legend>Instructions</legend>
        <p className="hint">
          Write the steps in order. To show a scaled amount inside a step, type the ingredient
          number in braces, such as
          {" {i1}"}.
        </p>
        <ol style={{ paddingLeft: "1.25rem" }}>
          {steps.map((row, n) => (
            <li key={row.key}>
              <label htmlFor={`${id}-s-${row.key}`}>Step {n + 1}</label>
              <textarea
                id={`${id}-s-${row.key}`}
                rows={2}
                maxLength={1000}
                value={row.text}
                onChange={(e) =>
                  setSteps((p) =>
                    p.map((r) => (r.key === row.key ? { ...r, text: e.target.value } : r)),
                  )
                }
                style={{ width: "100%", maxWidth: "32rem", font: "inherit" }}
              />
              <button
                type="button"
                aria-label={`Remove step ${n + 1}`}
                disabled={steps.length === 1}
                onClick={() => setSteps((p) => p.filter((r) => r.key !== row.key))}
              >
                Remove
              </button>
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => setSteps((p) => [...p, newStep()])}>
          Add step
        </button>
      </fieldset>

      <div>
        <label htmlFor={`${id}-src`}>Source (optional)</label>
        <input
          id={`${id}-src`}
          type="text"
          maxLength={120}
          value={sourceLabel}
          onChange={(e) => setSourceLabel(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor={`${id}-attr`}>Attribution (optional)</label>
        <input
          id={`${id}-attr`}
          type="text"
          maxLength={300}
          value={attribution}
          onChange={(e) => setAttribution(e.target.value)}
        />
      </div>

      <div aria-live="assertive">
        {fieldError ? (
          <p role="alert" className="error">
            {fieldError}
          </p>
        ) : null}
        {error ? <ErrorMessage error={error} /> : null}
      </div>
      <div className="row" style={{ marginTop: "0.75rem" }}>
        <button type="submit" disabled={busy}>
          {busy ? "Saving…" : recipeId ? "Save new version" : "Save recipe"}
        </button>
      </div>
    </form>
  );
}
