// Selectable interest chip. Squeezes on press (PressScale) and eases its fill
// between the muted inset and the lime accent.
import { Check } from "phosphor-react-native";
import { useEffect } from "react";
import { StyleSheet } from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { PressScale } from "@/src/ui/motion";
import { frame } from "@/src/ui/frame";

export function InterestChip({
  label,
  selected,
  disabled = false,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const on = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    on.value = withTiming(selected ? 1 : 0, { duration: 180 });
  }, [on, selected]);
  const fill = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.value, [0, 1], [frame.paperRaised, frame.accent]),
    borderColor: interpolateColor(on.value, [0, 1], ["rgba(0,0,0,0.08)", "rgba(24,33,10,0.18)"]),
  }));
  return (
    <PressScale
      onPress={onPress}
      disabled={disabled}
      scale={0.92}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
    >
      <Animated.View style={[s.chip, fill]}>
        {selected ? <Check size={14} color={frame.accentInk} weight="bold" /> : null}
        <Animated.Text style={[s.text, selected && s.textOn]}>{label}</Animated.Text>
      </Animated.View>
    </PressScale>
  );
}

const s = StyleSheet.create({
  chip: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  text: { fontSize: 14, fontWeight: "600", color: frame.inkSoft },
  textOn: { color: frame.accentInk },
});
