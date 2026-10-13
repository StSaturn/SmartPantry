"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  D,
  MAX_SERVINGS,
  MIN_SERVINGS,
  SERVINGS_ERROR_MESSAGES,
  parseQuantity,
  parseServingsInput,
  toStoredQuantity,
} from "@smartpantry/domain";
import { ErrorMessage } from "@/components/error-message";
import { api, toScreenError, type ScreenError } from "@/lib/trpc-client";

type Preview = Awaited<ReturnType<typeof api.cooking.preview.query>>;
type Line = Preview["lines"][number];
type Allocation = Line["allocations"][number];

const BLOCKED_REASON: Readonly<{ [reason: string]: string }> = {
  name_match_only: "matched by name only, so its amount cannot be trusted",
  approximate_amount: "has an approximate amount",
  unknown_amount: "has no amount",
  cannot_compare: "is in a unit that cannot be compared (for example weight versus volume)",
  empty: "is already empty",
};

const keyOf = (position: number, itemId: string) => `${position}:${itemId}`;

function newKey(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === "function") return c.randomUUID();
  const bytes = c.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Turns what the person typed ("250 g", "1 cup") into a base-unit decimal using the domain
 * parser, or says what is wrong. Rules stay in packages/domain; this only calls them.
 */
function readAmount(text: string, unit: Allocation["unit"]): { value: string } | { error: string } {
  const parsed = parseQuantity(text);
  if (parsed.value === null) return { error: "Enter an amount such as 250 g or 1 cup." };
  const stored = toStoredQuantity(parsed);
  const unitOk = stored.unit === unit || (stored.unit === null && unit === "each");
  if (!unitOk) {
    const kind = unit === "g" ? "a weight" : unit === "ml" ? "a volume" : "a count";
    return { error: `Use ${kind} for this item.` };
  }
  if (stored.value === null || !new D(stored.value).greaterThan(0)) {
    return { error: "Enter an amount above zero." };
  }
  return { value: stored.value };
}

function Row({
  line,
  alloc,
  checked,
  text,
  error,
  onToggle,
  onText,
}: {
  line: Line;
  alloc: Allocation;
  checked: boolean;
  text: string;
  error: string | null;
  onToggle: (position: number, itemId: string, on: boolean) => void;
  onText: (position: number, itemId: string, value: string) => void;
}) {
  const id = useId();
  const k = keyOf(line.position, alloc.pantryItemId);
  return (
    <li>
      <div style={{ display: "flex", gap: "0.5rem", alignItems: "baseline", flexWrap: "wrap" }}>
        <input
          id={`${id}-cb`}
          type="checkbox"
          checked={checked}
          onChange={(e) => onToggle(line.position, alloc.pantryItemId, e.target.checked)}
          aria-label={`Deduct ${alloc.name} for ${line.name}`}
        />
        <label htmlFor={`${id}-cb`} style={{ fontWeight: 400 }}>
          {alloc.name}
        </label>
        <label htmlFor={`${id}-amt`} style={{ fontWeight: 400 }}>
          Amount to deduct
        </label>
        <input
          id={`${id}-amt`}
          type="text"
          autoComplete="off"
          value={text}
          disabled={!checked}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          onChange={(e) => onText(line.position, alloc.pantryItemId, e.target.value)}
          style={{ width: "8rem" }}
          data-key={k}
        />
      </div>
      {error ? (
        <p id={`${id}-err`} role="alert" className="error">
          {alloc.name}: {error}
        </p>
      ) : null}
    </li>
  );
}

export function CookReview({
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
  const [text, setText] = useState<string | null>(null);
  const [servingsError, setServingsError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [doneId, setDoneId] = useState<string | null>(null);
  const request = useRef(0);
  const attempt = useRef<{ key: string; payload: string } | null>(null);

  const load = useCallback(async () => {
    const mine = ++request.current;
    setError(null);
    try {
      const p = await api.cooking.preview.query({
        recipeId,
        ...(servings === undefined ? {} : { servings }),
      });
      if (mine !== request.current) return;
      setPreview(p);
      // Only lines the pantry fully covers start selected; short lines are the person's call.
      const pre = new Set<string>();
      for (const l of p.lines)
        if (l.preselected)
          for (const a of l.allocations) pre.add(keyOf(l.position, a.pantryItemId));
      setSelected(pre);
      setTyped({});
      setDoneId(null);
      setSaveError(null);
      attempt.current = null;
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

  const toggle = (position: number, itemId: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(keyOf(position, itemId));
      else next.delete(keyOf(position, itemId));
      return next;
    });
  const onType = (position: number, itemId: string, value: string) =>
    setTyped((prev) => ({ ...prev, [keyOf(position, itemId)]: value }));

  // What would be sent: exact proposed values, unless the person typed a different amount.
  const chosen: {
    position: number;
    pantryItemId: string;
    value: string;
    unit: Allocation["unit"];
  }[] = [];
  const problems = new Map<string, string>();
  const itemTotals = new Map<string, InstanceType<typeof D>>();
  if (preview) {
    for (const l of preview.lines) {
      for (const a of l.allocations) {
        const k = keyOf(l.position, a.pantryItemId);
        if (!selected.has(k)) continue;
        let value = a.value;
        const edited = typed[k];
        if (edited !== undefined && edited.trim() !== a.display.trim()) {
          const read = readAmount(edited, a.unit);
          if ("error" in read) {
            problems.set(k, read.error);
            continue;
          }
          value = read.value;
        }
        chosen.push({ position: l.position, pantryItemId: a.pantryItemId, value, unit: a.unit });
        itemTotals.set(a.pantryItemId, (itemTotals.get(a.pantryItemId) ?? new D(0)).plus(value));
      }
    }
  }
  const overdrawn: string[] = [];
  if (preview) {
    for (const info of preview.items) {
      const total = itemTotals.get(info.id);
      if (total && total.greaterThan(info.available)) overdrawn.push(info.name);
    }
  }
  const canConfirm =
    !!preview && chosen.length > 0 && problems.size === 0 && overdrawn.length === 0 && !doneId;

  async function confirm() {
    if (!preview || !canConfirm) return;
    setSaving(true);
    setSaveError(null);
    // A retry of the same request reuses its key; any change gets a new one.
    const payload = JSON.stringify([preview.recipeVersionId, preview.servings, chosen]);
    if (attempt.current === null || attempt.current.payload !== payload) {
      attempt.current = { key: newKey(), payload };
    }
    try {
      const r = await api.cooking.confirm.mutate({
        idempotencyKey: attempt.current.key,
        recipeVersionId: preview.recipeVersionId,
        servings: preview.servings,
        allocations: chosen,
      });
      const n = r.record.deductions.length;
      setStatus(
        `Deducted from ${n} pantry ${n === 1 ? "item" : "items"}. You can undo this from the next page.`,
      );
      setDoneId(r.record.id);
    } catch (e) {
      // The selection and typed amounts stay as they were so the person can try again.
      setSaveError(toScreenError(e));
    }
    setSaving(false);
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

  const deductable = preview.lines.filter((l) => l.allocations.length > 0);
  const cannot = preview.lines.filter((l) => l.kind === "uncertain");
  const nothing = preview.lines.filter((l) => l.kind === "none");

  return (
    <>
      <h1>I cooked this: {preview.title}</h1>
      <p className="hint">
        This only reads your pantry. Nothing is deducted until you confirm. Only exact pantry
        amounts can be deducted; approximate ones need updating in the pantry first.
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
      <p role="status" className="hint" id="cook-status">
        {status || `For ${preview.servings} servings: ${preview.summary}`}
      </p>
      {saveError ? <ErrorMessage error={saveError} /> : null}
      <p>
        <button type="button" disabled={saving} onClick={() => void load()}>
          Refresh pantry check
        </button>{" "}
        <span className="hint">Reloading discards the amounts you have changed here.</span>
      </p>
      {overdrawn.length > 0 ? (
        <p role="alert" className="error">
          Together these use more {overdrawn.join(", ")} than you have. Lower an amount or skip a
          line.
        </p>
      ) : null}

      {deductable.length === 0 ? (
        <p className="banner">
          Nothing in your pantry can be deducted for this recipe at {preview.servings} servings.
        </p>
      ) : null}

      {deductable.length > 0 ? (
        <section aria-labelledby={`${id}-deduct-h`}>
          <h2 id={`${id}-deduct-h`}>What to deduct</h2>
          <ul style={{ listStyle: "none", padding: 0 }}>
            {deductable.map((l) => (
              <li key={l.position}>
                <strong>
                  {l.required} {l.name}
                </strong>
                <div className="hint">
                  {l.kind === "short" ? "Less in the pantry than needed. " : null}
                  {l.note}
                </div>
                <ul style={{ listStyle: "none" }}>
                  {l.allocations.map((a) => {
                    const k = keyOf(l.position, a.pantryItemId);
                    return (
                      <Row
                        key={k}
                        line={l}
                        alloc={a}
                        checked={selected.has(k)}
                        text={typed[k] ?? a.display}
                        error={problems.get(k) ?? null}
                        onToggle={toggle}
                        onText={onType}
                      />
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {cannot.length > 0 ? (
        <section aria-labelledby={`${id}-cannot-h`}>
          <h2 id={`${id}-cannot-h`}>Cannot be deducted</h2>
          <p className="hint">
            These are in your pantry but not as an exact amount, so nothing is proposed. Update the
            pantry item to change it.
          </p>
          <ul>
            {cannot.map((l) => (
              <li key={l.position}>
                {l.required} {l.name}
                <ul>
                  {l.blocked.map((b) => (
                    <li key={b.pantryItemId} className="hint">
                      {b.name} ({b.display}) {BLOCKED_REASON[b.reason] ?? "cannot be deducted"}.
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {nothing.length > 0 ? (
        <section aria-labelledby={`${id}-none-h`}>
          <h2 id={`${id}-none-h`}>Nothing to deduct</h2>
          <ul>
            {nothing.map((l) => (
              <li key={l.position}>
                {l.required} {l.name} <span className="hint">: {l.note}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {deductable.length > 0 ? (
        <div className="row" style={{ marginTop: "0.75rem" }}>
          <button type="button" disabled={saving || !canConfirm} onClick={() => void confirm()}>
            {saving
              ? "Deducting…"
              : `Confirm and deduct ${chosen.length} ${chosen.length === 1 ? "amount" : "amounts"}`}
          </button>
          {doneId ? <Link href={`/cooking/${doneId}`}>See what changed and undo</Link> : null}
        </div>
      ) : null}
      <p>
        <Link href={`/recipes/${recipeId}`}>Back to the recipe</Link>
      </p>
    </>
  );
}
