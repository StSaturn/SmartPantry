"use client";
import { useEffect, useId, useRef, useState } from "react";
import { BARCODE_ERROR_MESSAGES, CATALOG_WORDING, normalizeBarcode } from "@smartpantry/domain";
import type { CatalogProductDTO } from "@smartpantry/api";
import { ErrorMessage } from "@/components/error-message";
import { api, toScreenError, type ScreenError } from "@/lib/trpc-client";

/** What the form lets a lookup fill in, decided at response time (Task 011, AC1, AC5). */
export interface PrefillTarget {
  /** True when the Name field is blank and the user has not typed in it. */
  canFillName: () => boolean;
  /** True when the Package size field is blank and the user has not typed in it. */
  canFillPackageSize: () => boolean;
  fill: (changes: {
    name?: string;
    packageSize?: { text: string; ounceKind: "mass" | "fluid" | null };
  }) => void;
}

type Phase =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "invalid"; message: string }
  | { kind: "miss" }
  | { kind: "unavailable" }
  | { kind: "session"; error: ScreenError }
  | { kind: "found"; product: CatalogProductDTO; filled: string[] };

const SESSION_KINDS: ScreenError["kind"][] = ["expired", "signed-out", "denied"];

function observedDate(iso: string): string {
  return iso.slice(0, 10); // UTC date
}

/**
 * Barcode lookup for the add-item form (web, typed or pasted barcode only). The result is a PROPOSAL:
 * it only fills fields the user has not typed in, never sets an amount, and nothing is saved until the
 * user presses the form's own Save. Look up is `type="button"`, and Enter in the field runs the lookup
 * without submitting the form. `resetSignal` changes when the form is saved or reset: any lookup still in
 * flight is then discarded, and the provenance line clears.
 */
export function BarcodeLookup({
  target,
  resetSignal,
}: {
  target: PrefillTarget;
  resetSignal: number;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const request = useRef(0);
  const textRef = useRef("");
  const targetRef = useRef(target);
  targetRef.current = target;
  const loading = phase.kind === "loading";

  useEffect(() => {
    // The form was saved or reset: forget the barcode, the provenance, and any request in flight.
    request.current += 1;
    textRef.current = "";
    setText("");
    setPhase({ kind: "idle" });
  }, [resetSignal]);

  async function run() {
    if (loading) return;
    const parsed = normalizeBarcode(text);
    if (!parsed.ok) {
      setPhase({ kind: "invalid", message: BARCODE_ERROR_MESSAGES[parsed.error] });
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setPhase({ kind: "unavailable" });
      return;
    }
    const mine = ++request.current;
    const started = textRef.current;
    setPhase({ kind: "loading" });
    let result: Awaited<ReturnType<typeof api.catalog.lookup.mutate>>;
    try {
      result = await api.catalog.lookup.mutate({ barcode: text });
    } catch (e) {
      if (mine !== request.current || textRef.current !== started) return;
      const error = toScreenError(e);
      setPhase(
        SESSION_KINDS.includes(error.kind) ? { kind: "session", error } : { kind: "unavailable" },
      );
      return;
    }
    // Only the latest request, for the barcode still shown, on a form not reset, may apply.
    if (mine !== request.current || textRef.current !== started) return;
    if (result.status === "unavailable") return setPhase({ kind: "unavailable" });
    if (result.status === "not_found") return setPhase({ kind: "miss" });

    const t = targetRef.current;
    const filled: string[] = [];
    const changes: Parameters<PrefillTarget["fill"]>[0] = {};
    if (t.canFillName()) {
      changes.name = result.product.name;
      filled.push("name");
    }
    if (result.product.packageSize && t.canFillPackageSize()) {
      changes.packageSize = result.product.packageSize;
      filled.push("package size");
    }
    if (filled.length > 0) t.fill(changes);
    setPhase({ kind: "found", product: result.product, filled });
  }

  const statusText = (() => {
    switch (phase.kind) {
      case "loading":
        return "Looking up the barcode…";
      case "miss":
        return CATALOG_WORDING.notFound;
      case "unavailable":
        return CATALOG_WORDING.unavailable;
      case "found":
        return phase.filled.length > 0
          ? `Found: ${phase.product.name}. Filled in the ${phase.filled.join(" and ")}; check and edit before saving.`
          : `Found: ${phase.product.name}. Your entries were kept.`;
      default:
        return "";
    }
  })();

  return (
    <div role="group" aria-label="Look up by barcode">
      <label htmlFor={`${id}-barcode`}>Barcode (optional)</label>
      <div className="row">
        <input
          id={`${id}-barcode`}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={40}
          value={text}
          aria-describedby={`${id}-barcode-hint`}
          aria-invalid={phase.kind === "invalid" ? true : undefined}
          onChange={(e) => {
            textRef.current = e.target.value;
            setText(e.target.value);
            // Editing the barcode abandons a request in flight, so Look up works again at once.
            if (phase.kind === "invalid" || phase.kind === "loading") {
              request.current += 1;
              setPhase({ kind: "idle" });
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault(); // never submit the add form from here
              void run();
            }
          }}
        />
        <button type="button" aria-disabled={loading} onClick={() => void run()}>
          {loading ? "Looking up…" : "Look up"}
        </button>
      </div>
      <p id={`${id}-barcode-hint`} className="hint">
        Type or paste the digits under the barcode to fill in the name. You can edit everything
        before saving.
      </p>
      <div role="status" aria-live="polite" className="hint">
        {statusText}
      </div>
      {phase.kind === "invalid" ? (
        <p role="alert" className="error">
          {phase.message}
        </p>
      ) : null}
      {phase.kind === "unavailable" ? (
        <p className="banner">
          <button type="button" aria-disabled={loading} onClick={() => void run()}>
            Try again
          </button>
        </p>
      ) : null}
      {phase.kind === "session" ? <ErrorMessage error={phase.error} /> : null}
      {phase.kind === "found" ? (
        <div className="hint">
          {phase.filled.length > 0 ? (
            <p>
              {CATALOG_WORDING.prefillLabel} · {phase.product.source.label} · observed{" "}
              {observedDate(phase.product.source.observedAt)}
            </p>
          ) : (
            <p>
              {phase.product.source.label} · observed{" "}
              {observedDate(phase.product.source.observedAt)}
            </p>
          )}
          <p>{phase.product.source.citation}</p>
          <p>{CATALOG_WORDING.notice}</p>
        </div>
      ) : null}
    </div>
  );
}
