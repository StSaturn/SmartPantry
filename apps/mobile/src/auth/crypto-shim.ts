import * as Crypto from "expo-crypto";

/**
 * Hermes has no WebCrypto, and auth-js silently falls back to a `plain` PKCE challenge (and a
 * Math.random verifier) without it. This installs `getRandomValues` and `subtle.digest("SHA-256")`
 * from expo-crypto before the auth client is created, so the Google flow really uses S256.
 */
interface CryptoLike {
  getRandomValues<T extends ArrayBufferView>(array: T): T;
  subtle: { digest(algorithm: string, data: BufferSource): Promise<ArrayBuffer> };
}

export interface CryptoImpl {
  getRandomValues<T extends ArrayBufferView>(array: T): T;
  digestSha256(data: BufferSource): Promise<ArrayBuffer>;
}

export function installCryptoShim(target: { crypto?: unknown }, impl: CryptoImpl): void {
  const existing = target.crypto as Partial<CryptoLike> | undefined;
  if (existing?.subtle && typeof existing.getRandomValues === "function") return;
  const shim: CryptoLike = {
    getRandomValues: (array) => impl.getRandomValues(array),
    subtle: {
      digest: (algorithm, data) => {
        if (algorithm.toUpperCase() !== "SHA-256") return Promise.reject(new Error("unsupported"));
        return impl.digestSha256(data);
      },
    },
  };
  Object.defineProperty(target, "crypto", { value: shim, configurable: true, writable: true });
}

export const expoCryptoImpl: CryptoImpl = {
  getRandomValues: (array) => Crypto.getRandomValues(array as never) as never,
  digestSha256: (data) => Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, data),
};
