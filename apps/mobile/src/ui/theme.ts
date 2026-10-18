import { useColorScheme } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** The only place colors are defined (lint-enforced). Pairs in use are contrast-tested. */
export interface Palette {
  background: string;
  surface: string;
  text: string;
  textMuted: string;
  border: string;
  primary: string;
  onPrimary: string;
  danger: string;
  notice: string;
}

export const lightPalette: Palette = {
  background: "#FFFFFF",
  surface: "#F3F4F6",
  text: "#111827",
  textMuted: "#4B5563",
  border: "#6B7280",
  primary: "#1D4ED8",
  onPrimary: "#FFFFFF",
  danger: "#B91C1C",
  notice: "#92400E",
};

export const darkPalette: Palette = {
  background: "#0B0F14",
  surface: "#161B22",
  text: "#F3F4F6",
  textMuted: "#A8B0BB",
  border: "#8B949E",
  primary: "#93C5FD",
  onPrimary: "#0B0F14",
  danger: "#FCA5A5",
  notice: "#FCD34D",
};

/** dp on Android, at least 44 pt on iOS: one value serves both. */
export const touchTarget = 48;
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24 } as const;
export const fontSizes = { body: 16, small: 14, heading: 24, title: 18 } as const;

/**
 * Content padding that keeps text clear of the status bar, notch and home indicator. Navigation
 * headers are off, and Android 16 draws edge to edge, so each screen must apply the insets itself.
 * Tab screens sit above the tab bar, which already covers the bottom inset, so they pass `false`.
 */
export function useScreenPadding(includeBottom: boolean) {
  const insets = useSafeAreaInsets();
  return {
    paddingTop: insets.top + spacing.md,
    paddingBottom: (includeBottom ? insets.bottom : 0) + spacing.md,
    paddingLeft: insets.left + spacing.md,
    paddingRight: insets.right + spacing.md,
  };
}

export function usePalette(): Palette {
  return useColorScheme() === "dark" ? darkPalette : lightPalette;
}

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  );
}

/** WCAG contrast ratio of two #RRGGBB colors. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Every foreground/background pair the app uses, with its required ratio. */
export const colorPairs: ReadonlyArray<{ fg: keyof Palette; bg: keyof Palette; min: number }> = [
  { fg: "text", bg: "background", min: 4.5 },
  { fg: "text", bg: "surface", min: 4.5 },
  { fg: "textMuted", bg: "background", min: 4.5 },
  { fg: "textMuted", bg: "surface", min: 4.5 },
  { fg: "onPrimary", bg: "primary", min: 4.5 },
  { fg: "danger", bg: "background", min: 4.5 },
  { fg: "danger", bg: "surface", min: 4.5 },
  { fg: "notice", bg: "background", min: 4.5 },
  { fg: "notice", bg: "surface", min: 4.5 },
  { fg: "primary", bg: "background", min: 4.5 },
  { fg: "border", bg: "background", min: 3 },
  { fg: "border", bg: "surface", min: 3 },
];
