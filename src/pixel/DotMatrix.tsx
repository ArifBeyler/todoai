// DayFrame's dot-matrix animations: grids of round "pixels" that light up in
// patterns. Our own designs (Dribbble dot loaders were only a mood reference).
// CompletionDots: when a task is done, a dark veil falls over the frame, the
// dots draw a check one by one, then scatter away and the scene shows through.
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { frame } from "@/src/ui/frame";
import { haptic } from "@/src/ui/motion";

const N = 7;
const DOT = 12;
const GAP = 9;
/** The check stroke in drawing order: short arm down, long arm up. */
const CHECK: [number, number][] = [
  [3, 0],
  [4, 1],
  [5, 2],
  [4, 3],
  [3, 4],
  [2, 5],
  [1, 6],
];
const DURATION = 1700;
const REDUCED_DURATION = 900;
/** Share of the timeline when the check is fully drawn. */
export const CHECK_DONE_AT = 0.5;

const clamp = (v: number) => {
  "worklet";
  return Math.min(1, Math.max(0, v));
};

type DotProps = {
  t: SharedValue<number>;
  /** When this dot lights as part of the check (0..1), or null for a backdrop dot. */
  litAt: number | null;
  /** When this dot scatters away (0..1). */
  outAt: number;
  calm: boolean;
};

function Dot({ t, litAt, outAt, calm }: DotProps) {
  const style = useAnimatedStyle(() => {
    const v = t.value;
    const out = clamp((v - outAt) / 0.08);
    if (litAt === null) {
      const appear = clamp((v - 0.04) / 0.1);
      return {
        opacity: 0.16 * appear * (1 - out),
        transform: [{ scale: 1 - out * 0.6 }],
      };
    }
    const lit = clamp((v - litAt) / 0.05);
    const pop = calm ? 1 : 0.6 + 0.4 * lit + 0.3 * Math.sin(Math.PI * lit);
    return {
      opacity: Math.max(0.16 * clamp((v - 0.04) / 0.1), lit) * (1 - out),
      backgroundColor: lit > 0.5 ? frame.accent : "#FFFFFF",
      transform: [{ scale: pop * (1 - out * 0.6) }],
    };
  });
  return <Animated.View style={[s.dot, style]} />;
}

/** Plays once, then calls onDone. Mount it with a new key for each completion. */
export function CompletionDots({ onDone }: { onDone?: () => void }) {
  const calm = useReducedMotion();
  const t = useSharedValue(0);
  const duration = calm ? REDUCED_DURATION : DURATION;

  useEffect(() => {
    t.value = withTiming(1, { duration, easing: Easing.linear });
    const buzz = setTimeout(() => haptic("success"), duration * CHECK_DONE_AT);
    const done = setTimeout(() => onDone?.(), duration + 40);
    return () => {
      clearTimeout(buzz);
      clearTimeout(done);
    };
    // onDone is read once per play; a new completion remounts with a new key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, duration]);

  const veil = useAnimatedStyle(() => {
    const v = t.value;
    return { opacity: 0.8 * clamp(v / 0.05) * (1 - clamp((v - 0.74) / 0.22)) };
  });

  const order = new Map(CHECK.map(([r, c], i) => [r * N + c, i]));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden>
      <Animated.View style={[StyleSheet.absoluteFill, s.veil, veil]} />
      <View style={s.center}>
        <View style={s.grid}>
          {Array.from({ length: N * N }, (_, i) => {
            const r = Math.floor(i / N);
            const c = i % N;
            const k = order.get(i);
            // Check dots leave first, the rest scatter in a stable shuffle.
            const jitter = ((r * 7 + c * 13) % 17) / 17;
            return (
              <Dot
                key={i}
                t={t}
                calm={calm}
                litAt={k === undefined ? null : 0.16 + k * ((CHECK_DONE_AT - 0.21) / (CHECK.length - 1))}
                outAt={k === undefined ? 0.7 + jitter * 0.16 : 0.68 + k * 0.012}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  veil: { backgroundColor: "#0D0F13" },
  center: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  grid: {
    width: N * DOT + (N - 1) * GAP,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: GAP,
  },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: "#FFFFFF" },
});
