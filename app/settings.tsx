// Ayarlar: profile header, Pro status, then grouped preferences (account,
// privacy, notifications, frames, app) and sign-out. Same language as Profili
// düzenle: dark canvas, light paper, inset groups. Prefs live in useSettingsStore.
import { router, type Href } from "expo-router";
import { useMemo } from "react";
import { Alert, Image, Platform, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import {
  ArrowRight,
  Bell,
  BellRinging,
  ChatCircleDots,
  Crown,
  Eye,
  Globe,
  PencilSimple,
  SignOut,
  Sparkle,
  Ticket,
  UserPlus,
  UserCircle,
  UserCirclePlus,
  UserFocus,
  Vibrate,
} from "phosphor-react-native";
import { SegmentedControl } from "@/src/components/SegmentedControl";
import { defaultAvatar, renderScene } from "@/src/pixel/scene";
import { usePremium } from "@/src/premium/usePremium";
import { handleFor } from "@/src/profile/profileModel";
import { useSettingsStore, type Settings } from "@/src/state/useSettingsStore";
import { useSessionStore, type Frequency } from "@state/useSessionStore";
import { Caption, FrameScreen, Inset, Paper, Row, frame } from "@/src/ui/frame";
import { Appear, haptic } from "@/src/ui/motion";
import { APP_NAME } from "@/src/brand";
import { backendEnabled } from "@/src/services/supabase";

const FREQUENCIES: { key: Frequency; label: string }[] = [
  { key: "daily", label: "Her gün" },
  { key: "every3days", label: "3 günde bir" },
  { key: "weekly", label: "Haftalık" },
];

const REQUESTS_FROM: { key: Settings["requestsFrom"]; label: string }[] = [
  { key: "everyone", label: "Herkes" },
  { key: "mutuals", label: "Ortak arkadaş" },
  { key: "nobody", label: "Kimse" },
];

const TRACK_OFF = "#D3D2CF";

type BoolKey = {
  [K in keyof Settings]: Settings[K] extends boolean ? K : never;
}[keyof Settings];

function Toggle({ k, label }: { k: BoolKey; label: string }) {
  const value = useSettingsStore((st) => st[k]);
  const set = useSettingsStore((st) => st.set);
  return (
    <Switch
      accessibilityLabel={label}
      value={value}
      onValueChange={(v) => {
        set(k, v);
        haptic("select");
      }}
      trackColor={{ true: frame.accentDeep, false: TRACK_OFF }}
      thumbColor={value ? frame.accent : "#FFFFFF"}
      ios_backgroundColor={TRACK_OFF}
      // react-native-web colours the "on" thumb separately.
      {...({ activeThumbColor: frame.accent } as object)}
    />
  );
}

function confirmSignOut(onConfirm: () => void) {
  const title = "Çıkış yapılsın mı?";
  const body = "Görevlerin ve karelerin bu telefonda kalır.";
  if (Platform.OS === "web") {
    if (typeof window !== "undefined" && window.confirm(`${title}\n\n${body}`)) onConfirm();
    return;
  }
  Alert.alert(title, body, [
    { text: "Vazgeç", style: "cancel" },
    { text: "Çıkış yap", style: "destructive", onPress: onConfirm },
  ]);
}

export default function SettingsScreen() {
  const {
    profileName,
    handle,
    pixelAvatar,
    generationFrequency,
    setGenerationFrequency,
    signOut,
  } = useSessionStore();
  const premium = usePremium();
  const requestsFrom = useSettingsStore((st) => st.requestsFrom);
  const setSetting = useSettingsStore((st) => st.set);
  const portrait = useMemo(
    () => renderScene("day", pixelAvatar ?? defaultAvatar),
    [pixelAvatar],
  );
  const name = profileName?.trim() || "Misafir";
  const editProfile = () => router.push("/profile/edit");
  const openCharacter = () =>
    router.push({ pathname: "/(onboarding)/character", params: { from: "profile" } });
  const motionLeft = Math.max(0, premium.remaining("motionPhoto"));

  return (
    <FrameScreen title="Ayarlar" back>
      <Appear index={0}>
        <Paper style={s.paper}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${name}, profili düzenle`}
            onPress={editProfile}
          >
            {({ pressed }) => (
              <View style={[s.me, pressed && { opacity: 0.7 }]}>
                <Image source={{ uri: portrait }} style={s.portrait} />
                <View style={{ flex: 1 }}>
                  <Text style={s.name} numberOfLines={1}>
                    {name}
                  </Text>
                  <Text style={s.meSub} numberOfLines={1}>
                    @{handleFor(handle ?? "", name)} · Profili düzenle
                  </Text>
                </View>
                <View style={s.meArrow}>
                  <ArrowRight size={16} color={frame.ink} />
                </View>
              </View>
            )}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              premium.isPremium ? "Aboneliği yönet" : `${APP_NAME} Pro planlarını gör`
            }
            onPress={() => router.push("/paywall")}
          >
            {({ pressed }) => (
              <View style={[s.pro, pressed && { opacity: 0.85 }]}>
                <Crown size={20} color={frame.accent} weight="fill" />
                <View style={{ flex: 1 }}>
                  <Text style={s.proTitle}>
                    {premium.isPremium ? `${APP_NAME} Pro aktif` : `${APP_NAME} Pro`}
                  </Text>
                  <Text style={s.proSub}>
                    {premium.isPremium
                      ? `Bugün ${motionLeft} hareketli kare hakkın var`
                      : "Hareketli kareler ve tüm sanat stilleri"}
                  </Text>
                </View>
                <Text style={s.proCta}>{premium.isPremium ? "Yönet" : "Dene"}</Text>
              </View>
            )}
          </Pressable>
        </Paper>
      </Appear>

      <Appear index={1}>
        <Paper style={s.paper}>
          <Caption style={s.firstCaption}>Hesap</Caption>
          <Inset>
            <Row
              icon={PencilSimple}
              label="Profili düzenle"
              detail="Ad, kullanıcı adı, biyografi, ilgi alanları"
              onPress={editProfile}
            />
            <Row
              icon={UserFocus}
              label="Piksel karakter"
              detail="Fotoğraftan yeniden oluştur"
              onPress={openCharacter}
              last={!backendEnabled}
            />
            {backendEnabled ? (
              <>
                <Row
                  icon={UserCircle}
                  label="Hesap bağlantısı"
                  detail="Apple, Google ya da e-posta"
                  onPress={() => router.push("/account" as Href)}
                />
                <Row
                  icon={UserPlus}
                  label="Arkadaş davet et"
                  detail="Link ya da kodla"
                  onPress={() => router.push("/invite")}
                />
                <Row
                  icon={Ticket}
                  label="Davet kodu gir"
                  onPress={() => router.push("/invite")}
                  last
                />
              </>
            ) : null}
          </Inset>

          <Caption style={s.caption}>Gizlilik</Caption>
          <Inset>
            <Row
              icon={Eye}
              label="Keşfette görün"
              detail="Kapalıyken paylaşımların harita ve akışta çıkmaz"
              trailing={<Toggle k="discoverable" label="Keşfette görün" />}
              last
            />
          </Inset>
          <Text style={s.groupLabel}>Arkadaşlık isteği gönderebilir</Text>
          <SegmentedControl
            segments={REQUESTS_FROM}
            activeKey={requestsFrom}
            onSelect={(key) => setSetting("requestsFrom", key as Settings["requestsFrom"])}
          />

          <Caption style={s.caption}>Bildirimler</Caption>
          <Inset>
            <Row
              icon={BellRinging}
              label="Görev hatırlatmaları"
              trailing={<Toggle k="notifyReminders" label="Görev hatırlatmaları" />}
            />
            <Row
              icon={UserCirclePlus}
              label="Arkadaşlık istekleri"
              trailing={<Toggle k="notifyRequests" label="Arkadaşlık isteği bildirimleri" />}
            />
            <Row
              icon={ChatCircleDots}
              label="Mesajlar"
              trailing={<Toggle k="notifyMessages" label="Mesaj bildirimleri" />}
            />
            <Row
              icon={Bell}
              label="Bildirim izni"
              onPress={() => router.push("/(onboarding)/notifications")}
              last
            />
          </Inset>

          <Caption style={s.caption}>Kare üretimi</Caption>
          <SegmentedControl
            segments={FREQUENCIES}
            activeKey={generationFrequency}
            onSelect={(key) => setGenerationFrequency(key as Frequency)}
          />

          <Caption style={s.caption}>Uygulama</Caption>
          <Inset>
            <Row icon={Vibrate} label="Titreşim" trailing={<Toggle k="haptics" label="Titreşim" />} />
            <Row icon={Globe} label="Dil" trailing={<Text style={s.value}>Türkçe</Text>} />
            <Row
              icon={Sparkle}
              label={`${APP_NAME} tanıtımı`}
              onPress={() => router.push("/(onboarding)/welcome")}
              last
            />
          </Inset>

          <Inset style={{ marginTop: 12 }}>
            <Row
              icon={SignOut}
              label="Çıkış yap"
              destructive
              onPress={() => confirmSignOut(signOut)}
              last
            />
          </Inset>

          <Text style={s.footer}>{APP_NAME} pilot · Veriler bu cihazda tutulur</Text>
        </Paper>
      </Appear>
    </FrameScreen>
  );
}

const s = StyleSheet.create({
  paper: { padding: 14, paddingBottom: 18, marginBottom: 10 },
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
  portrait: { width: 64, height: 64, borderRadius: 18, backgroundColor: "#B7CABD" },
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
    color: frame.accentInk,
    backgroundColor: frame.accent,
    fontWeight: "700",
    fontSize: 13,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 99,
    overflow: "hidden",
  },
  firstCaption: { marginTop: 4 },
  caption: { marginTop: 20 },
  groupLabel: { fontSize: 13, color: frame.muted, marginTop: 12, marginBottom: 8, marginLeft: 4 },
  value: { fontSize: 15, color: frame.muted },
  footer: { textAlign: "center", fontSize: 12, color: frame.faint, marginTop: 16 },
});
