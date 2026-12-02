// Floating glass navbar: a frosted pill of round buttons. The selected
// one fills with the lime accent and pops; the others stay frosted. Five
// destinations, Mesajlar in the middle; new tasks come from the + in the home header.
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { GlassBlur } from "@/src/ui/GlassBlur";
import { LinearGradient } from "expo-linear-gradient";
import {
  ChatCircleDots,
  House,
  ImagesSquare,
  MapTrifold,
  UserCircle,
  type Icon as PhosphorIcon,
} from "phosphor-react-native";
import { useEffect } from "react";
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { frame } from "@/src/ui/frame";
import { haptic, springs } from "@/src/ui/motion";

const tabs: Record<string, { icon: PhosphorIcon; label: string }> = {
  home: { icon: House, label: "Bugün" },
  explore: { icon: ImagesSquare, label: "Keşfet" },
  map: { icon: MapTrifold, label: "Harita" },
  messages: { icon: ChatCircleDots, label: "Mesajlar" },
  profile: { icon: UserCircle, label: "Profil" },
};

const PAD = 8;
const GAP = 10;

/** Full height of the floating bar, used by overlays that sit above it. */
export const TAB_BAR_HEIGHT = 56 + PAD * 2;

function useSlot() {
  const { width } = useWindowDimensions();
  // Five buttons: keep the pill inside a 320pt screen with side margins.
  return width < 360 ? 46 : 54;
}

function TabItem({
  icon: Icon,
  label,
  selected,
  slot,
  onPress,
  onLongPress,
  testID,
}: {
  icon: PhosphorIcon;
  label: string;
  selected: boolean;
  slot: number;
  onPress: () => void;
  onLongPress: () => void;
  testID?: string;
}) {
  const progress = useSharedValue(selected ? 1 : 0);
  const pop = useSharedValue(1);
  const pressed = useSharedValue(0);

  useEffect(() => {
    progress.value = withSpring(selected ? 1 : 0, springs.tab);
    if (selected) {
      pop.value = withSequence(
        withTiming(0.86, { duration: 90 }),
        withSpring(1, { ...springs.snappy, damping: 14 }),
      );
    }
  }, [selected, progress, pop]);

  const circle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      [frame.glassButton, frame.accent],
    ),
    transform: [{ scale: pop.value * (1 - pressed.value * 0.08) }],
  }));
  // Soft lime halo behind the selected button, like a lit key.
  const halo = useAnimatedStyle(() => ({
    opacity: progress.value * 0.32,
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.7, 1.18]) }],
  }));

  return (
    <Pressable
      testID={testID}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => {
        pressed.value = withSpring(1, springs.snappy);
      }}
      onPressOut={() => {
        pressed.value = withSpring(0, springs.snappy);
      }}
      hitSlop={4}
    >
      <View style={{ width: slot, height: slot }}>
        <Animated.View
          pointerEvents="none"
          style={[styles.halo, { borderRadius: slot / 2 }, halo]}
        />
        <Animated.View style={[styles.circle, { borderRadius: slot / 2 }, circle]}>
          <Icon
            size={slot > 52 ? 25 : 23}
            color={selected ? frame.accentInk : "#FFFFFF"}
            weight={selected ? "fill" : "regular"}
          />
        </Animated.View>
      </View>
    </Pressable>
  );
}

export function CustomTabBar({ state, descriptors, navigation, insets }: BottomTabBarProps) {
  const slot = useSlot();
  const bottom = Math.max(12, insets.bottom + 2);
  const visible = state.routes.filter((r) => tabs[r.name]);

  const barHeight = slot + PAD * 2;
  return (
    <>
      {/* Content fades to the canvas under the pill, so light cards scrolling
          behind never show as white slivers beside or through the glass. */}
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(13,15,19,0)", "rgba(13,15,19,0.82)", frame.canvas]}
        locations={[0, 0.45, 1]}
        style={[styles.fade, { height: bottom + barHeight + 36 }]}
      />
    <View pointerEvents="box-none" style={[styles.row, { bottom }]}>
      <View
        accessibilityRole="tablist"
        style={[styles.capsule, { height: slot + PAD * 2, borderRadius: (slot + PAD * 2) / 2 }]}
      >
        {Platform.OS === "android" ? null : (
          <GlassBlur intensity={36} />
        )}
        <View style={[StyleSheet.absoluteFill, styles.tint]} />
        {visible.map((route) => {
          const tab = tabs[route.name];
          const index = state.routes.indexOf(route);
          const selected = index === state.index;
          const { options } = descriptors[route.key];
          return (
            <TabItem
              key={route.key}
              icon={tab.icon}
              label={options.tabBarAccessibilityLabel ?? tab.label}
              selected={selected}
              slot={slot}
              testID={options.tabBarButtonTestID ?? `tab-${route.name}`}
              onPress={() => {
                const event = navigation.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!selected && !event.defaultPrevented) {
                  haptic("select");
                  navigation.navigate(route.name);
                }
              }}
              onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
            />
          );
        })}
      </View>
    </View>
    </>
  );
}

const styles = StyleSheet.create({
  fade: { position: "absolute", left: 0, right: 0, bottom: 0 },
  row: {
    position: "absolute",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
  },
  capsule: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: PAD,
    gap: GAP,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: frame.glassLine,
    boxShadow: "0px 12px 32px rgba(0,0,0,0.35)",
  },
  tint: { backgroundColor: frame.glass },
  halo: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: frame.accent,
  },
  circle: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
});
