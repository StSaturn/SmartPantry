import { useContext, useEffect, useRef, type ReactNode } from "react";
import { NavigationContext } from "@react-navigation/native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { focusHeading } from "../a11y/announce";
import { fontSizes, spacing, touchTarget, usePalette } from "./theme";

export function Heading({ children }: { children: string }) {
  const p = usePalette();
  const ref = useRef<React.ComponentRef<typeof Text>>(null);
  // Works inside a navigator (focus on every screen focus) and outside one (launch, configuration screens).
  const navigation = useContext(NavigationContext);
  useEffect(() => {
    focusHeading(ref);
    return navigation?.addListener("focus", () => focusHeading(ref));
  }, [navigation]);
  return (
    <Text ref={ref} accessibilityRole="header" style={[styles.heading, { color: p.text }]}>
      {children}
    </Text>
  );
}

export function Body({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  const p = usePalette();
  return <Text style={[styles.body, { color: muted ? p.textMuted : p.text }]}>{children}</Text>;
}

/** A status or alert line. Text, never color alone: errors carry the word "Error" for readers and a leading mark. */
export function Message({
  kind,
  children,
}: {
  kind: "alert" | "status" | "notice";
  children: string;
}) {
  const p = usePalette();
  const color = kind === "alert" ? p.danger : kind === "notice" ? p.notice : p.text;
  return (
    <View
      accessible
      accessibilityRole={kind === "alert" ? "alert" : undefined}
      accessibilityLiveRegion={kind === "alert" ? "assertive" : "polite"}
      style={[styles.message, { borderColor: p.border, backgroundColor: p.surface }]}
    >
      {kind === "status" ? null : (
        <Text style={[styles.body, styles.mark, { color }]}>
          {kind === "alert" ? "Problem:" : "Note:"}
        </Text>
      )}
      <Text style={[styles.body, { color }]}>{children}</Text>
    </View>
  );
}

export function Button({
  label,
  onPress,
  busy = false,
  disabled = false,
  primary = false,
  hint,
  ref,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  primary?: boolean;
  hint?: string | undefined;
  ref?: React.Ref<React.ComponentRef<typeof View>>;
}) {
  const p = usePalette();
  const inactive = disabled || busy;
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      style={[
        styles.button,
        {
          borderColor: p.border,
          backgroundColor: primary ? p.primary : p.background,
          opacity: inactive ? 0.6 : 1,
        },
      ]}
    >
      <Text style={[styles.buttonText, { color: primary ? p.onPrimary : p.text }]}>
        {busy ? `${label}…` : label}
      </Text>
    </Pressable>
  );
}

/** A list row read as one element: the label is built by the view-model. */
export function Row({ label, lines }: { label: string; lines: ReadonlyArray<string> }) {
  const p = usePalette();
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[styles.row, { borderColor: p.border, backgroundColor: p.surface }]}
    >
      {lines.map((line, i) => (
        <Text
          key={i}
          style={[
            styles.body,
            i === 0 ? styles.rowTitle : null,
            { color: i === 0 ? p.text : p.textMuted },
          ]}
        >
          {line}
        </Text>
      ))}
    </View>
  );
}

export function List({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View accessibilityRole="list" accessibilityLabel={label} style={styles.list}>
      {children}
    </View>
  );
}

export const styles = StyleSheet.create({
  heading: { fontSize: fontSizes.heading, fontWeight: "700", marginBottom: spacing.sm },
  body: { fontSize: fontSizes.body },
  message: {
    borderWidth: 1,
    borderRadius: 8,
    padding: spacing.md,
    marginVertical: spacing.sm,
    minHeight: touchTarget,
    justifyContent: "center",
  },
  button: {
    minHeight: touchTarget,
    minWidth: touchTarget,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    marginVertical: spacing.xs,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontSize: fontSizes.body, fontWeight: "600", textAlign: "center" },
  row: { borderWidth: 1, borderRadius: 8, padding: spacing.md, marginVertical: spacing.xs },
  mark: { fontWeight: "700" },
  rowTitle: { fontWeight: "600" },
  list: { marginVertical: spacing.sm },
});
