"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DIETARY_TAG_LABELS } from "@smartpantry/domain";
import type { RecipeSummary } from "@smartpantry/api";
import { ErrorMessage } from "@/components/error-message";
import { api, toScreenError, type ScreenError } from "@/lib/trpc-client";

type Scope = "all" | "curated" | "mine";
const SCOPE_LABELS: Record<Scope, string> = {
  all: "All recipes",
  curated: "Curated",
  mine: "My recipes",
};

export function RecipeLibrary() {
  const [scope, setScope] = useState<Scope>("all");
  const [recipes, setRecipes] = useState<RecipeSummary[] | null>(null);
  const [error, setError] = useState<ScreenError | null>(null);

  const load = useCallback(async (next: Scope) => {
    setError(null);
    setRecipes(null);
    try {
      setRecipes(await api.recipes.list.query({ scope: next }));
    } catch (e) {
      setError(toScreenError(e));
    }
  }, []);

  useEffect(() => {
    void load(scope);
  }, [load, scope]);

  return (
    <>
      <div className="row">
        <div>
          <label htmlFor="recipe-scope">Show</label>
          <select
            id="recipe-scope"
            value={scope}
            onChange={(e) => setScope(e.target.value as Scope)}
          >
            {(Object.keys(SCOPE_LABELS) as Scope[]).map((s) => (
              <option key={s} value={s}>
                {SCOPE_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        <Link href="/recipes/new">New recipe</Link>
        <Link href="/recipes/import">Import a recipe</Link>
      </div>

      {error ? (
        <>
          <ErrorMessage error={error} />
          {["offline", "unknown"].includes(error.kind) ? (
            <button type="button" onClick={() => void load(scope)}>
              Try again
            </button>
          ) : null}
        </>
      ) : recipes === null ? (
        <p role="status" aria-busy="true">
          Loading recipes…
        </p>
      ) : recipes.length === 0 ? (
        <p className="banner">
          {scope === "mine"
            ? "You have no recipes yet. Create one, or copy a curated recipe to start."
            : "No recipes found."}
        </p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0 }} aria-label={SCOPE_LABELS[scope]}>
          {recipes.map((r) => (
            <li key={r.id} className="banner">
              <h2 style={{ margin: 0, fontSize: "1.1rem" }}>
                <Link href={`/recipes/${r.id}`}>{r.title}</Link>
              </h2>
              {r.description ? <p style={{ margin: "0.25rem 0" }}>{r.description}</p> : null}
              <p className="hint" style={{ margin: 0 }}>
                {r.visibility === "curated" ? "Internal prototype content · " : "Your recipe · "}
                Serves {r.baseServings}
                {r.prepMinutes !== null || r.cookMinutes !== null
                  ? ` · ${(r.prepMinutes ?? 0) + (r.cookMinutes ?? 0)} min`
                  : ""}
                {r.dietaryTags.length > 0
                  ? ` · ${r.dietaryTags.map((t) => DIETARY_TAG_LABELS[t]).join(", ")} (author-supplied)`
                  : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
