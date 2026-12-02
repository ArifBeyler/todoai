// Sign in with Apple for social features (task slice 2 §1).
//
// connectApple(): links Apple to the current anonymous account with
// linkIdentity, so the Supabase user id and its profile stay the same.
// If that Apple ID already belongs to another Dayko account, it returns
// `exists` and the UI asks before switchToApple() signs into that account.
//
// Profile ownership: ProfileSync only pushes the local profile to the account
// it was first bound to. After a switch, the existing account's server
// profile is merged into the local one first, so this phone's old profile
// never overwrites it.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as AppleAuthentication from "expo-apple-authentication";
import { Platform } from "react-native";
import type { Avatar } from "@/src/pixel/scene";
import { backendEnabled, ensureSession, supabase } from "@/src/services/supabase";
import { useSessionStore } from "@state/useSessionStore";

export type AppleResult =
  | { kind: "linked" }
  | { kind: "exists"; token: string }
  | { kind: "cancelled" }
  | { kind: "unavailable" }
  | { kind: "error" };

export async function appleAvailable(): Promise<boolean> {
  if (!backendEnabled || Platform.OS !== "ios") return false;
  return AppleAuthentication.isAvailableAsync().catch(() => false);
}

async function appleToken(): Promise<string | "cancelled" | null> {
  try {
    const credential = await AppleAuthentication.signInAsync({
      // Supabase's Apple sign-in expects the email scope; no name or other profile data.
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
    });
    return credential.identityToken ?? null;
  } catch (e) {
    return (e as { code?: string })?.code === "ERR_REQUEST_CANCELED" ? "cancelled" : null;
  }
}

/** Link Apple to the signed-in (anonymous) account. Never changes the session on failure. */
export async function connectApple(): Promise<AppleResult> {
  if (!(await appleAvailable())) return { kind: "unavailable" };
  try {
    await ensureSession();
  } catch {
    return { kind: "error" };
  }
  const token = await appleToken();
  if (token === "cancelled") return { kind: "cancelled" };
  if (!token) return { kind: "error" };
  const { error } = await supabase.auth.linkIdentity({ provider: "apple", token });
  if (!error) return { kind: "linked" };
  if (error.code === "identity_already_exists" || /identity is already linked/i.test(error.message)) {
    return { kind: "exists", token };
  }
  return { kind: "error" };
}

/**
 * Sign into the existing account that owns this Apple ID (after the user
 * chose to). On failure the current session is untouched.
 */
export async function switchToApple(token: string): Promise<"switched" | "cancelled" | "error"> {
  let { data, error } = await supabase.auth.signInWithIdToken({ provider: "apple", token });
  if (error || !data.user) {
    // Network/server trouble: don't reopen the Apple sheet, just report it.
    const status = (error as { status?: number } | null)?.status ?? 0;
    if (status < 400 || status >= 500) return "error";
    // The first token may have expired while the user decided; ask Apple again once.
    const fresh = await appleToken();
    if (fresh === "cancelled") return "cancelled";
    if (!fresh) return "error";
    ({ data, error } = await supabase.auth.signInWithIdToken({ provider: "apple", token: fresh }));
    if (error || !data.user) return "error";
  }
  await reconcileProfileOwner(data.user.id, false).catch(() => undefined);
  return "switched";
}

// ── Profile ownership ─────────────────────────────────────────────────────

const OWNER_KEY = "dayframe:profile-owner";

/**
 * True if ProfileSync may push the local profile to `userId`. The first
 * account seen on this phone becomes the owner.
 */
export async function claimProfileOwner(userId: string): Promise<boolean> {
  const owner = await AsyncStorage.getItem(OWNER_KEY);
  if (owner === userId) return true;
  if (owner) return false;
  await AsyncStorage.setItem(OWNER_KEY, userId);
  return true;
}

type ServerProfile = {
  handle: string | null;
  display_name: string;
  avatar: unknown;
  bio: string | null;
  interests: string[] | null;
  city: string | null;
};

const isAvatar = (v: unknown): v is Avatar =>
  !!v &&
  typeof v === "object" &&
  ["hair", "skin", "shirt"].every((k) => typeof (v as Record<string, unknown>)[k] === "number");

/**
 * Bind the local profile to `userId` when the session changed underneath it.
 * A new anonymous account is empty, so the local profile simply moves over.
 * An existing real account keeps its server profile: its non-empty fields
 * replace the local ones before ProfileSync is allowed to push again.
 */
export async function reconcileProfileOwner(userId: string, isAnonymous: boolean): Promise<void> {
  const owner = await AsyncStorage.getItem(OWNER_KEY);
  if (owner === userId) return;
  if (!owner || isAnonymous) {
    await AsyncStorage.setItem(OWNER_KEY, userId);
    return;
  }
  const [{ data: row, error }, { data: priv }] = await Promise.all([
    supabase
      .from("profiles")
      .select("handle, display_name, avatar, bio, interests, city")
      .eq("id", userId)
      .maybeSingle<ServerProfile>(),
    supabase.from("profile_private").select("birth_year").eq("user_id", userId).maybeSingle(),
  ]);
  // Keep pushes blocked until the server copy can be read; SocialSync retries.
  if (error || !row) throw error ?? new Error("profile_missing");
  // The server copy wins field by field, empty fields included: nothing from
  // the previous account (name, handle, bio, city, interests, birth year,
  // avatar) may move into this one. Applied before the owner key flips, so
  // ProfileSync can only ever push this merged copy.
  const st = useSessionStore.getState();
  st.updateProfile({
    profileName: row.display_name ?? "",
    handle: row.handle ? String(row.handle) : "",
    bio: row.bio ?? "",
    city: row.city ?? "",
    interests: row.interests ?? [],
    birthYear: priv?.birth_year ? Number(priv.birth_year) : null,
  });
  st.setPixelAvatar(isAvatar(row.avatar) ? row.avatar : null);
  await AsyncStorage.setItem(OWNER_KEY, userId);
}
