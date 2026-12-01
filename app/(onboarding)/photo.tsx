import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSessionStore } from "@state/useSessionStore";
import { avatarFromPhoto } from "@/src/pixel/avatar";
import { defaultAvatar, renderScene } from "@/src/pixel/scene";

export default function PhotoScreen() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const avatar = useSessionStore((s) => s.pixelAvatar);
  const setAvatar = useSessionStore((s) => s.setPixelAvatar);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const image = useMemo(
    () => renderScene("walk", avatar ?? defaultAvatar),
    [avatar],
  );
  async function choose() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!result.canceled)
        setAvatar(await avatarFromPhoto(result.assets[0].uri));
    } catch {
      setError("Fotoğrafı açamadım. Başka bir portre deneyebilirsin.");
    } finally {
      setBusy(false);
    }
  }
  function next() {
    if (from === "profile") {
      router.back();
      return;
    }
    router.replace("/(onboarding)/feature-one");
  }
  return (
    <SafeAreaView style={s.screen}>
      <View style={s.content}>
        <Text accessibilityRole="header" style={s.title}>
          Karede sen ol.
        </Text>
        <Text style={s.body}>
          Yüzünün ortada olduğu bir fotoğraf seç. Portre ve kıyafet renklerinle
          piksel karakterin bu cihazda hazırlanır.
        </Text>
        <Image
          style={s.image}
          source={{ uri: image }}
          accessibilityLabel="Piksel karakter önizlemesi"
        />
        {error ? (
          <Text accessibilityRole="alert" style={s.body}>
            {error}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          style={s.primary}
          disabled={busy}
          onPress={choose}
        >
          <Text style={s.light}>
            {busy
              ? "Karakter hazırlanıyor…"
              : avatar
                ? "Fotoğrafı değiştir"
                : "Fotoğraf seç"}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={next}
          style={s.alt}
        >
          <Text style={s.link}>
            {avatar ? "Bu karakterle devam et" : "Örnek karakterle devam et"}
          </Text>
        </Pressable>
        {avatar && from === "profile" && (
          <Pressable
            accessibilityRole="button"
            style={s.alt}
            onPress={() => setAvatar(null)}
          >
            <Text style={s.link}>Kişisel karakteri kaldır</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "white" },
  content: {
    flex: 1,
    width: "100%",
    maxWidth: 500,
    alignSelf: "center",
    padding: 24,
    justifyContent: "center",
    gap: 18,
  },
  title: {
    fontSize: 37,
    fontWeight: "700",
    letterSpacing: -1.5,
    color: "#171720",
  },
  body: { fontSize: 16, lineHeight: 23, color: "#555666" },
  image: { width: "100%", height: "30%", borderRadius: 18 },
  primary: {
    backgroundColor: "#242333",
    padding: 16,
    borderRadius: 18,
    alignItems: "center",
  },
  light: { fontWeight: "700", fontSize: 16, color: "white" },
  alt: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  link: { fontSize: 15, fontWeight: "600", color: "#4F467E" },
});
