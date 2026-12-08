// Mirrors the local profile to `profiles` once a backend is configured. The
// local store stays the source of truth on this device; the server copy is
// what friends will see from slice 2 on. Only public profile fields go up:
// no photo (product rule: the real photo never leaves the phone), and not
// `discoverable` (the server default is off until the user turns it on there).
import { useEffect } from "react";
import { handleFor, HANDLE_MIN } from "@/src/profile/profileModel";
import { useSessionStore } from "@state/useSessionStore";
import { useAccount } from "@/src/social/account";
import {
  isProfileOwner,
  ownsProfile,
  pushServerCountry,
  readServerPrivate,
  useProfileOwner,
} from "@/src/social/appleAccount";
import { normalizeCountryCode } from "@/src/profile/countries";
import { backendEnabled, ensureSession, supabase } from "./supabase";

const DEBOUNCE_MS = 1500;
const HANDLE_RE = /^[a-z0-9_.]{3,24}$/;
type Row = {
  display_name: string;
  bio: string;
  city: string;
  interests: string[];
  avatar: unknown;
  handle?: string;
};

type Snapshot = ReturnType<typeof useSessionStore.getState>;

function rowFrom(s: Snapshot): Row {
  const handle = handleFor(s.handle, s.profileName);
  return {
    display_name: s.profileName.slice(0, 40),
    bio: s.bio.slice(0, 160),
    city: s.city.slice(0, 60),
    interests: s.interests.slice(0, 8),
    avatar: s.pixelAvatar ?? null,
    ...(HANDLE_RE.test(handle) && handle.length >= HANDLE_MIN && handle !== "misafir" ? { handle } : {}),
  };
}

// Keyed by account too: after an account switch the same values are a new push.
// countryCode stays private: it's only in the key, never in `row`.
const keyFor = (id: string | null, s: Snapshot) => JSON.stringify([id, rowFrom(s), s.birthDate, s.countryCode]);

/** The signed-in account is still `id` and the local profile is bound to it. */
const boundTo = (id: string) => useAccount.getState().userId === id && ownsProfile(id);

function assertBound(id: string) {
  if (!boundTo(id)) throw new Error("account_changed");
}

async function push(): Promise<string> {
  const id = await ensureSession();
  // Not reconciled yet (e.g. switched to an existing account whose server
  // profile is still being merged): wait; the owner change reschedules.
  if (!(await isProfileOwner(id))) throw new Error("profile_owner_pending");
  assertBound(id);
  // Onboarding may have been reset (sign-out) while awaiting: push nothing.
  const s = useSessionStore.getState();
  if (!s.onboardingCompleted) throw new Error("not_onboarded");
  const row = rowFrom(s);
  const key = keyFor(id, s);
  const update = (r: Partial<Row>) => {
    assertBound(id);
    return supabase.from("profiles").update(r).eq("id", id).select("id");
  };
  let { data, error } = await update(row);
  // Someone else already has this handle: keep the rest, the user picks another later.
  if (error?.code === "23505" && row.handle) {
    const { handle: _taken, ...rest } = row;
    ({ data, error } = await update(rest));
  }
  if (error) throw error;
  // An update that matched nothing returns no error; treat it as a failure to retry.
  if (!data?.length) throw new Error("profile_missing");
  assertBound(id);
  await syncPrivate(id);
  return key;
}

/**
 * Owner-only fields (birth year, country) for account `id`, which the caller
 * has verified owns the local profile. Never touches `profiles`.
 * - Birth year: the server's write-once value always wins locally.
 * - Country: a local edit (countryCode ≠ countrySynced) is pushed, removal
 *   included (explicit null); otherwise the server value is adopted (e.g.
 *   chosen on another device).
 * Before the country column is deployed the local value just stays local.
 * Rejects with `account_changed` if the account moved on during an await.
 */
async function syncPrivate(id: string) {
  const previousDate = useSessionStore.getState().birthDate;
  const server = await readServerPrivate(id);
  // Account changed meanwhile: don't write this account's values into the store.
  assertBound(id);
  const st = useSessionStore.getState();
  // An in-flight read may predate the write-once confirmation on the age screen.
  if (previousDate === st.birthDate && (st.birthDate !== server.birthDate || st.birthYear !== server.birthYear || st.birthYearConfirmed !== (server.birthYear != null))) {
    st.applyServerPrivate({ birthYear: server.birthYear, birthDate: server.birthDate });
  }
  if (server.countryCode === undefined) return;
  const { countryCode: local, countrySynced } = useSessionStore.getState();
  if (local !== countrySynced) {
    if (local !== server.countryCode) {
      assertBound(id);
      if ((await pushServerCountry(id, local)) === "unsupported") return;
      assertBound(id);
    }
    // A newer edit made during the push keeps its own pending state; the
    // store change has already scheduled the next push for it.
    if (useSessionStore.getState().countryCode === local) useSessionStore.setState({ countrySynced: local });
  } else if (server.countryCode !== local) {
    const adopted = normalizeCountryCode(server.countryCode);
    useSessionStore.setState({ countryCode: adopted, countrySynced: adopted });
  }
}

/** Mount once near the root. Does nothing without a configured backend. */
export function ProfileSync() {
  useEffect(() => {
    if (!backendEnabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last = "";
    let running = false;
    let rerun = false;
    let stopped = false;
    const run = () => {
      // One push at a time; changes made meanwhile get one follow-up pass.
      if (running) {
        rerun = true;
        return;
      }
      running = true;
      push()
        .then(
          (key) => {
            last = key;
          },
          () => {
            // Offline, not deployed yet, or account not bound yet: the next
            // profile, account or owner change retries.
          },
        )
        .finally(() => {
          running = false;
          if (rerun && !stopped) {
            rerun = false;
            schedule();
          }
        });
    };
    const schedule = () => {
      // Cancel any pending push first, so a reset onboarding can't fire a stale one.
      clearTimeout(timer);
      const s = useSessionStore.getState();
      if (!s.onboardingCompleted) return;
      const key = keyFor(useAccount.getState().userId, s);
      if (key === last) return;
      timer = setTimeout(run, DEBOUNCE_MS);
    };
    schedule();
    const unsubscribe = useSessionStore.subscribe(schedule);
    const unsubscribeAccount = useAccount.subscribe((a, prev) => {
      if (a.userId !== prev.userId) schedule();
    });
    // Reconciliation finished binding an account: push what is now local.
    const unsubscribeOwner = useProfileOwner.subscribe((o, prev) => {
      if (o.owner !== prev.owner) schedule();
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      unsubscribe();
      unsubscribeAccount();
      unsubscribeOwner();
    };
  }, []);
  return null;
}
