declare module "*bundle-check.cjs" {
  export function checkSourceMap(map: { sources?: string[] }, label: string): string[];
}
declare module "*native-config-check.cjs" {
  export function checkNativeConfig(config: unknown, variant?: { cleartext: boolean }): string[];
  export function checkMergedPermissions(text: string, packageName?: string): string[];
  export function checkMergedManifestEntries(text: string): string[];
  export const DEV_TOOLING_EXCEPTIONS: string[];
  export const REQUIRED_BLOCKED_ANDROID_PERMISSIONS: string[];
}
declare module "*secret-patterns.cjs" {
  export function scanText(file: string, text: string): string[];
}
