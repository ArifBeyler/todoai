import { releasePush, resumePush } from "@/src/notifications/dmPush";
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

export const useAuth = () => {
  const { isAuthenticated, setAuthenticated } = useSessionStore();
  return { isAuthenticated, setAuthenticated, signOut: signOutToGuest };
};
