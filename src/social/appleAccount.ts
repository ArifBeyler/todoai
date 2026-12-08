// Sign in with Apple for social features (task slice 2 §1).
//
// connectApple(): links Apple to the current anonymous account with
// linkIdentity, so the Supabase user id and its profile stay the same.
// If that Apple ID already belongs to another Crushdot account, it returns
// `exists` and the UI asks before switchToApple() signs into that account.
//
// Profile ownership: ProfileSync only pushes the local profile to the account
// it was first bound to. After a switch, the existing account's server
// profile is merged into the local one first, so this phone's old profile
// never overwrites it.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as AppleAuthentication from "expo-apple-authentication";
import { Platform } from "react-native";
import { create } from "zustand";
import type { Avatar } from "@/src/pixel/scene";
import { useNearbyStore } from "@/src/location/nearby";
import { normalizeCountryCode } from "@/src/profile/countries";
import { backendEnabled, ensureSession, supabase } from "@/src/services/supabase";
import { useTodoStore } from "@state/useTodoStore";
import { useSessionStore } from "@state/useSessionStore";
import { useAccount } from "./account";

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

type OwnerState = { loaded: boolean; owner: string | null };

/**
 * Reactive mirror of the stored owner. Only reconcileProfileOwner() moves it,
 * so subscribers (ProfileSync, ProfileCompletion) react to a finished binding
 * instead of polling storage.
 */
export const useProfileOwner = create<OwnerState>(() => ({ loaded: false, owner: null }));

// Bumped before every write so a slower, older read can't roll the mirror back.
let ownerVersion = 0;

async function readOwner(): Promise<string | null> {
  const version = ownerVersion;
  const owner = await AsyncStorage.getItem(OWNER_KEY);
  if (version === ownerVersion) useProfileOwner.setState({ loaded: true, owner });
  return version === ownerVersion ? owner : useProfileOwner.getState().owner;
}

async function writeOwner(userId: string) {
  ownerVersion++;
  await AsyncStorage.setItem(OWNER_KEY, userId);
  useProfileOwner.setState({ loaded: true, owner: userId });
}

/** Load the stored owner into the mirror (no-op on failure: stays unowned, fail closed). */
export function loadProfileOwner() {
  if (!useProfileOwner.getState().loaded) readOwner().catch(() => undefined);
}
if (backendEnabled) loadProfileOwner();

/** Synchronous check against the mirror, for guards right after an await. */
export const ownsProfile = (userId: string | null | undefined) =>
  !!userId && useProfileOwner.getState().owner === userId;

/**
 * True if ProfileSync may push the local profile to `userId`. Read-only:
 * ownership is bound only by reconcileProfileOwner(), which first checks
 * whether the account already has a server profile.
 */
export async function claimProfileOwner(userId: string): Promise<boolean> {
  return isProfileOwner(userId);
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

// Reconciliations run one at a time, so a slow merge for A can't interleave
// with B's; a repeated call for the same account shares the running one.
let queue: Promise<unknown> = Promise.resolve();
let inFlight: { userId: string; promise: Promise<void> } | null = null;

/**
 * Bind the local profile to `userId` when the session changed underneath it.
 * A new anonymous account is empty, so the local profile simply moves over.
 * An existing real account keeps its server profile: its fields replace the
 * local ones before ProfileSync is allowed to push again. Rejects with
 * `account_changed` if the session moved on meanwhile (nothing is committed).
 */
export function reconcileProfileOwner(userId: string, isAnonymous: boolean): Promise<void> {
  if (inFlight?.userId === userId) return inFlight.promise;
  const run = () => bindOwner(userId, isAnonymous);
  const promise = queue.then(run, run);
  queue = promise.catch(() => undefined);
  inFlight = { userId, promise };
  promise.then(
    () => undefined,
    () => undefined,
  ).finally(() => {
    if (inFlight?.promise === promise) inFlight = null;
  });
  return promise;
}

async function bindOwner(userId: string, isAnonymous: boolean): Promise<void> {
  const current = () => {
    if (useAccount.getState().userId !== userId) throw new Error("account_changed");
  };
  current();
  if (isAnonymous) await bindUnownedArea(userId);
  const owner = await readOwner();
  if (owner === userId) return;
  current();
  // Keep device-only task libraries separate when this phone changes accounts.
  // A first-ever owner adopts the unowned pilot data.
  let restoreTasks: (() => void) | undefined;
  if (owner) {
    const key = (id: string) => "crushdot.tasks." + id;
    const tasks = useTodoStore.getState();
    const saved = JSON.stringify({ todos: tasks.todos, visuals: tasks.visuals, latestVisual: tasks.latestVisual });
    await AsyncStorage.setItem(key(owner), saved);
    const raw = await AsyncStorage.getItem(key(userId));
    const next = raw ? JSON.parse(raw) : { todos: [], visuals: [], latestVisual: null };
    current();
    restoreTasks = () => useTodoStore.setState({ todos: next.todos, visuals: next.visuals, latestVisual: next.latestVisual, isGenerating: false, generationError: null });
  }
  if (isAnonymous) {
    restoreTasks?.();
    if (owner) useSessionStore.getState().signOut();
    // The local profile moves into this (empty) account: its country and
    // year are new to this server row, so mark them as still to be sent.
    useSessionStore.setState({ countrySynced: null, birthYearConfirmed: false, birthDate: null });
    await writeOwner(userId);
    return;
  }
  const [{ data: row, error }, priv] = await Promise.all([
    supabase
      .from("profiles")
      .select("handle, display_name, avatar, bio, interests, city")
      .eq("id", userId)
      .maybeSingle<ServerProfile>(),
    readServerPrivate(userId),
  ]);
  // Keep pushes blocked until the server copy can be read; SocialSync retries.
  if (error || !row) throw error ?? new Error("profile_missing");
  // Session moved on while reading: commit nothing for this account.
  current();
  const st = useSessionStore.getState();
  if (owner) {
    // The server copy wins field by field, empty fields included: nothing from
    // the previous account (name, handle, bio, city, interests, birth year,
    // avatar) may move into this one. Applied before the owner key flips, so
    // ProfileSync can only ever push this merged copy.
    st.updateProfile({
      profileName: row.display_name ?? "",
      handle: row.handle ? String(row.handle) : "",
      bio: row.bio ?? "",
      city: row.city ?? "",
      interests: row.interests ?? [],
    });
    // Private fields: the account's own values, empty ones included, so the
    // previous account's year or country can't carry over. Before the country
    // column exists the server has no country for this account either.
    st.applyServerPrivate({ birthDate: priv.birthDate, birthYear: priv.birthYear, countryCode: priv.countryCode ?? null });
    restoreTasks?.();
    useSessionStore.setState({ profilePhoto: null, pixelPortrait: null, onboardingCompleted: st.setupSteps[userId] ? st.setupSteps[userId] === "done" : Boolean(row.display_name?.trim() && priv.birthDate) });
    st.setPixelAvatar(isAvatar(row.avatar) ? row.avatar : null);
  } else {
    // Unowned local profile (never pushed anywhere) meeting a real account
    // that may already exist: never treat it as empty. Every value the
    // server has wins; local values only fill the server's gaps.
    st.updateProfile({
      profileName: row.display_name || st.profileName,
      handle: row.handle ? String(row.handle) : st.handle,
      bio: row.bio || st.bio,
      city: row.city || st.city,
      interests: row.interests?.length ? row.interests : st.interests,
    });
    const country = priv.countryCode ? normalizeCountryCode(priv.countryCode) : null;
    useSessionStore.setState({
      birthDate: priv.birthDate,
      ...(priv.birthYear != null
        ? { birthYear: priv.birthYear, birthYearConfirmed: true }
        : { birthYearConfirmed: false }),
      ...(country ? { countryCode: country, countrySynced: country } : { countrySynced: null }),
    });
    if (isAvatar(row.avatar)) st.setPixelAvatar(row.avatar);
  }
  if (owner) await clearForeignArea(userId);
  await writeOwner(userId);
}

// ── Nearby area ownership ────────────────────────────────────────────────

/** A damaged or unavailable optional area must never block profile ownership. */
async function nearbyHydrated(): Promise<boolean> {
  const persist = useNearbyStore.persist;
  if (!persist) return false;
  if (!persist.hasHydrated()) {
    try {
      await persist.rehydrate();
    } catch {
      return false;
    }
  }
  return persist.hasHydrated();
}

/**
 * First run: the area is picked before any session exists (owner null). When
 * the first anonymous account appears, it is that same person, so only an
 * unowned area moves to it. An area owned by another id is left alone (still
 * hidden), and an unowned one never moves into a real account.
 */
async function bindUnownedArea(userId: string) {
  if (!(await nearbyHydrated())) return;
  const { isAnonymous, userId: active } = useAccount.getState();
  if (active !== userId || !isAnonymous) return;
  const { area, owner } = useNearbyStore.getState();
  if (area && owner === null) useNearbyStore.setState({ owner: userId });
}

/**
 * Switching from one bound account to a different real one: the previous
 * account's area (owned by neither null nor this id) is dropped. Runs only
 * after the server copy was read and the session re-checked.
 */
async function clearForeignArea(userId: string) {
  if (!(await nearbyHydrated())) return;
  const { isAnonymous, userId: active } = useAccount.getState();
  if (active !== userId || isAnonymous) return;
  const { owner } = useNearbyStore.getState();
  if (owner !== null && owner !== userId) useNearbyStore.getState().clear();
}

/** True once the local profile belongs to `userId` (reconciled or moved over). Fails closed. */
export async function isProfileOwner(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  return (await readOwner().catch(() => null)) === userId;
}

export type ServerPrivate = {
  birthDate: string | null;
  birthYear: number | null;
  /** undefined: the country column isn't deployed yet (pre-migration server). */
  countryCode: string | null | undefined;
};

const missingColumn = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === "42703" || e.code === "PGRST204" || /country_code/.test(e.message ?? ""));

/** Owner-only row for `userId`. Throws when it can't be read. */
export async function readServerPrivate(userId: string): Promise<ServerPrivate> {
  const row = await supabase.from("profile_private")
    .select("birth_date, birth_year, country_code").eq("user_id", userId)
    .maybeSingle<{ birth_date: string | null; birth_year: number | null; country_code: string | null }>();
  if (!row.error) {
    return { birthDate: row.data?.birth_date ?? null, birthYear: row.data?.birth_year ?? null,
      countryCode: row.data?.country_code ?? null };
  }
  if (!missingColumn(row.error)) throw row.error;
  // Older deployments can still load their profiles. A year alone never unlocks introductions.
  const legacy = await supabase.from("profile_private").select("birth_year, country_code")
    .eq("user_id", userId).maybeSingle<{ birth_year: number | null; country_code: string | null }>();
  if (!legacy.error) {
    return { birthDate: null, birthYear: legacy.data?.birth_year ?? null, countryCode: legacy.data?.country_code ?? null };
  }
  if (!missingColumn(legacy.error)) throw legacy.error;
  const old = await supabase.from("profile_private").select("birth_year").eq("user_id", userId)
    .maybeSingle<{ birth_year: number | null }>();
  if (old.error) throw old.error;
  return { birthDate: null, birthYear: old.data?.birth_year ?? null, countryCode: undefined };
}

/**
 * Save the owner's country on the server. Returns "unsupported" before the
 * migration is deployed so callers keep the value locally and move on.
 */
export async function pushServerCountry(
  userId: string,
  /** null clears a previously saved country. */
  countryCode: string | null,
): Promise<"ok" | "unsupported"> {
  const { data, error } = await supabase
    .from("profile_private")
    .update({ country_code: countryCode })
    .eq("user_id", userId)
    .select("user_id");
  if (missingColumn(error)) return "unsupported";
  if (error) throw error;
  if (!data?.length) throw new Error("profile_missing");
  return "ok";
}
