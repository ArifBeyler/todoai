// Mirrors the local profile to `profiles` once a backend is configured. The
// local store stays the source of truth on this device; the server copy is
// what friends will see from slice 2 on. Only public profile fields go up:
// no photo (product rule: the real photo never leaves the phone), and not
// `discoverable` (the server default is off until the user turns it on there).
import { useEffect, useRef } from "react";
import { handleFor, HANDLE_MIN } from "@/src/profile/profileModel";
import { useSessionStore } from "@state/useSessionStore";
import { useAccount } from "@/src/social/account";
import { claimProfileOwner } from "@/src/social/appleAccount";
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

function rowFrom(s: ReturnType<typeof useSessionStore.getState>): Row {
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

/** `sentBirthYear` holds the account id the birth year was last sent for (write-once per account). */
async function push(row: Row, birthYear: number | null, sentBirthYear: { current: string | null }) {
  const id = await ensureSession();
  // After switching to an existing Apple account, wait until its server
  // profile has been merged in (SocialSync) so this phone's copy can't overwrite it.
  if (!(await claimProfileOwner(id))) throw new Error("profile_owner_pending");
  const update = (r: Partial<Row>) => supabase.from("profiles").update(r).eq("id", id).select("id");
  let { data, error } = await update(row);
  // Someone else already has this handle: keep the rest, the user picks another later.
  if (error?.code === "23505" && row.handle) {
    const { handle: _taken, ...rest } = row;
    ({ data, error } = await update(rest));
  }
  if (error) throw error;
  // An update that matched nothing returns no error; treat it as a failure to retry.
  if (!data?.length) throw new Error("profile_missing");
  if (birthYear && sentBirthYear.current !== id) {
    const { error: yearError } = await supabase.rpc("set_birth_year", { year: birthYear });
    const msg = yearError?.message ?? "";
    // Write-once on the server: already set (or a year it rejects) won't change on retry.
    if (!yearError || msg.includes("birth_year_already_set") || msg.includes("invalid_birth_year")) {
      sentBirthYear.current = id;
    } else {
      throw yearError;
    }
  }
}

/** Mount once near the root. Does nothing without a configured backend. */
export function ProfileSync() {
  const sentBirthYear = useRef<string | null>(null);
  useEffect(() => {
    if (!backendEnabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last = "";
    const schedule = () => {
      const s = useSessionStore.getState();
      if (!s.onboardingCompleted) return;
      const row = rowFrom(s);
      // Keyed by account too: after an account switch the same values are a new push.
      const key = JSON.stringify([useAccount.getState().userId, row, s.birthYear]);
      clearTimeout(timer);
      if (key === last) return;
      timer = setTimeout(() => {
        push(row, s.birthYear, sentBirthYear).then(
          () => {
            last = key;
          },
          () => {
            // Offline or not deployed yet: the next profile change retries.
          },
        );
      }, DEBOUNCE_MS);
    };
    schedule();
    const unsubscribe = useSessionStore.subscribe(schedule);
    const unsubscribeAccount = useAccount.subscribe((a, prev) => {
      if (a.userId !== prev.userId) schedule();
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
      unsubscribeAccount();
    };
  }, []);
  return null;
}
