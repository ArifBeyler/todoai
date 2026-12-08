import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCrushPassStore } from "@/src/explore/crushPass";
import { useLikeStore } from "@/src/explore/useLikeStore";
import { useQuestionStore } from "@/src/explore/useQuestionStore";
import { useChatStore } from "@/src/messages/conversations";
import { releasePush, resumePush } from "@/src/notifications/dmPush";
import { useStoryStore } from "@/src/stories/useStoryStore";
import { useTogetherStore } from "@/src/together/useTogetherStore";
import { useTodoStore } from "@state/useTodoStore";
import { useAccount } from "@/src/social/account";
import { useSessionStore } from "@state/useSessionStore";
import { useFTUEStore } from "@state/useFTUEStore";
import { useNearbyStore } from "@/src/location/nearby";
import { forgetSharedFrames } from "@/src/together/sharedFrames";
import { backendEnabled, ensureSession, supabase } from "@/src/services/supabase";

export type SignOutResult = "signed_out" | "error";

let inFlight: Promise<SignOutResult> | null = null;

/**
 * Leave the current account and start over as a fresh guest.
 *
 * Order matters so nothing from the previous account can cross over:
 * 1. End the Supabase session first. If that fails (offline, server error)
 *    nothing is touched: the user stays signed in with their data intact.
 *    Success emits SIGNED_OUT, so useAccount.userId becomes null and every
 *    userId-guarded sync step (ProfileSync/syncPrivate, SocialSync) stops
 *    writing for the old account.
 * 2. Clear the local profile, private fields (birth year, country) and tour.
 * 3. Only then open a new anonymous session. SocialSync binds the (now empty)
 *    local profile to it; the old account's server row is never written again.
 * Offline-only builds (no backend) just reset locally, as before.
 */
export function signOutToGuest(): Promise<SignOutResult> {
  inFlight ??= (async (): Promise<SignOutResult> => {
    const previous = useAccount.getState().userId;
    if (backendEnabled) {
      try {
        await releasePush(previous);
        const { error } = await supabase.auth.signOut({ scope: "local" });
        if (error) return "error";
      } catch {
        return "error";
      }
    }
    // The old account's shared frames leave the device (the widget already
    // fell back to your own frame when userId changed).
    await forgetSharedFrames(previous);
    useSessionStore.getState().signOut();
    // Device-only nearby area belongs to the account that set it.
    useNearbyStore.getState().clear();
    useFTUEStore.getState().resetFTUE();
    // Fresh guest now; if offline, the next sync step creates it instead.
    if (backendEnabled) ensureSession().catch(() => undefined);
    return "signed_out";
  })().finally(() => {
    inFlight = null;
    resumePush();
  });
  return inFlight;
}

export type DeleteAccountResult = "deleted" | "error";

/**
 * Permanently delete the current account, then start over as a fresh guest.
 *
 * 1. The server removes the auth user; every row hanging off the profile goes
 *    with it (delete_my_account). If that fails nothing local is touched.
 * 2. The now-invalid session is dropped locally.
 * 3. Unlike sign-out, everything the account left on this phone goes too:
 *    tasks, frames, stories, chats and any stored key carrying its user id.
 * Offline-only builds (no backend) just wipe the phone.
 */
export function deleteAccount(): Promise<DeleteAccountResult> {
  if (inFlight) return inFlight.then(() => "error" as const);
  const run = (async (): Promise<DeleteAccountResult> => {
    const previous = useAccount.getState().userId;
    if (backendEnabled) {
      if (!previous) return "error";
      try {
        await releasePush(previous);
        const { error } = await supabase.rpc("delete_my_account");
        if (error) return "error";
      } catch {
        return "error";
      }
      // The user no longer exists server-side; only the local session is left.
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    }
    await forgetSharedFrames(previous).catch(() => undefined);
    for (const store of [useTodoStore, useStoryStore, useTogetherStore, useChatStore, useLikeStore, useQuestionStore, useCrushPassStore]) {
      (store as { setState: (s: unknown, replace: true) => void; getInitialState: () => unknown })
        .setState(store.getInitialState(), true);
    }
    useSessionStore.getState().signOut();
    useNearbyStore.getState().clear();
    useFTUEStore.getState().resetFTUE();
    try {
      const keys = await AsyncStorage.getAllKeys();
      const mine = keys.filter((k) => k.startsWith("dayframe:pilot:") || (!!previous && k.includes(previous)));
      if (mine.length) await AsyncStorage.multiRemove(mine);
    } catch {
      // Leftover keys are unreachable without the deleted id; not worth failing.
    }
    if (backendEnabled) ensureSession().catch(() => undefined);
    return "deleted";
  })();
  inFlight = run.then((r) => (r === "deleted" ? "signed_out" : "error"));
  return run.finally(() => {
    inFlight = null;
    resumePush();
  });
}

export const useAuth = () => {
  const { isAuthenticated, setAuthenticated } = useSessionStore();
  return { isAuthenticated, setAuthenticated, signOut: signOutToGuest };
};
