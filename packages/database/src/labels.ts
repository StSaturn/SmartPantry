/** Canonical form used for duplicate detection; the original text is kept as `label`. */
export function normalizeLabel(label: string): string {
  return label.trim().replace(/\s+/g, " ").toLowerCase();
}
