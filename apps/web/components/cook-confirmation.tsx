"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ErrorMessage } from "@/components/error-message";
import { api, toScreenError, type ScreenError } from "@/lib/trpc-client";

type Record = Awaited<ReturnType<typeof api.cooking.get.query>>;

const BLOCKED: Readonly<{ [reason: string]: string }> = {
  changed:
    "Undo is not available because a pantry item changed after you cooked. Adjust the pantry by hand instead.",
  archived:
    "Undo is not available because an item from this cook was archived. Restore it or adjust the pantry by hand.",
  undone: "This cook was already undone.",
};

/** What a cook changed, with a whole-cook undo. Nothing here edits the pantry except Undo. */
export function CookConfirmation({ id }: { id: string }) {
  const [record, setRecord] = useState<Record | null>(null);
  const [error, setError] = useState<ScreenError | null>(null);
  const [actionError, setActionError] = useState<ScreenError | null>(null);
  const [working, setWorking] = useState(false);
  const [status, setStatus] = useState("");

  const load = useCallback(async () => {
    setError(null);
    try {
      setRecord(await api.cooking.get.query({ id }));
    } catch (e) {
      setError(toScreenError(e));
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function undo() {
    setWorking(true);
    setActionError(null);
    try {
      const r = await api.cooking.undo.mutate({ id });
      setRecord(r.record);
      setStatus(
        r.changed
          ? "Undone. Your pantry is back to what it was before you cooked."
          : "This cook was already undone. Nothing changed.",
      );
    } catch (e) {
      // Nothing was changed: undo is all or nothing.
      setActionError(toScreenError(e));
      await load();
    }
    setWorking(false);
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
            <Link href="/pantry">Back to the pantry</Link>
          </p>
        )}
      </>
    );
  }
  if (!record) {
    return (
      <p role="status" aria-busy="true">
        Loading what changed…
      </p>
    );
  }

  return (
    <>
      <h1>
        {record.undone ? "Undone: " : "Cooked: "}
        {record.title}
      </h1>
      <p className="hint">
        For {record.servings} {record.servings === 1 ? "serving" : "servings"}. Nothing else in your
        pantry changed.
      </p>
      <p role="status" className="hint">
        {status}
      </p>
      {actionError ? <ErrorMessage error={actionError} /> : null}

      <section aria-labelledby="cook-changes-h">
        <h2 id="cook-changes-h">
          {record.undone ? "What was undone" : "What changed in your pantry"}
        </h2>
        <ul>
          {record.deductions.map((d) => (
            <li key={d.eventId}>
              <strong>{d.name}</strong>: used {d.amount}.{" "}
              {record.undone
                ? `Was ${d.after}, back to ${d.before}.`
                : `Before ${d.before}, now ${d.after}.`}
            </li>
          ))}
        </ul>
      </section>

      <div className="row">
        {record.undone ? null : (
          <button type="button" disabled={working || !record.canUndo} onClick={() => void undo()}>
            {working ? "Undoing…" : "Undo this cook"}
          </button>
        )}
        <Link href="/pantry">View pantry</Link>
        <Link href={`/recipes/${record.recipeId}`}>Back to the recipe</Link>
      </div>
      {!record.canUndo && record.undoBlockedReason ? (
        <p className="hint">{BLOCKED[record.undoBlockedReason]}</p>
      ) : null}
    </>
  );
}
