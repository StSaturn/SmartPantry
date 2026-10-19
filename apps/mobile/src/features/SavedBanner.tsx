import { useEffect } from "react";
import { announce } from "../a11y/announce";
import { bannerText, COULDNT_REFRESH, STILL_OFFLINE } from "../cache/policy";
import { Message } from "../ui/components";

export type SavedLine = "none" | "offline" | "error";

/**
 * The saved-data banner (AC4) and the refresh-failure line (AC6). Both are text, never color alone.
 * The banner is a polite status announced once when it appears; "Couldn't refresh" is an alert.
 */
export function SavedBanner({
  savedAt,
  now,
  when,
  line,
}: {
  savedAt: number;
  now: number;
  when: (ms: number) => string;
  line: SavedLine;
}) {
  const text = bannerText(savedAt, now, when);
  useEffect(() => announce(text, "polite"), []);
  useEffect(() => {
    if (line === "offline") announce(STILL_OFFLINE, "polite");
    if (line === "error") announce(COULDNT_REFRESH, "assertive");
  }, [line]);
  return (
    <>
      <Message kind="notice">{text}</Message>
      {line === "offline" ? <Message kind="status">{STILL_OFFLINE}</Message> : null}
      {line === "error" ? <Message kind="alert">{COULDNT_REFRESH}</Message> : null}
    </>
  );
}
