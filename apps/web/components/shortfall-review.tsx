"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  MAX_SERVINGS,
  MIN_SERVINGS,
  SERVINGS_ERROR_MESSAGES,
  parseServingsInput,
} from "@smartpantry/domain";
import { ErrorMessage } from "@/components/error-message";
import { api, toScreenError, type ScreenError } from "@/lib/trpc-client";

type Preview = Awaited<ReturnType<typeof api.shopping.preview.query>>;
type Line = Preview["offered"][number];

const lineText = (l: Line) =>
  l.kind === "text" ? `${l.name} ${l.display}`.trim() : `${l.display} ${l.name}`;

function Choice({
  line,
  checked,
  onToggle,
}: {
  line: Line;
  checked: boolean;
  onToggle: (position: number, on: boolean) => void;
}) {
  return (
    <li>
      <label style={{ display: "flex", gap: "0.5rem", alignItems: "baseline", fontWeight: 400 }}>
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onToggle(line.position, e.target.checked)}
        />
        <span>{lineText(line)}</span>
      </label>
      <div className="hint" style={{ marginLeft: "1.6rem" }}>
        {line.note}
      </div>
    </li>
  );
}

export function ShortfallReview({
  recipeId,
  initialServings,
}: {
  recipeId: string;
  initialServings?: number | undefined;
}) {
  const id = useId();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<ScreenError | null>(null);
  const [saveError, setSaveError] = useState<ScreenError | null>(null);
  const [servings, setServings] = useState<number | undefined>(
    initialServings !== undefined && parseServingsInput(String(initialServings)).ok
      ? initialServings
      : undefined,
  );
  // null until the person edits the field; then it holds exactly what they typed (even an empty box).
  const [text, setText] = useState<string | null>(null);
  const [servingsError, setServingsError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [added, setAdded] = useState(false);
  const request = useRef(0);
  // One key per confirmation: reused when the same request is retried, new when it changes (task 019).
  const attempt = useRef<{ signature: string; key: string } | null>(null);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    const mine = ++request.current;
    setError(null);
    try {
      const p = await api.shopping.preview.query({
        recipeId,
        ...(servings === undefined ? {} : { servings }),
      });
      if (mine !== request.current) return;
      attempt.current = null;
      setPreview(p);
      // Only confirmed shortfalls start selected; approximate and text lines are the user's call.
      setSelected(new Set(p.offered.filter((l) => l.preselected).map((l) => l.position)));
      setAdded(false);
    } catch (e) {
      if (mine === request.current) setError(toScreenError(e));
    }
  }, [recipeId, servings]);

  useEffect(() => {
    void load();
  }, [load]);

  function onServings(value: string) {
    setText(value);
    const parsed = parseServingsInput(value);
    if (parsed.ok) {
      setServingsError(null);
      setServings(parsed.value);
    } else {
      setServingsError(`${SERVINGS_ERROR_MESSAGES[parsed.error]} Showing the last valid amounts.`);
    }
  }

  function toggle(position: number, on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(position);
      else next.delete(position);
      return next;
    });
  }

  async function confirm() {
    if (!preview || selected.size === 0 || inFlight.current) return;
    const positions = [...selected].sort((a, b) => a - b);
    const signature = `${recipeId}|${preview.servings}|${positions.join(",")}`;
    inFlight.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      if (attempt.current?.signature !== signature)
        attempt.current = { signature, key: crypto.randomUUID() };
      const r = await api.shopping.addFromRecipe.mutate({
        idempotencyKey: attempt.current.key,
        recipeId,
        servings: preview.servings,
        positions,
      });
      setStatus(
        `Added ${r.added} ${r.added === 1 ? "item" : "items"}${r.merged > 0 ? ` and merged ${r.merged} into existing items` : ""}.`,
      );
      setAdded(true);
    } catch (e) {
      // The selection and the key stay as they were so the user can try again.
      setSaveError(toScreenError(e, "shopping"));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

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
  if (!preview) {
    return (
      <p role="status" aria-busy="true">
        Checking your pantry…
      </p>
    );
  }

  const toBuy = preview.offered.filter((l) => l.kind === "short");
  const toCheck = preview.offered.filter((l) => l.kind !== "short");

  return (
    <>
      <h1>Check what to buy: {preview.title}</h1>
      <p className="hint">
        This only reads your pantry. Nothing is added until you confirm. Substitutions are not
        included yet, and nothing is bought or sent to a store.
      </p>

      <div className="row">
        <div>
          <label htmlFor={`${id}-servings`}>Servings</label>
          <input
            id={`${id}-servings`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={text ?? String(preview.servings)}
            aria-invalid={servingsError ? true : undefined}
            aria-describedby={`${id}-help`}
            onChange={(e) => onServings(e.target.value)}
            style={{ width: "5rem" }}
          />
        </div>
      </div>
      <p id={`${id}-help`} className="hint">
        Whole numbers from {MIN_SERVINGS} to {MAX_SERVINGS}. The recipe is written for{" "}
        {preview.baseServings}.
      </p>
      <div aria-live="assertive">
        {servingsError ? (
          <p role="alert" className="error">
            {servingsError}
          </p>
        ) : null}
      </div>
      <p role="status" className="hint" id="review-status">
        {status || `For ${preview.servings} servings: ${preview.summary}`}
      </p>
      {saveError ? <ErrorMessage error={saveError} /> : null}

      {preview.offered.length === 0 ? (
        <p className="banner">
          Nothing to buy: your pantry covers every ingredient for {preview.servings} servings.
        </p>
      ) : null}

      {toBuy.length > 0 ? (
        <section aria-labelledby={`${id}-buy-h`}>
          <h2 id={`${id}-buy-h`}>To buy</h2>
          <ul style={{ listStyle: "none", padding: 0 }}>
            {toBuy.map((l) => (
              <Choice
                key={l.position}
                line={l}
                checked={selected.has(l.position)}
                onToggle={toggle}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {toCheck.length > 0 ? (
        <section aria-labelledby={`${id}-check-h`}>
          <h2 id={`${id}-check-h`}>Check these</h2>
          <p className="hint">
            Your pantry may already cover these, so they start unselected. Amounts shown are the
            most you could need.
          </p>
          <ul style={{ listStyle: "none", padding: 0 }}>
            {toCheck.map((l) => (
              <Choice
                key={l.position}
                line={l}
                checked={selected.has(l.position)}
                onToggle={toggle}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {preview.covered.length > 0 ? (
        <section aria-labelledby={`${id}-cov-h`}>
          <h2 id={`${id}-cov-h`}>Covered by your pantry</h2>
          <ul>
            {preview.covered.map((l) => (
              <li key={l.position}>
                {lineText(l)} <span className="hint">— {l.note}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {preview.offered.length > 0 ? (
        <div className="row" style={{ marginTop: "0.75rem" }}>
          <button
            type="button"
            disabled={saving || selected.size === 0 || added}
            onClick={() => void confirm()}
          >
            {saving
              ? "Adding…"
              : `Add ${selected.size} selected ${selected.size === 1 ? "item" : "items"} to shopping list`}
          </button>
          {added ? <Link href="/shopping">View shopping list</Link> : null}
        </div>
      ) : null}
      <p>
        <Link href={`/recipes/${recipeId}`}>Back to the recipe</Link>
      </p>
    </>
  );
}
