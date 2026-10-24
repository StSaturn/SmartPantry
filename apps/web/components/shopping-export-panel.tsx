"use client";
import { flushSync } from "react-dom";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  CLOSE_PREVIEW_BUTTON,
  CONTENT_LINE,
  COPY_BUTTON,
  COPY_UNAVAILABLE,
  DISCLOSURE,
  EMPTY_CONTROLS_REASON,
  EMPTY_LIST_MESSAGE,
  EXPORT_CONTROL_LABEL,
  EXPORT_LOADING_REASON,
  EXPORT_OUTCOME_TEXT,
  LIST_CHANGED_NOTICE,
  PREPARE_FAILED_MESSAGE,
  PREVIEW_CLOSED_ANNOUNCEMENT,
  PREVIEW_HEADING,
  REFRESH_PREVIEW_BUTTON,
  SHARE_BUTTON,
  SHARE_UNAVAILABLE,
  TEXT_BLOCK_NAME,
  allCheckedMessage,
  formatShoppingListText,
  previewOpenedAnnouncement,
  scopeLine,
  type ExportOutcome,
  type MeasurementSystem,
  type ShoppingExportItem,
  type ShoppingExportText,
} from "@smartpantry/domain";
import { browserPorts, localIsoDate, type ExportPorts } from "@/lib/shopping-export-ports";

interface Snapshot extends ShoppingExportText {
  generatedOn: string;
  ports: ExportPorts;
}

/** Clear, then set in the next task, so a repeated identical message is announced again. */
function useAnnounce() {
  const [text, setText] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const announce = useCallback((message: string) => {
    clearTimeout(timer.current);
    flushSync(() => setText(""));
    timer.current = setTimeout(() => setText(message), 0);
  }, []);
  return [text, announce] as const;
}

export function ShoppingExportPanel({
  items,
  measurementSystem,
  savedOn,
  exportPorts,
}: {
  items: readonly ShoppingExportItem[] | null;
  measurementSystem: MeasurementSystem;
  savedOn: string | null;
  exportPorts?: ExportPorts | undefined;
}) {
  const ids = useId();
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const [outcome, setOutcome] = useState<ExportOutcome | null>(null);
  const [announced, announce] = useAnnounce();
  const trigger = useRef<HTMLButtonElement>(null);
  const region = useRef<HTMLElement>(null);
  useEffect(() => region.current?.focus(), [snap]);

  const format = (generatedOn: string) =>
    formatShoppingListText({ items: items ?? [], measurementSystem, generatedOn, savedOn });

  function build(ports: ExportPorts) {
    const generatedOn = localIsoDate(ports.now());
    const result = format(generatedOn);
    setOutcome(null);
    setFailed(!result.ok);
    setSnap(result.ok ? { ...result.value, generatedOn, ports } : null);
    announce(
      result.ok ? previewOpenedAnnouncement(result.value.includedCount) : PREPARE_FAILED_MESSAGE,
    );
  }

  async function send(call: () => Promise<ExportOutcome>, onError: ExportOutcome) {
    let result: ExportOutcome;
    try {
      result = await call();
    } catch {
      result = onError;
    }
    setOutcome(result);
    announce(EXPORT_OUTCOME_TEXT[result]);
  }

  const current = snap ? format(snap.generatedOn) : null;
  const stale = !!snap && !!current?.ok && current.value.text !== snap.text;
  useEffect(() => {
    if (stale) announce(LIST_CHANGED_NOTICE);
  }, [stale, announce]);
  const loading = items === null;
  const empty = snap?.includedCount === 0;
  const reason = (copyReason: string | null) => (empty ? EMPTY_CONTROLS_REASON : copyReason);
  const copyReason = snap && reason(snap.ports.copy ? null : COPY_UNAVAILABLE);
  const shareReason = snap && reason(snap.ports.share ? null : SHARE_UNAVAILABLE);
  const shareId = shareReason === copyReason ? `${ids}-copy` : `${ids}-share`;

  return (
    <div>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announced}
      </div>
      <button
        type="button"
        ref={trigger}
        disabled={loading}
        aria-describedby={loading ? `${ids}-load` : undefined}
        onClick={() => (snap ? region.current?.focus() : build(exportPorts ?? browserPorts()))}
      >
        {EXPORT_CONTROL_LABEL}
      </button>
      {loading ? (
        <p id={`${ids}-load`} className="hint">
          {EXPORT_LOADING_REASON}
        </p>
      ) : null}
      {failed ? <p className="error">{PREPARE_FAILED_MESSAGE}</p> : null}
      {snap ? (
        <section aria-labelledby={`${ids}-h`} tabIndex={-1} ref={region}>
          <h2 id={`${ids}-h`}>{PREVIEW_HEADING}</h2>
          <p>
            {empty
              ? snap.omittedCheckedCount > 0
                ? allCheckedMessage(snap.omittedCheckedCount)
                : EMPTY_LIST_MESSAGE
              : scopeLine(snap.includedCount, snap.omittedCheckedCount)}
          </p>
          <p>{CONTENT_LINE}</p>
          <p>{DISCLOSURE}</p>
          {empty ? null : (
            <textarea
              readOnly
              aria-label={TEXT_BLOCK_NAME}
              value={snap.text}
              rows={Math.min(snap.text.split("\n").length + 1, 14)}
              style={{ width: "100%" }}
            />
          )}
          {outcome ? <p>{EXPORT_OUTCOME_TEXT[outcome]}</p> : null}
          {stale ? <p>{LIST_CHANGED_NOTICE}</p> : null}
          <div className="row">
            <button
              type="button"
              disabled={!!copyReason}
              aria-describedby={copyReason ? `${ids}-copy` : undefined}
              onClick={() =>
                void send(
                  () => snap.ports.copy!(snap.text).then(() => "copied" as const),
                  "copy-failed",
                )
              }
            >
              {COPY_BUTTON}
            </button>
            <button
              type="button"
              disabled={!!shareReason}
              aria-describedby={shareReason ? shareId : undefined}
              onClick={() =>
                void send(
                  () =>
                    snap.ports.share!(snap.text).then((r) =>
                      r === "cancelled" ? "share-cancelled" : "share-closed",
                    ),
                  "share-failed",
                )
              }
            >
              {SHARE_BUTTON}
            </button>
            {stale ? (
              <button type="button" onClick={() => build(snap.ports)}>
                {REFRESH_PREVIEW_BUTTON}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setSnap(null);
                announce(PREVIEW_CLOSED_ANNOUNCEMENT);
                trigger.current?.focus();
              }}
            >
              {CLOSE_PREVIEW_BUTTON}
            </button>
          </div>
          {copyReason ? (
            <p id={`${ids}-copy`} className="hint">
              {copyReason}
            </p>
          ) : null}
          {shareReason && shareReason !== copyReason ? (
            <p id={shareId} className="hint">
              {shareReason}
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
