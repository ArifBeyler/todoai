// Email and Google sign-in (docs/tasks/2026-12-02-eposta-google-girisi.md).
//
// Both return to dayframe://auth-callback with a one-time PKCE code; the
// verifier never leaves this phone, so a link opened on another device fails.
//
// Email (default Supabase templates, one-time link, no numeric code):
//   - sendEmailLink(): the anonymous account adds an email with updateUser,
//     so after the link is opened the Supabase user id stays the same.
//     If that email already has an account it returns `exists`; nothing is
//     sent and the session is untouched.
//   - sendSignInLink(): the separate "existing account" choice. Only for an
//     email that already has an account (shouldCreateUser: false). The UI
//     asks before calling it; the session only changes when the link's code
//     is exchanged.
// Google (opt-in: EXPO_PUBLIC_GOOGLE_AUTH=1, iOS):
//   - connectGoogle(): linkIdentity on the current account (same user id).
//     If the Google identity belongs to another account it returns `exists`.
//   - switchToGoogle(): signs into that existing account, after the UI asked.
//
// Failures and cancellations never touch the session or the pending invite.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";
import { backendEnabled, ensureSession, supabase } from "@/src/services/supabase";
import { reconcileProfileOwner } from "./appleAccount";

export const AUTH_CALLBACK = "dayframe://auth-callback";

/** Google is off until the provider and redirect are verified on the project. */
export const googleEnabled =
  backendEnabled && Platform.OS === "ios" && process.env.EXPO_PUBLIC_GOOGLE_AUTH === "1";

// ── Helpers ───────────────────────────────────────────────────────────────

const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[A-Za-z]{2,}$/;
export const normalizeEmail = (raw: string) => raw.trim().toLowerCase();
export const isEmail = (raw: string) => EMAIL_RE.test(normalizeEmail(raw)) && raw.trim().length <= 254;

const decode = (s: string) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, " "));
  } catch {
    return s;
  }
};

/** Query and fragment parameters of a callback URL (GoTrue may use either). */
export function parseAuthUrl(url: string): Record<string, string> {
  const out: Record<string, string> = {};
  const hashAt = url.indexOf("#");
  const beforeHash = hashAt >= 0 ? url.slice(0, hashAt) : url;
  const hash = hashAt >= 0 ? url.slice(hashAt + 1) : "";
  const queryAt = beforeHash.indexOf("?");
  const query = queryAt >= 0 ? beforeHash.slice(queryAt + 1) : "";
  for (const part of [query, hash]) {
    for (const pair of part.split("&")) {
      const i = pair.indexOf("=");
      if (i <= 0) continue;
      out[decode(pair.slice(0, i))] = decode(pair.slice(i + 1));
    }
  }
  return out;
}

type AuthErr = { code?: string; status?: number; message?: string } | null;

export type EmailResult =
  | { kind: "sent" }
  | { kind: "exists" }
  | { kind: "no_account" }
  | { kind: "invalid" }
  | { kind: "rate_limited" }
  | { kind: "not_authorized" }
  | { kind: "error" };

function emailError(error: AuthErr): EmailResult {
  const code = error?.code ?? "";
  const msg = error?.message ?? "";
  // Supabase's built-in mailer only delivers to pre-authorized addresses.
  if (code === "email_address_not_authorized" || /not authorized/i.test(msg)) {
    return { kind: "not_authorized" };
  }
  if (error?.status === 429 || /rate_limit/.test(code) || /rate limit|security purposes/i.test(msg)) {
    return { kind: "rate_limited" };
  }
  if (code === "email_exists" || code === "user_already_exists" || /already been registered/i.test(msg)) {
    return { kind: "exists" };
  }
  if (code === "otp_disabled" || code === "user_not_found" || /signups not allowed/i.test(msg)) {
    return { kind: "no_account" };
  }
  if (code === "email_address_invalid" || code === "validation_failed" || /invalid.*email/i.test(msg)) {
    return { kind: "invalid" };
  }
  return { kind: "error" };
}

// What the last email link was for, so the callback screen can word its
// result and return to the screen that started it.
const INTENT_KEY = "dayframe:auth-intent";
export type AuthIntent = { kind: "email-link" | "email-signin"; returnTo: string; at: number; email?: string; userId?: string };

async function saveIntent(kind: AuthIntent["kind"], returnTo: string, email?: string, userId?: string) {
  const intent: AuthIntent = { kind, returnTo, email, userId, at: Date.now() };
  await AsyncStorage.setItem(INTENT_KEY, JSON.stringify(intent)).catch(() => undefined);
}

export async function readIntent(): Promise<AuthIntent | null> {
  try {
    const raw = await AsyncStorage.getItem(INTENT_KEY);
    const v = raw ? (JSON.parse(raw) as AuthIntent) : null;
    // Only in-app paths; stale intents are ignored.
    if (!v || typeof v.returnTo !== "string" || !v.returnTo.startsWith("/")) return null;
    if (Date.now() - v.at > 24 * 60 * 60 * 1000) return null;
    return v;
  } catch {
    return null;
  }
}

export const clearIntent = () => AsyncStorage.removeItem(INTENT_KEY).catch(() => undefined);

// supabase-js keeps ONE PKCE verifier slot. Every send/OAuth start overwrites
// it and a failed request deletes it, which would silently kill a link that
// is already in the inbox. Snapshot it and put it back when a request fails
// or the browser is cancelled, so the last link that was actually sent keeps
// working.
const verifierKey = () =>
  `${(supabase.auth as unknown as { storageKey: string }).storageKey}-code-verifier`;

async function snapshotVerifier(): Promise<() => Promise<void>> {
  const key = verifierKey();
  const saved = await AsyncStorage.getItem(key).catch(() => null);
  return async () => {
    if (saved) await AsyncStorage.setItem(key, saved).catch(() => undefined);
  };
}

// ── Email ─────────────────────────────────────────────────────────────────

/** Optional for existing accounts that already have a password. */
export async function signInWithPassword(raw: string, password: string) {
  if (!backendEnabled || !isEmail(raw) || !password) return false;
  const { data, error } = await supabase.auth.signInWithPassword({ email: normalizeEmail(raw), password });
  if (error || !data.user) return false;
  await clearIntent();
  await reconcileProfileOwner(data.user.id, false).catch(() => undefined);
  return true;
}

/** Add an email to the current anonymous account; the link confirms it. */
export async function sendEmailLink(raw: string, returnTo: string): Promise<EmailResult> {
  if (!backendEnabled) return { kind: "error" };
  if (!isEmail(raw)) return { kind: "invalid" };
  try {
    await ensureSession();
  } catch {
    return { kind: "error" };
  }
  const restore = await snapshotVerifier();
  const { error } = await supabase.auth.updateUser(
    { email: normalizeEmail(raw) },
    { emailRedirectTo: AUTH_CALLBACK },
  );
  if (error) {
    await restore();
    return emailError(error);
  }
  const linked = (await supabase.auth.getSession()).data.session?.user;
  await saveIntent("email-link", returnTo, normalizeEmail(raw), linked?.id);
  return { kind: "sent" };
}

/** Send a sign-in link for an account that already exists. Never creates one. */
export async function sendSignInLink(raw: string, returnTo: string): Promise<EmailResult> {
  if (!backendEnabled) return { kind: "error" };
  if (!isEmail(raw)) return { kind: "invalid" };
  const restore = await snapshotVerifier();
  const { error } = await supabase.auth.signInWithOtp({
    email: normalizeEmail(raw),
    options: { shouldCreateUser: false, emailRedirectTo: AUTH_CALLBACK },
  });
  if (error) {
    await restore();
    return emailError(error);
  }
  await saveIntent("email-signin", returnTo);
  return { kind: "sent" };
}

// ── Code exchange (email links and Google) ───────────────────────────────

export type CodeResult =
  | { kind: "linked" } // same account, now with a verified method
  | { kind: "switched" } // signed into another (existing) account
  | { kind: "error"; expired: boolean };

const exchanges = new Map<string, Promise<CodeResult>>();

/**
 * Exchange a callback code for a session. Single-flight per code, so the
 * callback route and the Google browser flow can't both spend it. On failure
 * the current session is untouched (supabase-js only saves on success).
 */
export function completeAuthCode(code: string): Promise<CodeResult> {
  let p = exchanges.get(code);
  if (!p) {
    p = exchange(code);
    exchanges.set(code, p);
  }
  return p;
}

/** The email-change confirmation can finish on the server before the callback is delivered.
 * Only recover the existing session for the same account and confirmed address. */
export async function recoverConfirmedEmailLink(intent: AuthIntent | null): Promise<boolean> {
  if (intent?.kind !== "email-link") return false;
  const local = (await supabase.auth.getSession()).data.session?.user;
  const expected = intent.email ?? local?.new_email;
  if (!local || !expected || (intent.userId && intent.userId !== local.id)) return false;
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user || user.id !== local.id || user.is_anonymous !== false || !user.email_confirmed_at ||
      normalizeEmail(user.email ?? "") !== normalizeEmail(expected)) return false;
  const refreshed = await supabase.auth.refreshSession();
  return refreshed.data.user?.id === local.id && refreshed.data.user.is_anonymous === false;
}

async function exchange(code: string): Promise<CodeResult> {
  try {
    const before = (await supabase.auth.getSession()).data.session?.user.id ?? null;
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user) {
      const c = (error as AuthErr)?.code ?? "";
      return { kind: "error", expired: /expired|not_found|invalid/.test(c) };
    }
    if (data.user.id === before) return { kind: "linked" };
    // Another account: its server profile replaces the local one before
    // ProfileSync may push (SocialSync retries this if it fails here).
    await reconcileProfileOwner(data.user.id, data.user.is_anonymous !== false).catch(() => undefined);
    return { kind: "switched" };
  } catch {
    return { kind: "error", expired: false };
  }
}

// ── Google ────────────────────────────────────────────────────────────────

export type GoogleResult =
  | { kind: "linked" }
  | { kind: "switched" }
  | { kind: "exists" }
  | { kind: "cancelled" }
  | { kind: "unavailable" }
  | { kind: "error" };

async function browse(url: string): Promise<Record<string, string> | "cancelled" | null> {
  try {
    const res = await WebBrowser.openAuthSessionAsync(url, AUTH_CALLBACK);
    if (res.type === "success") return parseAuthUrl(res.url);
    return res.type === "cancel" || res.type === "dismiss" ? "cancelled" : null;
  } catch {
    return null;
  }
}

async function finishGoogle(
  back: Record<string, string> | "cancelled" | null,
  restore: () => Promise<void>,
): Promise<GoogleResult> {
  if (back && back !== "cancelled" && back.code) {
    const r = await completeAuthCode(back.code);
    if (r.kind !== "error") return r;
    await restore();
    return { kind: "error" };
  }
  // No code was spent: a pending email link keeps working.
  await restore();
  if (back === "cancelled") return { kind: "cancelled" };
  if (!back) return { kind: "error" };
  const code = back.error_code ?? "";
  const desc = back.error_description ?? "";
  if (
    code === "identity_already_exists" ||
    code === "email_exists" ||
    /already (linked|registered)/i.test(desc)
  ) {
    return { kind: "exists" };
  }
  if (back.error === "access_denied") return { kind: "cancelled" };
  return { kind: "error" };
}

/** Link Google to the current account (keeps the user id). */
export async function connectGoogle(): Promise<GoogleResult> {
  if (!googleEnabled) return { kind: "unavailable" };
  try {
    await ensureSession();
  } catch {
    return { kind: "error" };
  }
  const restore = await snapshotVerifier();
  const { data, error } = await supabase.auth.linkIdentity({
    provider: "google",
    options: { redirectTo: AUTH_CALLBACK, skipBrowserRedirect: true },
  });
  if (error || !data?.url) {
    await restore();
    return { kind: "error" };
  }
  return finishGoogle(await browse(data.url), restore);
}

/**
 * Sign into the existing account that owns this Google identity. Only call
 * after connectGoogle() returned `exists` and the user confirmed: Google
 * OAuth has no "don't create" option, so this is the only path where the
 * account is known to exist (a blank new account would wipe the local
 * profile through reconcileProfileOwner).
 */
export async function switchToGoogle(): Promise<GoogleResult> {
  if (!googleEnabled) return { kind: "unavailable" };
  const restore = await snapshotVerifier();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: AUTH_CALLBACK, skipBrowserRedirect: true },
  });
  if (error || !data?.url) {
    await restore();
    return { kind: "error" };
  }
  return finishGoogle(await browse(data.url), restore);
}
