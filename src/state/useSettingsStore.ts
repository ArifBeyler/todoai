// App preferences shown on Ayarlar. Stored on this device only (pilot); the
// server copy comes with accounts. `haptics` is read by `haptic()` in motion.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type Settings = {
  /** Show my frames on Keşfet and the map. */
  discoverable: boolean;
  /** Who can send friend requests. */
  requestsFrom: "everyone" | "mutuals" | "nobody";
  /** Local reminders for tasks with a time (wired in ai-assistant). */
  notifyReminders: boolean;
  /** Stored now; read by the push sender once friends go server-side. */
  notifyRequests: boolean;
  notifyMessages: boolean;
  haptics: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  discoverable: true,
  requestsFrom: "everyone",
  notifyReminders: true,
  notifyRequests: true,
  notifyMessages: true,
  haptics: true,
};

type SettingsState = Settings & {
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  reset: () => void;
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      set: (key, value) => set({ [key]: value } as Partial<Settings>),
      reset: () => set(DEFAULT_SETTINGS),
    }),
    { name: "dayframe-settings", storage: createJSONStorage(() => AsyncStorage) },
  ),
);
