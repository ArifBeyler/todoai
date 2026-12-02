// Entrance primitive for the intro scenes. One progress value (0→1) per element
// drives transform + opacity only, so every frame runs on the UI thread and
// nothing re-lays out. Unlike `Appear` (mount-only `entering`), it replays each
// time its page becomes active and supports 3D poses.
// Numbers are from docs/ONBOARDING-PLANI.md §3.
import { useEffect, type ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";

/** ζ ≈ 0.86: ~0.5% overshoot, settles in ~0.35 s. No wobble. */
export const CARD_SPRING = {
  stiffness: 180,
  damping: 23,
  mass: 1,
  reduceMotion: ReduceMotion.System,
};
export const EASE_OUT = Easing.bezier(0.2, 0, 0, 1);
export const TEXT_MS = 420;

export type Pose = {
  x?: number;
  y?: number;
  scale?: number;
  rotate?: number; // deg
  rotateY?: number; // deg
  opacity?: number;
};

const lerp = (a: number, b: number, t: number) => {
  "worklet";
  return a + (b - a) * t;
};

export function Enter({
  active,
  delay = 0,
  kind = "spring",
  from,
  to = {},
  float,
  style,
  children,
  pointerEvents,
}: {
  /** Plays when this flips to true; resets when false. */
  active: boolean;
  delay?: number;
  kind?: "spring" | "timing";
  from: Pose;
  /** Resting pose (defaults: no offset, scale 1, opacity 1). */
  to?: Pose;
  /** Idle bob amplitude in px after the entrance settles. */
  float?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  pointerEvents?: "none" | "auto" | "box-none";
}) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  const bob = useSharedValue(0);

  useEffect(() => {
    if (!active) {
      p.value = 0;
      bob.value = 0;
      return;
    }
    if (reduce) {
      p.value = withTiming(1, { duration: 200 });
      return;
    }
    p.value = 0;
    p.value = withDelay(
      delay,
      kind === "spring"
        ? withSpring(1, CARD_SPRING)
        : withTiming(1, { duration: TEXT_MS, easing: EASE_OUT, reduceMotion: ReduceMotion.System }),
    );
    if (float) {
      bob.value = 0;
      bob.value = withDelay(
        delay + 900,
        withRepeat(withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.sin) }), -1, true),
      );
    }
  }, [active, delay, kind, float, reduce, p, bob]);

  const fx = from.x ?? 0, fy = from.y ?? 0, fs = from.scale ?? 1;
  const fr = from.rotate ?? 0, fry = from.rotateY ?? 0, fo = from.opacity ?? 0;
  const tx = to.x ?? 0, ty = to.y ?? 0, ts = to.scale ?? 1;
  const tr = to.rotate ?? 0, tRy = to.rotateY ?? 0, tOp = to.opacity ?? 1;
  const amp = float ?? 0;

  const animated = useAnimatedStyle(() => {
    const t = p.value;
    // Opacity leads the motion a little so cards never read as empty.
    const o = Math.min(1, t * 1.4);
    return {
      opacity: lerp(fo, tOp, o),
      transform: [
        { perspective: 900 },
        { translateX: lerp(fx, tx, t) },
        { translateY: lerp(fy, ty, t) - amp * bob.value },
        { scale: lerp(fs, ts, t) },
        { rotate: `${lerp(fr, tr, t)}deg` },
        { rotateY: `${lerp(fry, tRy, t)}deg` },
      ],
    };
  });

  return (
    <Animated.View pointerEvents={pointerEvents} style={[style, animated]}>
      {children}
    </Animated.View>
  );
}

/** 0→1 driver for custom per-scene effects (tick fill, line draw). */
export function useTimeline(active: boolean, delay: number, duration: number) {
  const reduce = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (!active) {
      v.value = 0;
      return;
    }
    v.value = 0;
    v.value = reduce
      ? withTiming(1, { duration: 200 })
      : withDelay(delay, withTiming(1, { duration, easing: EASE_OUT, reduceMotion: ReduceMotion.System }));
  }, [active, delay, duration, reduce, v]);
  return v;
}
