"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useState, type KeyboardEvent } from "react";
import {
  DIETARY_TAG_LABELS,
  EQUIPMENT_DISCLAIMER,
  EQUIPMENT_NOT_GIVEN,
  EQUIPMENT_UNREVIEWED_NOTE,
  MAX_SERVINGS,
  MIN_SERVINGS,
  SERVINGS_ERROR_MESSAGES,
  describeEquipment,
  equipmentStateWord,
  parseServingsInput,
  recipeAmountFromStored,
  renderRecipeAmount,
  renderStep,
  type RecipeLine,
  type StoredRecipeAmount,
} from "@smartpantry/domain";
import { ErrorMessage } from "@/components/error-message";
import { api, toScreenError, type ScreenError } from "@/lib/trpc-client";

type Recipe = Awaited<ReturnType<typeof api.recipes.get.query>>;
type VersionRow = Awaited<ReturnType<typeof api.recipes.versions.query>>[number];

type Explain = Awaited<ReturnType<typeof api.suggestions.explain.query>>;
const STATUS_LABEL = {
  available: "Available",
  uncertain: "Uncertain",
  missing: "Missing",
} as const;

export function RecipeDetail({
  id,
  versionNumber,
  showMatch = false,
  initialServings,
}: {
  id: string;
  versionNumber?: number | undefined;
  showMatch?: boolean;
  initialServings?: number | undefined;
}) {
  const router = useRouter();
  const inputId = useId();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [versions, setVersions] = useState<VersionRow[]>([]);
  const [error, setError] = useState<ScreenError | null>(null);
  const [actionError, setActionError] = useState<ScreenError | null>(null);
  const [servings, setServings] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [servingsError, setServingsError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [match, setMatch] = useState<Explain | null>(null);
  const [matchError, setMatchError] = useState<ScreenError | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [r, v] = await Promise.all([
        api.recipes.get.query(versionNumber === undefined ? { id } : { id, versionNumber }),
        api.recipes.versions.query({ id }),
      ]);
      setRecipe(r);
      setVersions(v);
      const start =
        initialServings !== undefined && parseServingsInput(String(initialServings)).ok
          ? initialServings
          : r.baseServings;
      setServings(start);
      setText(String(start));
    } catch (e) {
      setError(toScreenError(e));
    }
  }, [id, versionNumber, initialServings]);

  useEffect(() => {
    void load();
  }, [load]);

  const isCurrent = recipe?.isCurrentVersion ?? false;
  useEffect(() => {
    if (!showMatch || servings === null || !isCurrent) return;
    let cancelled = false;
    setMatchError(null);
    api.suggestions.explain
      .query({ id, servings })
      .then((m) => {
        if (!cancelled) setMatch(m);
      })
      .catch((e: unknown) => {
        if (!cancelled) setMatchError(toScreenError(e));
      });
    return () => {
      cancelled = true;
    };
  }, [showMatch, id, servings, isCurrent]);

  const lines: RecipeLine[] = useMemo(
    () =>
      (recipe?.ingredients ?? []).map((l) => ({
        name: l.name,
        amount: recipeAmountFromStored(l as unknown as StoredRecipeAmount),
      })),
    [recipe],
  );

  if (error) {
    return (
      <>
        <ErrorMessage error={error} />
        {["offline", "unknown"].includes(error.kind) ? (
          <button type="button" onClick={() => void load()}>
            Try again
          </button>
        ) : (
          <p>
            <Link href="/recipes">Back to recipes</Link>
          </p>
        )}
      </>
    );
  }
  if (!recipe || servings === null) {
    return (
      <p role="status" aria-busy="true">
        Loading recipe…
      </p>
    );
  }

  const system = recipe.measurementSystem;
  const base = recipe.baseServings;

  function applyServings(next: number) {
    setServings(next);
    setText(String(next));
    setServingsError(null);
    setStatus(`Servings set to ${next}. Ingredient amounts updated.`);
  }

  function onType(value: string) {
    setText(value);
    const parsed = parseServingsInput(value);
    if (parsed.ok) {
      setServings(parsed.value);
      setServingsError(null);
      setStatus(`Servings set to ${parsed.value}. Ingredient amounts updated.`);
    } else {
      // Keep the last valid amounts on screen and announce why the entry was refused.
      setServingsError(
        `${SERVINGS_ERROR_MESSAGES[parsed.error]} Amounts are still shown for ${servings ?? base} servings.`,
      );
    }
  }

  function onKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const delta = event.key === "ArrowUp" ? 1 : -1;
      const next = Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, (servings ?? base) + delta));
      applyServings(next);
    }
  }

  async function run(action: () => Promise<void>) {
    setActionError(null);
    try {
      await action();
    } catch (e) {
      setActionError(toScreenError(e));
    }
  }

  const current = servings;
  const totalMinutes = (recipe.prepMinutes ?? 0) + (recipe.cookMinutes ?? 0);

  return (
    <>
      <h1>{recipe.title}</h1>
      {recipe.description ? <p>{recipe.description}</p> : null}
      <p className="hint">
        {recipe.isPrototypeContent ? "Internal prototype content. " : ""}
        {recipe.prepMinutes !== null ? `Prep ${recipe.prepMinutes} min. ` : ""}
        {recipe.cookMinutes !== null ? `Cook ${recipe.cookMinutes} min. ` : ""}
        {totalMinutes > 0 ? `Total ${totalMinutes} min. ` : ""}
        {recipe.toolsNote ? `Tools: ${recipe.toolsNote}.` : ""}
      </p>
      {recipe.dietaryTags.length > 0 ? (
        <p>
          <span id="tags-label">Dietary tags (author-supplied, not verified): </span>
          <span aria-labelledby="tags-label">
            {recipe.dietaryTags.map((t) => DIETARY_TAG_LABELS[t]).join(", ")}
          </span>
        </p>
      ) : null}
      {recipe.sourceLabel || recipe.sourceAttribution ? (
        <p className="hint">
          Source: {recipe.sourceLabel ?? "Not stated"}
          {recipe.sourceAttribution ? ` — ${recipe.sourceAttribution}` : ""}
        </p>
      ) : null}
      {!recipe.isCurrentVersion ? (
        <p className="banner" role="note">
          You are viewing version {recipe.versionNumber}, an earlier version.{" "}
          <Link href={`/recipes/${id}`}>View the current version</Link>.
        </p>
      ) : null}

      <p id="recipe-status" role="status" className="hint">
        {status}
      </p>
      {actionError ? <ErrorMessage error={actionError} /> : null}

      <section aria-labelledby="servings-h">
        <h2 id="servings-h">Servings</h2>
        <div className="row">
          <button
            type="button"
            aria-label="Decrease servings"
            disabled={current <= MIN_SERVINGS}
            onClick={() => applyServings(Math.max(MIN_SERVINGS, current - 1))}
          >
            −
          </button>
          <div>
            <label htmlFor={inputId}>Number of servings</label>
            <input
              id={inputId}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={text}
              aria-invalid={servingsError ? true : undefined}
              aria-describedby={`${inputId}-help`}
              onChange={(e) => onType(e.target.value)}
              onKeyDown={onKey}
              style={{ width: "5rem" }}
            />
          </div>
          <button
            type="button"
            aria-label="Increase servings"
            disabled={current >= MAX_SERVINGS}
            onClick={() => applyServings(Math.min(MAX_SERVINGS, current + 1))}
          >
            +
          </button>
          {current !== base ? (
            <button type="button" onClick={() => applyServings(base)}>
              Reset to {base}
            </button>
          ) : null}
        </div>
        <p id={`${inputId}-help`} className="hint">
          Whole numbers from {MIN_SERVINGS} to {MAX_SERVINGS}. This recipe is written for {base}.
          Use the up and down arrow keys to change the number.
        </p>
        <div aria-live="assertive">
          {servingsError ? (
            <p role="alert" className="error">
              {servingsError}
            </p>
          ) : null}
        </div>
      </section>

      <section aria-labelledby="ingredients-h">
        <h2 id="ingredients-h">Ingredients</h2>
        {showMatch && match ? (
          <>
            <p>
              <strong>Pantry match for {match.servings} servings:</strong> {match.summary}{" "}
              <span className="hint">Substitutions are not included yet.</span>
            </p>
            {match.exclusionHits.length > 0 ? (
              <p role="note" className="banner">
                This recipe lists an ingredient that matches something you excluded:{" "}
                {[...new Set(match.exclusionHits.map((h) => `${h.ingredient} (${h.label})`))].join(
                  ", ",
                )}
                . Filtering uses ingredient names only. It cannot see ingredients inside other
                ingredients and is not a safety guarantee, so always check labels.
              </p>
            ) : null}
          </>
        ) : null}
        {showMatch && matchError ? <ErrorMessage error={matchError} /> : null}
        <ul>
          {recipe.ingredients.map((l, i) => {
            const amount = lines[i]!.amount;
            const rendered = renderRecipeAmount(amount, base, current, system);
            const amountText = rendered.ok ? rendered.value : amount.text;
            return (
              <li key={l.position}>
                <span>
                  {amount.kind === "text"
                    ? `${l.name}${amountText ? ` ${amountText}` : ""}`
                    : `${amountText} ${l.name}`}
                </span>
                {l.preparation ? `, ${l.preparation}` : ""}
                {current !== base && amount.unscaledNumber ? (
                  <span className="hint"> (not scaled)</span>
                ) : null}
                {!l.linked ? <span className="hint"> · not linked to an ingredient</span> : null}
                {showMatch && match ? (
                  <MatchNote line={match.lines.find((m) => m.position === l.position)} />
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="equipment-h">
        <h2 id="equipment-h">Equipment</h2>
        {recipe.equipment.length === 0 ? (
          <p>{EQUIPMENT_NOT_GIVEN}</p>
        ) : (
          <ul aria-label="Equipment this recipe uses">
            {recipe.equipment.map((e) => (
              <li key={e.typeId}>
                {e.name}: {e.requirement === "required" ? "required" : "optional"} · you:{" "}
                {equipmentStateWord(e)}
              </li>
            ))}
          </ul>
        )}
        {showMatch && match && describeEquipment(match.equipment).length > 0 ? (
          <p>{describeEquipment(match.equipment).join("; ")}.</p>
        ) : null}
        <p className="hint">
          {EQUIPMENT_DISCLAIMER}
          {recipe.equipment.some((e) => e.source === "curated_unreviewed")
            ? ` ${EQUIPMENT_UNREVIEWED_NOTE}`
            : ""}
        </p>
      </section>

      <section aria-labelledby="steps-h">
        <h2 id="steps-h">Instructions</h2>
        <ol>
          {recipe.steps.map((s) => (
            <li key={s.position}>{renderStep(s.instruction, lines, base, current, system)}</li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="actions-h">
        <h2 id="actions-h">Actions</h2>
        <div className="row">
          <button
            type="button"
            onClick={() =>
              void run(async () => {
                const copy = await api.recipes.copy.mutate({ id });
                router.push(`/recipes/${copy.id}`);
              })
            }
          >
            Copy to my recipes
          </button>
          <Link href={`/recipes/${id}/shop?servings=${current}`}>Check what to buy</Link>
          <Link href={`/recipes/${id}/cooked?servings=${current}`}>I cooked this</Link>
          {recipe.canEdit && recipe.isCurrentVersion ? (
            <>
              <Link href={`/recipes/${id}/edit`}>Edit recipe</Link>
              <button
                type="button"
                onClick={() =>
                  void run(async () => {
                    await api.recipes.archive.mutate({ id });
                    router.push("/recipes");
                  })
                }
              >
                Archive recipe
              </button>
            </>
          ) : recipe.visibility === "curated" ? (
            <span className="hint">Curated recipes are read-only. Copy it to make changes.</span>
          ) : null}
        </div>
      </section>

      {versions.length > 1 ? (
        <section aria-labelledby="versions-h">
          <h2 id="versions-h">Versions</h2>
          <ul>
            {versions.map((v) => (
              <li key={v.versionNumber}>
                <Link
                  href={v.current ? `/recipes/${id}` : `/recipes/${id}?version=${v.versionNumber}`}
                >
                  Version {v.versionNumber}
                </Link>
                {v.current ? " (current)" : ""}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function MatchNote({ line }: { line: Explain["lines"][number] | undefined }) {
  if (!line) return null;
  return (
    <div className="hint">
      <strong>{STATUS_LABEL[line.status]}.</strong> {line.message}
    </div>
  );
}
