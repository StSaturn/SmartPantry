"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import {
  FULLNESS_LABELS,
  describeStoredQuantity,
  describeUncertainty,
  isFullnessDerived,
} from "@smartpantry/domain";
import type { PantryItemDTO } from "@smartpantry/api";
import { ErrorMessage } from "@/components/error-message";
import { api, toScreenError, type ScreenError } from "@/lib/trpc-client";

type ReviewItem = PantryItemDTO & { lastChangedAt: string; needsReview: boolean };
type Location = { id: string; name: string };
type Band = keyof typeof FULLNESS_LABELS;

const dateOf = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });

function Row({
  item,
  locationName,
  busy,
  skipped,
  onConfirm,
  onEmpty,
  onSkip,
  onAdjust,
}: {
  item: ReviewItem;
  locationName: string;
  busy: boolean;
  skipped: boolean;
  onConfirm: () => void;
  onEmpty: () => void;
  onSkip: () => void;
  onAdjust: (input: { amount?: string; fullness?: Band; ack: boolean }) => Promise<boolean>;
}) {
  const id = useId();
  const [adjusting, setAdjusting] = useState(false);
  const [amount, setAmount] = useState("");
  const [fullness, setFullness] = useState<Band>("unknown");
  const [ack, setAck] = useState(false);
  const d = describeStoredQuantity(item.quantity);
  const why = describeUncertainty(item.quantity);
  const confirmable = item.quantity.value !== null && item.quantity.unit !== null;
  const replaces =
    fullness !== "unknown" &&
    amount.trim() === "" &&
    item.packageSize !== null &&
    item.quantity.value !== null &&
    !isFullnessDerived(item.quantity);

  return (
    <li id={`review-row-${item.id}`} tabIndex={-1} className="banner" aria-label={item.name}>
      <div>
        <strong>{item.name}</strong> <span className="hint">in {locationName}</span>
      </div>
      <div>
        {d.primary}
        {d.approximate && item.quantity.value === null ? " (approximate)" : ""}
        {skipped ? <span className="hint"> · Skipped for now</span> : null}
      </div>
      {why ? <div className="hint">{why}</div> : null}
      <div className="hint">
        Last changed {dateOf(item.lastChangedAt)}.
        {item.packageSize ? ` Package size: ${item.packageSize.originalText}.` : ""}
      </div>
      <div className="row" role="group" aria-label={`Actions for ${item.name}`}>
        {confirmable && item.needsReview ? (
          <button type="button" disabled={busy} onClick={onConfirm}>
            Confirm
            <span className="sr-only"> {item.name}</span>
          </button>
        ) : null}
        <button
          type="button"
          disabled={busy}
          aria-expanded={adjusting}
          onClick={() => setAdjusting((a) => !a)}
        >
          Adjust
          <span className="sr-only"> {item.name}</span>
        </button>
        <button type="button" disabled={busy} onClick={onEmpty}>
          Mark empty
          <span className="sr-only"> {item.name}</span>
        </button>
        <button type="button" disabled={busy} aria-pressed={skipped} onClick={onSkip}>
          {skipped ? "Undo skip" : "Skip"}
          <span className="sr-only"> {item.name}</span>
        </button>
      </div>
      {adjusting ? (
        <form
          aria-label={`Adjust ${item.name}`}
          onSubmit={(e) => {
            e.preventDefault();
            void onAdjust({
              ...(amount.trim() !== "" ? { amount } : {}),
              ...(amount.trim() === "" && fullness !== "unknown" ? { fullness } : {}),
              ack,
            }).then((saved) => {
              // Only a saved change clears the form; a refusal keeps what was typed.
              if (saved) {
                setAdjusting(false);
                setAmount("");
                setFullness("unknown");
                setAck(false);
              }
            });
          }}
        >
          <div className="row">
            <div>
              <label htmlFor={`${id}-amt`}>New amount for {item.name}</label>
              <input
                id={`${id}-amt`}
                type="text"
                autoComplete="off"
                maxLength={200}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            {item.packageSize ? (
              <div>
                <label htmlFor={`${id}-band`}>Or how full it is</label>
                <select
                  id={`${id}-band`}
                  value={fullness}
                  onChange={(e) => {
                    setFullness(e.target.value as Band);
                    setAck(false);
                  }}
                >
                  {(Object.keys(FULLNESS_LABELS) as Band[]).map((k) => (
                    <option key={k} value={k}>
                      {k === "unknown" ? "Not specified" : FULLNESS_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
          {!item.packageSize ? (
            <p className="hint">Add a package size in the pantry to choose a fullness.</p>
          ) : null}
          {replaces ? (
            <p>
              <input
                id={`${id}-ack`}
                type="checkbox"
                checked={ack}
                onChange={(e) => setAck(e.target.checked)}
              />{" "}
              <label htmlFor={`${id}-ack`} style={{ fontWeight: 400 }}>
                Replace the exact amount with an estimate from this fullness
              </label>
            </p>
          ) : null}
          <button type="submit" disabled={busy || (amount.trim() === "" && fullness === "unknown")}>
            Save {item.name}
          </button>
        </form>
      ) : null}
    </li>
  );
}

/** A quick, user-opened review: confirm, adjust, mark empty, or skip. Nothing changes until a button is pressed. */
export function PantryReview() {
  const [items, setItems] = useState<ReviewItem[] | null>(null);
  const [locations, setLocations] = useState<Location[]>([]);
  const [loadError, setLoadError] = useState<ScreenError | null>(null);
  const [actionError, setActionError] = useState<ScreenError | null>(null);
  const [status, setStatus] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  // After a keyboard action the pressed button may disappear; keep focus on the item's row.
  const [focusRow, setFocusRow] = useState<string | null>(null);
  useEffect(() => {
    if (focusRow !== null && busyId === null) {
      document.getElementById(`review-row-${focusRow}`)?.focus();
      setFocusRow(null);
    }
  }, [focusRow, busyId]);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [list, locs] = await Promise.all([
        api.pantry.reviewList.query(),
        api.storage.list.query(),
      ]);
      setItems(list as ReviewItem[]);
      setLocations(locs);
    } catch (e) {
      setLoadError(toScreenError(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function run(
    item: ReviewItem,
    action: Parameters<typeof api.pantry.reconcile.mutate>[0]["action"],
    done: (updated: PantryItemDTO) => string,
  ): Promise<boolean> {
    if (busyId !== null) return false;
    setBusyId(item.id);
    setActionError(null);
    let saved: PantryItemDTO | null = null;
    try {
      const r = await api.pantry.reconcile.mutate({
        id: item.id,
        expectedUpdatedAt: item.updatedAt,
        action,
      });
      saved = r.item;
      setStatus(done(r.item));
    } catch (e) {
      const err = toScreenError(e);
      setActionError(err);
      setStatus("");
      if (err.kind === "stale") await load();
    }
    if (saved !== null) {
      // The write already committed; a failed refresh must not be reported as a failed write.
      try {
        setItems((await api.pantry.reviewList.query()) as ReviewItem[]);
      } catch {
        setStatus(`${done(saved)} The list could not be refreshed; use Refresh the list.`);
        setActionError({ kind: "offline" });
      }
    }
    setFocusRow(item.id);
    setBusyId(null);
    return saved !== null;
  }

  if (loadError) {
    return (
      <>
        <ErrorMessage error={loadError} />
        {["offline", "unknown"].includes(loadError.kind) ? (
          <button type="button" onClick={() => void load()}>
            Try again
          </button>
        ) : null}
      </>
    );
  }
  if (items === null) {
    return (
      <p role="status" aria-busy="true">
        Loading your pantry…
      </p>
    );
  }

  const nameOf = (id: string) => locations.find((l) => l.id === id)?.name ?? "";
  const groups = locations
    .map((l) => ({ location: l, rows: items.filter((i) => i.locationId === l.id) }))
    .filter((g) => g.rows.length > 0);
  const needing = items.filter((i) => i.needsReview).length;

  return (
    <>
      <p className="hint">
        Nothing changes until you press a button for an item. Items with approximate or unknown
        amounts are listed first. <Link href="/pantry">Back to the pantry</Link>
      </p>
      <p role="status" className="hint" id="review-status">
        {status}
      </p>
      {actionError ? (
        <>
          <ErrorMessage error={actionError} />
          {["offline", "unknown"].includes(actionError.kind) ? (
            <button type="button" onClick={() => void load()}>
              Refresh the list
            </button>
          ) : null}
        </>
      ) : null}
      {items.length === 0 ? (
        <p className="banner">Nothing to review. Your pantry is empty.</p>
      ) : needing === 0 ? (
        <p className="banner">Nothing needs review right now. Every amount below is exact.</p>
      ) : (
        <p className="hint">
          {needing} {needing === 1 ? "item has" : "items have"} an approximate or unknown amount.
        </p>
      )}
      {groups.map((g) => (
        <section key={g.location.id} aria-labelledby={`loc-${g.location.id}`}>
          <h2 id={`loc-${g.location.id}`}>{g.location.name}</h2>
          <ul style={{ listStyle: "none", padding: 0 }}>
            {g.rows.map((item) => (
              <Row
                key={item.id}
                item={item}
                locationName={nameOf(item.locationId)}
                busy={busyId !== null}
                skipped={skipped.has(item.id)}
                onSkip={() =>
                  setSkipped((s) => {
                    const n = new Set(s);
                    if (n.has(item.id)) n.delete(item.id);
                    else n.add(item.id);
                    return n;
                  })
                }
                onConfirm={() =>
                  void run(
                    item,
                    { kind: "confirm" },
                    (u) => `${u.name} confirmed: ${describeStoredQuantity(u.quantity).primary}.`,
                  )
                }
                onEmpty={() => void run(item, { kind: "empty" }, (u) => `${u.name} marked empty.`)}
                onAdjust={({ amount, fullness, ack }) =>
                  run(
                    item,
                    {
                      kind: "adjust",
                      ...(amount !== undefined ? { amount } : {}),
                      ...(fullness !== undefined ? { fullness } : {}),
                      ...(ack ? { acknowledgeReplaceExact: true } : {}),
                    },
                    (u) => `${u.name} is now ${describeStoredQuantity(u.quantity).primary}.`,
                  )
                }
              />
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
