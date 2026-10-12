import Link from "next/link";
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
    case "not-adjustable":
      return (
        <p role="alert" className="error">
          This item has no amount to adjust. Edit it to add one.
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
