import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { Camera } from "phosphor-react-native";
import { useLocalPhoto } from "@/src/profile/localPhoto";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import {
  CanvasHeading,
  CanvasLink,
  OnboardingScreen,
  ProgressDots,
} from "@/src/components/OnboardingFrame";
import {
  continueSetup,
  returnTo,
  setupDots,
  useDraftKey,
  useSetupGate,
} from "@/src/onboarding/flow";
import { PillButton, frame } from "@/src/ui/frame";

export default function PhotoStep() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const editing = from === "profile";
  const gate = useSetupGate("profilePhoto", !editing);
  const key = useDraftKey();
  if (gate === "wait") return null;
  if (gate) return <Redirect href={gate} />;
  return <PhotoForm key={key} editing={editing} />;
}

function PhotoForm({ editing }: { editing: boolean }) {
  useUiLanguage();
  const photo = useLocalPhoto();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function change(remove = false) {
    setError(false);
    setBusy(true);
    try {
      if (remove) await photo.remove();
      else await photo.pick();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  function finish() {
    if (editing) returnTo("profile");
    else router.push(continueSetup("profilePhoto"));
  }
  return (
    <OnboardingScreen
      scene="canvas"
      showPrints={false}
      top={
        editing ? undefined : <ProgressDots {...setupDots("profilePhoto")} />
      }
      footer={
        <>
          <PillButton
            tone="light"
            label={uiText(photo.uri ? "Fotoğrafı değiştir" : "Fotoğraf seç")}
            onPress={() => void change()}
            loading={busy}
          />
          <CanvasLink
            label={uiText(photo.uri || editing ? "Devam et" : "Atla")}
            onPress={() => {
              if (!busy) finish();
            }}
          />
        </>
      }
    >
      <CanvasHeading
        title={uiText("Profil fotoğrafın")}
        body={uiText(
          "İsteğe bağlı. Bu fotoğraf yalnızca bu cihazda, kendi ekranlarında görünür.",
        )}
      />
      <View style={s.box}>
        {photo.uri ? (
          <Image
            accessibilityLabel={uiText("Profil fotoğrafın")}
            source={{ uri: photo.uri }}
            style={StyleSheet.absoluteFill}
          />
        ) : (
          <Camera size={44} color={frame.onCanvasMuted} />
        )}
      </View>
      {photo.uri && (
        <CanvasLink
          label={uiText("Fotoğrafı kaldır")}
          onPress={() => {
            if (!busy) void change(true);
          }}
        />
      )}
      {error && (
        <Text accessibilityRole="alert" style={{ color: frame.onCanvas }}>
          {uiText("Fotoğraf kaydedilemedi. Tekrar dene.")}
        </Text>
      )}
    </OnboardingScreen>
  );
}
const s = StyleSheet.create({
  box: {
    alignSelf: "center",
    marginVertical: 22,
    width: 166,
    height: 166,
    borderRadius: 36,
    overflow: "hidden",
    backgroundColor: frame.canvasRaised,
    borderColor: frame.accent,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
