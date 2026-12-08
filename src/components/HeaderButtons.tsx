import { useLocalPhoto } from "@/src/profile/localPhoto";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Round header controls in the glass style: the user's pixel portrait (opens
// the profile) and frosted icon buttons. Used on screens without a back button.
import { router } from "expo-router";
import type { Icon } from "phosphor-react-native";
import { useMemo } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { useSessionStore } from "@state/useSessionStore";
import { defaultAvatar, renderScene } from "@/src/pixel/scene";
import { frame } from "@/src/ui/frame";
import { PressScale } from "@/src/ui/motion";

export function AvatarButton({ size = 44 }: { size?: number }) {
  useUiLanguage();
  const photo = useLocalPhoto();
  const avatar = useSessionStore((s) => s.pixelAvatar) ?? defaultAvatar;
  const uri = useMemo(() => renderScene("day", avatar), [avatar]);
  return (
    <PressScale
      accessibilityLabel={uiText("Profilim")}
      onPress={() => router.navigate("/(tabs)/profile")}
      style={[s.avatar, { width: size, height: size, borderRadius: size / 2 }]}
    >
      <Image source={{ uri: photo.uri || uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
    </PressScale>
  );
}

export function GlassButton({
  icon: I,
  label,
  onPress,
  badge,
  tone = "glass",
}: {
  icon: Icon;
  label: string;
  onPress: () => void;
  badge?: number;
  tone?: "glass" | "accent";
}) {
  useUiLanguage();
  return (
    <PressScale
      accessibilityLabel={badge ? uiText("{{v1}}, {{v2}} yeni", [label, badge]) : label}
      onPress={onPress}
      style={[s.button, tone === "accent" && s.accent]}
    >
      <I size={21} color={tone === "accent" ? frame.accentInk : "white"} weight="bold" />
      {badge ? (
        <View style={s.badge}>
          <Text style={s.badgeText}>{badge > 9 ? "9+" : badge}</Text>
        </View>
      ) : null}
    </PressScale>
  );
}

const s = StyleSheet.create({
  avatar: {
    overflow: "hidden",
    borderWidth: 2,
    borderColor: frame.glassLine,
    backgroundColor: frame.canvasRaised,
  },
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.glassButton,
    borderWidth: 1,
    borderColor: frame.glassLine,
  },
  accent: { backgroundColor: frame.accent, borderColor: "transparent" },
  badge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: "#E5484D",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: frame.canvas,
  },
  badgeText: { color: "white", fontSize: 10, fontWeight: "800" },
});
