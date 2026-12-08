import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { useAccount } from "@/src/social/account";
// Post-login character creation: show before/after samples, take a face photo
// (gallery or front camera), convert it to pixel art and confirm.
// The photo itself is never rendered here: only the pixel result is shown.
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Camera, Check, Images, ShieldCheck } from "phosphor-react-native";
import { useRef, useState } from "react";
import { Alert, Image, Linking, Platform, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { FadeInDown, ReduceMotion } from "react-native-reanimated";
import { VISUAL_STYLES } from "@/src/constants/styles";
import { useSessionStore } from "@state/useSessionStore";
import { useFTUEStore } from "@state/useFTUEStore";
import {
  generateProfilePortrait,
  pickPhoto,
  PermissionError,
  type PhotoSource,
} from "@/src/pixel/convert";
import { PhotoPixelate } from "@/src/pixel/PhotoPixelate";
import type { Avatar } from "@/src/pixel/scene";
import { frame, Paper, PillButton } from "@/src/ui/frame";
import {
  CanvasHeading,
  CanvasLink,
  OnboardingScreen,
} from "@/src/components/OnboardingFrame";
import { resumeSetup, useDraftKey, useSameAccount } from "@/src/onboarding/flow";
import { visualGenerationEnabled } from "@/src/services/supabase";

const PHOTO_CONSENT =
  "Karakterini çizmek için seçtiğin fotoğraf fal.ai üzerinden Google’ın görsel modeline gönderilecek.";

function confirmPhotoUpload(): Promise<boolean> {
  if (Platform.OS === "web") return Promise.resolve(window.confirm(uiText(PHOTO_CONSENT)));
  return new Promise((resolve) => Alert.alert(
    uiText("Fotoğrafın nasıl işlenir?"),
    uiText(PHOTO_CONSENT),
    [
      { text: uiText("Vazgeç"), style: "cancel", onPress: () => resolve(false) },
      { text: uiText("Gönder ve oluştur"), onPress: () => resolve(true) },
    ],
    { cancelable: true, onDismiss: () => resolve(false) },
  ));
}

type Portrait = { avatar: Avatar; image: string; aspectRatio: number };

type Phase =
  | { kind: "intro" }
  | { kind: "working"; photo: string; result?: Portrait }
  | ({ kind: "done" } & Portrait)
  | { kind: "error"; message: string; settings?: boolean };

const enter = (i: number) =>
  FadeInDown.delay(80 + i * 90).duration(380).reduceMotion(ReduceMotion.System);

export default function CharacterScreen() {
  useUiLanguage();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const key = useDraftKey();
  if (from !== "profile") return <Redirect href={resumeSetup()} />;
  if (!visualGenerationEnabled) return <Redirect href="/(tabs)/profile" />;
  return <CharacterStep key={key} />;
}

function CharacterStep() {
  useUiLanguage();
  const { width, height } = useWindowDimensions();
  const sameAccount = useSameAccount();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const owner = useAccount((a) => a.userId) ?? "local";
  const profileStyle = useSessionStore((s) => s.profileStyles[owner]) ?? "blok-avatar";
  const style = VISUAL_STYLES.find((item) => item.value === profileStyle);
  const setAvatar = useSessionStore((s) => s.setPixelAvatar);
  const setAvatarStatus = useFTUEStore((s) => s.setAvatarStatus);
  const [phase, setPhase] = useState<Phase>({ kind: "intro" });
  const starting = useRef(false);

  async function start(source: PhotoSource) {
    if (starting.current || phase.kind === "working") return;
    starting.current = true;
    try {
      const uri = await pickPhoto(source);
      if (!uri || !sameAccount()) return;
      if (!(await confirmPhotoUpload()) || !sameAccount()) return;
      setPhase({ kind: "working", photo: uri });
      setAvatarStatus("processing");
      const result = await generateProfilePortrait(uri, profileStyle);
      const aspectRatio = await new Promise<number>((resolve) => {
        Image.getSize(
          result.image,
          (imageWidth, imageHeight) => resolve(imageWidth > 0 && imageHeight > 0 ? imageWidth / imageHeight : 1),
          () => resolve(1),
        );
      });
      if (!sameAccount()) return;
      // Stays on the pixelating card until the wipe has uncovered the character.
      setPhase({ kind: "working", photo: uri, result: { ...result, aspectRatio } });
    } catch (e) {
      if (!sameAccount()) return;
      setAvatarStatus("failed");
      const code = e instanceof Error ? e.message : "";
      setPhase(
        e instanceof PermissionError
          ? {
              kind: "error",
              message:
                uiText("Kamera izni kapalı. Ayarlardan açabilir ya da galeriden seçebilirsin."),
              settings: true,
            }
          : {
              kind: "error",
              message: code === "daily_limit_reached"
                ? uiText("Bugünkü görsel üretim sınırına ulaştın. Daha sonra tekrar deneyebilirsin.")
                : code === "stylize_unavailable"
                  ? uiText("Görsel üretimi şu anda kullanılamıyor. Daha sonra tekrar deneyebilirsin.")
                  : uiText("Portre oluşturulamadı. Tekrar deneyebilir veya şimdilik bu adımı geçebilirsin."),
            },
      );
    } finally {
      starting.current = false;
    }
  }

  function leave() {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/profile");
  }

  function accept() {
    if (phase.kind !== "done" || !sameAccount()) return;
    useSessionStore.setState({ pixelPortrait: phase.image });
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
          label={from === "profile" ? uiText("Portreyi kaydet") : uiText("Bu benim, devam et")}
          onPress={accept}
        />
        <CanvasLink
          label={uiText("Başka fotoğraf dene")}
          onPress={() => setPhase({ kind: "intro" })}
        />
      </>
    ) : phase.kind === "working" ? (
      <PillButton tone="light" label={uiText("Piksellere çevriliyor…")} loading onPress={() => {}} />
    ) : (
      <>
        {phase.kind === "error" && (
          <View style={s.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
            <Text style={s.errorText}>{phase.message}</Text>
            {phase.settings && (
              <CanvasLink label={uiText("Ayarları aç")} onPress={() => Linking.openSettings()} />
            )}
          </View>
        )}
        <PillButton
          tone="light"
          icon={Camera}
          label={uiText("Fotoğraf çek")}
          onPress={() => start("camera")}
        />
        <PillButton
          icon={Images}
          label={uiText("Galeriden seç")}
          onPress={() => start("gallery")}
          style={s.secondary}
        />
        <CanvasLink
          label={from === "profile" ? uiText("Vazgeç") : uiText("Şimdilik örnek karakterle devam et")}
          onPress={() => { if (!starting.current) leave(); }}
        />
      </>
    );

  return (
    <OnboardingScreen
      footer={footer}
      showPrints={false}
      centered={phase.kind === "done"}
    >
      {phase.kind === "done" ? (
        <>
          <CanvasHeading
            title={uiText("Portren hazır.")}
            body={uiText("Onayladığında profilinde görünecek.")}
            align="center"
          />
          <Image
            source={{ uri: phase.image }}
            style={[s.result, {
              width: Math.min(Math.min(width, 520) - 36, height * 0.5 * phase.aspectRatio),
              aspectRatio: phase.aspectRatio,
            }]}
            resizeMode="contain"
            accessibilityLabel={uiText("Senin portren")}
          />
        </>
      ) : phase.kind === "working" ? (
        <>
          <CanvasHeading
            title={uiText("Piksellere çeviriyoruz…")}
            body={style ? uiText("{{v1}} portren hazırlanıyor.", [style.label]) : uiText("Portren hazırlanıyor.")}
          />
          <Paper style={s.card}>
            <PhotoPixelate
              source={phase.photo}
              image={phase.result?.image}
              label={uiText("Karakterin hazırlanıyor")}
              onRevealed={() => phase.result && setPhase({ kind: "done", ...phase.result })}
            />
          </Paper>
        </>
      ) : (
        <>
          <CanvasHeading
            title={uiText("Profil fotoğrafını ekle.")}
            body={style
              ? uiText("Seçtiğin fotoğraf {{v1}} stilinde portreye dönüşecek.", [style.label])
              : uiText("Bir fotoğraf seç veya kamerayla çek.")}
          />
          {style && (
            <Animated.View
              entering={enter(0)}
              style={s.examples}
              accessible
              accessibilityLabel={uiText("{{v1}} portre örnekleri", [style.label])}
            >
              <Image source={style.woman.portrait} style={s.example} resizeMode="cover" />
              <Image source={style.man.portrait} style={s.example} resizeMode="cover" />
            </Animated.View>
          )}
          <Text style={s.tip}>{uiText("Yüzün net ve ortada olsun. Doğal ışıkta çekilmiş tek kişilik bir kare seç.")}</Text>
          <Animated.View entering={enter(2)} style={s.privacy}>
            <ShieldCheck size={18} color={frame.onCanvas} weight="fill" />
            <Text style={s.privacyText}>{uiText("Seçtiğin fotoğraf piksel dönüşümü için işlenir. Profilinde onayladığın piksel portre görünür.")}</Text>
          </Animated.View>
        </>
      )}
    </OnboardingScreen>
  );
}

const s = StyleSheet.create({
  card: { padding: 6, paddingBottom: 14, marginHorizontal: 6 },
  result: { alignSelf: "center", borderRadius: 24 },
  secondary: { backgroundColor: frame.canvasButton, marginTop: 6 },
  examples: { flexDirection: "row", gap: 8, paddingHorizontal: 16 },
  example: { flex: 1, aspectRatio: 1, borderRadius: 20, backgroundColor: frame.canvasRaised },
  tip: { marginHorizontal: 18, marginTop: 12, color: frame.onCanvas, fontSize: 15, lineHeight: 21 },
  privacy: {
    flexDirection: "row",
    gap: 10,
    marginHorizontal: 12,
    marginTop: 10,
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
    marginBottom: 4,
    padding: 12,
    borderRadius: 16,
    backgroundColor: frame.canvasRaised,
  },
  errorText: {
    color: frame.onCanvas,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
});
