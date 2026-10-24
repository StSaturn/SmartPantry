"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { describeShoppingQuantity } from "@smartpantry/domain";
import type { ShoppingItemDTO } from "@smartpantry/api";
import { ErrorMessage } from "@/components/error-message";
import { ShoppingExportPanel } from "@/components/shopping-export-panel";
import type { ExportPorts } from "@/lib/shopping-export-ports";
import { api, toScreenError, type ScreenError } from "@/lib/trpc-client";

type MeasurementSystem = "us_customary" | "metric";

function ItemForm({
  idPrefix,
  mode,
  initialName,
  initialAmount,
  onSubmit,
  onCancel,
}: {
  idPrefix: string;
  mode: "add" | "edit";
  initialName: string;
  initialAmount: string;
  onSubmit: (name: string, amount: string) => Promise<ScreenError | null>;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [amount, setAmount] = useState(initialAmount);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<ScreenError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim() === "") {
      setFieldError("Enter a name for the item.");
      return;
    }
    setFieldError(null);
    setBusy(true);
    const result = await onSubmit(name, amount);
    setBusy(false);
    setError(result);
    if (!result && mode === "add") {
      setName("");
      setAmount("");
    }
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={mode === "add" ? "Add an item" : "Edit item"}
      aria-busy={busy}
    >
      <div className="row">
        <div>
          <label htmlFor={`${idPrefix}-name`}>Item</label>
          <input
            id={`${idPrefix}-name`}
            type="text"
            maxLength={120}
            autoComplete="off"
            value={name}
            aria-invalid={fieldError ? true : undefined}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-amount`}>Amount (optional)</label>
          <input
            id={`${idPrefix}-amount`}
            type="text"
            maxLength={100}
            autoComplete="off"
            value={amount}
            aria-describedby={`${idPrefix}-hint`}
            onChange={(e) => setAmount(e.target.value)}
            style={{ width: "10rem" }}
          />
        </div>
        <button type="submit" disabled={busy}>
          {busy ? "Saving…" : mode === "add" ? "Add item" : "Save"}
        </button>
        {onCancel ? (
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        ) : null}
      </div>
      <p id={`${idPrefix}-hint`} className="hint">
        For example 2 lb, 1 1/2 cups, or 3. Leave blank if you are not sure.
      </p>
      <div aria-live="polite">
        {fieldError ? (
          <p role="alert" className="error">
            {fieldError}
          </p>
        ) : null}
        {error ? <ErrorMessage error={error} /> : null}
      </div>
    </form>
  );
}

type Act = (
  run: () => Promise<unknown>,
  message: string,
  inline?: boolean,
) => Promise<ScreenError | null>;

function ShoppingRow({
  item,
  system,
  formId,
  editing,
  setEditing,
  act,
}: {
  item: ShoppingItemDTO;
  system: MeasurementSystem;
  formId: string;
  editing: string | null;
  setEditing: (id: string | null) => void;
  act: Act;
}) {
  const quantityText = (i: ShoppingItemDTO) => describeShoppingQuantity(i.quantity, system);
  if (editing === item.id) {
    return (
      <li className="banner">
        <ItemForm
          idPrefix={`${formId}-edit-${item.id}`}
          mode="edit"
          initialName={item.name}
          initialAmount={item.quantity.originalText || quantityText(item)}
          onCancel={() => setEditing(null)}
          onSubmit={async (name, amount) => {
            const result = await act(
              () => api.shopping.updateItem.mutate({ id: item.id, name, amount }),
              `${name} updated.`,
              true,
            );
            if (!result) setEditing(null);
            return result;
          }}
        />
      </li>
    );
  }
  const qty = quantityText(item);
  return (
    <li className="banner">
      <label style={{ display: "flex", gap: "0.5rem", alignItems: "baseline", fontWeight: 400 }}>
        <input
          type="checkbox"
          checked={item.checked}
          onChange={(e) =>
            void act(
              () => api.shopping.setChecked.mutate({ id: item.id, checked: e.target.checked }),
              e.target.checked ? `${item.name} checked off.` : `${item.name} unchecked.`,
            )
          }
        />
        <span>
          <strong>{item.name}</strong>
          {qty ? ` — ${qty}` : ""}
          {item.checked ? <span className="hint"> (checked off)</span> : null}
        </span>
      </label>
      {item.sources.length > 0 ? (
        <div className="hint">
          For {item.sources.map((s) => `${s.title} (${s.servings} servings)`).join(", ")}
          {item.edited ? " · you edited this amount" : ""}
        </div>
      ) : item.edited ? (
        <div className="hint">You edited this item</div>
      ) : null}
      <div className="row" role="group" aria-label={`Actions for ${item.name}`}>
        <button type="button" aria-label={`Edit ${item.name}`} onClick={() => setEditing(item.id)}>
          Edit
        </button>
        <button
          type="button"
          aria-label={`Remove ${item.name}`}
          onClick={() =>
            void act(() => api.shopping.removeItem.mutate({ id: item.id }), `${item.name} removed.`)
          }
        >
          Remove
        </button>
      </div>
    </li>
  );
}

export function ShoppingListScreen({ exportPorts }: { exportPorts?: ExportPorts } = {}) {
  const formId = useId();
  const [items, setItems] = useState<ShoppingItemDTO[] | null>(null);
  const [system, setSystem] = useState<MeasurementSystem>("us_customary");
  const [loadError, setLoadError] = useState<ScreenError | null>(null);
  const [actionError, setActionError] = useState<ScreenError | null>(null);
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const r = await api.shopping.get.query();
      setItems(r.items);
      setSystem(r.measurementSystem);
    } catch (e) {
      setLoadError(toScreenError(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(
    run: () => Promise<unknown>,
    message: string,
    inline = false,
  ): Promise<ScreenError | null> {
    setActionError(null);
    try {
      await run();
      await load();
      setStatus(message);
      return null;
    } catch (e) {
      const err = toScreenError(e);
      if (!inline) setActionError(err);
      return err;
    }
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
      <>
        <p role="status" aria-busy="true">
          Loading your list…
        </p>
        <ShoppingExportPanel
          items={null}
          measurementSystem={system}
          savedOn={null}
          exportPorts={exportPorts}
        />
      </>
    );
  }

  const open = items.filter((i) => !i.checked);
  const done = items.filter((i) => i.checked);
  return (
    <>
      <p role="status" className="hint" id="shopping-status">
        {status}
      </p>
      {actionError ? <ErrorMessage error={actionError} /> : null}

      <section aria-labelledby="add-h">
        <h2 id="add-h">Add an item</h2>
        <ItemForm
          idPrefix={`${formId}-add`}
          mode="add"
          initialName=""
          initialAmount=""
          onSubmit={(name, amount) =>
            act(
              () =>
                api.shopping.addManual.mutate({
                  name,
                  ...(amount.trim() === "" ? {} : { amount }),
                }),
              `${name} added to your list.`,
              true,
            )
          }
        />
      </section>

      {items.length === 0 ? (
        <p className="banner">
          Your list is empty. <Link href="/recipes">Open a recipe</Link> and choose &ldquo;Check
          what to buy&rdquo;, or add an item above.
        </p>
      ) : null}

      <ShoppingExportPanel
        items={items}
        measurementSystem={system}
        savedOn={null}
        exportPorts={exportPorts}
      />

      {open.length > 0 ? (
        <section aria-labelledby="open-h">
          <h2 id="open-h">To buy ({open.length})</h2>
          <ul style={{ listStyle: "none", padding: 0 }}>
            {open.map((i) => (
              <ShoppingRow
                key={i.id}
                item={i}
                system={system}
                formId={formId}
                editing={editing}
                setEditing={setEditing}
                act={act}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {done.length > 0 ? (
        <section aria-labelledby="done-h">
          <h2 id="done-h">Checked off ({done.length})</h2>
          <p className="hint">
            Checking an item only marks it here. It does not change your pantry.
          </p>
          <ul style={{ listStyle: "none", padding: 0 }}>
            {done.map((i) => (
              <ShoppingRow
                key={i.id}
                item={i}
                system={system}
                formId={formId}
                editing={editing}
                setEditing={setEditing}
                act={act}
              />
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              void (async () => {
                try {
                  const r = await api.shopping.clearChecked.mutate();
                  await load();
                  setStatus(`${r.removed} checked ${r.removed === 1 ? "item" : "items"} cleared.`);
                } catch (e) {
                  setActionError(toScreenError(e));
                }
              })();
            }}
          >
            Clear {done.length} checked {done.length === 1 ? "item" : "items"}
          </button>
        </section>
      ) : null}
    </>
  );
}
