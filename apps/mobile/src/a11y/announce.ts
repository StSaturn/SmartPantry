import { AccessibilityInfo, findNodeHandle, Platform } from "react-native";

export type Priority = "polite" | "assertive";

/**
 * Screen-reader announcement. iOS has a queue option (polite queues, assertive interrupts); on
 * Android components also carry a live region. Automated tests assert these calls (AC27); a manual
 * VoiceOver and TalkBack pass is risk R8 (accepted, not run).
 */
export function announce(text: string, priority: Priority): void {
  if (Platform.OS === "ios") {
    AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: priority === "polite" });
  } else {
    AccessibilityInfo.announceForAccessibility(text);
  }
}

/** Moves screen-reader focus to the node behind a ref. */
export function focusNode(ref: { current: unknown }): void {
  const node = ref.current
    ? findNodeHandle(ref.current as Parameters<typeof findNodeHandle>[0])
    : null;
  if (typeof node === "number") AccessibilityInfo.setAccessibilityFocus(node);
}

/** Moves screen-reader focus to a heading after a screen change. */
export const focusHeading = focusNode;
