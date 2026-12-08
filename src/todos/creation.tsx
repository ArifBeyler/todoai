import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Shared pieces of the task creation flow (/todo/create → write | voice | new).
//
//  - useSaveDrafts: persists drafts through the todo store and schedules their
//    reminders, with a lock so a double tap can never save twice.
//  - useFinishCreation: closes the whole /todo modal stack on success, so the
//    user lands back where they pressed + (home, tasks, together strip).
//  - CreationBackdrop / FrameMark: the flow's visual language. Dark ink canvas,
//    a pale sky and coral radial glow and chartreuse pixel accents.
import { useCallback, useRef, useState } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { router, useNavigation } from "expo-router";
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { useTodoStore } from "@state/useTodoStore";
import { usePushNotifications } from "@/src/hooks/usePushNotifications";
import { scheduleLocalNotification } from "@/src/services/pushNotifications";
import { useSettingsStore } from "@/src/state/useSettingsStore";
import type { TodoDraft } from "@/src/todos/parseTodo";
import { frame } from "@/src/ui/frame";

export const creation = {
  sky: "#9CCBFF",
  coral: "#FF8A73",
  ink: frame.canvas,
} as const;

/** Saves drafts once. `saving` drives button state; the ref is the real lock. */
export function useSaveDrafts() {
  const addTodo = useTodoStore((s) => s.addTodo);
  const { requestPermissions } = usePushNotifications();
  const lock = useRef(false);
  const [saving, setSaving] = useState(false);

  const save = useCallback(
    async (drafts: TodoDraft[]): Promise<number> => {
      if (lock.current || drafts.length === 0) return 0;
      lock.current = true;
      setSaving(true);
      try {
        const wantsReminders = useSettingsStore.getState().notifyReminders;
        let allowed: boolean | null = null;
        for (const draft of drafts) {
          addTodo({
            title: draft.title,
            category: draft.category,
            priority: draft.priority,
            recurrence: draft.recurrence,
          });
          if (!draft.remindAt || !wantsReminders) continue;
          const at = new Date(draft.remindAt);
          if (at <= new Date()) continue;
          try {
            if (allowed === null) allowed = await requestPermissions();
            if (allowed) {
              await scheduleLocalNotification(
                draft.title,
                draft.kind === "habit" ? uiText("Alışkanlık zamanın geldi.") : uiText("Görev zamanın geldi."),
                at,
              );
            }
          } catch {
            // The task is saved either way; a missing reminder is not worth an error.
          }
        }
        return drafts.length;
      } catch (error) {
        // Release the lock only on failure so the user can retry; on success the
        // screen is leaving and must not accept a second tap.
        lock.current = false;
        setSaving(false);
        throw error;
      }
    },
    [addTodo, requestPermissions],
  );

  return { save, saving };
}

/** Closes the entire /todo modal stack, not just the current step. */
export function useFinishCreation() {
  const navigation = useNavigation();
  return useCallback(() => {
    const parent = navigation.getParent();
    if (parent?.canGoBack()) parent.goBack();
    else router.replace("/(tabs)/home");
  }, [navigation]);
}

/** One level back inside the flow; falls back to home on a cold deep link. */
export function stepBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/(tabs)/home");
}

/** Ink canvas with two soft radial glows: pale sky top right, coral bottom left. */
export function CreationBackdrop({ tone = "both" }: { tone?: "both" | "sky" }) {
  useUiLanguage();
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id="sky" cx="88" cy="4" r="62" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={creation.sky} stopOpacity="0.34" />
            <Stop offset="0.55" stopColor={creation.sky} stopOpacity="0.08" />
            <Stop offset="1" stopColor={creation.sky} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="coral" cx="6" cy="96" r="58" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={creation.coral} stopOpacity="0.26" />
            <Stop offset="0.6" stopColor={creation.coral} stopOpacity="0.05" />
            <Stop offset="1" stopColor={creation.coral} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={creation.ink} />
        <Rect x="0" y="0" width="100" height="100" fill="url(#sky)" />
        {tone === "both" ? <Rect x="0" y="0" width="100" height="100" fill="url(#coral)" /> : null}
      </Svg>
    </View>
  );
}

// 9×7 dot "frame": a pixel card with a plus carved in the middle, the moment a
// task becomes a square in the journal.
const MARK = [
  "111111111",
  "100000001",
  "100010001",
  "100111001",
  "100010001",
  "100000001",
  "111111111",
];

/** Thematic pixel mark: a chartreuse dot frame with a plus, tilted like a print. */
export function FrameMark({ size = 112, style }: { size?: number; style?: StyleProp<ViewStyle> }) {
  useUiLanguage();
  const cols = MARK[0].length;
  const rows = MARK.length;
  return (
    <View
      style={[{ transform: [{ rotate: "-7deg" }] }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={(size * rows) / cols} viewBox={`0 0 ${cols} ${rows}`}>
        {MARK.flatMap((line, r) =>
          [...line].map((on, c) => (
            <Circle
              key={`${r}-${c}`}
              cx={c + 0.5}
              cy={r + 0.5}
              r={on === "1" ? 0.38 : 0.16}
              fill={on === "1" ? frame.accent : "rgba(255,255,255,0.18)"}
            />
          )),
        )}
      </Svg>
    </View>
  );
}
