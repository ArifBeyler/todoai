import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

type Segment = { key: string; label: string };
type Props = {
  segments: Segment[];
  activeKey: string;
  onSelect: (key: string) => void;
};

// Adapted from beUI Native Tabs (MIT, see licenses/beui-native.txt).
const spring = {
  stiffness: 245,
  damping: 36,
  mass: 1.2,
  reduceMotion: ReduceMotion.System,
};

export function SegmentedControl({ segments, activeKey, onSelect }: Props) {
  const [width, setWidth] = useState(0);
  const index = segments.findIndex((item) => item.key === activeKey);
  const position = useSharedValue(Math.max(0, index));
  const slot = width / Math.max(segments.length, 1);
  useEffect(() => {
    position.value = withSpring(Math.max(0, index), spring);
  }, [index, position]);
  const indicator = useAnimatedStyle(() => ({
    transform: [{ translateX: position.value * slot }],
  }));
  const counter = useAnimatedStyle(() => ({
    transform: [{ translateX: -position.value * slot }],
  }));

  return (
    <View style={s.track}>
      <View
        style={s.row}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        {segments.map((item) => (
          <Pressable
            key={item.key}
            style={s.option}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: item.key === activeKey }}
            onPress={() => onSelect(item.key)}
          >
            <Text style={s.label}>{item.label}</Text>
          </Pressable>
        ))}
        {width > 0 && index >= 0 && (
          <Animated.View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            aria-hidden
            style={[s.indicator, { width: slot }, indicator]}
          >
            <Animated.View style={[s.overlay, { width }, counter]}>
              {segments.map((item) => (
                <View key={item.key} style={s.option}>
                  <Text style={[s.label, s.light]}>{item.label}</Text>
                </View>
              ))}
            </Animated.View>
          </Animated.View>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  track: { backgroundColor: "#DCDCDC", borderRadius: 25, padding: 3 },
  row: { flexDirection: "row" },
  option: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 2,
    paddingVertical: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    color: "#47484A",
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
  indicator: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 22,
    overflow: "hidden",
    backgroundColor: "#151619",
  },
  overlay: { height: "100%", flexDirection: "row" },
  light: { color: "#FFF" },
});
