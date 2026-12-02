import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { CheckCircle } from "phosphor-react-native";
import { useSessionStore } from "@state/useSessionStore";
import { frame, frameText, Paper, PillButton } from "@/src/ui/frame";
import { OnboardingScreen } from "@/src/components/OnboardingFrame";

export default function CompleteScreen() {
  const { profileName, completeOnboarding } = useSessionStore();

  const handleFinish = () => {
    completeOnboarding();
    router.replace("/(tabs)/home");
  };

  return (
    <OnboardingScreen
      centered
      footer={
        <PillButton tone="light" label="Başlayalım" onPress={handleFinish} />
      }
    >
      <Paper style={s.card}>
        <View style={s.badge}>
          <CheckCircle size={44} color={frame.success} weight="fill" />
        </View>
        <Text accessibilityRole="header" style={s.title}>
          {"Harika, " + (profileName || "merhaba") + "!\nHer şey hazır."}
        </Text>
        <Text style={[frameText.body, s.sub]}>
          Bugün yapmak istediğin küçük bir şey seç. İlk planını ana sayfadan
          ekleyebilirsin.
        </Text>
      </Paper>
    </OnboardingScreen>
  );
}

const s = StyleSheet.create({
  card: { alignItems: "center", paddingVertical: 32, paddingHorizontal: 22 },
  badge: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: frame.successSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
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
