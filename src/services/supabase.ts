// First: native CSPRNG + SHA-256 for PKCE (S256), before auth-js is loaded.
import "./cryptoShim";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

// Keep direct `process.env.EXPO_PUBLIC_*` access so Expo can inline the values.
const url = clean(process.env.EXPO_PUBLIC_SUPABASE_URL);
const anonKey = clean(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

/** Trimmed value, or null when missing, empty, or whitespace-only. */
function clean(value: string | undefined): string | null {
  const trimmed = typeof value === "string" ? value.trim() : "";
  return trimmed.length > 0 ? trimmed : null;
}

/** createClient throws on a URL it cannot parse; only accept http(s). */
function isUsableUrl(value: string | null): value is string {
  if (!value) return false;
  try {
    const { protocol } = new URL(value);
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}

/** The app points at a real Supabase project (accounts, profiles, social). */
export const backendEnabled = isUsableUrl(url) && anonKey !== null;

// Placeholders keep createClient from throwing when config is missing or
// partial; nothing calls the network while backendEnabled is false.
const PLACEHOLDER_URL = "https://example.supabase.co";
const PLACEHOLDER_ANON_KEY = "replace-with-anon-key";

/**
 * Paid AI functions (fal photo stylize, todo parsing, scene generation). Off
 * unless asked for explicitly, so connecting the free backend never starts
 * spending: set EXPO_PUBLIC_AI_FUNCTIONS=1 as well.
 */
export const aiFunctionsEnabled = backendEnabled && process.env.EXPO_PUBLIC_AI_FUNCTIONS === "1";
export const visualGenerationEnabled = aiFunctionsEnabled && process.env.EXPO_PUBLIC_VISUAL_GENERATION === "1";

// Sessions (anonymous at first) persist across launches so one device keeps one user.
export const supabase = createClient(
  backendEnabled ? (url as string) : PLACEHOLDER_URL,
  backendEnabled ? (anonKey as string) : PLACEHOLDER_ANON_KEY,
  {
    auth: {
      storage: AsyncStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      // Email links and Google sign-in return to dayframe://auth-callback with a
      // one-time code; the verifier for it stays on this phone (AsyncStorage).
      flowType: "pkce",
    },
  },
);

let pending: Promise<string> | null = null;

/** The signed-in user's id, signing in anonymously the first time. Single-flight. */
export function ensureSession(): Promise<string> {
  if (!backendEnabled) return Promise.reject(new Error("backend_disabled"));
  pending ??= (async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session) return data.session.user.id;
    const { data: signed, error } = await supabase.auth.signInAnonymously();
    if (error || !signed.user) throw new Error("session_failed");
    return signed.user.id;
  })().finally(() => {
    pending = null;
  });
  return pending;
}
