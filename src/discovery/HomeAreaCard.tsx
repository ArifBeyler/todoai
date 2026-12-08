import { router, type Href } from "expo-router";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, ZoomIn } from "react-native-reanimated";
import { MapPin } from "phosphor-react-native";
import { AreaBackdrop } from "./AreaBackdrop";
import { displayArea, useNearArea } from "@/src/location/nearby";
import { useLocalPhoto } from "@/src/profile/localPhoto";
import { useSessionStore } from "@/src/state/useSessionStore";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { frame, PillButton } from "@/src/ui/frame";

export function HomeAreaCard() {
  useUiLanguage();
  const area = useNearArea();
  const { uri } = useLocalPhoto();
  const name = useSessionStore((s) => s.profileName);
  if (!area)
    return (
      <View style={s.empty}>
        <MapPin color={frame.ink} size={32} />
        <Text style={s.title}>{uiText("Haritada bölgende neler var?")}</Text>
        <PillButton
          label={uiText("Bölgemi seç")}
          onPress={() =>
            router.push({
              pathname: "/(onboarding)/nearby",
              params: { from: "profile" },
            })
          }
        />
      </View>
    );
  return (
    <View style={StyleSheet.absoluteFill}>
      <AreaBackdrop area={area} />
      <Pressable
        style={StyleSheet.absoluteFill}
        accessibilityRole="button"
        accessibilityLabel={uiText("Bölge haritasını aç")}
        onPress={() =>
          router.navigate({
            pathname: "/(tabs)/explore",
            params: { view: "map", focus: "" },
          })
        }
      />
      <View pointerEvents="none" style={s.region}>
        <MapPin size={14} color={frame.ink} />
        <Text style={s.regionText}>{displayArea(area.label)}</Text>
      </View>
      <View pointerEvents="box-none" style={s.center}>
        <Animated.View
          entering={FadeInDown.delay(420).duration(230)}
          style={s.bubble}
        >
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/events/create" as Href)}
          >
            <Text style={s.prompt}>{uiText("Bir etkinlik mi yapsak?")} ↗</Text>
          </Pressable>
          <View pointerEvents="none" style={s.tip} />
        </Animated.View>
        <Animated.View entering={ZoomIn.duration(330)} style={s.pin}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={uiText("Profil fotoğrafın")}
            style={s.image}
            onPress={() =>
              router.push("/(onboarding)/profile-photo?from=profile" as Href)
            }
          >
            {uri ? (
              <Image source={{ uri }} style={StyleSheet.absoluteFill} />
            ) : (
              <Text style={s.initial}>
                {Array.from(name.trim())[0]?.toLocaleUpperCase() || "•"}
              </Text>
            )}
          </Pressable>
        </Animated.View>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  empty: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.paper,
    gap: 10,
  },
  title: { fontSize: 19, fontWeight: "700", color: frame.ink },
  region: {
    position: "absolute",
    top: 10,
    left: 10,
    backgroundColor: frame.paper,
    borderRadius: 18,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  regionText: { fontSize: 12, fontWeight: "700", color: frame.ink },
  center: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
  },
  bubble: { backgroundColor: "white", borderRadius: 18 },
  prompt: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontWeight: "700",
    color: frame.ink,
  },
  tip: {
    position: "absolute",
    bottom: -4,
    alignSelf: "center",
    width: 9,
    height: 9,
    transform: [{ rotate: "45deg" }],
    backgroundColor: "white",
  },
  pin: {
    width: 58,
    height: 58,
    borderRadius: 19,
    padding: 3,
    backgroundColor: frame.accent,
  },
  image: {
    flex: 1,
    borderRadius: 16,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.paper,
  },
  initial: { fontSize: 23, fontWeight: "700", color: frame.ink },
});
