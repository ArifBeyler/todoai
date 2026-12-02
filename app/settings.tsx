import { router } from "expo-router";
import { useMemo } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import {
  ArrowRight,
  Bell,
  Crown,
  Globe,
  SignOut,
  Sparkle,
} from "phosphor-react-native";
import { SegmentedControl } from "@/src/components/SegmentedControl";
import { defaultAvatar, renderScene } from "@/src/pixel/scene";
import { useSessionStore, type Frequency } from "@state/useSessionStore";
import { Caption, FrameScreen, Inset, Paper, Row, frame } from "@/src/ui/frame";

const FREQUENCIES: { key: Frequency; label: string }[] = [
  { key: "daily", label: "Her gün" },
  { key: "every3days", label: "3 günde bir" },
  { key: "weekly", label: "Haftalık" },
];

export default function SettingsScreen() {
  const {
    isPremium,
    profileName,
    pixelAvatar,
    generationFrequency,
    setGenerationFrequency,
    signOut,
  } = useSessionStore();
  const portrait = useMemo(
    () => renderScene("day", pixelAvatar ?? defaultAvatar),
    [pixelAvatar],
  );
  const name = profileName?.trim() || "Misafir";
  const openCharacter = () =>
    router.push({ pathname: "/(onboarding)/character", params: { from: "profile" } });

  return (
    <FrameScreen title="Ayarlar" back>
      <Paper style={s.paper}>
        {/* Who you are: the same portrait the profile shows */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Piksel karakterini yeniden oluştur"
          onPress={openCharacter}
        >
          {({ pressed }) => (
            <View style={[s.me, pressed && { opacity: 0.7 }]}>
              <Image source={{ uri: portrait }} style={s.portrait} />
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{name}</Text>
                <Text style={s.meSub}>Karakteri fotoğraftan yenile</Text>
              </View>
              <View style={s.meArrow}>
                <ArrowRight size={16} color={frame.ink} />
              </View>
            </View>
          )}
        </Pressable>

        {!isPremium ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="DayFrame Pro planlarını gör"
            onPress={() => router.push("/paywall")}
          >
            {({ pressed }) => (
              <View style={[s.pro, pressed && { opacity: 0.85 }]}>
                <Crown size={20} color="#F2C14E" weight="fill" />
                <View style={{ flex: 1 }}>
                  <Text style={s.proTitle}>DayFrame Pro</Text>
                  <Text style={s.proSub}>Sınırsız kare ve tüm sanat stilleri</Text>
                </View>
                <Text style={s.proCta}>Dene</Text>
              </View>
            )}
          </Pressable>
        ) : null}

        <Caption style={s.caption}>Kare üretimi</Caption>
        <SegmentedControl
          segments={FREQUENCIES}
          activeKey={generationFrequency}
          onSelect={(key) => setGenerationFrequency(key as Frequency)}
        />

        <Caption style={s.caption}>Uygulama</Caption>
        <Inset>
          <Row
            icon={Bell}
            label="Bildirimler"
            onPress={() => router.push("/(onboarding)/notifications")}
          />
          {isPremium ? (
            <Row
              icon={Crown}
              label="Abonelik"
              detail="DayFrame Pro"
              onPress={() => router.push("/paywall")}
            />
          ) : null}
          <Row
            icon={Globe}
            label="Dil"
            trailing={<Text style={s.value}>Türkçe</Text>}
          />
          <Row
            icon={Sparkle}
            label="DayFrame tanıtımı"
            onPress={() => router.push("/(onboarding)/welcome")}
            last
          />
        </Inset>

        <Inset style={{ marginTop: 12 }}>
          <Row icon={SignOut} label="Çıkış yap" destructive onPress={signOut} last />
        </Inset>

        <Text style={s.footer}>DayFrame pilot · Veriler bu cihazda tutulur</Text>
      </Paper>
    </FrameScreen>
  );
}

const s = StyleSheet.create({
  paper: { padding: 14, paddingBottom: 18 },
  me: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 8,
    paddingRight: 12,
    borderRadius: frame.radiusInner,
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
  },
  portrait: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: "#B7CABD",
  },
  name: { fontSize: 20, fontWeight: "700", letterSpacing: -0.5, color: frame.ink },
  meSub: { fontSize: 13, color: frame.muted, marginTop: 2 },
  meArrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: frame.insetSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  pro: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: frame.radiusInner,
    backgroundColor: "#16181C",
  },
  proTitle: { color: "white", fontSize: 16, fontWeight: "700" },
  proSub: { color: "#A9ABAF", fontSize: 13, marginTop: 2 },
  proCta: {
    color: frame.ink,
    backgroundColor: "white",
    fontWeight: "700",
    fontSize: 13,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 99,
    overflow: "hidden",
  },
  caption: { marginTop: 20 },
  value: { fontSize: 15, color: frame.muted },
  footer: {
    textAlign: "center",
    fontSize: 12,
    color: frame.faint,
    marginTop: 16,
  },
});
