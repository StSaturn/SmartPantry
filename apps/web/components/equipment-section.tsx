"use client";
import { useCallback, useEffect, useState } from "react";
import {
  EQUIPMENT_DISCLAIMER,
  EQUIPMENT_GROUPS,
  EQUIPMENT_GROUP_LABELS,
  EQUIPMENT_STATE_WORDS,
  type EquipmentChoiceState,
  type EquipmentGroup,
} from "@smartpantry/domain";
import { ErrorMessage } from "@/components/error-message";
import { api, toScreenError, type ScreenError } from "@/lib/trpc-client";

type Entry = Awaited<ReturnType<typeof api.equipment.list.query>>[number];

const CHOICES: { value: EquipmentChoiceState; label: string }[] = [
  { value: "have", label: EQUIPMENT_STATE_WORDS.have },
  { value: "unavailable", label: EQUIPMENT_STATE_WORDS.unavailable },
  { value: "unsure", label: EQUIPMENT_STATE_WORDS.unsure },
];

const savedMessage = (e: Entry) =>
  `${e.name} saved as ${
    e.state === "have"
      ? e.preferred
        ? "Have, preferred"
        : EQUIPMENT_STATE_WORDS.have
      : e.state === "unavailable"
        ? EQUIPMENT_STATE_WORDS.unavailable
        : EQUIPMENT_STATE_WORDS.unsure
  }.`;

/**
 * What equipment this household has, lacks, or prefers. One explicit choice per type; Not sure stores
 * nothing and never hides a recipe. While a choice is being saved every control is disabled, so the
 * value on screen is always the saved one; a failed choice is not applied.
 */
export function EquipmentSection() {
  const [items, setItems] = useState<Entry[] | null>(null);
  const [loadError, setLoadError] = useState<ScreenError | null>(null);
  const [actionError, setActionError] = useState<ScreenError | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setItems(await api.equipment.list.query());
    } catch (e) {
      setLoadError(toScreenError(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function choose(entry: Entry, state: EquipmentChoiceState, preferred: boolean) {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const saved = await api.equipment.set.mutate({ typeId: entry.id, state, preferred });
      setItems((list) => (list ?? []).map((e) => (e.id === saved.id ? saved : e)));
      setStatus(savedMessage(saved));
    } catch (e) {
      // The saved value stays on screen (the controls are driven by `items`, which was not changed).
      setActionError(toScreenError(e));
      setStatus("");
    }
    setBusy(false);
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

  return (
    <section aria-labelledby="equipment-h">
      <h2 id="equipment-h">Cooking equipment</h2>
      <p className="hint">
        Tell us what you have. Recipes that need something you mark &ldquo;Don&apos;t have&rdquo;
        are hidden from &ldquo;What can I cook tonight?&rdquo; (you can still list them). Leave a
        type as &ldquo;Not sure&rdquo; and nothing is hidden because of it. {EQUIPMENT_DISCLAIMER}
      </p>
      <p role="status" className="hint" id="equipment-status">
        {status}
      </p>
      {actionError ? <ErrorMessage error={actionError} /> : null}
      {items === null ? (
        <p aria-busy="true">Loading your equipment…</p>
      ) : (
        EQUIPMENT_GROUPS.map((g: EquipmentGroup) => {
          const group = items.filter((e) => e.group === g);
          if (group.length === 0) return null;
          return (
            <div key={g}>
              <h3 id={`equipment-group-${g}`}>{EQUIPMENT_GROUP_LABELS[g]}</h3>
              <ul
                aria-labelledby={`equipment-group-${g}`}
                style={{ listStyle: "none", padding: 0 }}
              >
                {group.map((e) => (
                  <li key={e.id}>
                    <fieldset aria-busy={busy}>
                      <legend>{e.name}</legend>
                      <div className="row">
                        {CHOICES.map((c) => (
                          <label key={c.value} style={{ fontWeight: 400 }}>
                            <input
                              type="radio"
                              name={`equipment-${e.id}`}
                              value={c.value}
                              checked={e.state === c.value}
                              aria-disabled={busy || undefined}
                              onChange={() => void choose(e, c.value, false)}
                            />{" "}
                            {c.label}
                            <span className="sr-only"> for {e.name}</span>
                          </label>
                        ))}
                        <label style={{ fontWeight: 400 }}>
                          <input
                            type="checkbox"
                            checked={e.preferred}
                            disabled={e.state !== "have"}
                            aria-disabled={busy || undefined}
                            onChange={(ev) => void choose(e, "have", ev.target.checked)}
                          />{" "}
                          Preferred
                          <span className="sr-only"> {e.name}</span>
                        </label>
                      </div>
                    </fieldset>
                  </li>
                ))}
              </ul>
            </div>
          );
        })
      )}
    </section>
  );
}
