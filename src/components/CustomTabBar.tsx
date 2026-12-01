import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { router } from "expo-router";
import {
  CalendarBlank,
  Compass,
  House,
  Plus,
  User,
} from "phosphor-react-native";
import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

const tabs = {
  home: { icon: House, label: "Bugün" },
  explore: { icon: Compass, label: "Keşfet" },
  calendar: { icon: CalendarBlank, label: "Takvim" },
  profile: { icon: User, label: "Profil" },
};

const SLOT = 46;
const DISC = 38;
const INSET = 4;
const INK = "#141414";
const MUTED = "#ADADAD";

export function CustomTabBar({
  state,
  descriptors,
  navigation,
  insets,
}: BottomTabBarProps) {
  const offset = useSharedValue(state.index * SLOT);
  useEffect(() => {
    offset.value = withTiming(state.index * SLOT, {
      duration: 220,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
  }, [state.index, offset]);
  const indicator = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.value }],
  }));

  return (
    <View style={[styles.capsule, { bottom: Math.max(12, insets.bottom + 3) }]}>
      <Animated.View pointerEvents="none" style={[styles.disc, indicator]} />
      {state.routes.map((route, index) => {
        const { icon: Icon, label } = tabs[route.name as keyof typeof tabs];
        const selected = index === state.index;
        const { options } = descriptors[route.key];
        return (
          <Pressable
            key={route.key}
            style={styles.target}
            accessibilityRole="button"
            accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
            accessibilityState={{ selected }}
            testID={options.tabBarButtonTestID}
            onPress={() => {
              const event = navigation.emit({
                type: "tabPress",
                target: route.key,
                canPreventDefault: true,
              });
              if (!selected && !event.defaultPrevented)
                navigation.navigate(route.name);
            }}
            onLongPress={() =>
              navigation.emit({ type: "tabLongPress", target: route.key })
            }
          >
            <Icon
              size={22}
              color={selected ? INK : MUTED}
              weight={selected ? "bold" : "regular"}
            />
          </Pressable>
        );
      })}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Yeni görev ekle"
        style={styles.target}
        onPress={() => router.push("/todo/new")}
      >
        <Plus size={22} color={MUTED} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  capsule: {
    position: "absolute",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: INSET,
    height: SLOT + INSET * 2,
    borderRadius: 99,
    backgroundColor: INK,
    boxShadow: "0px 4px 12px rgba(0,0,0,0.16)",
  },
  target: {
    width: SLOT,
    height: SLOT,
    alignItems: "center",
    justifyContent: "center",
  },
  disc: {
    position: "absolute",
    left: INSET + (SLOT - DISC) / 2,
    top: INSET + (SLOT - DISC) / 2,
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    backgroundColor: "#FFFFFF",
  },
});
