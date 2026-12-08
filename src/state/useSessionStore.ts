import type { SetupStep } from "@/src/onboarding/flow";
import type { DiscoveryActivity } from "@/src/discovery/activities";
import type { ProfileStyle } from "@/src/constants/styles";
import type { Avatar } from "@/src/pixel/scene";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { normalizeCountryCode } from "@/src/profile/countries";

export type Frequency = "daily" | "every3days" | "weekly";

type SessionState = {
  isAuthenticated: boolean;
  onboardingCompleted: boolean;
  isPremium: boolean;
  profileName: string;
  profilePhoto: string | null;
  pixelPortrait?: string | null;
  pixelAvatar: Avatar | null;
  setPixelAvatar: (value: Avatar | null) => void;
  profileStyles: Record<string, ProfileStyle>;
  photoStyles: Record<string, ProfileStyle>;
  saveStyles: (owner: string, portrait: ProfileStyle, photo: ProfileStyle) => void;
  stylePreference: string;
  generationFrequency: Frequency;
  trialStartedAt: number | null;
  trialDurationDays: number;
  /** Short profile line, at most PROFILE_LIMITS.bio characters. */
  bio: string;
  city: string;
  /** Up to PROFILE_LIMITS.interests labels from the preset list. */
  interests: string[];
  birthDate: string | null;
  birthYear: number | null;
  /**
   * The server has a (write-once) birth year for the current account; the
   * local value mirrors it and can no longer be changed from the app.
   */
  birthYearConfirmed: boolean;
  /** Private ISO 3166-1 alpha-2 code picked by the user; null = not chosen. */
  countryCode: string | null;
  /**
   * The country last agreed with the server for this account (pushed or
   * adopted). `countryCode !== countrySynced` means a local edit to push.
   */
  countrySynced: string | null;
  /** Username without "@"; empty means derive it from profileName. */
  handle: string;

  setAuthenticated: (value: boolean) => void;
  setPremium: (value: boolean) => void;
  setProfileName: (value: string) => void;
  setProfilePhoto: (value: string | null) => void;
  setStylePreference: (value: string) => void;
  setGenerationFrequency: (value: Frequency) => void;
  startTrial: () => void;
  setupSteps: Record<string, SetupStep>;
  discoveryActivities: Record<string, DiscoveryActivity[]>;
  setSetupStep: (owner: string, step: SetupStep) => void;
  completeOnboarding: (owner: string, activities?: DiscoveryActivity[]) => void;
  signOut: () => void;
  updateProfile: (patch: ProfilePatch) => void;
  /**
   * Server copy of the owner-only fields for the current account. A server
   * birth year always wins (write-once); `countryCode` is applied only when
   * given (undefined = server didn't say, e.g. column not deployed yet).
   */
  applyServerPrivate: (p: { birthYear: number | null; birthDate?: string | null; countryCode?: string | null }) => void;
};

export type ProfilePatch = Partial<
  Pick<
    SessionState,
    "profileName" | "bio" | "city" | "interests" | "birthYear" | "handle" | "countryCode"
  >
>;

export const PROFILE_LIMITS = { bio: 140, interests: 6 } as const;
/**
 * Sample-map neighbourhood. Kept for older imports and existing data only:
 * new profiles start with an empty city, never this value.
 */
export const DEFAULT_CITY = "Kadıköy";

const profileDefaults = {
  bio: "",
  city: "",
  interests: [] as string[],
  birthDate: null as string | null,
  birthYear: null as number | null,
  birthYearConfirmed: false,
  countryCode: null as string | null,
  countrySynced: null as string | null,
  handle: "",
};

const SESSION_VERSION = 1;

const TRIAL_DAYS = 3;

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      isAuthenticated: false,
      onboardingCompleted: false,
      isPremium: false,
      profileName: "",
      profilePhoto: null,
      pixelPortrait: null,
      pixelAvatar: null,
      profileStyles: {},
      photoStyles: {},
      saveStyles: (owner, portrait, photo) => set(s => ({
        profileStyles: { ...s.profileStyles, [owner]: portrait },
        photoStyles: { ...s.photoStyles, [owner]: photo },
      })),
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

      setupSteps: {},
      discoveryActivities: {},
      setSetupStep: (owner, step) => set(s => ({
        setupSteps: { ...s.setupSteps, [owner]: step },
      })),
      completeOnboarding: (owner, activities) => set(s => ({
        onboardingCompleted: true, setupSteps: { ...s.setupSteps, [owner]: "done" },
        ...(activities && { discoveryActivities: { ...s.discoveryActivities, [owner]: activities } }),
      })),

      updateProfile: ({ birthYear, countryCode, ...patch }) =>
        set((state) => ({
          ...patch,
          bio: (patch.bio ?? state.bio).slice(0, PROFILE_LIMITS.bio),
          interests: (patch.interests ?? state.interests).slice(0, PROFILE_LIMITS.interests),
          // Write-once: a server-confirmed year can't be edited locally.
          ...(birthYear !== undefined && !state.birthYearConfirmed ? { birthYear } : {}),
          // Unknown codes are ignored rather than stored; null clears.
          ...(countryCode === null
            ? { countryCode: null }
            : countryCode !== undefined && normalizeCountryCode(countryCode)
              ? { countryCode: normalizeCountryCode(countryCode) }
              : {}),
        })),

      applyServerPrivate: ({ birthYear, birthDate, countryCode }) =>
        set(() => {
          const country = countryCode === undefined ? undefined : normalizeCountryCode(countryCode);
          return {
            ...(birthDate !== undefined ? { birthDate } : {}),
            birthYear,
            birthYearConfirmed: birthYear != null,
            ...(country !== undefined ? { countryCode: country, countrySynced: country } : {}),
          };
        }),

      signOut: () =>
        set({
          isAuthenticated: false,
          onboardingCompleted: false,
          isPremium: false,
          profileName: "",
          profilePhoto: null,
      pixelPortrait: null,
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
      version: SESSION_VERSION,
      // v0 → v1: add the private country and the birth-year lock. Existing
      // city values (including a real "Kadıköy") are left untouched.
      migrate: (persisted, fromVersion) => {
        const st = (persisted ?? {}) as Record<string, unknown>;
        if (fromVersion < 1) {
          return {
            ...st,
            countryCode: normalizeCountryCode(st.countryCode),
            countrySynced: null,
            birthYearConfirmed: false,
          } as unknown as SessionState;
        }
        return st as unknown as SessionState;
      },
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
