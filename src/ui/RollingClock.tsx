import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { frame } from "./frame";

// Keep each place mounted and animate just the digits that changed.
const Digit = memo(function Digit({
  value,
  height,
  reduced,
}: {
  value: string;
  height: number;
  reduced: boolean;
}) {
  const shown = useRef(value);
  const [pair, setPair] = useState({ from: value, to: value });
  const offset = useRef(new Animated.Value(0)).current;
  useLayoutEffect(() => {
    const previous = shown.current;
    shown.current = value;
    offset.stopAnimation();
    if (reduced || previous === value) {
      offset.setValue(0);
      setPair({ from: value, to: value });
      return;
    }
    // New digit enters from above as the previous digit rolls down.
    setPair({ from: previous, to: value });
    offset.setValue(-height);
    const animation = Animated.timing(offset, {
      toValue: 0,
      duration: 290,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [value, height, reduced, offset]);
  const line = {
    height,
    lineHeight: height,
    fontSize: Math.round((height * 16) / 21),
  };
  return (
    <View style={{ height, overflow: "hidden" }}>
      <Text allowFontScaling={false} style={[s.digit, line, s.sizer]}>
        0
      </Text>
      <Animated.View style={[s.strip, { transform: [{ translateY: offset }] }]}>
        <Text allowFontScaling={false} style={[s.digit, line]}>
          {pair.to}
        </Text>
        <Text allowFontScaling={false} style={[s.digit, line]}>
          {pair.from}
        </Text>
      </Animated.View>
    </View>
  );
});
export function RollingClock({ seconds }: { seconds: number }) {
  const initial = useReducedMotion();
  const [reduced, setReduced] = useState(initial);
  useEffect(() => {
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduced,
    );
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (live) setReduced(v);
      })
      .catch(() => {});
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  const { fontScale } = useWindowDimensions();
  // Explicitly size the clipping window and the text to the same scaled line height.
  const height = Math.ceil(21 * fontScale);
  const time =
    String(Math.floor(seconds / 60)).padStart(2, "0") +
    ":" +
    String(seconds % 60).padStart(2, "0");
  return (
    <View
      accessible
      accessibilityRole="timer"
      accessibilityLabel={time}
      testID="round-clock"
      style={s.badge}
    >
      <View
        style={s.row}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {Array.from(time, (v, i) =>
          v === ":" ? (
            <Text key={i} style={s.digit}>
              :
            </Text>
          ) : (
            <Digit key={i} value={v} height={height} reduced={reduced} />
          ),
        )}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  badge: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#73805C",
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  row: { flexDirection: "row", alignItems: "center" },
  digit: {
    color: frame.accent,
    fontWeight: "800",
    fontSize: 16,
    fontVariant: ["tabular-nums"],
    textAlign: "center",
    includeFontPadding: false,
  },
  strip: { position: "absolute", top: 0, left: 0, right: 0 },
  sizer: { opacity: 0 },
});
