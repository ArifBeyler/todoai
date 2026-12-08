// Account-change housekeeping, mounted once at the root (backend only):
// - drops cached friend lists of any other account, so a switched session
//   never shows the previous account's friends;
// - binds the local profile to the current account (see appleAccount.ts),
//   retrying until an existing account's server profile has been merged.
// Also keeps an invite code that arrived by link until it has been used, so
// it survives onboarding, Apple sign-in and app restarts.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { focusManager, useQueryClient } from "@tanstack/react-query";
import { AppState, Platform } from "react-native";
import { useEffect } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { backendEnabled } from "@/src/services/supabase";
import { useAccount } from "./account";
import { reconcileProfileOwner } from "./appleAccount";
import { friendsKey } from "./friends";

type PendingInvite = { code: string | null; set: (code: string | null) => void };

export const usePendingInvite = create<PendingInvite>()(
  persist((set) => ({ code: null, set: (code) => set({ code }) }), {
    name: "dayframe-pending-invite",
    storage: createJSONStorage(() => AsyncStorage),
    partialize: (s) => ({ code: s.code }),
  }),
);

const RETRY_MS = 15_000;

// React Query refetches active queries on "focus"; on native that means the
// app returning to the foreground (e.g. A comes back after B accepted).
if (Platform.OS !== "web") {
  focusManager.setEventListener((setFocused) => {
    const sub = AppState.addEventListener("change", (state) => setFocused(state === "active"));
    return () => sub.remove();
  });
}

export function SocialSync() {
  const client = useQueryClient();
  const userId = useAccount((a) => a.userId);
  const isAnonymous = useAccount((a) => a.isAnonymous);

  useEffect(() => {
    if (!backendEnabled) return;
    const mine = friendsKey(userId);
    client.removeQueries({
      queryKey: ["friends"],
      predicate: (q) => q.queryKey[1] !== mine[1],
    });
    client.removeQueries({
      queryKey: ["direct-messages"],
      predicate: (q) => q.queryKey[1] !== userId,
    });
    if (!userId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const bind = () =>
      reconcileProfileOwner(userId, isAnonymous).catch(() => {
        if (!stopped) timer = setTimeout(bind, RETRY_MS);
      });
    bind();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [client, userId, isAnonymous]);

  return null;
}
