import {
  aesDecryptAsync,
  aesEncryptAsync,
  AESEncryptionKey,
  AESSealedData,
  CryptoDigestAlgorithm,
  digestStringAsync,
} from "expo-crypto";
import { Directory, File, Paths } from "expo-file-system";
import { utf8Decode, utf8Encode } from "./codec";
import type { CipherPort, Clock, DigestPort, FilesPort } from "./ports";

/**
 * The only importer of `expo-file-system`. Snapshots live in the app's cache directory, which the
 * platforms exclude from backup; never the document directory. AES-256-GCM through expo-crypto.
 */
const dir = () => new Directory(Paths.cache, "sp-cache-v1");
const file = (name: string) => new File(dir(), name);

export const systemClock: Clock = { now: () => Date.now() };
export const formatWhen = (ms: number): string => new Date(ms).toLocaleString();

export const cacheFiles: FilesPort = {
  async size(name) {
    const f = file(name);
    return f.exists ? f.size : null;
  },
  async read(name) {
    const f = file(name);
    return f.exists ? await f.text() : null;
  },
  async write(name, text) {
    const d = dir();
    if (!d.exists) d.create({ intermediates: true, idempotent: true });
    const f = file(name);
    f.create({ overwrite: true });
    await f.write(text);
  },
  async move(from, to) {
    await file(from).move(file(to), { overwrite: true });
  },
  async remove(name) {
    const f = file(name);
    if (f.exists) f.delete();
  },
  async removeAll() {
    const d = dir();
    if (d.exists) d.delete();
  },
  async list() {
    const d = dir();
    return d.exists ? d.list().map((e) => e.name) : [];
  },
};

export const cacheCipher: CipherPort = {
  async generateKey() {
    return (await AESEncryptionKey.generate(256)).encoded("base64");
  },
  async seal(key, plaintext, aad) {
    const k = await AESEncryptionKey.import(key, "base64");
    const sealed = await aesEncryptAsync(utf8Encode(plaintext), k, {
      additionalData: utf8Encode(aad),
    });
    return sealed.combined("base64");
  },
  async open(key, sealed, aad) {
    try {
      const k = await AESEncryptionKey.import(key, "base64");
      const bytes = await aesDecryptAsync(AESSealedData.fromCombined(sealed), k, {
        output: "bytes",
        additionalData: utf8Encode(aad),
      });
      return utf8Decode(bytes);
    } catch {
      return null;
    }
  },
};

export const cacheDigest: DigestPort = {
  sha256Hex: (text) => digestStringAsync(CryptoDigestAlgorithm.SHA256, text),
};
