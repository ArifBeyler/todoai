import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { LanguageSetting } from "@/src/i18n/LanguageSetting";
import { ageOnDate } from "@/src/profile/birthDate";
import { MessagePushSetting } from "@/src/notifications/MessagePushSetting";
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
  Crown,
  Eye,
  Globe,
  PencilSimple,
  Prohibit,
  SignOut,
  Sparkle,
  Ticket,
  UserPlus,
  UserCircle,
  UserCirclePlus,
  UserFocus,
  Vibrate,
} from "phosphor-react-native";
import { RequestPreference } from "@/src/social/RequestPreference";
import { WidgetGiftSetting } from "@/src/together/WidgetGiftPanel";
import { SegmentedControl } from "@/src/components/SegmentedControl";
import { defaultAvatar, renderScene } from "@/src/pixel/scene";
import { usePremium } from "@/src/premium/usePremium";
import { handleFor } from "@/src/profile/profileModel";
import { useSettingsStore, type Settings } from "@/src/state/useSettingsStore";
import { useSessionStore, type Frequency } from "@state/useSessionStore";
import { Caption, FrameScreen, Inset, Paper, Row, frame } from "@/src/ui/frame";
import { Appear, haptic } from "@/src/ui/motion";
import { APP_NAME } from "@/src/brand";
import { backendEnabled, visualGenerationEnabled } from "@/src/services/supabase";
import { useAccount } from "@/src/social/account";
import { useProfileOwner } from "@/src/social/appleAccount";
import { signOutToGuest } from "@/src/hooks/useAuth";

const FREQUENCIES: { key: Frequency; label: string }[] = [
  { key: "daily", get label() { return uiText("Her gün"); } },
  { key: "every3days", get label() { return uiText("3 günde bir"); } },
  { key: "weekly", get label() { return uiText("Haftalık"); } },
];

const TRACK_OFF = "#D3D2CF";

type BoolKey = {
  [K in keyof Settings]: Settings[K] extends boolean ? K : never;
}[keyof Settings];

function Toggle({ k, label }: { k: BoolKey; label: string }) {
  useUiLanguage();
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

function notify(title: string, body: string) {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined") window.alert(`${title}\n\n${body}`);
    return;
  }
  Alert.alert(title, body);
}

function confirmSignOut(onConfirm: () => void) {
  const title = uiText("Çıkış yapılsın mı?");
  const body = backendEnabled
    ? uiText("Bu telefondaki profil bilgilerin silinir ve misafir olarak yeniden başlarsın. Hesabına sonra tekrar giriş yapabilirsin.")
    : uiText("Bu telefondaki profil bilgilerin silinir ve baştan başlarsın.");
  if (Platform.OS === "web") {
    if (typeof window !== "undefined" && window.confirm(`${title}\n\n${body}`)) onConfirm();
    return;
  }
  Alert.alert(title, body, [
    { text: uiText("Vazgeç"), style: "cancel" },
    { text: uiText("Çıkış yap"), style: "destructive", onPress: onConfirm },
  ]);
}

async function runSignOut() {
  const result = await signOutToGuest();
  if (result === "signed_out") router.replace("/auth");
  if (result === "error") {
    notify(uiText("Çıkış yapılamadı"), uiText("Bağlantını kontrol edip tekrar dene. Hesabın ve bilgilerin değişmedi."));
  }
}

export default function SettingsScreen() {
  useUiLanguage();
  const {
    profileName,
    handle,
    pixelAvatar,
    generationFrequency,
    setGenerationFrequency,
  } = useSessionStore();
  const age = ageOnDate(useSessionStore(s => s.birthDate));
  const premium = usePremium();
  const userId = useAccount((a) => a.userId);
  const isAnonymous = useAccount((a) => a.isAnonymous);
  const owner = useProfileOwner((o) => o.owner);
  const pending = backendEnabled && !!userId && !isAnonymous && owner !== userId;
  const portrait = useMemo(
    () => renderScene("day", pending ? defaultAvatar : (pixelAvatar ?? defaultAvatar)),
    [pending, pixelAvatar],
  );
  const name = pending ? uiText("Profilin hazırlanıyor") : profileName?.trim() || uiText("Misafir");
  const editProfile = () => router.push("/profile/edit");
  const openCharacter = () =>
    router.push({ pathname: "/(onboarding)/character", params: { from: "profile" } });
  const motionLeft = Math.max(0, premium.remaining("motionPhoto"));

  return (
    <FrameScreen title={uiText("Ayarlar")} back>
      <Appear index={0}>
        <Paper style={s.paper}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={uiText("{{v1}}, profili düzenle", [name])}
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
                    {pending ? uiText("Profili düzenle") : "@" + handleFor(handle ?? "", name) + " " + uiText("· Profili düzenle")}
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
              premium.isPremium ? uiText("Aboneliği yönet") : uiText("{{v1}} Pro planlarını gör", [APP_NAME])
            }
            onPress={() => router.push("/paywall")}
          >
            {({ pressed }) => (
              <View style={[s.pro, pressed && { opacity: 0.85 }]}>
                <Crown size={20} color={frame.accent} weight="fill" />
                <View style={{ flex: 1 }}>
                  <Text style={s.proTitle}>
                    {premium.isPremium ? uiText("{{v1}} Pro aktif", [APP_NAME]) : `${APP_NAME} Pro`}
                  </Text>
                  <Text style={s.proSub}>
                    {premium.isPremium
                      ? uiText("Bugün {{v1}} hareketli kare hakkın var", [motionLeft])
                      : uiText("Hareketli kareler ve tüm sanat stilleri")}
                  </Text>
                </View>
                <Text style={s.proCta}>{premium.isPremium ? uiText("Yönet") : uiText("Dene")}</Text>
              </View>
            )}
          </Pressable>
        </Paper>
      </Appear>

      <Appear index={1}>
        <Paper style={s.paper}>
          <Caption style={s.firstCaption}>{uiText("Hesap")}</Caption>
          <Inset>
            <Row
              icon={PencilSimple}
              label={uiText("Profili düzenle")}
              detail={uiText("Ad, kullanıcı adı, biyografi, ilgi alanları")}
              onPress={editProfile}
              last={!visualGenerationEnabled && !backendEnabled}
            />
            {visualGenerationEnabled && <>
              <Row icon={UserFocus} label={uiText("Stil stüdyosu")} detail={uiText("Profil portren ve paylaştığın fotoğraflar")} onPress={() => router.push({ pathname: "/(onboarding)/style", params: { from: "settings" } })} />
              <Row icon={UserFocus} label={uiText("Piksel karakter")} detail={uiText("Fotoğraftan yeniden oluştur")}
                onPress={openCharacter} last={!backendEnabled} />
            </>}
            {backendEnabled ? (
              <>
                <Row
                  icon={UserCircle}
                  label={uiText("Hesap bağlantısı")}
                  detail={uiText("Apple, Google ya da e-posta")}
                  onPress={() => router.push("/account" as Href)}
                />
                <Row
                  icon={UserPlus}
                  label={uiText("Arkadaş davet et")}
                  detail={uiText("Link ya da kodla")}
                  onPress={() => router.push("/invite")}
                />
                <Row
                  icon={Ticket}
                  label={uiText("Davet kodu gir")}
                  onPress={() => router.push("/invite")}
                  last
                />
              </>
            ) : null}
          </Inset>

          <Caption style={s.caption}>{uiText("Gizlilik")}</Caption>
          <Inset>
            <Row
              icon={Eye}
              label={uiText("Keşfette görün")}
              detail={uiText("Kapalıyken paylaşımların harita ve akışta çıkmaz")}
              trailing={<Toggle k="discoverable" label={uiText("Keşfette görün")} />}
              last={!backendEnabled}
            />
            {backendEnabled && userId && !isAnonymous && !pending && age !== null && age >= 18 ? (
              <Row icon={UserFocus} label={uiText("Crush tercihleri")} detail={uiText("Kimlerle tanışmak istersin?")}
                onPress={() => router.push("/(onboarding)/matching?from=settings" as Href)} />
            ) : null}
            <WidgetGiftSetting last />
          </Inset>
          <Text style={s.groupLabel}>{uiText("Arkadaşlık isteği gönderebilir")}</Text>
          <RequestPreference />

          <Caption style={s.caption}>{uiText("Bildirimler")}</Caption>
          <Inset>
            <Row
              icon={BellRinging}
              label={uiText("Görev hatırlatmaları")}
              trailing={<Toggle k="notifyReminders" label={uiText("Görev hatırlatmaları")} />}
            />
            <Row
              icon={UserCirclePlus}
              label={uiText("Arkadaşlık istekleri")}
              trailing={<Toggle k="notifyRequests" label={uiText("Arkadaşlık isteği bildirimleri")} />}
            />
            <MessagePushSetting />
            <Row
              icon={Bell}
              label={uiText("Bildirim tercihleri")}
              onPress={() =>
                router.push("/notification-settings")
              }
              last
            />
          </Inset>

          {visualGenerationEnabled && <>
            <Caption style={s.caption}>{uiText("Kare üretimi")}</Caption>
            <SegmentedControl segments={FREQUENCIES} activeKey={generationFrequency}
              onSelect={(key) => setGenerationFrequency(key as Frequency)} />
          </>}

          <Caption style={s.caption}>{uiText("Uygulama")}</Caption>
          <Inset>
            <Row icon={UserCircle} label={uiText("Hesap kurtarma")} onPress={() => router.push("/account-help")} />
            <Row icon={Prohibit} label={uiText("Engellenenler")} onPress={() => router.push("/blocked" as Href)} />
            <Row icon={Vibrate} label={uiText("Titreşim")} trailing={<Toggle k="haptics" label={uiText("Titreşim")} />} />
            <LanguageSetting />
            <Row
              icon={Sparkle}
              label={uiText("{{v1}} tanıtımı", [APP_NAME])}
              onPress={() => router.push("/(onboarding)/welcome")}
              last
            />
          </Inset>

          <Inset style={{ marginTop: 12 }}>
            <Row
              icon={SignOut}
              label={uiText("Çıkış yap")}
              destructive
              onPress={() => confirmSignOut(runSignOut)}
              last
            />
          </Inset>

          <Text style={s.footer}>
            {APP_NAME} pilot ·{" "}
            {backendEnabled
              ? uiText("Profilin hesabınla eşitlenir")
              : uiText("Veriler bu cihazda tutulur")}
          </Text>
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
