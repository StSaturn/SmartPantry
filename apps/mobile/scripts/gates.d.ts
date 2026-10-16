declare module "*bundle-check.cjs" {
  export function checkSourceMap(map: { sources?: string[] }, label: string): string[];
}
declare module "*native-config-check.cjs" {
  export function checkNativeConfig(config: unknown, variant?: { cleartext: boolean }): string[];
  export const DEV_TOOLING_EXCEPTIONS: string[];
}
declare module "*secret-patterns.cjs" {
  export function scanText(file: string, text: string): string[];
}
