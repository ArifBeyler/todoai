// Premium state for screens: whether the user is Pro, and how many paid actions
// (photo conversions, motion photos, AI parses, character redos) are left today.
//
// The counter is local and per device, so it is a UX hint, not a security
// boundary: the edge functions enforce the same LIMITS server-side.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useMemo } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { isTrialActive, useSessionStore } from "@state/useSessionStore";
import {
  allowance,
  canUse,
  remaining,
  tierOf,
  type FeatureId,
  type MeteredAction,
  type Usage,
} from "./plan";
import { useEntitlementStore } from "./entitlement";

/** Local calendar date, e.g. "2026-12-02" (resets at local midnight, not UTC). */
export const localDayKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
const localMonthKey = (date = new Date()) => localDayKey(date).slice(0, 7);

type Counts = Record<MeteredAction, number>;
const zero = (): Counts => ({ photoConversion: 0, motionPhoto: 0, aiParse: 0, characterRedo: 0 });

type UsageState = {
  day: string;
  month: string;
  today: Counts;
  monthTotal: Counts;
  /** Count one use of `action` (call after the paid request succeeds). */
  record: (action: MeteredAction, amount?: number) => void;
  /** Roll the counters over if the local date or month changed. */
  rollover: () => void;
  reset: () => void;
};

export const useUsageStore = create<UsageState>()(
  persist(
    (set, get) => ({
      day: localDayKey(),
      month: localMonthKey(),
      today: zero(),
      monthTotal: zero(),
      rollover: () => {
        const day = localDayKey();
        const month = localMonthKey();
        const state = get();
        if (state.day === day && state.month === month) return;
        set({
          day,
          month,
          today: state.day === day ? state.today : zero(),
          monthTotal: state.month === month ? state.monthTotal : zero(),
        });
      },
      record: (action, amount = 1) => {
        get().rollover();
        const { today, monthTotal } = get();
        set({
          today: { ...today, [action]: today[action] + amount },
          monthTotal: { ...monthTotal, [action]: monthTotal[action] + amount },
        });
      },
      reset: () =>
        set({ day: localDayKey(), month: localMonthKey(), today: zero(), monthTotal: zero() }),
    }),
    {
      name: "dayframe-usage",
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ day, month, today, monthTotal }) => ({ day, month, today, monthTotal }),
      onRehydrateStorage: () => (state) => state?.rollover(),
    },
  ),
);

/** Usage of one action, already rolled over to today's date. */
function usageFor(state: Pick<UsageState, "day" | "month" | "today" | "monthTotal">, action: MeteredAction): Usage {
  const sameDay = state.day === localDayKey();
  const sameMonth = state.month === localMonthKey();
  return {
    today: sameDay ? state.today[action] : 0,
    thisMonth: sameMonth ? state.monthTotal[action] : 0,
  };
}

export function usePremium() {
  // Only the store-verified entitlement counts (see ./entitlement.ts); the old
  // session flag could be set by a mocked purchase in earlier builds.
  const isPremium = useEntitlementStore((s) => s.active);
  const trialStartedAt = useSessionStore((s) => s.trialStartedAt);
  const trialDurationDays = useSessionStore((s) => s.trialDurationDays);
  const day = useUsageStore((s) => s.day);
  const month = useUsageStore((s) => s.month);
  const today = useUsageStore((s) => s.today);
  const monthTotal = useUsageStore((s) => s.monthTotal);
  const record = useUsageStore((s) => s.record);

  const trial = isPremium && isTrialActive(trialStartedAt, trialDurationDays);
  const snapshot = useMemo(() => ({ day, month, today, monthTotal }), [day, month, today, monthTotal]);

  const left = useCallback(
    (action: MeteredAction) => remaining(action, isPremium, usageFor(snapshot, action), { trial }),
    [isPremium, snapshot, trial],
  );

  return {
    isPremium,
    tier: tierOf(isPremium),
    /** True while a free trial is running (lower caps apply). */
    trial,
    canUse: (feature: FeatureId | MeteredAction) => canUse(feature, isPremium),
    remaining: left,
    allowance: (action: MeteredAction) => allowance(action, isPremium),
    usage: (action: MeteredAction) => usageFor(snapshot, action),
    /** Try to spend one use; returns false (and records nothing) when none are left. */
    consume: (action: MeteredAction) => {
      if (left(action) <= 0) return false;
      record(action);
      return true;
    },
    record,
  };
}
