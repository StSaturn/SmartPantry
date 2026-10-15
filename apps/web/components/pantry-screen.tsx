"use client";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import {
  CATEGORY_LABELS,
  FULLNESS_LABELS,
  PANTRY_CATEGORIES,
  describeStoredQuantity,
  describeUncertainty,
  findDuplicates,
  isFullnessDerived,
  matchIngredient,
  parseQuantity,
  type IngredientRef,
  type PantryCategory,
} from "@smartpantry/domain";
import type { PantryItemDTO } from "@smartpantry/api";
import { BarcodeLookup } from "@/components/barcode-lookup";
import { ErrorMessage } from "@/components/error-message";
import { api, toScreenError, type ScreenError } from "@/lib/trpc-client";

type Location = { id: string; kind: string; name: string };
type Fullness = keyof typeof FULLNESS_LABELS;

interface FormValues {
  name: string;
  amount: string;
  fullness: Fullness;
  ounceKind: "" | "mass" | "fluid";
  locationId: string;
  category: "" | PantryCategory;
  ingredientId: string | null | undefined; // undefined = let the server link exact matches
  expiryDate: string;
  notes: string;
  packageSize: string;
  packageOunceKind: "" | "mass" | "fluid";
}

const emptyValues = (locationId: string): FormValues => ({
  name: "",
  amount: "",
  fullness: "unknown",
  ounceKind: "",
  locationId,
  category: "",
  ingredientId: undefined,
  expiryDate: "",
  notes: "",
  packageSize: "",
  packageOunceKind: "",
});

function ItemForm({
  idPrefix,
  mode,
  initial,
  locations,
  ingredients,
  items,
  editingId,
  replacesExactAmount = false,
  onSubmit,
  onCancel,
}: {
  idPrefix: string;
  mode: "add" | "edit";
  initial: FormValues;
  locations: Location[];
  ingredients: IngredientRef[];
  items: PantryItemDTO[];
  editingId?: string;
  /** Edit only: the stored amount is a number the user entered, which a fullness choice would replace. */
  replacesExactAmount?: boolean;
  onSubmit: (values: FormValues) => Promise<ScreenError | null>;
  onCancel?: () => void;
}) {
  const [v, setV] = useState<FormValues>(initial);
  const [error, setError] = useState<ScreenError | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  // Barcode prefill (add mode only): fields the user has typed in are never overwritten (Task 011, AC5).
  const touched = useRef({ name: false, packageSize: false });
  const latest = useRef(v);
  latest.current = v;
  const [resetSignal, setResetSignal] = useState(0);
  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) =>
    setV((p) => ({ ...p, [key]: value }));

  const match = useMemo(() => matchIngredient(v.name, ingredients), [v.name, ingredients]);
  const chosen = v.ingredientId ? (ingredients.find((i) => i.id === v.ingredientId) ?? null) : null;
  const willLink = v.ingredientId === undefined ? match.exact : chosen;
  const duplicates = useMemo(
    () => findDuplicates(items, { name: v.name, ingredientId: willLink?.id ?? null }, editingId),
    [items, v.name, willLink, editingId],
  );
  const needsOunce =
    v.amount.trim() !== "" && parseQuantity(v.amount).issues.includes("ambiguous_unit");
  const needsPackageOunce =
    v.packageSize.trim() !== "" && parseQuantity(v.packageSize).issues.includes("ambiguous_unit");
  const willReplace =
    mode === "edit" &&
    replacesExactAmount &&
    v.fullness !== "unknown" &&
    v.fullness !== initial.fullness &&
    v.amount === initial.amount &&
    v.packageSize.trim() !== "";
  const suggestions = match.suggestions.filter((s) => s.id !== willLink?.id);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (v.name.trim() === "") {
      setFieldError("Enter a name for the item.");
      nameRef.current?.focus();
      return;
    }
    setFieldError(null);
    setBusy(true);
    const result = await onSubmit(v);
    setBusy(false);
    setError(result);
    if (!result && mode === "add") {
      setV(emptyValues(v.locationId)); // keep the chosen location for quick successive entry
      touched.current = { name: false, packageSize: false };
      setResetSignal((n) => n + 1);
      nameRef.current?.focus();
    }
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={mode === "add" ? "Add an item" : "Edit item"}
      aria-busy={busy}
    >
      <div>
        <label htmlFor={`${idPrefix}-name`}>Name</label>
        <input
          ref={nameRef}
          id={`${idPrefix}-name`}
          type="text"
          maxLength={120}
          autoComplete="off"
          value={v.name}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={`${idPrefix}-name-help`}
          onChange={(e) => {
            touched.current.name = true;
            set("name", e.target.value);
            set("ingredientId", undefined);
          }}
        />
        <div id={`${idPrefix}-name-help`} className="hint">
          {fieldError ? (
            <span role="alert" className="error">
              {fieldError}
            </span>
          ) : null}
          {!fieldError && v.name.trim() !== "" && willLink ? (
            <span>
              Linked to <strong>{willLink.name}</strong>.{" "}
              <button type="button" onClick={() => set("ingredientId", null)}>
                Don&apos;t link
              </button>
            </span>
          ) : null}
          {!fieldError && v.name.trim() !== "" && !willLink ? (
            <span>Not linked to a known ingredient. That&apos;s fine.</span>
          ) : null}
        </div>
        {suggestions.length > 0 && v.name.trim() !== "" ? (
          <ul className="chips" aria-label="Ingredient suggestions">
            {suggestions.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => {
                    set("ingredientId", s.id);
                    if (v.category === "") set("category", s.category);
                  }}
                >
                  Link to {s.name}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {duplicates.length > 0 ? (
          <p role="note" className="banner">
            You already have {duplicates[0]?.name}
            {duplicates.length > 1 ? ` and ${duplicates.length - 1} similar` : ""}. You can still
            add this.
          </p>
        ) : null}
      </div>

      {mode === "add" ? (
        <BarcodeLookup
          resetSignal={resetSignal}
          target={{
            canFillName: () => !touched.current.name && latest.current.name.trim() === "",
            canFillPackageSize: () =>
              !touched.current.packageSize && latest.current.packageSize.trim() === "",
            fill: (changes) =>
              setV((p) => ({
                ...p,
                ...(changes.name !== undefined
                  ? { name: changes.name, ingredientId: undefined }
                  : {}),
                ...(changes.packageSize
                  ? {
                      packageSize: changes.packageSize.text,
                      packageOunceKind: changes.packageSize.ounceKind ?? "",
                    }
                  : {}),
              })),
          }}
        />
      ) : null}

      <div className="row">
        <div>
          <label htmlFor={`${idPrefix}-amount`}>Amount</label>
          <input
            id={`${idPrefix}-amount`}
            type="text"
            maxLength={200}
            autoComplete="off"
            value={v.amount}
            aria-describedby={`${idPrefix}-amount-hint`}
            onChange={(e) => set("amount", e.target.value)}
          />
          <p id={`${idPrefix}-amount-hint`} className="hint">
            For example 2 lb, 1 1/2 cups, or half a bag. Leave blank if unsure.
          </p>
        </div>
        {needsOunce ? (
          <div>
            <label htmlFor={`${idPrefix}-oz`}>Ounces are</label>
            <select
              id={`${idPrefix}-oz`}
              value={v.ounceKind}
              onChange={(e) => set("ounceKind", e.target.value as FormValues["ounceKind"])}
            >
              <option value="">Not sure (no unit saved)</option>
              <option value="mass">Weight (oz)</option>
              <option value="fluid">Fluid (fl oz)</option>
            </select>
          </div>
        ) : null}
        <div>
          <label htmlFor={`${idPrefix}-fullness`}>Approximate fullness</label>
          <select
            id={`${idPrefix}-fullness`}
            value={v.fullness}
            onChange={(e) => set("fullness", e.target.value as Fullness)}
          >
            {(Object.keys(FULLNESS_LABELS) as Fullness[]).map((k) => (
              <option key={k} value={k}>
                {k === "unknown" ? "Not specified" : FULLNESS_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="row">
        <div>
          <label htmlFor={`${idPrefix}-package`}>Package size (optional)</label>
          <input
            id={`${idPrefix}-package`}
            type="text"
            maxLength={60}
            autoComplete="off"
            value={v.packageSize}
            aria-describedby={`${idPrefix}-package-hint`}
            onChange={(e) => {
              touched.current.packageSize = true;
              set("packageSize", e.target.value);
            }}
          />
          <p id={`${idPrefix}-package-hint`} className="hint">
            How much a full package holds, such as 500 g, 1 l, or 12 each. With a package size, a
            fullness choice gives an estimated amount. Without one, the amount stays unknown.
          </p>
        </div>
        {needsPackageOunce ? (
          <div>
            <label htmlFor={`${idPrefix}-package-oz`}>Ounces in the package size are</label>
            <select
              id={`${idPrefix}-package-oz`}
              value={v.packageOunceKind}
              onChange={(e) =>
                set("packageOunceKind", e.target.value as FormValues["packageOunceKind"])
              }
            >
              <option value="">Choose one</option>
              <option value="mass">Weight (oz)</option>
              <option value="fluid">Fluid (fl oz)</option>
            </select>
          </div>
        ) : null}
      </div>
      {willReplace ? (
        <p role="note" className="banner">
          Saving will replace the exact amount with an estimate from the fullness you chose. You can
          undo this right after.
        </p>
      ) : null}

      <div className="row">
        <div>
          <label htmlFor={`${idPrefix}-location`}>Location</label>
          <select
            id={`${idPrefix}-location`}
            value={v.locationId}
            onChange={(e) => set("locationId", e.target.value)}
          >
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${idPrefix}-category`}>Category</label>
          <select
            id={`${idPrefix}-category`}
            value={v.category}
            onChange={(e) => set("category", e.target.value as FormValues["category"])}
          >
            <option value="">
              {willLink ? `Automatic (${CATEGORY_LABELS[willLink.category]})` : "Automatic (Other)"}
            </option>
            {PANTRY_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${idPrefix}-expiry`}>Expiry date</label>
          <input
            id={`${idPrefix}-expiry`}
            type="date"
            value={v.expiryDate}
            onChange={(e) => set("expiryDate", e.target.value)}
          />
        </div>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-notes`}>Notes</label>
        <textarea
          id={`${idPrefix}-notes`}
          rows={2}
          maxLength={500}
          value={v.notes}
          onChange={(e) => set("notes", e.target.value)}
          style={{ width: "100%", maxWidth: "24rem", font: "inherit" }}
        />
      </div>

      <div className="row" style={{ marginTop: "0.5rem" }}>
        <button type="submit" disabled={busy}>
          {busy ? "Saving…" : mode === "add" ? "Add item" : "Save changes"}
        </button>
        {onCancel ? (
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        ) : null}
      </div>
      <div aria-live="polite">{error ? <ErrorMessage error={error} /> : null}</div>
    </form>
  );
}

function valuesFromItem(item: PantryItemDTO): FormValues {
  return {
    name: item.name,
    // An estimate from a fullness band has no amount text of its own: the band and size are the input.
    amount: isFullnessDerived(item.quantity)
      ? ""
      : item.quantity.value !== null || item.quantity.fullness === "unknown"
        ? item.quantity.originalText
        : "",
    fullness: item.quantity.fullness,
    ounceKind: "",
    locationId: item.locationId,
    category: item.category,
    ingredientId: item.ingredientId,
    expiryDate: item.expiryDate ?? "",
    notes: item.notes ?? "",
    packageSize: item.packageSize?.originalText ?? "",
    packageOunceKind: "",
  };
}

export function PantryScreen() {
  const formId = useId();
  const [items, setItems] = useState<PantryItemDTO[] | null>(null);
  const [locations, setLocations] = useState<Location[]>([]);
  const [ingredients, setIngredients] = useState<IngredientRef[]>([]);
  const [loadError, setLoadError] = useState<ScreenError | null>(null);
  const [actionError, setActionError] = useState<ScreenError | null>(null);
  const [status, setStatus] = useState("");
  const [undo, setUndo] = useState<{ eventId: string; label: string } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [list, locs, ingr] = await Promise.all([
        api.pantry.list.query({ includeArchived: true }),
        api.storage.list.query(),
        api.ingredients.list.query(),
      ]);
      setItems(list);
      setLocations(locs);
      setIngredients(ingr);
    } catch (e) {
      setLoadError(toScreenError(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** Runs a change, refreshes the list, announces the result, and offers undo. */
  async function act(
    run: () => Promise<{ item: PantryItemDTO; eventId: string | null }>,
    message: (item: PantryItemDTO) => string,
    inlineErrors = false,
  ): Promise<ScreenError | null> {
    setActionError(null);
    try {
      const { item, eventId } = await run();
      setItems(await api.pantry.list.query({ includeArchived: true }));
      setStatus(message(item));
      setUndo(eventId ? { eventId, label: message(item) } : null);
      return null;
    } catch (e) {
      const err = toScreenError(e);
      // Forms show their own error beside the fields the user is fixing.
      if (!inlineErrors) setActionError(err);
      return err;
    }
  }

  function payload(values: FormValues) {
    return {
      name: values.name,
      amount: values.amount,
      ...(values.fullness !== "unknown" ? { fullness: values.fullness } : {}),
      ...(values.ounceKind !== "" ? { ounceKind: values.ounceKind } : {}),
      ...(values.packageSize.trim() !== "" ? { packageSize: values.packageSize } : {}),
      ...(values.packageOunceKind !== "" ? { packageOunceKind: values.packageOunceKind } : {}),
      locationId: values.locationId,
      ...(values.category !== "" ? { category: values.category } : {}),
      ...(values.ingredientId !== undefined ? { ingredientId: values.ingredientId } : {}),
      expiryDate: values.expiryDate === "" ? null : values.expiryDate,
      notes: values.notes.trim() === "" ? null : values.notes,
    };
  }

  async function doUndo() {
    if (!undo) return;
    const target = undo;
    setUndo(null);
    setActionError(null);
    try {
      await api.pantry.undo.mutate({ eventId: target.eventId });
      setItems(await api.pantry.list.query({ includeArchived: true }));
      setStatus(`Undone: ${target.label}`);
    } catch (e) {
      setActionError(toScreenError(e));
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
  if (items === null || locations.length === 0) {
    return (
      <p role="status" aria-busy="true">
        Loading your pantry…
      </p>
    );
  }

  const active = items.filter((i) => !i.archived);
  const archived = items.filter((i) => i.archived);
  const nameOf = (id: string) => locations.find((l) => l.id === id)?.name ?? "";

  return (
    <>
      <p role="status" className="hint" id="pantry-status">
        {status}
      </p>
      {undo ? (
        <p className="banner">
          <span aria-hidden="true">{undo.label}</span>{" "}
          <button type="button" onClick={() => void doUndo()}>
            Undo
          </button>
        </p>
      ) : null}
      {actionError ? <ErrorMessage error={actionError} /> : null}

      <section aria-labelledby="add-h">
        <h2 id="add-h">Add an item</h2>
        <ItemForm
          idPrefix={`${formId}-add`}
          mode="add"
          initial={emptyValues(locations[0]?.id ?? "")}
          locations={locations}
          ingredients={ingredients}
          items={items}
          onSubmit={(values) =>
            act(
              () => api.pantry.create.mutate(payload(values)),
              (item) => `${item.name} added to ${nameOf(item.locationId)}.`,
              true,
            )
          }
        />
      </section>

      {active.length === 0 ? (
        <p className="banner">Your pantry is empty. Add your first item above.</p>
      ) : null}

      {locations.map((loc) => {
        const here = active.filter((i) => i.locationId === loc.id);
        return (
          <section key={loc.id} aria-labelledby={`loc-${loc.id}`}>
            <h2 id={`loc-${loc.id}`}>
              {loc.name} <span className="hint">({here.length})</span>
            </h2>
            {here.length === 0 ? (
              <p className="hint">Nothing here yet.</p>
            ) : (
              <ul style={{ listStyle: "none", padding: 0 }}>
                {here.map((item) => (
                  <PantryRow
                    key={item.id}
                    item={item}
                    editing={editing === item.id}
                    formId={formId}
                    locations={locations}
                    ingredients={ingredients}
                    items={items}
                    onEdit={() => setEditing(item.id)}
                    onCancelEdit={() => setEditing(null)}
                    onAdjust={(direction) =>
                      void act(
                        () => api.pantry.adjust.mutate({ id: item.id, direction }),
                        (it) => `${it.name} is now ${describeStoredQuantity(it.quantity).primary}.`,
                      )
                    }
                    onArchive={() =>
                      void act(
                        () => api.pantry.archive.mutate({ id: item.id }),
                        (it) => `${it.name} archived.`,
                      )
                    }
                    onSave={async (values) => {
                      const result = await act(
                        () =>
                          api.pantry.update.mutate({ id: item.id, ...updatePayload(values, item) }),
                        (it) => `${it.name} updated.`,
                        true,
                      );
                      if (!result) setEditing(null);
                      return result;
                    }}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}

      {archived.length > 0 ? (
        <section aria-labelledby="arch-h">
          <h2 id="arch-h">Archived</h2>
          <button
            type="button"
            aria-expanded={showArchived}
            onClick={() => setShowArchived((s) => !s)}
          >
            {showArchived ? "Hide" : "Show"} archived ({archived.length})
          </button>
          {showArchived ? (
            <ul style={{ listStyle: "none", padding: 0 }}>
              {archived.map((item) => (
                <li key={item.id} className="banner">
                  <strong>{item.name}</strong>{" "}
                  <span className="hint">in {nameOf(item.locationId)}</span>{" "}
                  <button
                    type="button"
                    aria-label={`Restore ${item.name}`}
                    onClick={() =>
                      void act(
                        () => api.pantry.restore.mutate({ id: item.id }),
                        (it) => `${it.name} restored to ${nameOf(it.locationId)}.`,
                      )
                    }
                  >
                    Restore
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
    </>
  );
}

/** Sends only what the user changed, so an untouched amount keeps its exact stored value. */
function updatePayload(values: FormValues, item: PantryItemDTO) {
  const initial = valuesFromItem(item);
  return {
    name: values.name,
    locationId: values.locationId,
    ...(values.category !== "" ? { category: values.category } : {}),
    ...(values.ingredientId !== undefined ? { ingredientId: values.ingredientId } : {}),
    ...(values.amount !== initial.amount ? { amount: values.amount } : {}),
    ...(values.fullness !== initial.fullness ? { fullness: values.fullness } : {}),
    ...(values.ounceKind !== "" ? { ounceKind: values.ounceKind } : {}),
    ...(values.packageSize !== initial.packageSize ? { packageSize: values.packageSize } : {}),
    ...(values.packageOunceKind !== "" ? { packageOunceKind: values.packageOunceKind } : {}),
    // The form shows a plain notice before this is sent (see `willReplace`).
    ...(values.fullness !== initial.fullness &&
    values.fullness !== "unknown" &&
    values.amount === initial.amount &&
    item.quantity.value !== null &&
    !isFullnessDerived(item.quantity)
      ? { acknowledgeReplaceExact: true }
      : {}),
    expiryDate: values.expiryDate === "" ? null : values.expiryDate,
    notes: values.notes.trim() === "" ? null : values.notes,
  };
}

function PantryRow({
  item,
  editing,
  formId,
  locations,
  ingredients,
  items,
  onEdit,
  onCancelEdit,
  onAdjust,
  onArchive,
  onSave,
}: {
  item: PantryItemDTO;
  editing: boolean;
  formId: string;
  locations: Location[];
  ingredients: IngredientRef[];
  items: PantryItemDTO[];
  onEdit: () => void;
  onCancelEdit: () => void;
  onAdjust: (direction: "up" | "down") => void;
  onArchive: () => void;
  onSave: (values: FormValues) => Promise<ScreenError | null>;
}) {
  const d = describeStoredQuantity(item.quantity);
  const uncertainty = describeUncertainty(item.quantity);
  const adjustable =
    (item.quantity.value !== null && item.quantity.unit !== null) ||
    item.quantity.fullness !== "unknown";
  if (editing) {
    return (
      <li className="banner">
        <ItemForm
          idPrefix={`${formId}-edit-${item.id}`}
          mode="edit"
          initial={valuesFromItem(item)}
          locations={locations}
          ingredients={ingredients}
          items={items}
          editingId={item.id}
          replacesExactAmount={item.quantity.value !== null && !isFullnessDerived(item.quantity)}
          onSubmit={onSave}
          onCancel={onCancelEdit}
        />
      </li>
    );
  }
  return (
    <li className="banner">
      <div>
        <strong>{item.name}</strong>{" "}
        <span>
          {d.primary}
          {d.approximate && item.quantity.value === null ? " (approximate)" : ""}
        </span>
        {d.normalized ? <span className="hint"> · {d.normalized}</span> : null}
      </div>
      {uncertainty ? <div className="hint">{uncertainty}</div> : null}
      {item.packageSize ? (
        <div className="hint">Package size: {item.packageSize.originalText}</div>
      ) : null}
      <div className="hint">
        {item.quantity.originalText.trim() !== "" ? (
          <>You entered: “{item.quantity.originalText}”. </>
        ) : null}
        {item.linked ? null : <>Not linked to an ingredient. </>}
        {item.expiryDate ? <>Expires {item.expiryDate}. </> : null}
        {item.notes ? <>Note: {item.notes}</> : null}
      </div>
      <div className="row" role="group" aria-label={`Actions for ${item.name}`}>
        <button
          type="button"
          aria-label={`Decrease ${item.name}`}
          disabled={!adjustable}
          onClick={() => onAdjust("down")}
        >
          −
        </button>
        <button
          type="button"
          aria-label={`Increase ${item.name}`}
          disabled={!adjustable}
          onClick={() => onAdjust("up")}
        >
          +
        </button>
        <button type="button" aria-label={`Edit ${item.name}`} onClick={onEdit}>
          Edit
        </button>
        <button type="button" aria-label={`Archive ${item.name}`} onClick={onArchive}>
          Archive
        </button>
      </div>
    </li>
  );
}
