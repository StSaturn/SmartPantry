import Link from "next/link";
import { IMPORT_WORDING, describeImportRefusal } from "@smartpantry/domain";
import type { ScreenError } from "@/lib/trpc-client";

export function ErrorMessage({ error }: { error: ScreenError }) {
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
    case "import":
      return (
        <p role="alert" className="error">
          {describeImportRefusal({ ...error, id: error.id as keyof typeof IMPORT_WORDING })}
        </p>
      );
    case "limit":
      return (
        <p role="alert" className="error">
          You reached the limit for this list.
        </p>
      );
    case "offline":
      return (
        <p role="alert" className="error">
          Could not reach the server. Check your connection and try again.
        </p>
      );
    case "curated":
      return (
        <p role="alert" className="error">
          Curated recipes are read-only. Copy it to your recipes to make changes.
        </p>
      );
    case "amount":
      return (
        <p role="alert" className="error">
          {error.line === 0 ? "Amount:" : `Ingredient ${error.line}:`}{" "}
          {error.reason === "ambiguous_unit"
            ? "write “oz wt” for weight or “fl oz” for fluid ounces."
            : error.reason === "invalid_range"
              ? "a range needs a smaller number first, such as 2-3 cups."
              : "enter a positive amount such as 1 1/2 cups, 3, or leave it for text like “to taste”."}
        </p>
      );
    case "archived":
      return (
        <p role="alert" className="error">
          This item is archived. Restore it to change it.
        </p>
      );
    case "stale-undo":
      return (
        <p role="alert" className="error">
          That change can no longer be undone because something newer happened.
        </p>
      );
    case "stale":
      return (
        <p role="alert" className="error">
          This item changed since you loaded it, so nothing was saved. Refresh the list and look
          again.
        </p>
      );
    case "not-adjustable":
      return (
        <p role="alert" className="error">
          This item has no amount to adjust. Edit it to add one.
        </p>
      );
    case "cook-changed":
      return (
        <p role="alert" className="error">
          Your pantry has changed, or an amount is more than you have. Refresh and review again;
          nothing was deducted.
        </p>
      );
    case "busy":
      return (
        <p role="alert" className="error">
          Your pantry is being updated. Wait a moment and try again; nothing was deducted.
        </p>
      );
    case "busy-list":
      return (
        <p role="alert" className="error">
          Another change is in progress. Wait a moment and try again.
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
