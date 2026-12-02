import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { useSessionStore } from "@state/useSessionStore";
import { avatarFromPhoto } from "@/src/pixel/avatar";
import { defaultAvatar, renderScene } from "@/src/pixel/scene";
import { frame, Paper, PillButton } from "@/src/ui/frame";
import {
  CanvasHeading,
  CanvasLink,
  OnboardingScreen,
  ProgressDots,
} from "@/src/components/OnboardingFrame";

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
    <OnboardingScreen
      centered
      // Character creation is part of the first intro step ("Karakterimi oluştur").
      top={from === "profile" ? undefined : <ProgressDots count={3} index={0} />}
      footer={
        <>
          <PillButton
            tone="light"
            label={
              busy
                ? "Karakter hazırlanıyor…"
                : avatar
                  ? "Fotoğrafı değiştir"
                  : "Fotoğraf seç"
            }
            disabled={busy}
            onPress={choose}
          />
          <CanvasLink
            label={avatar ? "Bu karakterle devam et" : "Örnek karakterle devam et"}
            disabled={busy}
            onPress={next}
          />
          {avatar && from === "profile" && (
            <CanvasLink
              label="Kişisel karakteri kaldır"
              onPress={() => setAvatar(null)}
            />
          )}
        </>
      }
    >
      <CanvasHeading
        title="Karede sen ol."
        body="Yüzünün ortada olduğu bir fotoğraf seç. Portre ve kıyafet renklerinle piksel karakterin bu cihazda hazırlanır."
      />
      <Paper style={s.card}>
        <Image
          style={s.image}
          source={{ uri: image }}
          accessibilityLabel="Piksel karakter önizlemesi"
        />
        <Text style={s.caption}>
          {avatar ? "Senin piksel karakterin" : "Örnek piksel karakter"}
        </Text>
        {error ? (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        ) : null}
      </Paper>
    </OnboardingScreen>
  );
}
const s = StyleSheet.create({
  card: { padding: 6, paddingBottom: 14 },
  image: {
    width: "100%",
    aspectRatio: 1.37,
    borderRadius: 28,
    backgroundColor: frame.inset,
  },
  caption: {
    marginTop: 12,
    textAlign: "center",
    fontSize: 15,
    fontWeight: "600",
    color: frame.ink,
  },
  error: {
    marginTop: 10,
    marginHorizontal: 12,
    padding: 12,
    borderRadius: 16,
    backgroundColor: frame.dangerSoft,
    color: frame.danger,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
});
