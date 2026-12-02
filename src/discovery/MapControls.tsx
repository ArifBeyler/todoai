import {
  Image,
  Pressable,
  ScrollView,
  useWindowDimensions,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ArrowLeft, X, Check, UserPlus, MapPin, Plus } from "phosphor-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  FadeIn,
  SlideInDown,
  ReduceMotion,
} from "react-native-reanimated";
import { router } from "expo-router";
import { showSamples, useDiscoverFrames, type SharedFrame } from "@/src/discovery/frames";
import { useFriendRequest } from "@/src/discovery/useFriendRequest";
import { TAB_BAR_HEIGHT } from "@/src/components/CustomTabBar";

function PersonCard({
  frame,
  close,
}: {
  frame: SharedFrame;
  close: () => void;
}) {
  const { sent, loading, failed, submit } = useFriendRequest(frame.id);
  const { height, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const maxHeight = height - insets.top - insets.bottom - 88;
  return (
    <Animated.View
      testID="discover-person-card"
      style={[s.card, { maxHeight }]}
      entering={SlideInDown.duration(290).reduceMotion(ReduceMotion.System)}
    >
      <ScrollView
        bounces={false}
        style={s.content}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            s.hero,
            { height: Math.min(width * 0.58, height * 0.27, 265) },
          ]}
        >
          <Image
            source={{ uri: frame.image }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            accessibilityLabel={frame.name + " adlı kişinin etkinlik görseli"}
          />
          <View style={s.location}>
            <MapPin size={15} color="white" />
            <Text style={s.locationText}>{frame.area} · Kadıköy</Text>
          </View>
        </View>
        <View style={s.copy}>
          <Text style={s.name}>{frame.name}</Text>
          <Text accessibilityRole="header" style={s.activity}>
            {frame.activity}
          </Text>
        </View>
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Kareyi kapat"
        onPress={close}
        style={s.close}
      >
        <X size={19} color="white" />
      </Pressable>
      {frame.own ? (
        <View style={[s.cta, s.sent]}>
          <Check size={18} color="#365C48" />
          <Text style={[s.ctaText, s.sentText]}>Senin paylaşımın</Text>
        </View>
      ) : (
      <Pressable
        disabled={sent || loading}
        accessibilityRole="button"
        accessibilityState={{ disabled: sent || loading }}
        onPress={submit}
        style={[s.cta, sent && s.sent]}
      >
        {sent ? (
          <Check size={18} color="#365C48" />
        ) : (
          <UserPlus size={19} color="white" />
        )}
        <Text
          accessibilityLiveRegion="polite"
          style={[s.ctaText, sent && s.sentText]}
        >
          {sent
            ? "İstek bekliyor"
            : failed
              ? "Tekrar dene"
              : loading
                ? "Yükleniyor…"
                : "Arkadaşlık isteği gönder"}
        </Text>
      </Pressable>
      )}
    </Animated.View>
  );
}

export function MapControls({
  selected,
  setSelected,
  onClose,
}: {
  selected?: string;
  setSelected: (id?: string) => void;
  onClose: () => void;
}) {
  const inset = useSafeAreaInsets();
  const frames = useDiscoverFrames();
  const frame = frames.find((f) => f.id === selected);
  return (
    <Animated.View
      pointerEvents="box-none"
      style={StyleSheet.absoluteFill}
      entering={FadeIn.delay(120)
        .duration(170)
        .reduceMotion(ReduceMotion.System)}
    >
      <View pointerEvents="box-none" style={[s.top, { top: inset.top + 8 }]}>
        <View style={s.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Haritayı küçült"
            onPress={onClose}
            style={s.icon}
          >
            <ArrowLeft size={22} color="white" />
          </Pressable>
          <View>
            <Text accessibilityRole="header" style={s.heading}>
              Kadıköy
            </Text>
            <Text style={s.sub}>Harita · Yakındaki kareler</Text>
          </View>
        </View>
      </View>
      <View
        style={[
          s.bottom,
          { bottom: Math.max(12, inset.bottom + 3) + TAB_BAR_HEIGHT + 8 },
        ]}
        pointerEvents="box-none"
      >
        {frame ? (
          <PersonCard
            key={frame.id}
            frame={frame}
            close={() => setSelected(undefined)}
          />
        ) : (
          <View style={s.tray}>
            <View style={s.trayHead}>
              <Text style={s.trayTitle}>Kadıköy’deki kareler</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Keşfet’te paylaş"
                onPress={() =>
                  router.push({ pathname: "/story/new", params: { kind: "explore" } })
                }
                hitSlop={8}
                style={s.share}
              >
                <Plus size={14} color="white" weight="bold" />
                <Text style={s.shareText}>Paylaş</Text>
              </Pressable>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.choices}
            >
              {frames.map((f) => (
                <Pressable
                  key={f.id}
                  onPress={() => setSelected(f.id)}
                  accessibilityRole="button"
                  accessibilityLabel={f.name + " adlı kişinin karesini aç"}
                  style={s.choice}
                >
                  <Image source={{ uri: f.image }} style={s.thumb} />
                  <Text style={s.choiceText}>{f.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
            {!showSamples && !frames.some((f) => !f.own) ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Haritada henüz kimse yok. Arkadaş davet et"
                onPress={() => router.push("/invite")}
                style={s.invite}
              >
                <UserPlus size={18} color="white" />
                <Text style={s.inviteText}>Arkadaşını davet et</Text>
              </Pressable>
            ) : null}
          </View>
        )}
      </View>
    </Animated.View>
  );
}
const s = StyleSheet.create({
  top: { position: "absolute", left: 16 },
  header: {
    backgroundColor: "#141619",
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    boxShadow: "0px 2px 12px rgba(32,28,43,.12)",
  },
  icon: { backgroundColor: "#303236", padding: 11, borderRadius: 12 },
  heading: {
    fontWeight: "700",
    fontSize: 21,
    color: "#FFFFFF",
    letterSpacing: -0.6,
  },
  sub: { fontSize: 12, color: "#CDD0D2", marginTop: 2 },
  bottom: {
    position: "absolute",
    left: 7,
    right: 7,

    maxWidth: 470,
    alignSelf: "center",
    marginHorizontal: "auto",
  },
  tray: { backgroundColor: "#EEEDEC", padding: 14, borderRadius: 26, gap: 9 },
  trayTitle: { fontSize: 15, fontWeight: "700", color: "#26232D" },
  trayHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  share: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: "#15171A",
  },
  shareText: { color: "white", fontSize: 13, fontWeight: "600" },
  choices: { flexDirection: "row", gap: 7 },
  invite: {
    minHeight: 46,
    borderRadius: 23,
    backgroundColor: "#151619",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  inviteText: { fontWeight: "700", color: "white", fontSize: 15 },
  choice: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    flexDirection: "row",
    gap: 5,
    backgroundColor: "#DDDEDC",
    borderRadius: 10,
    paddingHorizontal: 5,
  },
  thumb: { width: 32, height: 32, borderRadius: 7 },
  choiceText: { fontSize: 13, fontWeight: "600", color: "#343537" },
  card: {
    backgroundColor: "#EEEDEC",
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
  copy: {
    paddingHorizontal: 14,
    paddingTop: 13,
    paddingBottom: 14,
    alignItems: "center",
    gap: 3,
  },
  name: { fontSize: 14, fontWeight: "600", color: "#56585B" },
  activity: {
    fontSize: 22,
    letterSpacing: -0.65,
    fontWeight: "600",
    textAlign: "center",
    color: "#17181A",
  },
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
  cta: {
    minHeight: 46,
    borderRadius: 24,
    backgroundColor: "#151619",
    marginHorizontal: 9,
    marginBottom: 9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  ctaText: { fontWeight: "700", color: "white", fontSize: 15 },
  sent: { backgroundColor: "#E2EFE6" },
  sentText: { color: "#365C48" },
});
