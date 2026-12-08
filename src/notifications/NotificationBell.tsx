import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { router } from "expo-router";
import { Bell } from "phosphor-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useNotifications } from "./notifications";

const swing = (deg: number, ms = 70) =>
  withTiming(deg, {
    duration: ms,
    easing: Easing.inOut(Easing.quad),
    reduceMotion: ReduceMotion.System,
  });

/** Header bell: rings every few seconds while something is unread. */
export function NotificationBell() {
  useUiLanguage();
  const { unreadCount } = useNotifications();
  const angle = useSharedValue(0);
  const [pressed, setPressed] = useState(false);

  useEffect(() => {
    if (unreadCount > 0) {
      angle.value = withRepeat(
        withSequence(
          swing(16),
          swing(-14),
          swing(11),
          swing(-8),
          swing(4),
          swing(0, 90),
          withDelay(2600, swing(0, 1)),
        ),
        -1,
      );
    } else {
      cancelAnimation(angle);
      angle.value = swing(0, 120);
    }
    return () => cancelAnimation(angle);
  }, [unreadCount, angle]);

  const ring = useAnimatedStyle(() => ({
    // Pivot near the top of the bell, like a real one.
    transform: [{ translateY: -8 }, { rotate: `${angle.value}deg` }, { translateY: 8 }],
  }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unreadCount ? uiText("Bildirimler, {{v1}} yeni", [unreadCount]) : uiText("Bildirimler")}
      hitSlop={6}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      onPress={() => router.push("/notifications")}
    >
      <View style={[s.button, pressed && s.pressed]}>
        <Animated.View style={ring}>
          <Bell size={21} color="white" weight={unreadCount ? "fill" : "regular"} />
        </Animated.View>
        {unreadCount ? (
          <View style={s.badge}>
            <Text style={s.badgeText}>{unreadCount > 9 ? "9+" : unreadCount}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#292B2F",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.7, transform: [{ scale: 0.96 }] },
  badge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 19,
    height: 19,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: "#F2C14E",
    borderWidth: 2,
    borderColor: "#0D0F13",
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: "#15171A", fontSize: 10, fontWeight: "800" },
});
