import { ArrowUpRight, type Icon } from "phosphor-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { haptic } from "@/src/ui/motion";
import Svg, { ClipPath, Defs, G, Line, Path } from "react-native-svg";
import { frame } from "@/src/ui/frame";

const AnimatedLine = Animated.createAnimatedComponent(Line);
type Choice = { label: string; icon: Icon; onPress: () => void };
export function DiagonalChoice({
  first,
  second,
  disabled = false,
}: {
  first: Choice;
  second: Choice;
  disabled?: boolean;
}) {
  const FirstIcon = first.icon,
    SecondIcon = second.icon;
  const upperPress = () => {
    if (!disabled) {
      haptic("select");
      first.onPress();
    }
  };
  const lowerPress = () => {
    if (!disabled) {
      haptic("select");
      second.onPress();
    }
  };
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { width: w, height: h } = size;
  const r = Math.min(28, w / 8, h / 8);
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);
  useEffect(() => {
    phase.value = 0;
    if (focused && !reduced) {
      phase.value = withRepeat(
        withTiming(1, { duration: 2900, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      );
    }
    return () => cancelAnimation(phase);
  }, [phase, focused, reduced]);
  const shine = useAnimatedProps(() => {
    const t = 0.25 + phase.value * 0.48;
    return {
      x1: 17 + t * (w - 36),
      y1: h - 27 - t * (h - 45),
      x2: 17 + (t + 0.1) * (w - 36),
      y2: h - 27 - (t + 0.1) * (h - 45),
    };
  });
  const floatIcon = useAnimatedStyle(() => ({
    transform: [
      { translateY: -3 * phase.value },
      { rotate: phase.value * 3 + "deg" },
    ],
  }));
  // Round the narrow diagonal tips as well as the outside corners.
  const upper = `M ${r} 0 H ${w - r} Q ${w - 7} 0 ${w - 19} 18 L 17 ${h - 27} Q 0 ${h - 3} 0 ${h - 32} V ${r} Q 0 0 ${r} 0 Z`;
  const lower = `M ${w} ${r + 4} V ${h - r} Q ${w} ${h} ${w - r} ${h} H ${r} Q 7 ${h} 19 ${h - 18} L ${w - 17} 27 Q ${w} 3 ${w} ${r + 4} Z`;
  return (
    <View
      style={s.stage}
      onLayout={({ nativeEvent: { layout } }) =>
        setSize({ width: layout.width, height: layout.height })
      }
    >
      {w > 0 && (
        <Svg
          width={w}
          height={h}
          style={StyleSheet.absoluteFill}
          accessible={false}
        >
          <Path d={upper} fill={frame.accent} onPress={upperPress} />
          <Path d={lower} onPress={lowerPress} fill={frame.paper} />
          <Defs>
            <ClipPath id="lowerLobby">
              <Path d={lower} />
            </ClipPath>
          </Defs>
          <G clipPath="url(#lowerLobby)" pointerEvents="none">
            {[18, 11, 5].map((weight) => (
              <Line
                key={weight}
                x1={12}
                y1={h - 9}
                x2={w - 3}
                y2={14}
                stroke="#272F23"
                strokeOpacity={0.08}
                strokeWidth={weight * 2}
              />
            ))}
          </G>
          <G pointerEvents="none">
            <Path
              d={upper}
              fill="none"
              stroke="#F0FFC6"
              strokeOpacity={0.55}
              strokeWidth={1.5}
            />
            <AnimatedLine
              animatedProps={shine}
              stroke="#FCFFDF"
              strokeWidth={3.5}
              strokeLinecap="round"
            />
          </G>
        </Svg>
      )}
      <Pressable
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={first.label}
        onPress={upperPress}
        style={s.upper}
      >
        <Animated.View style={[s.icon, floatIcon]}>
          <FirstIcon weight="duotone" size={44} color={frame.accent} />
        </Animated.View>
        <Text style={s.title}>{first.label}</Text>
        <View style={s.arrow}>
          <ArrowUpRight size={20} weight="bold" color={frame.accentInk} />
        </View>
      </Pressable>
      <Pressable
        disabled={disabled}
        accessibilityRole="button"
        onPress={lowerPress}
        accessibilityLabel={second.label}
        style={s.lower}
      >
        <View style={s.controller}>
          <SecondIcon size={46} weight="duotone" color={frame.ink} />
        </View>
        <Text style={s.title}>{second.label}</Text>
        <ArrowUpRight size={20} color={frame.ink} />
      </Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  stage: { flex: 1 },
  upper: {
    position: "absolute",
    left: "6%",
    top: "6%",
    maxWidth: "60%",
    alignItems: "flex-start",
    gap: 9,
  },
  lower: {
    position: "absolute",
    right: "6%",
    bottom: "6%",
    maxWidth: "60%",
    alignItems: "flex-end",
    gap: 6,
  },
  arrow: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderColor: "rgba(24,33,10,0.35)",
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  controller: {
    width: 64,
    height: 64,
    borderRadius: 21,
    backgroundColor: frame.paperRaised,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#D8D8D1",
    boxShadow: "0px 4px 9px rgba(16,19,15,0.16)",
  },
  icon: {
    boxShadow: "0px 5px 10px rgba(16,29,4,0.27)",
    width: 62,
    height: 62,
    borderRadius: 20,
    backgroundColor: frame.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 32,
    fontWeight: "800",
    letterSpacing: -1.4,
    color: frame.ink,
  },
});
