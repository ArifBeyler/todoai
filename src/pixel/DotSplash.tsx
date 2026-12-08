import { useEffect, useRef } from "react";
import { Image, StyleSheet, useWindowDimensions } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { frame } from "@/src/ui/frame";

export function DotSplash({ onDone }: { onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const size = 132 * Math.min(width / 414, height / 736);
  const opacity = useSharedValue(1);
  const reduced = useReducedMotion();
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const hold = reduced ? 350 : 650;
    const fade = reduced ? 0 : 220;
    opacity.value = withDelay(hold, withTiming(0, { duration: fade }));
    const timer = setTimeout(() => done.current(), hold + fade);
    return () => clearTimeout(timer);
  }, [opacity, reduced]);
  const transition = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, styles.screen, transition]}>
    <Image source={require("../../assets/crushdot-mark.png")} style={{ width: size, height: size }} />
  </Animated.View>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: frame.canvas, alignItems: "center", justifyContent: "center", zIndex: 100 },
});
