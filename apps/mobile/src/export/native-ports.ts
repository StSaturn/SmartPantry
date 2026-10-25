import { setStringAsync } from "expo-clipboard";
import { Share } from "react-native";
import type { ExportPorts } from "./ports";

/** The only file that touches the platform clipboard and share sheet (Task 014). */
export const nativePorts: ExportPorts = {
  copy: async (text) => {
    if (!(await setStringAsync(text))) throw new Error("clipboard write refused");
  },
  // Only `message` is passed: no title, subject or url, and no second argument (so no dialog title).
  share: async (text) =>
    (await Share.share({ message: text })).action === Share.dismissedAction
      ? "cancelled"
      : "closed",
  now: Date.now,
};
