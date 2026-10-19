export type Provider = "apple" | "google";

export interface AccountInfo {
  provider: Provider | "unknown";
  /** Read from the on-device session only. Never sent to the API, logged, or put in analytics. */
  email: string | null;
  /** Apple private relay (or no email): a separate account from any web account (AC4). */
  separateAccount: boolean;
  privateEmail: boolean;
}

export type RestoreResult =
  { kind: "session" } | { kind: "none" } | { kind: "offline" } | { kind: "expired" };

export type SignInResult =
  { kind: "success" } | { kind: "cancelled" } | { kind: "failed" } | { kind: "offline" };

export type RefreshResult =
  { kind: "token"; token: string } | { kind: "refused" } | { kind: "offline" };

/** What the rest of the app may ask of the sign-in vendor. Tests substitute a fake. */
export interface AuthPort {
  restore(): Promise<RestoreResult>;
  signIn(provider: Provider): Promise<SignInResult>;
  /** Ends this device's session (scope local), then purges local storage whatever the network says. */
  signOut(): Promise<{ reachedServer: boolean; purged?: boolean }>;
  /** Clears local credentials without a network call (a refused refresh). */
  purge(): Promise<void>;
  getAccessToken(): Promise<string | null>;
  /** Forced, shared single flight. Resolves a new token only when one was issued. */
  refresh(): Promise<RefreshResult>;
  accountInfo(): Promise<AccountInfo | null>;
  /** The signed-in user id from the stored session record, read locally with no server call. Never a token. */
  localIdentity(): Promise<{ userId: string } | null>;
  appleAvailable(): Promise<boolean>;
}
