import { router, type Href } from "expo-router";
import { useRef } from "react";
import { useSessionStore } from "@state/useSessionStore";
import { ageOnDate } from "@/src/profile/birthDate";
import { backendEnabled } from "@/src/services/supabase";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { ownsProfile } from "@/src/social/appleAccount";
import { usePendingInvite } from "@/src/social/SocialSync";

/** Adult accounts may set private Crush preferences after confirming their date of birth. */
export const FLOW = ["age", "profilePhoto", "matching", "nearby", "notifications", "activities"] as const;
export type FlowStep = (typeof FLOW)[number];
export type SetupStep = FlowStep | "name" | "country" | "character" | "style" | "stylePhoto" | "complete" | "offer" | "done";
export const FLOW_COUNT = FLOW.length;
export const stepIndex = (step: FlowStep) => FLOW.indexOf(step);

const ROUTES: Record<FlowStep, Href> = {
  age: "/(onboarding)/age",
  profilePhoto: "/(onboarding)/profile-photo" as Href,
  matching: "/(onboarding)/matching" as Href,
  nearby: "/(onboarding)/nearby",
  notifications: "/(onboarding)/notifications",
  activities: "/(onboarding)/activities" as Href,
};

/**
 * Steps this profile walks through. Keşfet's map and events are 18+
 * (DatingAgeGate), so a confirmed 13–17 profile skips location and activities:
 * age → notifications → Home. An unknown age keeps the full list.
 */
export function setupFlow(): FlowStep[] {
  const age = ageOnDate(useSessionStore.getState().birthDate);
  return FLOW.filter(step => {
    if (step === "matching") return backendEnabled && age !== null && age >= 18;
    return age === null || age >= 18 || (step !== "nearby" && step !== "activities");
  });
}

/** Confirmed 13–17 profile. Unknown age keeps the adult (full) flow. */
export function isMinor(): boolean {
  const age = ageOnDate(useSessionStore.getState().birthDate);
  return age != null && age < 18;
}

/** Progress dots for a first-run step. */
export function setupDots(step: FlowStep) {
  const flow = setupFlow();
  return { count: flow.length, index: Math.max(0, flow.indexOf(step)) };
}

export const setupOwner = () => useAccount.getState().userId ?? "local";

export function afterSetup(destination: "home" | "events" = "events"): Href {
  const invite = usePendingInvite.getState().code;
  if (invite) return `/invite/${invite}`;
  // Events live behind the 18+ gate; a minor always lands on Home.
  return destination === "events" && !isMinor()
    ? { pathname: "/(tabs)/explore", params: { view: "events" } }
    : "/(tabs)/home";
}

export function resumeSetup(): Href {
  const state = useSessionStore.getState();
  const step = state.setupSteps[setupOwner()];
  if (step === "done" || (!step && state.onboardingCompleted)) return afterSetup();
  if (!(state.profileName.trim() && state.birthDate)) return ROUTES.age;
  // Reopen the saved optional step. Legacy steps (character, style, offer…),
  // "age" and a step that no longer applies continue at the first step after age.
  const flow = setupFlow();
  const at = flow.indexOf(step as FlowStep);
  return ROUTES[at > 0 ? flow[at] : flow[1]];
}

/**
 * Save the step after `from` for this account (resume target) and return its
 * route. When nothing follows (a minor after notifications) setup is completed
 * here and Home (or a pending invite) is returned — no dead end.
 */
export function continueSetup(from: FlowStep): Href {
  const flow = setupFlow();
  const next = FLOW.slice(FLOW.indexOf(from) + 1).find((step) => flow.includes(step));
  if (next) {
    useSessionStore.getState().setSetupStep(setupOwner(), next);
    return ROUTES[next];
  }
  // Same ownership rule as activities' finish: never complete into a profile
  // this phone doesn't own; the resume route sorts it out instead.
  if (backendEnabled && !ownsProfile(useAccount.getState().userId)) return resumeSetup();
  useSessionStore.getState().completeOnboarding(setupOwner());
  return afterSetup("home");
}

/**
 * First-run guard for the steps after age: waits for the account, sends a
 * missing or anonymous account to /auth, and sends a profile without nickname
 * + DOB (or a step that doesn't apply, e.g. location for a minor) to its
 * resume step. `null` = render the step. Disabled for `?from=` entries.
 */
export function useSetupGate(step: FlowStep, enabled = true): "wait" | Href | null {
  const ready = useAccount((a) => a.ready);
  const real = useIsRealAccount();
  const birthDate = useSessionStore((s) => s.birthDate);
  const hasName = useSessionStore((s) => Boolean(s.profileName.trim()));
  if (!enabled) return null;
  if (backendEnabled && !ready) return "wait";
  if (backendEnabled && !real) return "/auth";
  if (!hasName || !birthDate || !setupFlow().includes(step)) return resumeSetup();
  return null;
}

/** Screens opened from elsewhere with `?from=profile|account|settings`. */
export type EntryFrom = "profile" | "account" | "settings";
export const isEntry = (from: unknown): from is EntryFrom =>
  from === "profile" || from === "account" || from === "settings";

/**
 * Personal-info drafts belong to the account they were started under.
 * Returns a React `key` that changes when another account takes over
 * (switch or sign-out), so the screen remounts with an empty draft. Only the
 * first anonymous session appearing on this device (null -> anonymous id) is
 * treated as the same person; null -> real (non-anonymous) account remounts.
 */
export function useDraftKey(): string {
  const userId = useAccount((a) => a.userId);
  const isAnonymous = useAccount((a) => a.isAnonymous);
  const ref = useRef({ id: userId, n: 0 });
  if (userId !== ref.current.id) {
    if (ref.current.id !== null || !isAnonymous) ref.current.n += 1;
    ref.current.id = userId;
  }
  return `${ref.current.n}`;
}

/**
 * Write guard for a draft: false if a different account is signed in now
 * than when the draft screen mounted (the stale draft is then dropped).
 * A draft started with no account may only be written by that same no-account
 * state or by the anonymous session that appears on this device next — never
 * into a real (non-anonymous) account.
 */
export function useSameAccount(): () => boolean {
  const userId = useAccount((a) => a.userId);
  const isAnonymous = useAccount((a) => a.isAnonymous);
  // `bound` = the draft's owner is settled. Starting with no account, the owner
  // binds to the first anonymous id seen; a real account first means foreign.
  const owner = useRef<{ id: string | null; bound: boolean; foreign: boolean }>({
    id: userId,
    bound: userId !== null,
    foreign: false,
  });
  const o = owner.current;
  if (!o.bound && userId !== null) {
    if (isAnonymous) o.id = userId;
    else o.foreign = true;
    o.bound = true;
  }
  return () => {
    const { userId: now, isAnonymous: anon } = useAccount.getState();
    if (o.foreign) return false;
    if (!o.bound) {
      // Started with no account and no render has seen an id yet.
      if (now === null) return true;
      if (!anon) return false;
      o.id = now;
      o.bound = true;
      return true;
    }
    return now === o.id;
  };
}

/** Return to the screen that opened this one (or a sane fallback). */
export function returnTo(from: EntryFrom) {
  if (router.canGoBack()) router.back();
  else router.replace(from === "account" ? "/account" : from === "settings" ? "/settings" : "/(tabs)/profile");
}
