// First: native CSPRNG + SHA-256 for PKCE (S256), before auth-js is loaded.
import "./cryptoShim";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** The app points at a real Supabase project (accounts, profiles, social). */
export const backendEnabled = Boolean(url && anonKey);

/**
 * Paid AI functions (fal photo stylize, todo parsing, scene generation). Off
 * unless asked for explicitly, so connecting the free backend never starts
 * spending: set EXPO_PUBLIC_AI_FUNCTIONS=1 as well.
 */
export const aiFunctionsEnabled = backendEnabled && process.env.EXPO_PUBLIC_AI_FUNCTIONS === "1";

// Sessions (anonymous at first) persist across launches so one device keeps one user.
export const supabase = createClient(url ?? "https://example.supabase.co", anonKey ?? "replace-with-anon-key", {
  auth: {
    storage: AsyncStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    // Email links and Google sign-in return to dayframe://auth-callback with a
    // one-time code; the verifier for it stays on this phone (AsyncStorage).
    flowType: "pkce",
  },
});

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
