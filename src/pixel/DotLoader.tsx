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
