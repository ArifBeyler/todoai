import type { Avatar } from "@/src/pixel/scene";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type Frequency = "daily" | "every3days" | "weekly";

type SessionState = {
  isAuthenticated: boolean;
  onboardingCompleted: boolean;
  isPremium: boolean;
  profileName: string;
  profilePhoto: string | null;
  pixelAvatar: Avatar | null;
  setPixelAvatar: (value: Avatar | null) => void;
  stylePreference: string;
  generationFrequency: Frequency;
  trialStartedAt: number | null;
  trialDurationDays: number;
  /** Short profile line, at most PROFILE_LIMITS.bio characters. */
  bio: string;
  city: string;
  /** Up to PROFILE_LIMITS.interests labels from the preset list. */
  interests: string[];
  birthYear: number | null;
  /** Username without "@"; empty means derive it from profileName. */
  handle: string;

  setAuthenticated: (value: boolean) => void;
  setPremium: (value: boolean) => void;
  setProfileName: (value: string) => void;
  setProfilePhoto: (value: string | null) => void;
  setStylePreference: (value: string) => void;
  setGenerationFrequency: (value: Frequency) => void;
  startTrial: () => void;
  completeOnboarding: () => void;
  signOut: () => void;
  updateProfile: (patch: ProfilePatch) => void;
};

export type ProfilePatch = Partial<
  Pick<SessionState, "profileName" | "bio" | "city" | "interests" | "birthYear" | "handle">
>;

export const PROFILE_LIMITS = { bio: 140, interests: 6 } as const;
export const DEFAULT_CITY = "Kadıköy";

const profileDefaults = {
  bio: "",
  city: DEFAULT_CITY,
  interests: [] as string[],
  birthYear: null as number | null,
  handle: "",
};

const TRIAL_DAYS = 3;

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      isAuthenticated: false,
      onboardingCompleted: false,
      isPremium: false,
      profileName: "",
      profilePhoto: null,
      pixelAvatar: null,
      stylePreference: "illustration",
      generationFrequency: "daily",
      trialStartedAt: null,
      trialDurationDays: TRIAL_DAYS,
      ...profileDefaults,

      setAuthenticated: (value) => set({ isAuthenticated: value }),
      setPremium: (value) => set({ isPremium: value }),
      setProfileName: (value) => set({ profileName: value }),
      setPixelAvatar: (pixelAvatar) => set({pixelAvatar}),
      setProfilePhoto: (value) => set({ profilePhoto: value }),
      setStylePreference: (value) => set({ stylePreference: value }),
      setGenerationFrequency: (value) => set({ generationFrequency: value }),

      startTrial: () =>
        set({
          isPremium: true,
          trialStartedAt: Date.now(),
        }),

      completeOnboarding: () => set({ onboardingCompleted: true }),

      updateProfile: (patch) =>
        set((state) => ({
          ...patch,
          bio: (patch.bio ?? state.bio).slice(0, PROFILE_LIMITS.bio),
          interests: (patch.interests ?? state.interests).slice(0, PROFILE_LIMITS.interests),
        })),

      signOut: () =>
        set({
          isAuthenticated: false,
          onboardingCompleted: false,
          isPremium: false,
          profileName: "",
          profilePhoto: null,
      pixelAvatar: null,
          stylePreference: "illustration",
          generationFrequency: "daily",
          trialStartedAt: null,
          ...profileDefaults,
        }),
    }),
    {
      name: "dayframe-session",
      skipHydration: true,
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);

export const isTrialActive = (
  startedAt: number | null,
  durationDays: number,
): boolean => {
  if (!startedAt) return false;
  const elapsed = Date.now() - startedAt;
  return elapsed < durationDays * 24 * 60 * 60 * 1000;
};

export const trialDaysRemaining = (
  startedAt: number | null,
  durationDays: number,
): number => {
  if (!startedAt) return 0;
  const elapsed = Date.now() - startedAt;
  const remaining = durationDays - elapsed / (24 * 60 * 60 * 1000);
  return Math.max(0, Math.ceil(remaining));
};
