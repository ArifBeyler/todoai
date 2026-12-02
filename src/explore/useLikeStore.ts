// Likes on Keşfet cards. Pilot: stored on this device only.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

type LikeState = {
  liked: Record<string, true>;
  toggle: (frameId: string) => boolean;
};

export const useLikeStore = create<LikeState>()(
  persist(
    (set, get) => ({
      liked: {},
      toggle: (frameId) => {
        const on = !get().liked[frameId];
        set((s) => {
          const next = { ...s.liked };
          if (on) next[frameId] = true;
          else delete next[frameId];
          return { liked: next };
        });
        return on;
      },
    }),
    {
      name: "dayframe-explore-likes",
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
