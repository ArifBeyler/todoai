import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// DayFrame motion kit. One set of springs and entrances so every screen moves the
// same way: content rises in a short stagger, pressables squeeze, loading
// surfaces shimmer, the assistant types. Everything honours Reduce Motion.
//
// Use:
//   <Appear index={i}>…</Appear>                 staggered rise on mount
//   <PressScale onPress={…}>…</PressScale>       press feedback + haptic
//   <Skeleton width={120} height={16} />         loading placeholder
//   <TypingDots /> / <Typewriter text="…" />     assistant typing
import * as Haptics from "expo-haptics";
import { useSettingsStore } from "@/src/state/useSettingsStore";
import { useEffect, useState, type ReactNode } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type AccessibilityRole,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  FadeOut,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

export const springs = {
  /** Buttons, chips, toggles. */
  snappy: { stiffness: 420, damping: 30, mass: 0.8, reduceMotion: ReduceMotion.System },
  /** Cards and sheets settling into place. */
  gentle: { stiffness: 200, damping: 24, mass: 1, reduceMotion: ReduceMotion.System },
  /** The tab bar highlight: settles without overshooting the capsule edge. */
  tab: { stiffness: 245, damping: 36, mass: 1.2, reduceMotion: ReduceMotion.System },
} as const;

const STAGGER_MS = 45;
const MAX_STAGGER = 8;

/** Entrance for the i-th item of a screen or list (rise + fade, capped stagger). */
export const enterAt = (index = 0, base = 0) =>
  FadeInDown.delay(base + Math.min(index, MAX_STAGGER) * STAGGER_MS)
    .springify()
    .damping(20)
    .stiffness(190)
    .reduceMotion(ReduceMotion.System);

export const exitFade = FadeOut.duration(140).reduceMotion(ReduceMotion.System);

/** Reflows siblings smoothly when an item is added or removed. */
export const layoutSpring = LinearTransition.springify()
  .damping(22)
  .stiffness(180)
  .reduceMotion(ReduceMotion.System);

export function Appear({
  index = 0,
  delay = 0,
  style,
  children,
}: {
  index?: number;
  delay?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  useUiLanguage();
  return (
    <Animated.View entering={enterAt(index, delay)} layout={layoutSpring} style={style}>
      {children}
    </Animated.View>
  );
}

export function haptic(kind: "select" | "light" | "success" = "select") {
  if (Platform.OS === "web" || !useSettingsStore.getState().haptics) return;
  if (kind === "select") void Haptics.selectionAsync();
  else if (kind === "light") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  else void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}

/**
 * Pressable that squeezes to `scale` while held. Visual styles go on the inner
 * Animated.View (NativeWind drops function-form Pressable styles on iOS).
 */
export function PressScale({
  onPress,
  onLongPress,
  disabled,
  scale = 0.95,
  feedback = "select",
  style,
  hitSlop = 4,
  accessibilityLabel,
  accessibilityRole = "button",
  accessibilityState,
  testID,
  children,
}: {
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  scale?: number;
  feedback?: "select" | "light" | "none";
  style?: StyleProp<ViewStyle>;
  hitSlop?: number;
  accessibilityLabel?: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: { selected?: boolean; disabled?: boolean; checked?: boolean; expanded?: boolean };
  testID?: string;
  children: ReactNode;
}) {
  useUiLanguage();
  const pressed = useSharedValue(0);
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.value * (1 - scale) }],
    opacity: disabled ? 0.45 : 1,
  }));
  return (
    <Pressable
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, ...accessibilityState }}
      disabled={disabled}
      hitSlop={hitSlop}
      onPressIn={() => {
        pressed.value = withSpring(1, springs.snappy);
      }}
      onPressOut={() => {
        pressed.value = withSpring(0, springs.snappy);
      }}
      onPress={() => {
        if (feedback !== "none") haptic(feedback);
        onPress?.();
      }}
      onLongPress={onLongPress}
    >
      <Animated.View style={[style, animated]}>{children}</Animated.View>
    </Pressable>
  );
}

/** Shimmering placeholder block for content that is still loading. */
export function Skeleton({
  width,
  height,
  radius = 14,
  tone = "canvas",
  style,
}: {
  width?: number | `${number}%`;
  height: number;
  radius?: number;
  tone?: "canvas" | "paper";
  style?: StyleProp<ViewStyle>;
}) {
  useUiLanguage();
  const reduced = useReducedMotion();
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    pulse.value = withRepeat(
      withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
  }, [pulse, reduced]);
  const animated = useAnimatedStyle(() => ({ opacity: 0.45 + pulse.value * 0.4 }));
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width: width ?? "100%",
          height,
          borderRadius: radius,
          backgroundColor: tone === "canvas" ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)",
        },
        style,
        animated,
      ]}
    />
  );
}

function Dot({ index, color }: { index: number; color: string }) {
  useUiLanguage();
  const reduced = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    y.value = withDelay(
      index * 140,
      withRepeat(
        withSequence(
          withTiming(-4, { duration: 260, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) }),
          withTiming(0, { duration: 300 }),
        ),
        -1,
      ),
    );
  }, [index, reduced, y]);
  const animated = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }],
    opacity: 0.55 + (-y.value / 4) * 0.45,
  }));
  return <Animated.View style={[s.dot, { backgroundColor: color }, animated]} />;
}

/** Three bouncing dots: "the assistant is typing". */
export function TypingDots({ color = "#A9ABAF", label = uiText("Yazıyor") }: { color?: string; label?: string }) {
  useUiLanguage();
  return (
    <View style={s.dots} accessibilityRole="progressbar" accessibilityLabel={label}>
      {[0, 1, 2].map((i) => (
        <Dot key={i} index={i} color={color} />
      ))}
    </View>
  );
}

/**
 * Reveals `text` word by word, like someone typing. Screen readers get the
 * whole sentence at once; Reduce Motion shows it immediately.
 */
export function Typewriter({
  text,
  style,
  speed = 28,
  onDone,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  /** Milliseconds per character. */
  speed?: number;
  onDone?: () => void;
}) {
  useUiLanguage();
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(reduced ? text.length : 0);
  useEffect(() => {
    if (reduced) {
      setShown(text.length);
      onDone?.();
      return;
    }
    setShown(0);
    let i = 0;
    const id = setInterval(() => {
      // Advance to the end of the next word so text never splits mid-word.
      const next = text.indexOf(" ", i + 1);
      i = next === -1 ? text.length : next;
      setShown(i);
      if (i >= text.length) {
        clearInterval(id);
        onDone?.();
      }
    }, speed * 4);
    return () => clearInterval(id);
    // onDone is a callback prop; re-running on its identity would restart typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, reduced, speed]);
  return (
    <Text style={style} accessibilityLabel={text}>
      {text.slice(0, shown)}
    </Text>
  );
}

const s = StyleSheet.create({
  dots: { flexDirection: "row", alignItems: "center", gap: 5, height: 20, paddingHorizontal: 2 },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
