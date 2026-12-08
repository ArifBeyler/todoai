// Segmented chips over the Keşfet feed. A lime capsule springs to the active one.
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View, type LayoutRectangle } from "react-native";
import Animated, { useAnimatedStyle, withSpring } from "react-native-reanimated";
import { frame } from "@/src/ui/frame";
import { haptic, springs } from "@/src/ui/motion";
import type { FeedFilter } from "./feed";

const OPTIONS: { key: FeedFilter; label: string }[] = [
  { key: "all", label: "all" },
  { key: "nearby", label: "nearby" },
  { key: "questions", label: "questionsFilter" },
];

export function FilterChips({
  value,
  onChange,
}: {
  value: FeedFilter;
  onChange: (next: FeedFilter) => void;
}) {
  const { t } = useTranslation("crush");
  const [boxes, setBoxes] = useState<Partial<Record<FeedFilter, LayoutRectangle>>>({});
  const active = boxes[value];
  const indicator = useAnimatedStyle(() => {
    if (!active) return { opacity: 0 };
    return {
      opacity: 1,
      width: withSpring(active.width, springs.snappy),
      transform: [{ translateX: withSpring(active.x, springs.snappy) }],
    };
  }, [active]);

  return (
    <View style={s.row} accessibilityRole="tablist">
      <Animated.View pointerEvents="none" style={[s.indicator, indicator]} />
      {OPTIONS.map((o) => {
        const selected = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityLabel={t(o.label)}
            accessibilityState={{ selected }}
            hitSlop={4}
            onLayout={(e) => {
              const box = e.nativeEvent.layout;
              setBoxes((b) => ({ ...b, [o.key]: box }));
            }}
            onPress={() => {
              if (selected) return;
              haptic("select");
              onChange(o.key);
            }}
          >
            <View style={[s.chip, !active && selected && s.chipFallback]}>
              <Text style={[s.label, selected && s.labelActive]}>{t(o.label)}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignSelf: "flex-start",
    padding: 4,
    gap: 2,
    borderRadius: frame.radiusPill,
    backgroundColor: frame.canvasRaised,
    borderWidth: 1,
    borderColor: frame.lineOnCanvas,
  },
  indicator: {
    position: "absolute",
    top: 4,
    bottom: 4,
    left: 0,
    borderRadius: frame.radiusPill,
    backgroundColor: frame.accent,
  },
  chip: {
    height: 38,
    paddingHorizontal: 16,
    borderRadius: frame.radiusPill,
    alignItems: "center",
    justifyContent: "center",
  },
  chipFallback: { backgroundColor: frame.accent },
  label: { color: frame.onCanvasMuted, fontSize: 15, fontWeight: "700" },
  labelActive: { color: frame.accentInk },
});
