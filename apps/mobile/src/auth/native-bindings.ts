import * as Application from "expo-application";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import { AppState, Platform } from "react-native";
import type { AppleDeps, GoogleDeps } from "./providers";
import type { AppStateLike } from "./supabase-port";
import type { SecureStoreLike } from "./secure-chunk-store";

/**
 * Binds the Expo native modules to the ports the rest of the auth layer uses. This and the other
 * `src/auth` files are the only code that touches the keystore; there is no other storage anywhere.
 */
const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export const secureStore: SecureStoreLike = {
  getItemAsync: (key) => SecureStore.getItemAsync(key, options),
  setItemAsync: (key, value) => SecureStore.setItemAsync(key, value, options),
  deleteItemAsync: (key) => SecureStore.deleteItemAsync(key, options),
};

export const installTime = (): Promise<Date | null> => Application.getInstallationTimeAsync();

export const google: GoogleDeps = {
  openAuthSession: async (url, redirectUrl) => {
    const result = await WebBrowser.openAuthSessionAsync(url, redirectUrl);
    return result.type === "success" ? { type: "success", url: result.url } : { type: result.type };
  },
};

/** Apple's native sheet exists on iOS only; Android never gets the dependency. */
export const apple: (AppleDeps & { isAvailable(): Promise<boolean> }) | null =
  Platform.OS === "ios"
    ? {
        isAvailable: () => AppleAuthentication.isAvailableAsync(),
        apple: {
          signInAsync: (o) =>
            AppleAuthentication.signInAsync({
              requestedScopes: o.requestedScopes as AppleAuthentication.AppleAuthenticationScope[],
              nonce: o.nonce,
            }),
          scopeEmail: AppleAuthentication.AppleAuthenticationScope.EMAIL,
        },
        digestSha256Hex: (value) =>
          Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value),
        randomHex: async (bytes) =>
          Array.from(await Crypto.getRandomBytesAsync(bytes), (b) =>
            b.toString(16).padStart(2, "0"),
          ).join(""),
      }
    : null;

export const appState: AppStateLike = {
  get current() {
    return AppState.currentState ?? "active";
  },
  addListener: (cb) => {
    const sub = AppState.addEventListener("change", cb);
    return () => sub.remove();
  },
};

export const nativeAppVersion = (): string => Application.nativeApplicationVersion ?? "0.0.0";
