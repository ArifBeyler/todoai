import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { useSessionStore } from "@state/useSessionStore";
import { CompletionDots } from "@/src/pixel/DotMatrix";
import { defaultAvatar, renderScene } from "@/src/pixel/scene";
import { frame, frameText, Paper, PillButton } from "@/src/ui/frame";
import { OnboardingScreen } from "@/src/components/OnboardingFrame";
import { usePendingInvite } from "@/src/social/SocialSync";

export default function CompleteScreen() {
  const { profileName, pixelAvatar, completeOnboarding } = useSessionStore();
  // The user's own character in a first scene; the dot check plays over it once.
  const scene = useMemo(() => renderScene("day", pixelAvatar ?? defaultAvatar), [pixelAvatar]);
  const [checking, setChecking] = useState(true);

  const handleFinish = () => {
    completeOnboarding();
    // An invite link opened before onboarding: go back to it now.
    const invite = usePendingInvite.getState().code;
    router.replace(invite ? `/invite/${invite}` : "/(tabs)/home");
  };

  return (
    <OnboardingScreen
      centered
      footer={<PillButton tone="light" label="Başlayalım" onPress={handleFinish} />}
    >
      <Paper style={s.card}>
        <View style={s.frame}>
          <Image
            source={{ uri: scene }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            accessibilityLabel="Piksel karakterinin ilk karesi"
          />
          {checking ? <CompletionDots onDone={() => setChecking(false)} /> : null}
        </View>
        <Text accessibilityRole="header" style={s.title}>
          {`Harika${profileName ? `, ${profileName}` : ""}!\nİlk karen hazır.`}
        </Text>
        <Text style={[frameText.body, s.sub]}>
          Bir görev ekle ve tamamla. Karakterin o anı yaşasın, günün kare kare
          biriksin.
        </Text>
      </Paper>
    </OnboardingScreen>
  );
}

const s = StyleSheet.create({
  card: { alignItems: "center", paddingTop: 12, paddingBottom: 26, paddingHorizontal: 12 },
  frame: {
    width: "100%",
    aspectRatio: 112 / 80,
    borderRadius: 22,
    overflow: "hidden",
    backgroundColor: "#1B1D21",
    marginBottom: 20,
  },
  title: {
    fontSize: 28,
    lineHeight: 33,
    fontWeight: "600",
    letterSpacing: -0.8,
    color: frame.ink,
    textAlign: "center",
  },
  sub: { marginTop: 10, textAlign: "center", maxWidth: 320 },
});
