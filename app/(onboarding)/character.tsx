// Post-login character creation: show before/after samples, take a face photo
// (gallery or front camera), convert it to pixel art and confirm.
// The photo itself is never rendered here: only the pixel result is shown.
import { router, useLocalSearchParams } from "expo-router";
import { Camera, Check, Images, ShieldCheck } from "phosphor-react-native";
import { useMemo, useState } from "react";
import { Image, Linking, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, ReduceMotion } from "react-native-reanimated";
import { useSessionStore } from "@state/useSessionStore";
import { useFTUEStore } from "@state/useFTUEStore";
import {
  pickPhoto,
  PermissionError,
  toPixelArt,
  type PhotoSource,
} from "@/src/pixel/convert";
import { PhotoPixelate } from "@/src/pixel/PhotoPixelate";
import { StyleShowcase, type Sample } from "@/src/pixel/PixelReveal";
import { renderScene, type Avatar, type Scene } from "@/src/pixel/scene";
import { frame, Paper, PillButton } from "@/src/ui/frame";
import {
  CanvasHeading,
  CanvasLink,
  OnboardingScreen,
  ProgressDots,
} from "@/src/components/OnboardingFrame";

const SAMPLES: Sample[] = [
  {
    name: "Deniz",
    avatar: { hair: 0x59463d, skin: 0xd9a687, shirt: 0x655da1 },
    scene: "walk",
    tint: ["#D9E2EA", "#AFC0CF"],
  },
  {
    name: "Ece",
    avatar: { hair: 0x241c1a, skin: 0xe2b394, shirt: 0x2b2b30 },
    scene: "read",
    tint: ["#E8DED5", "#C9B8A8"],
  },
  {
    name: "Mert",
    avatar: { hair: 0x6b4a2f, skin: 0xc99573, shirt: 0x5f9e91 },
    scene: "bed",
    tint: ["#DDE5DA", "#B4C4AE"],
  },
];

const TIPS = [
  "Yüzün net ve ortada olsun",
  "Karede tek kişi olsun",
  "Gün ışığı en iyi sonucu verir",
];

const PREVIEW_SCENES: Scene[] = ["walk", "read", "feed"];

type Phase =
  | { kind: "intro" }
  | { kind: "working"; photo: string; result?: { avatar: Avatar; image: string } }
  | { kind: "done"; avatar: Avatar; image: string }
  | { kind: "error"; message: string; settings?: boolean };

const enter = (i: number) =>
  FadeInDown.delay(80 + i * 90).duration(380).reduceMotion(ReduceMotion.System);

export default function CharacterScreen() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const setAvatar = useSessionStore((s) => s.setPixelAvatar);
  const setAvatarStatus = useFTUEStore((s) => s.setAvatarStatus);
  const [phase, setPhase] = useState<Phase>({ kind: "intro" });

  const previews = useMemo(
    () =>
      phase.kind === "done"
        ? PREVIEW_SCENES.map((sc) => renderScene(sc, phase.avatar))
        : [],
    [phase],
  );

  async function start(source: PhotoSource) {
    try {
      const uri = await pickPhoto(source);
      if (!uri) return;
      setPhase({ kind: "working", photo: uri });
      setAvatarStatus("processing");
      const result = await toPixelArt(uri, "walk");
      // Stays on the pixelating card until the wipe has uncovered the character.
      setPhase({ kind: "working", photo: uri, result });
    } catch (e) {
      setAvatarStatus("failed");
      setPhase(
        e instanceof PermissionError
          ? {
              kind: "error",
              message:
                "Kamera izni kapalı. Ayarlardan açabilir ya da galeriden seçebilirsin.",
              settings: true,
            }
          : {
              kind: "error",
              message:
                "Bu fotoğrafı çeviremedim. Yüzünün net göründüğü başka bir fotoğraf dene.",
            },
      );
    }
  }

  function leave() {
    if (from === "profile") router.back();
    else router.replace("/(onboarding)/notifications");
  }

  function accept() {
    if (phase.kind !== "done") return;
    setAvatar(phase.avatar);
    setAvatarStatus("ready");
    leave();
  }

  const footer =
    phase.kind === "done" ? (
      <>
        <PillButton
          tone="light"
          icon={Check}
          label="Bu benim, devam et"
          onPress={accept}
        />
        <CanvasLink
          label="Başka fotoğraf dene"
          onPress={() => setPhase({ kind: "intro" })}
        />
      </>
    ) : phase.kind === "working" ? (
      <PillButton tone="light" label="Piksellere çevriliyor…" loading onPress={() => {}} />
    ) : (
      <>
        <PillButton
          tone="light"
          icon={Camera}
          label="Fotoğraf çek"
          onPress={() => start("camera")}
        />
        <PillButton
          icon={Images}
          label="Galeriden seç"
          onPress={() => start("gallery")}
          style={s.secondary}
        />
        <CanvasLink
          label={from === "profile" ? "Vazgeç" : "Şimdilik örnek karakterle devam et"}
          onPress={leave}
        />
      </>
    );

  return (
    <OnboardingScreen
      top={from === "profile" ? undefined : <ProgressDots count={3} index={1} />}
      footer={footer}
    >
      {phase.kind === "done" ? (
        <>
          <CanvasHeading
            title="İşte sen, piksel hâlinle."
            body="Tamamladığın her görev bu karakterle yeni bir kareye dönüşecek."
          />
          <Paper style={s.card}>
            <Image
              source={{ uri: phase.image }}
              style={s.result}
              accessibilityLabel="Senin piksel karakterin"
            />
            <View style={s.previewRow}>
              {previews.map((uri, i) => (
                <Animated.View key={i} entering={enter(i + 2)} style={s.preview}>
                  <Image source={{ uri }} style={s.previewImage} />
                </Animated.View>
              ))}
            </View>
          </Paper>
        </>
      ) : phase.kind === "working" ? (
        <>
          <CanvasHeading
            title="Piksellere çeviriyoruz…"
            body="Yüz hatların, saç ve kıyafet renklerin karaktere aktarılıyor."
          />
          <Paper style={s.card}>
            <PhotoPixelate
              source={phase.photo}
              image={phase.result?.image}
              label="Karakterin hazırlanıyor"
              onRevealed={() => phase.result && setPhase({ kind: "done", ...phase.result })}
            />
          </Paper>
        </>
      ) : (
        <>
          <CanvasHeading
            title="Karede sen ol."
            body="Yüzünün belli olduğu bir fotoğraf ekle, onu bu tarzda bir piksel karaktere çevirelim."
          />
          <Animated.View entering={enter(0)}>
            <Paper style={s.card}>
              <StyleShowcase samples={SAMPLES} />
            </Paper>
          </Animated.View>
          <Animated.View entering={enter(1)} style={s.tips}>
            {TIPS.map((t) => (
              <View key={t} style={s.tip}>
                <View style={s.bullet} />
                <Text style={s.tipText}>{t}</Text>
              </View>
            ))}
          </Animated.View>
          <Animated.View entering={enter(2)} style={s.privacy}>
            <ShieldCheck size={18} color={frame.onCanvas} weight="fill" />
            <Text style={s.privacyText}>
              Fotoğrafın hiçbir yerde paylaşılmaz. Sadece piksel hâli
              kullanılır, orijinali dönüşümden sonra silinir.
            </Text>
          </Animated.View>
          {phase.kind === "error" ? (
            <View style={s.error} accessibilityRole="alert">
              <Text style={s.errorText}>{phase.message}</Text>
              {phase.settings ? (
                <PillButton
                  tone="danger"
                  label="Ayarları aç"
                  onPress={() => Linking.openSettings()}
                  style={s.settings}
                />
              ) : null}
            </View>
          ) : null}
        </>
      )}
    </OnboardingScreen>
  );
}

const s = StyleSheet.create({
  card: { padding: 6, paddingBottom: 14, marginHorizontal: 6 },
  result: { width: "100%", aspectRatio: 1.37, borderRadius: 28, backgroundColor: "#1B1D21" },
  secondary: { backgroundColor: frame.canvasButton, marginTop: 6 },
  previewRow: { flexDirection: "row", gap: 6, marginTop: 6 },
  preview: { flex: 1, borderRadius: 18, overflow: "hidden" },
  previewImage: { width: "100%", aspectRatio: 1.37 },
  tips: { paddingHorizontal: 20, paddingTop: 16, gap: 8 },
  tip: { flexDirection: "row", alignItems: "center", gap: 10 },
  bullet: { width: 6, height: 6, backgroundColor: frame.onCanvasMuted },
  tipText: { color: frame.onCanvas, fontSize: 15 },
  privacy: {
    flexDirection: "row",
    gap: 10,
    marginHorizontal: 12,
    marginTop: 16,
    padding: 14,
    borderRadius: 20,
    backgroundColor: frame.canvasRaised,
  },
  privacyText: {
    flex: 1,
    color: frame.onCanvasMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  error: {
    marginHorizontal: 12,
    marginTop: 12,
    padding: 12,
    gap: 10,
    borderRadius: 16,
    backgroundColor: frame.dangerSoft,
  },
  errorText: {
    color: frame.danger,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  settings: { backgroundColor: "white" },
});
