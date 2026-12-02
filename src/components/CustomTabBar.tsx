import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import {
  ChatCircle,
  Compass,
  House,
  Plus,
  User,
  type Icon as PhosphorIcon,
} from "phosphor-react-native";
import { useEffect, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  interpolate,
  interpolateColor,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

const tabs: Record<string, { icon: PhosphorIcon; label: string }> = {
  home: { icon: House, label: "Bugün" },
  messages: { icon: ChatCircle, label: "Mesajlar" },
  explore: { icon: Compass, label: "Keşfet" },
  profile: { icon: User, label: "Profil" },
};

// Spring borrowed from beUI Tabs: settles without overshooting the capsule edge.
const SPRING = {
  stiffness: 245,
  damping: 36,
  mass: 1.2,
  reduceMotion: ReduceMotion.System,
};
const INSET = 6;
const GAP = 8;
const INK = "#141414";
const MUTED = "#9A9A9A";
const LABEL_GAP = 6;

/** Full height of the floating bar, used by overlays that sit above it. */
export const TAB_BAR_HEIGHT = 52 + INSET * 2;

function useSlot() {
  const { width } = useWindowDimensions();
  return width < 360 ? 46 : 52;
}

function tick() {
  if (Platform.OS !== "web") void Haptics.selectionAsync();
}

function TabItem({
  icon: Icon,
  label,
  selected,
  slot,
  onPress,
  onLongPress,
  testID,
  accessibilityLabel,
}: {
  icon: PhosphorIcon;
  label: string;
  selected: boolean;
  slot: number;
  onPress: () => void;
  onLongPress: () => void;
  testID?: string;
  accessibilityLabel: string;
}) {
  const [labelWidth, setLabelWidth] = useState(0);
  const progress = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    progress.value = withSpring(selected ? 1 : 0, SPRING);
  }, [selected, progress]);

  const pill = useAnimatedStyle(() => ({
    width: slot + progress.value * (labelWidth + LABEL_GAP + 4),
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      ["rgba(255,255,255,0)", "#FFFFFF"],
    ),
  }));
  const labelStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateX: interpolate(progress.value, [0, 1], [-6, 0]) }],
  }));

  const iconSize = slot > 48 ? 24 : 22;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="tab"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      onPress={onPress}
      onLongPress={onLongPress}
      hitSlop={4}
    >
      <Animated.View style={[styles.pill, { height: slot }, pill]}>
        <View style={[styles.iconBox, { width: slot, height: slot }]}>
          <Icon
            size={iconSize}
            color={selected ? INK : MUTED}
            weight={selected ? "fill" : "regular"}
          />
        </View>
        <Animated.Text
          numberOfLines={1}
          importantForAccessibility="no"
          accessibilityElementsHidden
          onLayout={(e) => setLabelWidth(e.nativeEvent.layout.width)}
          style={[styles.label, { left: slot - LABEL_GAP }, labelStyle]}
        >
          {label}
        </Animated.Text>
      </Animated.View>
    </Pressable>
  );
}

export function CustomTabBar({
  state,
  descriptors,
  navigation,
  insets,
}: BottomTabBarProps) {
  const slot = useSlot();
  const [addPressed, setAddPressed] = useState(false);
  const bottom = Math.max(12, insets.bottom + 3);

  return (
    <View pointerEvents="box-none" style={[styles.row, { bottom }]}>
      <View
        accessibilityRole="tablist"
        style={[styles.capsule, { height: slot + INSET * 2 }]}
      >
        {state.routes.map((route, index) => {
          const tab = tabs[route.name];
          if (!tab) return null;
          const selected = index === state.index;
          const { options } = descriptors[route.key];
          return (
            <TabItem
              key={route.key}
              icon={tab.icon}
              label={tab.label}
              selected={selected}
              slot={slot}
              testID={options.tabBarButtonTestID}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? tab.label}
              onPress={() => {
                const event = navigation.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!selected && !event.defaultPrevented) {
                  tick();
                  navigation.navigate(route.name);
                }
              }}
              onLongPress={() =>
                navigation.emit({ type: "tabLongPress", target: route.key })
              }
            />
          );
        })}
      </View>
      {/* Static styles on an inner View: NativeWind's Pressable wrapper drops function styles on iOS. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Yeni görev ekle"
        onPressIn={() => setAddPressed(true)}
        onPressOut={() => setAddPressed(false)}
        onPress={() => {
          tick();
          router.push("/todo/new");
        }}
      >
        <View
          style={[
            styles.add,
            {
              width: slot + INSET * 2,
              height: slot + INSET * 2,
              transform: [{ scale: addPressed ? 0.94 : 1 }],
            },
          ]}
        >
          <Plus size={slot > 48 ? 26 : 24} color={INK} weight="bold" />
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    position: "absolute",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: GAP,
  },
  capsule: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: INSET,
    gap: 2,
    borderRadius: 99,
    backgroundColor: "#1D1F24",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    boxShadow: "0px 8px 24px rgba(0,0,0,0.22)",
  },
  pill: {
    borderRadius: 99,
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
  },
  iconBox: { alignItems: "center", justifyContent: "center" },
  label: {
    position: "absolute",
    color: INK,
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  add: {
    borderRadius: 99,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.12)",
    boxShadow: "0px 8px 24px rgba(0,0,0,0.28)",
  },
});
