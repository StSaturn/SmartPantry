"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { api, toScreenError, type ScreenError } from "@/lib/trpc-client";

type Prefs = Awaited<ReturnType<typeof api.preferences.get.query>>;
type Kind = "allergy" | "medical" | "religious" | "other_exclusion";

const KIND_LABELS: Record<Kind, string> = {
  allergy: "Allergy",
  medical: "Medical exclusion",
  religious: "Religious exclusion",
  other_exclusion: "Other exclusion",
};

function ErrorMessage({ error }: { error: ScreenError }) {
  switch (error.kind) {
    case "expired":
      return (
        <p role="alert" className="banner">
          Your session expired. <Link href="/sign-in?reason=expired">Sign in again</Link> to
          continue.
        </p>
      );
    case "signed-out":
      return (
        <p role="alert" className="banner">
          You are signed out. <Link href="/sign-in?reason=signed-out">Sign in</Link> to continue.
        </p>
      );
    case "denied":
      return (
        <p role="alert" className="banner">
          You do not have access to this household. Sign out and sign in again; if this keeps
          happening, your account setup may not have finished.
        </p>
      );
    case "not-found":
      return (
        <p role="alert" className="error">
          That item no longer exists.
        </p>
      );
    case "validation":
      return (
        <p role="alert" className="error">
          {error.message}
        </p>
      );
    case "limit":
      return (
        <p role="alert" className="error">
          You reached the limit of 50 entries in this list.
        </p>
      );
    case "offline":
      return (
        <p role="alert" className="error">
          Could not reach the server. Check your connection and try again.
        </p>
      );
    default:
      return (
        <p role="alert" className="error">
          Something went wrong. Try again.
        </p>
      );
  }
}

function AddForm({
  legend,
  hint,
  withKind,
  onAdd,
}: {
  legend: string;
  hint: string;
  withKind?: boolean;
  onAdd: (label: string, kind: Kind) => Promise<ScreenError | null>;
}) {
  const id = useId();
  const [error, setError] = useState<ScreenError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const label = String(data.get("label") ?? "").trim();
    if (!label) {
      setError({ kind: "validation", message: "Enter a value to add." });
      return;
    }
    setBusy(true);
    const result = await onAdd(label, (data.get("kind") as Kind | null) ?? "allergy");
    setBusy(false);
    setError(result);
    if (!result) form.reset();
  }

  return (
    <form onSubmit={submit} noValidate aria-label={`Add: ${legend}`}>
      <p id={`${id}-hint`} className="hint">
        {hint}
      </p>
      <div className="row">
        {withKind ? (
          <div>
            <label htmlFor={`${id}-kind`}>Type</label>
            <select id={`${id}-kind`} name="kind" defaultValue="allergy">
              {(Object.keys(KIND_LABELS) as Kind[]).map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        <div>
          <label htmlFor={`${id}-label`}>{legend}</label>
          <input
            id={`${id}-label`}
            name="label"
            type="text"
            maxLength={80}
            autoComplete="off"
            aria-describedby={`${id}-hint`}
            aria-invalid={error ? true : undefined}
          />
        </div>
        <button type="submit" disabled={busy}>
          Add
        </button>
      </div>
      <div aria-live="polite">{error ? <ErrorMessage error={error} /> : null}</div>
    </form>
  );
}

export function PreferencesScreen() {
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [loadError, setLoadError] = useState<ScreenError | null>(null);
  const [actionError, setActionError] = useState<ScreenError | null>(null);
  const [status, setStatus] = useState("");
  const unitsId = useId();

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setPrefs(await api.preferences.get.query());
    } catch (e) {
      setLoadError(toScreenError(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<unknown>, message: string): Promise<ScreenError | null> {
    setActionError(null);
    try {
      await action();
      await load();
      setStatus(message);
      return null;
    } catch (e) {
      const err = toScreenError(e);
      setActionError(err);
      return err;
    }
  }

  if (loadError) {
    return (
      <>
        <ErrorMessage error={loadError} />
        {loadError.kind === "offline" || loadError.kind === "unknown" ? (
          <button type="button" onClick={() => void load()}>
            Try again
          </button>
        ) : null}
      </>
    );
  }
  if (!prefs) {
    return (
      <p role="status" aria-busy="true">
        Loading your preferences…
      </p>
    );
  }

  return (
    <>
      <p id="prefs-status" role="status" className="hint">
        {status}
      </p>
      {actionError ? <ErrorMessage error={actionError} /> : null}

      <section aria-labelledby="units-h">
        <h2 id="units-h">Measurement system</h2>
        <label htmlFor={unitsId}>Show quantities in</label>
        <select
          id={unitsId}
          value={prefs.measurementSystem}
          onChange={(e) =>
            void run(
              () =>
                api.preferences.setMeasurementSystem.mutate({
                  measurementSystem: e.target.value as "us_customary" | "metric",
                }),
              "Measurement system saved.",
            )
          }
        >
          <option value="us_customary">US customary (cups, ounces)</option>
          <option value="metric">Metric (grams, milliliters)</option>
        </select>
      </section>

      <section aria-labelledby="restrictions-h">
        <h2 id="restrictions-h">Allergies and exclusions</h2>
        <p className="hint">
          These are treated as hard rules: the app will not propose foods that match them. Smart
          Pantry filters on what you enter here and cannot guarantee a food is safe, so always check
          labels.
        </p>
        {prefs.restrictions.length === 0 ? (
          <p className="hint">None added.</p>
        ) : (
          <ul className="chips" aria-label="Your allergies and exclusions">
            {prefs.restrictions.map((r) => (
              <li key={r.id}>
                <span>
                  {r.label} <span className="hint">({KIND_LABELS[r.kind]})</span>
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${r.label}`}
                  onClick={() =>
                    void run(
                      () => api.preferences.removeRestriction.mutate({ id: r.id }),
                      `${r.label} removed.`,
                    )
                  }
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <AddForm
          legend="Allergy or exclusion"
          hint="For example: peanuts, shellfish, gluten, pork."
          withKind
          onAdd={(label, kind) =>
            run(() => api.preferences.addRestriction.mutate({ label, kind }), `${label} added.`)
          }
        />
      </section>

      <section aria-labelledby="dislikes-h">
        <h2 id="dislikes-h">Dislikes</h2>
        <p className="hint">
          Soft preferences: suggestions avoid these when they can, but may include them.
        </p>
        {prefs.dislikes.length === 0 ? (
          <p className="hint">None added.</p>
        ) : (
          <ul className="chips" aria-label="Your dislikes">
            {prefs.dislikes.map((d) => (
              <li key={d.id}>
                <span>{d.label}</span>
                <button
                  type="button"
                  aria-label={`Remove ${d.label}`}
                  onClick={() =>
                    void run(
                      () => api.preferences.removeDislike.mutate({ id: d.id }),
                      `${d.label} removed.`,
                    )
                  }
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <AddForm
          legend="Disliked food"
          hint="For example: olives, cilantro."
          onAdd={(label) =>
            run(() => api.preferences.addDislike.mutate({ label }), `${label} added.`)
          }
        />
      </section>
    </>
  );
}
