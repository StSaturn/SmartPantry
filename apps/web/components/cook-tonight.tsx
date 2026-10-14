"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  DIETARY_TAG_LABELS,
  EQUIPMENT_ALL_HIDDEN,
  EQUIPMENT_DISCLAIMER,
  EQUIPMENT_NO_RECIPES,
  EQUIPMENT_UNREVIEWED_NOTE,
  SERVINGS_ERROR_MESSAGES,
  describeEquipment,
  equipmentName,
  hiddenCountLabel,
  parseServingsInput,
} from "@smartpantry/domain";
import { ErrorMessage } from "@/components/error-message";
import { api, toScreenError, type ScreenError } from "@/lib/trpc-client";

type Result = Awaited<ReturnType<typeof api.suggestions.list.query>>;

const TIME_OPTIONS = [
  { value: "", label: "Any amount of time" },
  { value: "15", label: "15 minutes or less" },
  { value: "30", label: "30 minutes or less" },
  { value: "45", label: "45 minutes or less" },
  { value: "60", label: "1 hour or less" },
  { value: "90", label: "90 minutes or less" },
];

export function CookTonight() {
  const id = useId();
  const [servingsText, setServingsText] = useState("");
  const [servingsError, setServingsError] = useState<string | null>(null);
  const [servings, setServings] = useState<number | undefined>(undefined);
  const [maxMinutes, setMaxMinutes] = useState("");
  const [showHidden, setShowHidden] = useState(false);
  const [showEquipmentHidden, setShowEquipmentHidden] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<ScreenError | null>(null);
  const [status, setStatus] = useState("");
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const mine = ++requestId.current;
    setError(null);
    try {
      const r = await api.suggestions.list.query({
        ...(servings === undefined ? {} : { servings }),
        ...(maxMinutes === "" ? {} : { maxMinutes: Number(maxMinutes) }),
        includeHidden: showHidden || showEquipmentHidden,
      });
      if (mine !== requestId.current) return; // a newer request superseded this one
      setResult(r);
      setStatus(
        `${r.suggestions.length} ${r.suggestions.length === 1 ? "recipe" : "recipes"} found${r.hiddenCount > 0 ? `, ${r.hiddenCount} hidden by your exclusions` : ""}${r.equipmentHiddenCount > 0 ? `, ${hiddenCountLabel(r.equipmentHiddenCount)}` : ""}.`,
      );
    } catch (e) {
      if (mine === requestId.current) setError(toScreenError(e));
    }
  }, [servings, maxMinutes, showHidden, showEquipmentHidden]);

  useEffect(() => {
    void load();
  }, [load]);

  function onServings(value: string) {
    setServingsText(value);
    if (value.trim() === "") {
      setServingsError(null);
      setServings(undefined);
      return;
    }
    const parsed = parseServingsInput(value);
    if (parsed.ok) {
      setServingsError(null);
      setServings(parsed.value);
    } else {
      setServingsError(SERVINGS_ERROR_MESSAGES[parsed.error]);
    }
  }

  const linkFor = (recipeId: string, s: number) => `/recipes/${recipeId}?match=1&servings=${s}`;

  return (
    <>
      <p className="hint">
        Recipes are ranked by how much of each one you already have. Substitutions are not included
        yet.
      </p>
      <p className="hint">
        {EQUIPMENT_DISCLAIMER}
        {result &&
        (result.suggestions.some((s) => s.equipmentUnreviewed) ||
          result.equipmentHidden.some((h) => h.unreviewed))
          ? ` ${EQUIPMENT_UNREVIEWED_NOTE}`
          : ""}
      </p>

      <div className="row">
        <div>
          <label htmlFor={`${id}-servings`}>Servings (optional)</label>
          <input
            id={`${id}-servings`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={servingsText}
            aria-invalid={servingsError ? true : undefined}
            aria-describedby={`${id}-servings-help`}
            onChange={(e) => onServings(e.target.value)}
            style={{ width: "6rem" }}
          />
        </div>
        <div>
          <label htmlFor={`${id}-time`}>Time available</label>
          <select
            id={`${id}-time`}
            value={maxMinutes}
            onChange={(e) => setMaxMinutes(e.target.value)}
          >
            {TIME_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p id={`${id}-servings-help`} className="hint">
        Leave servings blank to use each recipe&apos;s own. Whole numbers only.
      </p>
      <div aria-live="assertive">
        {servingsError ? (
          <p role="alert" className="error">
            {servingsError}
          </p>
        ) : null}
      </div>
      <p role="status" className="hint" id={`${id}-status`}>
        {status}
      </p>

      {error ? (
        <>
          <ErrorMessage error={error} />
          {["offline", "unknown"].includes(error.kind) ? (
            <button type="button" onClick={() => void load()}>
              Try again
            </button>
          ) : null}
        </>
      ) : result === null ? (
        <p role="status" aria-busy="true">
          Finding recipes…
        </p>
      ) : (
        <>
          {result.pantryItemCount === 0 ? (
            <p className="banner">
              Your pantry is empty, so every ingredient shows as missing.{" "}
              <Link href="/pantry">Add pantry items</Link> to get useful matches.
            </p>
          ) : null}

          {result.exclusionCount > 0 ? (
            <section aria-labelledby={`${id}-ex-h`}>
              <h2 id={`${id}-ex-h`} style={{ fontSize: "1.05rem" }}>
                Your dietary exclusions
              </h2>
              <p className="hint">
                Recipes that list an ingredient matching one of your exclusions are hidden. This
                uses ingredient names only. It cannot see ingredients inside other ingredients (for
                example wheat in flour or soy sauce) and is not a safety guarantee, so always check
                labels.
              </p>
              {result.hiddenCount > 0 ? (
                <>
                  <button
                    type="button"
                    aria-expanded={showHidden}
                    onClick={() => setShowHidden((s) => !s)}
                  >
                    {showHidden ? "Hide" : "Show"} the {result.hiddenCount} recipes hidden by your
                    exclusions
                  </button>
                  {showHidden ? (
                    <ul>
                      {result.hidden.map((h) => (
                        <li key={h.recipeId}>
                          <Link href={`/recipes/${h.recipeId}`}>{h.title}</Link>: matches{" "}
                          {[
                            ...new Set(h.hits.map((x) => `${x.label} (in “${x.ingredient}”)`)),
                          ].join(", ")}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </>
              ) : (
                <p className="hint">No recipes are hidden right now.</p>
              )}
            </section>
          ) : null}

          {result.equipmentHiddenCount > 0 ? (
            <section aria-labelledby={`${id}-eq-h`}>
              <h2 id={`${id}-eq-h`} style={{ fontSize: "1.05rem" }}>
                Your equipment
              </h2>
              <button
                type="button"
                aria-expanded={showEquipmentHidden}
                onClick={() => setShowEquipmentHidden((s) => !s)}
              >
                {showEquipmentHidden ? "Hide" : "Show"}:{" "}
                {hiddenCountLabel(result.equipmentHiddenCount)}
              </button>
              {showEquipmentHidden ? (
                <ul aria-label="Recipes hidden by your equipment">
                  {result.equipmentHidden.map((h) => (
                    <li key={h.recipeId}>
                      <Link href={`/recipes/${h.recipeId}`}>{h.title}</Link>: needs{" "}
                      {h.missing.map(equipmentName).join(", ")}, which you said you don&apos;t have
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ) : null}

          {result.suggestions.length === 0 ? (
            result.equipmentHiddenCount > 0 ? (
              <p className="banner">
                {result.hiddenCount === 0 && maxMinutes === ""
                  ? `Sorry, ${EQUIPMENT_ALL_HIDDEN}.`
                  : EQUIPMENT_NO_RECIPES}{" "}
                {hiddenCountLabel(result.equipmentHiddenCount)}. You can list them above or change
                your equipment on the <Link href="/preferences">Preferences page</Link>.
              </p>
            ) : (
              <p className="banner">
                No recipes match your filters. Try a longer time or add more recipes.{" "}
                <Link href="/recipes">Browse recipes</Link>
              </p>
            )
          ) : (
            <ol aria-label="Recipes ranked by pantry match" style={{ paddingLeft: "1.25rem" }}>
              {result.suggestions.map((s) => (
                <li key={s.recipeId} style={{ marginBottom: "0.75rem" }}>
                  <h2 style={{ margin: 0, fontSize: "1.1rem" }}>
                    <Link href={linkFor(s.recipeId, s.servings)}>{s.title}</Link>
                  </h2>
                  <p style={{ margin: "0.15rem 0" }}>
                    <strong>{s.scorePercent}% match.</strong> {s.summary}
                  </p>
                  <p className="hint" style={{ margin: 0 }}>
                    For {s.servings} servings ·{" "}
                    {s.timeGiven ? `${s.totalMinutes} minutes` : "time not given"}
                    {s.visibility === "curated" ? " · internal prototype recipe" : " · your recipe"}
                    {s.dietaryTags.length > 0
                      ? ` · ${s.dietaryTags.map((t) => DIETARY_TAG_LABELS[t]).join(", ")} (author-supplied)`
                      : ""}
                  </p>
                  {describeEquipment(s.equipment).length > 0 ? (
                    <p className="hint" style={{ margin: 0 }}>
                      Equipment: {describeEquipment(s.equipment).join("; ")}.
                    </p>
                  ) : null}
                  {s.dislikedIngredients.length > 0 ? (
                    <p className="hint" style={{ margin: 0 }}>
                      Lowered because it includes something you dislike:{" "}
                      {s.dislikedIngredients.join(", ")}.
                    </p>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </>
  );
}
