import { useState } from "react";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { Bell, BellSlash, ChatCircleDots, ImageSquare, type Icon } from "phosphor-react-native";
import { usePushNotifications } from "@/src/hooks/usePushNotifications";
import { frame, frameText, Inset, Paper, PillButton, Row } from "@/src/ui/frame";
import {
  CanvasLink,
  OnboardingScreen,
  ProgressDots,
} from "@/src/components/OnboardingFrame";

const BENEFITS: { label: string; icon: Icon }[] = [
  { label: "Görev hatırlatmaları", icon: Bell },
  { label: "Partnerinden yeni kare", icon: ImageSquare },
  { label: "Arkadaşlık istekleri ve mesajlar", icon: ChatCircleDots },
];

export default function NotificationsScreen() {
  const { requestPermissions } = usePushNotifications();
  const [isRequesting, setIsRequesting] = useState(false);

  const handleAllow = async () => {
    if (isRequesting) return;
    setIsRequesting(true);
    try {
      await requestPermissions();
    } finally {
      setIsRequesting(false);
      router.replace("/(onboarding)/complete");
    }
  };

  const handleSkip = () => {
    router.replace("/(onboarding)/complete");
  };

  return (
    <OnboardingScreen
      top={<ProgressDots count={3} index={2} />}
      footer={
        <>
          <PillButton
            tone="light"
            label={isRequesting ? "İzin isteniyor…" : "İzin Ver"}
            onPress={handleAllow}
            disabled={isRequesting}
          />
          <CanvasLink
            icon={BellSlash}
            label="Şimdilik Atla"
            accessibilityLabel="Şimdilik atla"
            onPress={handleSkip}
          />
        </>
      }
    >
      <Paper style={s.hero}>
        <View style={s.badge}>
          <Bell size={40} color={frame.ink} weight="duotone" />
        </View>
        <Text accessibilityRole="header" style={[frameText.display, s.title]}>
          {"Hiçbir kareyi\nkaçırma."}
        </Text>
        <Text style={[frameText.body, s.center]}>
          Görevlerini hatırlatalım, partnerin yeni bir kare gönderdiğinde
          haber verelim. İstediğin zaman Ayarlar'dan kapatabilirsin.
        </Text>
      </Paper>
      <Paper>
        <Inset>
          {BENEFITS.map(({ label, icon }, i) => (
            <Row
              key={label}
              icon={icon}
              label={label}
              last={i === BENEFITS.length - 1}
            />
          ))}
        </Inset>
      </Paper>
    </OnboardingScreen>
  );
}

const s = StyleSheet.create({
  hero: { alignItems: "center", paddingVertical: 26 },
  badge: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: frame.inset,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  title: { fontSize: 26, lineHeight: 31, textAlign: "center", marginBottom: 8 },
  center: { textAlign: "center" },
});
