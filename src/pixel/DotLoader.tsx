// Small looping dot-matrix loader: a 3×3 grid where light ripples out from the
// center dot to the corners. Used in place of the system spinner wherever
// DayFrame waits (busy buttons, sending a photo). Kept free of app imports so
// shared UI like PillButton can use it without import cycles.
import { useEffect } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

const PERIOD = 1100;
/** Share of the loop each dot spends lit. */
const PULSE = 0.42;
/** How far behind the center the corners light up (share of the loop). */
const SPREAD = 0.36;

function Dot({ t, delay, size, color, calm }: {
  t: SharedValue<number>;
  delay: number;
  size: number;
  color: string;
  calm: boolean;
}) {
  const style = useAnimatedStyle(() => {
    if (calm) return { opacity: 0.85 - delay };
    let local = t.value - delay;
    if (local < 0) local += 1;
    const b = local < PULSE ? Math.sin((Math.PI * local) / PULSE) : 0;
    return { opacity: 0.22 + 0.78 * b, transform: [{ scale: 0.82 + 0.18 * b }] };
  });
  return (
    <Animated.View
      style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }, style]}
    />
  );
}

export function DotLoader({
  color = "#FFFFFF",
  size = 18,
  style,
}: {
  color?: string;
  /** Width and height of the whole grid. */
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const calm = useReducedMotion();
  const t = useSharedValue(0);

  useEffect(() => {
    if (calm) return;
    t.value = 0;
    t.value = withRepeat(withTiming(1, { duration: PERIOD, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [t, calm]);

  const dot = size / 4.2;
  const gap = dot * 0.6;
  const max = Math.hypot(1, 1);
  return (
    <View
      style={[s.grid, { width: size, height: size, gap }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {[-1, 0, 1].map((r) => (
        <View key={r} style={[s.row, { gap }]}>
          {[-1, 0, 1].map((c) => (
            <Dot
              key={c}
              t={t}
              delay={(Math.hypot(r, c) / max) * SPREAD}
              size={dot}
              color={color}
              calm={calm}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  grid: { justifyContent: "center" },
  row: { flexDirection: "row" },
});

const RING = 5;
const BREATH = 3200;

/** Clockwise position (0..1) of an edge dot on the 5×5 ring, or null inside. */
function ringPos(r: number, c: number): number | null {
  const L = RING - 1;
  if (r === 0) return c / (L * 4);
  if (c === L) return (L + r) / (L * 4);
  if (r === L) return (2 * L + (L - c)) / (L * 4);
  if (c === 0) return (3 * L + (L - r)) / (L * 4);
  return null;
}

function BreathDot({ t, pos, center, size, color, calm }: {
  t: SharedValue<number>;
  /** Place on the ring (0..1); null for inner dots. */
  pos: number | null;
  center: boolean;
  size: number;
  color: string;
  calm: boolean;
}) {
  const style = useAnimatedStyle(() => {
    if (pos === null && !center) return { opacity: 0 };
    if (calm) return { opacity: center ? 0.9 : 0.3 };
    const v = t.value;
    if (center) {
      // Slow inhale/exhale.
      const b = (1 - Math.cos(2 * Math.PI * v)) / 2;
      return { opacity: 0.55 + 0.45 * b, transform: [{ scale: 0.8 + 0.35 * b }] };
    }
    // A soft glow walks around the frame once per breath.
    let d = Math.abs(v - (pos as number));
    d = Math.min(d, 1 - d);
    const g = Math.max(0, 1 - d / 0.22);
    return { opacity: 0.16 + 0.5 * g * g, transform: [{ scale: 0.9 + 0.12 * g }] };
  });
  return (
    <Animated.View
      style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }, style]}
    />
  );
}

/** Empty-state mark: a dotted frame with a breathing dot in the middle. */
export function BreathingDots({
  color = "#15171A",
  size = 40,
  style,
}: {
  color?: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const calm = useReducedMotion();
  const t = useSharedValue(0);

  useEffect(() => {
    if (calm) return;
    t.value = 0;
    t.value = withRepeat(withTiming(1, { duration: BREATH, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [t, calm]);

  // 5 dots + 4 gaps of 0.7 dot.
  const dot = size / 7.8;
  const gap = dot * 0.7;
  const mid = (RING - 1) / 2;
  return (
    <View
      style={[s.grid, { width: size, height: size, gap }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {Array.from({ length: RING }, (_, r) => (
        <View key={r} style={[s.row, { gap }]}>
          {Array.from({ length: RING }, (_, c) => (
            <BreathDot
              key={c}
              t={t}
              pos={ringPos(r, c)}
              center={r === mid && c === mid}
              size={dot}
              color={color}
              calm={calm}
            />
          ))}
        </View>
      ))}
    </View>
  );
}
