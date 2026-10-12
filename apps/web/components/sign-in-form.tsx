"use client";
import { useId, useState, type FormEvent } from "react";
import { sendMagicLink, type MagicLinkFailure } from "@/lib/auth/browser";

type State = "idle" | "sending" | "sent" | MagicLinkFailure;

export function SignInForm() {
  const id = useId();
  const [state, setState] = useState<State>("idle");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    if (!email) {
      setState("invalid-email");
      return;
    }
    setState("sending");
    try {
      const result = await sendMagicLink(email);
      setState(result.ok ? "sent" : result.reason);
    } catch {
      setState("failed");
    }
  }

  const MESSAGES: Partial<Record<State, string>> = {
    "invalid-email": "Enter a valid email address.",
    "rate-limited": "Too many sign-in emails were requested. Wait a few minutes, then try again.",
    config: "Sign-in is not set up correctly on this site. Contact the site owner.",
    failed: "We could not send the link. Check your connection and try again.",
  };
  const error = MESSAGES[state] ?? null;

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={state === "sending"}>
      <label htmlFor={`${id}-email`}>Email address</label>
      <p id={`${id}-hint`} className="hint">
        We email you a one-time sign-in link. No password needed.
      </p>
      <div className="row">
        <input
          id={`${id}-email`}
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          aria-describedby={`${id}-hint ${id}-status`}
          aria-invalid={error ? true : undefined}
        />
        <button type="submit" disabled={state === "sending"}>
          {state === "sending" ? "Sending…" : "Email me a link"}
        </button>
      </div>
      <p id={`${id}-status`} role={error ? "alert" : "status"} className={error ? "error" : "hint"}>
        {error ??
          (state === "sent"
            ? "Check your email for the sign-in link. Open it in this browser."
            : "")}
      </p>
    </form>
  );
}
