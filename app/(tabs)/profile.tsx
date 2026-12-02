import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import {
  Crown,
  Gear,
  MapPin,
  PencilSimple,
  Sparkle,
} from "phosphor-react-native";
import { useMemo } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSessionStore } from "@state/useSessionStore";
import { useTodoStore } from "@state/useTodoStore";
import { kadikoyFrames } from "@/src/discovery/frames";
import { defaultAvatar, renderScene, sceneFor, type Scene } from "@/src/pixel/scene";
import { frame, TAB_SCROLL_PADDING } from "@/src/ui/frame";


const SAMPLE_FRAMES: { id: string; title: string; scene: Scene }[] = [
  { id: "s-walk", title: "Köpeğimle yürüyüş", scene: "walk" },
  { id: "s-read", title: "Kitap molası", scene: "read" },
  { id: "s-feed", title: "Mahallenin kedileri", scene: "feed" },
  { id: "s-bed", title: "Yatağımı topladım", scene: "bed" },
];

function handleFor(name: string) {
  const slug = name
    .toLocaleLowerCase("tr")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ı/g, "i")
    .replace(/[^a-z0-9]+/g, "");
  return "@" + (slug || "misafir");
}

function GlassButton({
  icon: I,
  label,
  onPress,
}: {
  icon: typeof Gear;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={onPress}>
      <View style={s.glassButton}>
        <I size={20} color="white" weight="bold" />
      </View>
    </Pressable>
  );
}

function InfoChip({ icon: I, label }: { icon: typeof Gear; label: string }) {
  return (
    <View style={s.infoChip}>
      <I size={14} color="white" weight="fill" />
      <Text style={s.infoChipText}>{label}</Text>
    </View>
  );
}

function Stack({ images, extra }: { images: string[]; extra?: number }) {
  return (
    <View style={s.stack}>
      {images.map((uri, i) => (
        <Image
          key={uri + i}
          source={{ uri }}
          style={[s.stackItem, { marginLeft: i === 0 ? 0 : -14, zIndex: 10 - i }]}
        />
      ))}
      {extra ? (
        <View style={[s.stackItem, s.stackMore, { marginLeft: -14 }]}>
          <Text style={s.stackMoreText}>+{extra}</Text>
        </View>
      ) : null}
    </View>
  );
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { profileName, isPremium, pixelAvatar } = useSessionStore();
  const todos = useTodoStore((st) => st.todos);
  const avatar = pixelAvatar ?? defaultAvatar;
  const name = profileName?.trim() || "Misafir";

  const done = useMemo(
    () =>
      todos
        .filter((t) => t.isCompleted)
        .sort((a, b) =>
          (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt),
        ),
    [todos],
  );

  const images = useMemo(() => {
    const cache = new Map<Scene, string>();
    const get = (scene: Scene) => {
      if (!cache.has(scene)) cache.set(scene, renderScene(scene, avatar));
      return cache.get(scene)!;
    };
    return {
      hero: get("walk"),
      portrait: get("day"),
      read: get("read"),
      feed: get("feed"),
      get,
    };
  }, [avatar]);

  const grid = (done.length
    ? done.map((t) => ({
        id: t.id,
        title: t.title,
        scene: sceneFor(t.title),
        date: t.completedAt ?? t.createdAt,
        real: true,
      }))
    : SAMPLE_FRAMES.map((f) => ({ ...f, date: undefined, real: false }))
  ).slice(0, 12);


  const tile = (width - 12 - 6) / 2;
  const editCharacter = () =>
    router.push({ pathname: "/(onboarding)/photo", params: { from: "profile" } });

  return (
    <View style={s.screen}>
      <StatusBar style="light" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: TAB_SCROLL_PADDING }}
      >
        {/* Hero: blurred own scene behind the identity, like a cover photo */}
        <View style={[s.hero, { paddingTop: insets.top + 8 }]}>
          <Image
            source={{ uri: images.hero }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            blurRadius={22}
          />
          <LinearGradient
            pointerEvents="none"
            colors={["rgba(13,15,19,0.15)", "rgba(13,15,19,0.05)", "rgba(13,15,19,0.55)"]}
            style={StyleSheet.absoluteFill}
          />

          <View style={s.topBar}>
            <GlassButton icon={PencilSimple} label="Karakterimi düzenle" onPress={editCharacter} />
            <GlassButton icon={Gear} label="Ayarlar" onPress={() => router.push("/settings")} />
          </View>

          <View style={s.portraitWrap}>
            <View style={s.portraitRing}>
              <Image source={{ uri: images.portrait }} style={s.portrait} resizeMode="cover" />
            </View>
            {/* Pixel stickers */}
            <View style={[s.sticker, s.stickerLeft]}>
              <Image source={{ uri: images.read }} style={s.stickerImage} />
            </View>
            <View style={[s.sticker, s.stickerRight]}>
              <Image source={{ uri: images.feed }} style={s.stickerImage} />
            </View>
            <View style={s.sparkle}>
              <Sparkle size={30} color="#F2C14E" weight="fill" />
            </View>
          </View>

          <Text style={s.name} accessibilityRole="header">
            {name}
          </Text>
          <Text style={s.handle}>{handleFor(name)}</Text>

          <View style={s.chips}>
            <InfoChip icon={MapPin} label="Kadıköy" />
            <InfoChip icon={Crown} label={isPremium ? "Pro" : "Ücretsiz"} />
          </View>

          <View style={s.glass}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Arkadaşlar, Keşfet haritasını aç"
              style={s.glassCell}
              onPress={() => router.navigate("/(tabs)/explore")}
            >
              <Stack images={kadikoyFrames.map((f) => f.image)} />
              <Text style={s.glassLabel}>Arkadaşlar</Text>
            </Pressable>
            <View style={s.glassDivider} />
            <View style={s.glassCell} accessible accessibilityLabel={done.length ? `${done.length} kare` : "Kareler"}>
              <Stack
                images={grid.slice(0, 3).map((g) => images.get(g.scene))}
                extra={done.length > 3 ? done.length - 3 : undefined}
              />
              <Text style={s.glassLabel}>
                {done.length ? `${done.length} kare` : "Kareler"}
              </Text>
            </View>
          </View>
        </View>

        <Text style={[s.tabText, s.tabTextOn, s.gridTitle]} accessibilityRole="header">
          Kareler
        </Text>

        <View style={s.grid}>
            {grid.map((g) => (
              <Pressable
                key={g.id}
                accessibilityRole="button"
                accessibilityLabel={g.title + " karesi"}
                onPress={() => (g.real ? router.push(`/todo/${g.id}`) : undefined)}
              >
                <View style={[s.tile, { width: tile, height: tile * 1.18 }]}>
                  <Image
                    source={{ uri: images.get(g.scene) }}
                    style={StyleSheet.absoluteFill}
                    resizeMode="cover"
                  />
                  <LinearGradient
                    pointerEvents="none"
                    colors={["transparent", "rgba(13,15,19,0.65)"]}
                    style={s.tileShade}
                  />
                  {g.date ? (
                    <View style={s.tileBadge}>
                      <Text style={s.tileBadgeText}>
                        {new Date(g.date).toLocaleDateString("tr-TR", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </Text>
                    </View>
                  ) : null}
                  <Text style={s.tileTitle} numberOfLines={2}>
                    {g.title}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  gridTitle: { marginHorizontal: 18, marginTop: 18, marginBottom: 12 },
  screen: { flex: 1, backgroundColor: frame.canvas },
  hero: {
    overflow: "hidden",
    borderBottomLeftRadius: 38,
    borderBottomRightRadius: 38,
    paddingBottom: 14,
    paddingHorizontal: 14,
    alignItems: "center",
    backgroundColor: "#6E8F86",
  },
  topBar: {
    alignSelf: "stretch",
    flexDirection: "row",
    justifyContent: "space-between",
    zIndex: 2,
  },
  glassButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(20,22,25,0.38)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    alignItems: "center",
    justifyContent: "center",
  },
  portraitWrap: {
    marginTop: -28,
    width: 230,
    height: 200,
    alignItems: "center",
    justifyContent: "flex-start",
  },
  portraitRing: {
    width: 142,
    height: 184,
    borderRadius: 71,
    borderWidth: 4,
    borderColor: "white",
    overflow: "hidden",
    backgroundColor: "#B7CABD",
    boxShadow: "0px 10px 30px rgba(0,0,0,0.25)",
  },
  portrait: { width: "100%", height: "100%" },
  sticker: {
    position: "absolute",
    width: 58,
    height: 50,
    borderRadius: 12,
    borderWidth: 3,
    borderColor: "white",
    overflow: "hidden",
    boxShadow: "0px 6px 14px rgba(0,0,0,0.25)",
  },
  stickerLeft: { left: 6, top: 54, transform: [{ rotate: "-12deg" }] },
  stickerRight: { right: 8, bottom: 22, transform: [{ rotate: "10deg" }] },
  stickerImage: { width: "100%", height: "100%" },
  sparkle: { position: "absolute", right: 24, top: 6, transform: [{ rotate: "14deg" }] },
  name: {
    marginTop: 8,
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.8,
    color: "white",
    textShadowColor: "rgba(0,0,0,0.25)",
    textShadowRadius: 8,
  },
  handle: { fontSize: 16, color: "rgba(255,255,255,0.78)", marginTop: 1 },
  chips: {
    marginTop: 14,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    maxWidth: 330,
  },
  infoChip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: "rgba(20,22,25,0.45)",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  infoChipText: { color: "white", fontSize: 13, fontWeight: "600" },
  glass: {
    marginTop: 18,
    alignSelf: "stretch",
    flexDirection: "row",
    borderRadius: 28,
    paddingVertical: 12,
    backgroundColor: "rgba(20,22,25,0.32)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
  },
  glassCell: { flex: 1, alignItems: "center", gap: 6 },
  glassDivider: { width: 1, backgroundColor: "rgba(255,255,255,0.16)", marginVertical: 4 },
  glassLabel: { color: "rgba(255,255,255,0.82)", fontSize: 13, fontWeight: "500" },
  stack: { flexDirection: "row", alignItems: "center" },
  stackItem: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    borderColor: "white",
    backgroundColor: "#C2D2C5",
  },
  stackMore: { backgroundColor: "white", alignItems: "center", justifyContent: "center" },
  stackMoreText: { fontSize: 13, fontWeight: "700", color: frame.ink },
  tabText: { fontSize: 18, fontWeight: "600", color: "#6B6E73", letterSpacing: -0.3 },
  tabTextOn: { color: frame.onCanvas },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    paddingHorizontal: 6,
  },
  tile: {
    borderRadius: 26,
    overflow: "hidden",
    backgroundColor: "#202329",
    justifyContent: "flex-end",
  },
  tileShade: { position: "absolute", left: 0, right: 0, bottom: 0, height: "55%" },
  tileBadge: {
    position: "absolute",
    top: 10,
    right: 10,
    backgroundColor: "rgba(16,18,22,0.78)",
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  tileBadgeText: { color: "white", fontSize: 12, fontWeight: "600" },
  tileTitle: {
    color: "white",
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: -0.3,
    padding: 12,
  },
  paper: {
    backgroundColor: frame.paper,
    marginHorizontal: 6,
    borderRadius: frame.radiusPaper,
    padding: 18,
  },
});
