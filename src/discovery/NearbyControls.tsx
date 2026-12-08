import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { useMutation } from "@tanstack/react-query";
import { useAccount } from "@/src/social/account";
import { dmError, openMapThread } from "@/src/messages/direct";
import { IntroControls } from "@/src/social/IntroControls";
import { useMapRequests, type IntroAction } from "@/src/social/introductions";
// "Yakındakiler" inside the map tray: the explicit visibility switch, honest
// states (no account, age, permission, empty, daily limit) and the people the
// server revealed today. Cards show a pixel portrait, a name and an area —
// never a photo, a distance or a point. Introductions use the daily card token.
import { router } from "expo-router";
import {
  ArrowClockwise,
  MapPin,
  UsersThree,
  X,
} from "phosphor-react-native";
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import type { ReactNode } from "react";
import Animated, { FadeInDown, ReduceMotion, SlideInDown } from "react-native-reanimated";
import { profileDetailHref } from "@/src/profile/profileModel";
import {
  NEARBY_ERROR_TEXT,
  personSelection,
  useNearbyVisibility,
  type NearbyArea,
  type NearbyPerson,
  type NearbySnapshot,
} from "./nearby";

const INK = "#151619";
const PAPER = "#EEEDEC";
const CHIP = "#DDDEDC";
const MUTED = "#56585B";
const LIME = "#C6F36B";
const OK_BG = "#E2EFE6";
const OK_INK = "#365C48";

const AREA_TEXT = "Yaklaşık bölge · ~5 km";

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  useUiLanguage();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={s.action}>
      <Text style={s.actionText}>{label}</Text>
    </Pressable>
  );
}

function Note({ children }: { children: string }) {
  useUiLanguage();
  return (
    <Text accessibilityLiveRegion="polite" style={s.note}>
      {children}
    </Text>
  );
}

/** The tray section. `snapshot` undefined = still loading. */
export function NearbyPanel({
  snapshot,
  loading,
  fetching,
  failed,
  refresh,
  onSelect,
}: {
  snapshot: NearbySnapshot | undefined;
  loading: boolean;
  fetching: boolean;
  failed: boolean;
  refresh: () => void;
  onSelect: (id: string) => void;
}) {
  useUiLanguage();
  const { turnOn, turnOff, busy, error } = useNearbyVisibility(snapshot);
  const state = snapshot?.state;
  const canToggle = state === "ok" || state === "not_visible";
  const visible = state === "ok";

  let body: ReactNode = null;
  if (failed && !snapshot) {
    body = (
      <>
        <Note>{uiText("Yakındakiler yüklenemedi. Bağlantını kontrol et.")}</Note>
        <Action label={uiText("Yeniden dene")} onPress={refresh} />
      </>
    );
  } else if (loading || !snapshot) {
    body = <ActivityIndicator color={INK} accessibilityLabel={uiText("Yakındakiler yükleniyor")} />;
  } else if (state === "unsupported") {
    body = <Note>{uiText("Yakındakiler bu deneme sürümünde kapalı. Gerçek kişiler yalnız hesaplı sürümde görünür.")}</Note>;
  } else if (state === "not_signed_in" || state === "not_real_account") {
    body = (
      <>
        <Note>{uiText("Yakındakileri görmek ve görünmek için hesabını Apple, Google ya da e-postayla bağla.")}</Note>
        <Action label={uiText("Hesabını bağla")} onPress={() => router.push("/account")} />
      </>
    );
  } else if (state === "age_unknown") {
    body = (
      <>
        <Note>{uiText("Yakındakiler için 18 yaşını doldurmuş olmalısın. Önce doğum tarihini ekle.")}</Note>
        <Action label={uiText("Doğum tarihini ekle")} onPress={() => router.push(profileDetailHref("birthDate"))} />
      </>
    );
  } else if (state === "underage") {
    body = <Note>{uiText("Tanışma 18 yaşını doldurduğunda açılır. Günlüğünü kullanmaya devam edebilirsin.")}</Note>;
  } else if (state === "not_visible") {
    body = (
      <Note>{uiText("Açarsan adın ve piksel karakterin, yaklaşık bölgende (~5 km) görünür olan 18 yaş ve üzeri kişilere gösterilir. Tam konumun telefondan çıkmaz; yalnız bölge gönderilir. Kayıtlı bölgen yoksa açınca bir kez yaklaşık konum izni istenir. İstediğin an kapatabilirsin.")}</Note>
    );
  } else if (snapshot.people.length === 0) {
    body = (
      <Note>
        {snapshot.used >= snapshot.limit
          ? uiText("Bugünkü 5 kişilik hakkın doldu. Yarın yeni kişiler görebilirsin.")
          : uiText("Bölgende şu an görünür kimse yok. Daha sonra yeniden bak.")}
      </Note>
    );
  } else {
    body = (
      <>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.people}>
          {snapshot.people.map((p, index) => (
            <Animated.View key={p.key} entering={FadeInDown.delay(440 + Math.min(index, 5) * 65).duration(260).reduceMotion(ReduceMotion.System)}>
            <Pressable
              onPress={() => onSelect(personSelection(p))}
              accessibilityRole="button"
              accessibilityLabel={uiText("{{v1}}, yakınında. Kartı aç", [p.name])}
              style={s.chip}
            >
              <Image source={{ uri: p.image }} style={s.thumb} />
              <Text style={s.chipText} numberOfLines={1}>
                {p.name}
              </Text>
            </Pressable>
            </Animated.View>
          ))}
        </ScrollView>
        <Text style={s.quota}>{uiText("Bugün") + " "}{snapshot.used}/{snapshot.limit}{" " + uiText("kişi gösterildi")}{snapshot.people.length < snapshot.used ? " " + uiText("· bazıları artık görünmüyor") : ""}
        </Text>
      </>
    );
  }

  return (
    <View style={s.panel}>
      <View style={s.head}>
        <UsersThree size={18} color={INK} weight="bold" />
        <Text accessibilityRole="header" style={s.title}>{uiText("Yakındakiler")}</Text>
        {visible ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={uiText("Yakındakileri yenile")}
            disabled={fetching}
            onPress={refresh}
            hitSlop={8}
            style={s.iconButton}
          >
            {fetching ? (
              <ActivityIndicator size="small" color={INK} />
            ) : (
              <ArrowClockwise size={16} color={INK} weight="bold" />
            )}
          </Pressable>
        ) : null}
        {canToggle ? (
          <Switch
            accessibilityLabel={uiText("Yakındakilerde görün")}
            accessibilityHint={
              visible
                ? uiText("Kapatınca bölgen sunucudan silinir")
                : uiText("Açınca yaklaşık bölgen paylaşılır, gerekirse konum izni istenir")
            }
            value={visible}
            disabled={busy}
            onValueChange={(v) => (v ? turnOn() : turnOff())}
            trackColor={{ true: OK_INK, false: "#C9CACB" }}
            thumbColor="#FFFFFF"
            ios_backgroundColor="#C9CACB"
          />
        ) : null}
      </View>
      {body}
      {error ? (
        <View style={s.errorRow}>
          <Note>{NEARBY_ERROR_TEXT[error]}</Note>
          {error === "denied_settings" ? (
            <Action label={uiText("Ayarları aç")} onPress={() => void Linking.openSettings()} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function CardShell({
  label,
  close,
  children,
}: {
  label: string;
  close: () => void;
  children: ReactNode;
}) {
  useUiLanguage();
  return (
    <Animated.View
      testID="nearby-card"
      accessibilityLabel={label}
      style={s.card}
      // New selection → new key → this entrance plays; skipped with Reduce Motion.
      entering={SlideInDown.duration(260).reduceMotion(ReduceMotion.System)}
    >
      {children}
      <Pressable accessibilityRole="button" accessibilityLabel={uiText("Kartı kapat")} onPress={close} style={s.close}>
        <X size={19} color="white" />
      </Pressable>
    </Animated.View>
  );
}

export function NearbyPersonCard({ person, close, onDone }: {
  person: NearbyPerson; close: () => void; onDone: (action: IntroAction) => void;
}) {
  useUiLanguage();
  const states = useMapRequests();
  const owner = useAccount((a) => a.userId);
  const chat = useMutation({ mutationFn: async () => {
    if (owner) await openMapThread(owner, person.key);
  } });
  const state = states.data?.[person.key] ?? (person.friend ? "accepted" : undefined);
  const primary = state === "accepted" || state === "outgoing" || !states.data ? undefined
    : { label: state === "incoming" ? uiText("Tanışma isteğini kabul et") : uiText("Tanışma isteği gönder"), action: "request" as const };
  const { width, height } = useWindowDimensions();
  return (
    <CardShell label={uiText("{{v1}} kartı", [person.name])} close={close}>
      <ScrollView bounces={false} style={s.content} showsVerticalScrollIndicator={false}>
        <View style={[s.hero, { height: Math.min(width * 0.58, height * 0.27, 265) }]}>
          <Image
            source={{ uri: person.image }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            accessibilityLabel={uiText("{{v1}} adlı kişinin piksel karakteri", [person.name])}
          />
          <View style={s.location}>
            <MapPin size={15} color="white" />
            <Text style={s.locationText}>{uiText(AREA_TEXT)}</Text>
          </View>
        </View>
        <View style={s.copy}>
          <Text accessibilityRole="header" style={s.name}>
            {person.name}{person.age != null ? `, ${person.age}` : ""}
          </Text>
          <Text style={s.sub}>{uiText("Yakındakilerde görünmeyi seçti")}</Text>
        </View>
        <View style={s.controls}>
          {state === "accepted" ? <Action label={chat.isPending ? uiText("Sohbet açılıyor…") : uiText("Mesaj gönder")}
            onPress={() => { if (!chat.isPending) chat.mutate(); }} /> : null}
          {chat.isError ? <Note>{dmError(chat.error)}</Note> : null}
          <IntroControls name={person.name} target={{ kind: "map", id: person.key }} primary={primary}
            status={state === "accepted" ? uiText("Arkadaşın") : state === "outgoing" ? uiText("İstek gönderildi") : undefined}
            onDone={onDone} />
          {states.isError ? <Action label={uiText("İstek durumunu yeniden yükle")} onPress={() => void states.refetch()} /> : null}
        </View>
      </ScrollView>
    </CardShell>
  );
}

export function NearbyAreaCard({
  area,
  close,
  onSelect,
}: {
  area: NearbyArea;
  close: () => void;
  onSelect: (id: string) => void;
}) {
  useUiLanguage();
  return (
    <CardShell label={uiText("Bölge kartı")} close={close}>
      <View style={s.areaHead}>
        <Text accessibilityRole="header" style={s.title}>{uiText("Bu bölgede") + " "}{area.people.length}{" " + uiText("kişi")}</Text>
        <Text style={s.sub}>{uiText(AREA_TEXT)}</Text>
      </View>
      <ScrollView bounces={false} contentContainerStyle={s.areaList}>
        {area.people.map((p) => (
          <Pressable
            key={p.key}
            onPress={() => onSelect(personSelection(p))}
            accessibilityRole="button"
            accessibilityLabel={uiText("{{v1}} kartını aç", [p.name])}
            style={s.areaRow}
          >
            <Image source={{ uri: p.image }} style={s.areaThumb} />
            <Text style={s.chipText} numberOfLines={1}>
              {p.name}
            </Text>
            {p.friend ? <Text style={s.badge}>{uiText("Arkadaşın")}</Text> : null}
          </Pressable>
        ))}
      </ScrollView>
    </CardShell>
  );
}

const s = StyleSheet.create({
  panel: { gap: 8, paddingTop: 2 },
  head: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 32 },
  title: { flex: 1, fontSize: 15, fontWeight: "700", color: "#26232D" },
  iconButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: CHIP,
  },
  note: { fontSize: 13, lineHeight: 18, color: MUTED },
  errorRow: { gap: 6 },
  action: {
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: INK,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  actionText: { color: "white", fontWeight: "700", fontSize: 14 },
  people: { flexDirection: "row", gap: 7 },
  chip: {
    minHeight: 48,
    maxWidth: 160,
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    backgroundColor: CHIP,
    borderRadius: 10,
    paddingHorizontal: 6,
  },
  thumb: { width: 32, height: 32, borderRadius: 7, borderWidth: 2, borderColor: LIME },
  chipText: { flexShrink: 1, fontSize: 13, fontWeight: "600", color: "#343537" },
  quota: { fontSize: 12, color: MUTED },
  card: { maxHeight: "100%",
    backgroundColor: PAPER,
    borderRadius: 32,
    padding: 5,
    boxShadow: "0px 6px 24px rgba(13,15,19,.20)",
  },
  content: { flexGrow: 0, flexShrink: 1 },
  hero: { borderRadius: 28, overflow: "hidden", backgroundColor: "#C2D2C5" },
  location: {
    position: "absolute",
    bottom: 12,
    left: 12,
    backgroundColor: "rgba(18,20,22,.85)",
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  locationText: { color: "white", fontSize: 12, fontWeight: "600" },
  copy: { paddingHorizontal: 14, paddingTop: 13, paddingBottom: 10, alignItems: "center", gap: 3 },
  name: { fontSize: 22, letterSpacing: -0.65, fontWeight: "600", color: "#17181A", textAlign: "center" },
  sub: { fontSize: 13, color: MUTED },
  controls: { paddingHorizontal: 12, paddingBottom: 9 },
  close: {
    position: "absolute",
    right: 12,
    top: 12,
    height: 44,
    width: 44,
    borderRadius: 22,
    backgroundColor: "rgba(17,19,21,.85)",
    alignItems: "center",
    justifyContent: "center",
  },
  areaHead: { paddingHorizontal: 14, paddingTop: 16, paddingRight: 64, gap: 2 },
  areaList: { padding: 9, gap: 6 },
  areaRow: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: CHIP,
    borderRadius: 14,
    paddingHorizontal: 8,
  },
  areaThumb: { width: 38, height: 38, borderRadius: 9, borderWidth: 2, borderColor: LIME },
  badge: {
    marginLeft: "auto",
    fontSize: 12,
    fontWeight: "700",
    color: OK_INK,
    backgroundColor: OK_BG,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    overflow: "hidden",
  },
});
