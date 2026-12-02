// Secure PKCE on iOS/Android (Hermes). Loaded by supabase.ts before the client.
//
// auth-js picks its PKCE crypto at call time (lib/helpers.js):
//   - no global `crypto`             → verifier from Math.random (not secure)
//   - no `crypto.subtle`/TextEncoder → challenge method "plain" instead of S256
// Hermes has neither crypto.getRandomValues nor crypto.subtle, and Expo's
// winter runtime installs TextDecoder but not TextEncoder. This fills only
// what is missing, backed by expo-crypto (native CSPRNG and SHA-256). Web uses
// cryptoShim.ts (no-op) so the browser's real WebCrypto is untouched.
import * as ExpoCrypto from "expo-crypto";

type Digest = (algorithm: AlgorithmIdentifier, data: BufferSource) => Promise<ArrayBuffer>;
type CryptoLike = {
  getRandomValues?: <T extends ArrayBufferView | null>(array: T) => T;
  subtle?: { digest?: Digest } & Record<string, unknown>;
};

const g = globalThis as unknown as { crypto?: CryptoLike; TextEncoder?: unknown };
const target: CryptoLike = g.crypto ?? {};

if (typeof target.getRandomValues !== "function") {
  target.getRandomValues = <T extends ArrayBufferView | null>(array: T): T => {
    ExpoCrypto.getRandomValues(array as unknown as Uint8Array);
    return array;
  };
}

if (typeof target.subtle?.digest !== "function") {
  const digest: Digest = async (algorithm, data) => {
    const name = (typeof algorithm === "string" ? algorithm : algorithm?.name ?? "").toUpperCase();
    // Only what auth-js needs; anything else must fail loudly, not silently.
    if (name !== "SHA-256") throw new Error(`crypto.subtle.digest: unsupported algorithm ${name}`);
    return ExpoCrypto.digest(ExpoCrypto.CryptoDigestAlgorithm.SHA256, data);
  };
  target.subtle = { ...(target.subtle ?? {}), digest };
}

if (!g.crypto) {
  try {
    Object.defineProperty(globalThis, "crypto", { value: target, configurable: true, writable: true });
  } catch {
    g.crypto = target;
  }
}

// Minimal UTF-8 TextEncoder, only if the engine has none (Hermes usually does).
if (typeof g.TextEncoder === "undefined") {
  class Utf8Encoder {
    readonly encoding = "utf-8";
    encode(input = ""): Uint8Array {
      const out: number[] = [];
      for (const ch of input) {
        const cp = ch.codePointAt(0) ?? 0;
        if (cp < 0x80) out.push(cp);
        else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
        else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
        else
          out.push(
            0xf0 | (cp >> 18),
            0x80 | ((cp >> 12) & 63),
            0x80 | ((cp >> 6) & 63),
            0x80 | (cp & 63),
          );
      }
      return Uint8Array.from(out);
    }
  }
  g.TextEncoder = Utf8Encoder;
}

export {};
