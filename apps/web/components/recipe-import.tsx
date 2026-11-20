"use client";
// Task 016: permitted recipe import. The pasted text lives in component state only; nothing is fetched.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import {
  IMPORT_ATTRIBUTION_LIMITS,
  IMPORT_NOTICE,
  IMPORT_RESPONSIBILITY,
  parseServingsInput,
} from "@smartpantry/domain";
import { ErrorMessage } from "@/components/error-message";
import { api, toScreenError, type ScreenError } from "@/lib/trpc-client";

type Attestation = "own" | "permission";
type Preview = Awaited<ReturnType<typeof api.recipes.importPreview.mutate>>;

const IGNORED_LABELS: Readonly<Record<string, string>> = {
  image: "photos",
  video: "video",
  description: "the description",
  aggregateRating: "ratings",
  review: "reviews",
  comment: "comments",
  nutrition: "nutrition facts",
  suitableForDiet: "diet labels",
  keywords: "keywords",
  recipeCategory: "categories",
  recipeCuisine: "cuisine",
};

export function RecipeImport() {
  const id = useId();
  const router = useRouter();
  const [text, setText] = useState("");
  const [attestation, setAttestation] = useState<Attestation | "">("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [title, setTitle] = useState("");
  const [servings, setServings] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewKey, setPreviewKey] = useState("");
  const [busy, setBusy] = useState<"preview" | "save" | null>(null);
  const [error, setError] = useState<ScreenError | null>(null);
  const [existing, setExisting] = useState<string[]>([]);
  const inFlight = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const alertBox = useRef<HTMLDivElement>(null);
  const focusPreview = useRef(false);

  // Own titles for a non-blocking duplicate warning; a failure just means no warning.
  useEffect(() => {
    let live = true;
    api.recipes.list
      .query({ scope: "mine" })
      .then((rows) => live && setExisting(rows.map((r) => r.title.toLowerCase())))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  // Focus moves after React has rendered the preview or the error (a timer can fire before the render).
  useEffect(() => {
    if (preview && focusPreview.current) {
      focusPreview.current = false;
      heading.current?.focus();
    }
  }, [preview]);
  useEffect(() => {
    if (error) alertBox.current?.focus();
  }, [error]);

  const key = JSON.stringify([text, attestation, sourceTitle, author, url, note]);
  const fresh = preview !== null && key === previewKey;
  const servingsOk = parseServingsInput(servings).ok;
  const payload = () => ({
    text,
    ...(attestation ? { attestation } : {}),
    ...(attestation === "permission"
      ? { sourceTitle, author, url: url.trim(), permissionNote: note }
      : {}),
    ...(title.trim() ? { title: title.trim() } : {}),
    servings: servingsOk ? Number(servings) : null,
  });

  const reason = !text.trim()
    ? "Paste the recipe data first."
    : !attestation
      ? "Say whether this is your own recipe or you have permission."
      : null;
  const saveReason = !preview
    ? "Preview first."
    : !fresh
      ? "Something changed. Preview again to see what will be saved."
      : preview.attribution === null
        ? "Complete the source details, then preview again."
        : !servingsOk
          ? "Enter the number of servings (a whole number from 1 to 100)."
          : null;

  async function run(kind: "preview" | "save") {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(kind);
    setError(null);
    try {
      if (kind === "preview") {
        const p = await api.recipes.importPreview.mutate(payload());
        // Prefill author and address from the data, and key the preview on the values after prefill.
        const nextAuthor =
          attestation === "permission" && !author ? (p.draft.author ?? "") : author;
        const nextUrl = attestation === "permission" && !url ? (p.draft.url ?? "") : url;
        setPreview(p);
        setPreviewKey(JSON.stringify([text, attestation, sourceTitle, nextAuthor, nextUrl, note]));
        setAuthor(nextAuthor);
        setUrl(nextUrl);
        setTitle(title || p.draft.title);
        if (!servings && p.draft.servings !== null) setServings(String(p.draft.servings));
        focusPreview.current = true;
      } else {
        const saved = await api.recipes.importConfirm.mutate(payload());
        setText("");
        router.push(`/recipes/${saved.id}`);
        return;
      }
    } catch (e) {
      setError(toScreenError(e));
    }
    inFlight.current = false;
    setBusy(null);
  }

  const duplicate = preview && existing.includes(title.trim().toLowerCase());
  const ignored = preview?.draft.notes.ignored.map((n) => IGNORED_LABELS[n] ?? n) ?? [];

  return (
    <>
      <p id={`${id}-hint`}>
        Paste the data of one recipe (JSON, as found in a recipe page’s structured data), not the
        web page. Nothing is fetched from the internet. {IMPORT_RESPONSIBILITY}
      </p>
      <div>
        <label htmlFor={`${id}-text`}>Recipe data</label>
        <textarea
          id={`${id}-text`}
          rows={8}
          value={text}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={`${id}-hint`}
          onChange={(e) => {
            setText(e.target.value);
            setTitle("");
            setServings("");
          }}
        />
      </div>

      <fieldset>
        <legend>Where does this recipe come from?</legend>
        {(
          [
            ["own", "This is my own recipe"],
            ["permission", "I have permission to import and store this"],
          ] as const
        ).map(([value, label]) => (
          <div key={value}>
            <input
              id={`${id}-${value}`}
              type="radio"
              name={`${id}-attestation`}
              checked={attestation === value}
              onChange={() => setAttestation(value)}
            />{" "}
            <label htmlFor={`${id}-${value}`}>{label}</label>
          </div>
        ))}
      </fieldset>

      {attestation === "permission" ? (
        <fieldset>
          <legend>Source details</legend>
          {(
            [
              [
                "src",
                "Source title (required)",
                sourceTitle,
                setSourceTitle,
                IMPORT_ATTRIBUTION_LIMITS.sourceTitle,
              ],
              ["author", "Author (optional)", author, setAuthor, IMPORT_ATTRIBUTION_LIMITS.author],
              ["url", "Original address (optional)", url, setUrl, IMPORT_ATTRIBUTION_LIMITS.url],
              [
                "note",
                "Permission or licence note (required, 10 to 80 characters)",
                note,
                setNote,
                IMPORT_ATTRIBUTION_LIMITS.noteMax,
              ],
            ] as const
          ).map(([name, label, value, set, max]) => (
            <div key={name}>
              <label htmlFor={`${id}-${name}`}>{label}</label>
              <input
                id={`${id}-${name}`}
                type="text"
                maxLength={max}
                autoComplete="off"
                value={value}
                onChange={(e) => set(e.target.value)}
              />
            </div>
          ))}
        </fieldset>
      ) : null}

      <div className="row" style={{ marginTop: "0.75rem" }}>
        <button
          type="button"
          aria-disabled={Boolean(reason) || busy !== null}
          aria-describedby={reason ? `${id}-why` : undefined}
          onClick={() => {
            if (!reason && busy === null) void run("preview");
          }}
        >
          {busy === "preview" ? "Reading…" : "Preview"}
        </button>
        <Link href="/recipes">Cancel</Link>
      </div>
      {reason ? <p id={`${id}-why`}>{reason}</p> : null}
      <p role="status">
        {busy === "preview" ? "Reading the recipe…" : busy === "save" ? "Saving…" : ""}
      </p>
      <div ref={alertBox} tabIndex={-1}>
        {error ? <ErrorMessage error={error} /> : null}
      </div>

      {preview ? (
        <section aria-labelledby={`${id}-ph`}>
          <h2 id={`${id}-ph`} ref={heading} tabIndex={-1}>
            Preview
          </h2>
          <p className="banner">{IMPORT_NOTICE}</p>
          <div>
            <label htmlFor={`${id}-title`}>Title</label>
            <input
              id={`${id}-title`}
              type="text"
              maxLength={120}
              autoComplete="off"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          {duplicate ? (
            <p role="status" className="banner">
              You already have a recipe with this title. You can still save it.
            </p>
          ) : null}
          <div>
            <label htmlFor={`${id}-servings`}>Servings</label>
            <input
              id={`${id}-servings`}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={servings}
              aria-invalid={servings !== "" && !servingsOk}
              aria-describedby={saveReason ? `${id}-swhy` : undefined}
              onChange={(e) => setServings(e.target.value)}
            />
          </div>
          <p>
            {preview.draft.prepMinutes !== null ? `Prep ${preview.draft.prepMinutes} min. ` : ""}
            {preview.draft.cookMinutes !== null ? `Cook ${preview.draft.cookMinutes} min.` : ""}
            {preview.draft.notes.droppedDuration
              ? " Some times were not in a form this import reads."
              : ""}
          </p>
          <h3>Ingredients</h3>
          <ul>
            {preview.draft.lines.map((l, i) => (
              <li key={i}>
                {l.amount ? `${l.amount} ` : ""}
                {l.name}
                {!l.amountRead ? " (amount not read; fix after saving in Edit)" : ""}
              </li>
            ))}
          </ul>
          <h3>Steps</h3>
          <ol>
            {preview.draft.steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
          <h3>Source</h3>
          {preview.attribution ? (
            <p>
              Source: {preview.attribution.sourceLabel} — {preview.attribution.sourceAttribution}
            </p>
          ) : (
            <p role="status">
              {preview.attributionRefusal ? "The source details are not complete yet." : ""}
            </p>
          )}
          {preview.draft.notes.droppedUrl ? (
            <p>The original address in the data was not usable and was left out.</p>
          ) : null}
          <p>
            Not imported:{" "}
            {[
              ...ignored,
              preview.draft.notes.otherCount > 0
                ? `${preview.draft.notes.otherCount} other fields`
                : "",
            ]
              .filter(Boolean)
              .join(", ") || "nothing else was present"}
            .
          </p>
          <div className="row">
            <button
              type="button"
              aria-disabled={Boolean(saveReason) || busy !== null}
              aria-describedby={saveReason ? `${id}-swhy` : undefined}
              onClick={() => {
                if (!saveReason && busy === null) void run("save");
              }}
            >
              {busy === "save" ? "Saving…" : "Save recipe"}
            </button>
          </div>
          {saveReason ? <p id={`${id}-swhy`}>{saveReason}</p> : null}
        </section>
      ) : null}
    </>
  );
}
