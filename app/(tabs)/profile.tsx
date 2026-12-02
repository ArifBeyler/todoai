// Profile: a full-height pixel portrait hero (name + age, city, interests, bio,
// round glass actions) above stats and the grid of completed frames.
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import {
  Crown,
  Fire,
  Gear,
  ImagesSquare,
  MapPin,
  PencilSimple,
  Plus,
  ShareNetwork,
  Sparkle,
  UsersThree,
} from "phosphor-react-native";
import { useMemo } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DEFAULT_CITY, useSessionStore } from "@state/useSessionStore";
import { useTodoStore } from "@state/useTodoStore";
import { kadikoyFrames, showSamples } from "@/src/discovery/frames";
import { useFriends } from "@/src/social/friends";
import { defaultAvatar, renderScene, sceneFor, type Scene } from "@/src/pixel/scene";
import { GlassChip, GlassCircle } from "@/src/profile/GlassAction";
import { ageFrom, handleFor, streakFrom } from "@/src/profile/profileModel";
import { frame, TAB_SCROLL_PADDING } from "@/src/ui/frame";
import { Appear, PressScale } from "@/src/ui/motion";

const SAMPLE_FRAMES: { id: string; title: string; scene: Scene }[] = [
  { id: "s-walk", title: "Köpeğimle yürüyüş", scene: "walk" },
  { id: "s-read", title: "Kitap molası", scene: "read" },
  { id: "s-feed", title: "Mahallenin kedileri", scene: "feed" },
  { id: "s-bed", title: "Yatağımı topladım", scene: "bed" },
];

function FriendStack({ images }: { images: string[] }) {
  return (
    <View style={s.stack}>
      {images.slice(0, 3).map((uri, i) => (
        <Image
          key={uri + i}
          source={{ uri }}
          style={[s.stackItem, { marginLeft: i === 0 ? 0 : -12, zIndex: 10 - i }]}
        />
      ))}
    </View>
  );
}

function Stat({
  icon: I,
  value,
  label,
}: {
  icon: typeof Fire;
  value: number | string;
  label: string;
}) {
  return (
    <View style={s.stat} accessible accessibilityLabel={`${value} ${label}`}>
      <View style={s.statTop}>
        <I size={16} color={frame.inkSoft} weight="bold" />
        <Text style={s.statValue}>{value}</Text>
      </View>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const {
    profileName,
    isPremium,
    pixelAvatar,
    bio,
    city,
    interests,
    birthYear,
    handle,
  } = useSessionStore();
  const todos = useTodoStore((st) => st.todos);
  const { friends } = useFriends();
  const people: { name: string; image: string }[] = showSamples ? kadikoyFrames : friends;
  const avatar = pixelAvatar ?? defaultAvatar;
  const name = profileName?.trim() || "Misafir";
  const age = ageFrom(birthYear ?? null);
  const place = city?.trim() || DEFAULT_CITY;
  const tags = interests ?? [];

  const done = useMemo(
    () =>
      todos
        .filter((t) => t.isCompleted)
        .sort((a, b) =>
          (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt),
        ),
    [todos],
  );
  const streak = useMemo(() => streakFrom(done.map((t) => t.completedAt)), [done]);

  const images = useMemo(() => {
    const cache = new Map<Scene, string>();
    const get = (scene: Scene) => {
      if (!cache.has(scene)) cache.set(scene, renderScene(scene, avatar));
      return cache.get(scene)!;
    };
    return { portrait: get("day"), get };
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
  const heroHeight = Math.max(560, Math.min(height * 0.86, 780));
  const editProfile = () => router.push("/profile/edit");
  const editCharacter = () =>
    router.push({ pathname: "/(onboarding)/character", params: { from: "profile" } });

  return (
    <View style={s.screen}>
      <StatusBar style="light" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: TAB_SCROLL_PADDING }}
      >
        {/* Hero: the user's pixel portrait, full height */}
        <View style={[s.hero, { height: heroHeight }]}>
          <Image
            source={{ uri: images.portrait }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
            accessibilityLabel={`${name} karakteri`}
          />
          <LinearGradient
            pointerEvents="none"
            colors={["rgba(13,15,19,0.45)", "rgba(13,15,19,0)"]}
            style={s.topShade}
          />
          <LinearGradient
            pointerEvents="none"
            colors={["rgba(13,15,19,0)", "rgba(13,15,19,0.55)", "rgba(13,15,19,0.94)"]}
            locations={[0, 0.4, 1]}
            style={s.bottomShade}
          />

          <View style={[s.topBar, { top: insets.top + 8 }]}>
            {/* Profil is a navbar tab now, so no back button. */}
            <View style={{ width: 44 }} />
            <GlassCircle
              icon={PencilSimple}
              label="Karakterimi düzenle"
              size={44}
              onPress={editCharacter}
            />
          </View>

          <View style={s.heroBody}>
            <Appear index={0}>
              {isPremium ? (
                <View style={s.badgeRow}>
                  <GlassChip icon={Crown} label="Premium" tone="accent" />
                </View>
              ) : (
                <View style={s.badgeRow}>
                  <GlassChip
                    icon={Sparkle}
                    label="Pro'ya geç"
                    onPress={() => router.push("/paywall")}
                  />
                </View>
              )}
            </Appear>

            <Appear index={1}>
              <Text
                style={s.name}
                numberOfLines={2}
                accessibilityRole="header"
                accessibilityLabel={age ? `${name}, ${age} yaşında` : name}
              >
                {name}
                {age ? <Text style={s.age}>{`  ${age}`}</Text> : null}
              </Text>
              <View style={s.metaRow}>
                <MapPin size={16} color="white" weight="fill" />
                <Text style={s.meta} numberOfLines={1}>
                  {place}
                  <Text style={s.metaSoft}>{`  ·  @${handleFor(handle ?? "", name)}`}</Text>
                </Text>
              </View>
            </Appear>

            <Appear index={2}>
              <View style={s.chips}>
                {tags.length ? (
                  tags.map((t) => <GlassChip key={t} label={t} />)
                ) : (
                  <GlassChip icon={Plus} label="İlgi alanı ekle" onPress={editProfile} />
                )}
              </View>
              {bio?.trim() ? (
                <Text style={s.bio} numberOfLines={3}>
                  {bio.trim()}
                </Text>
              ) : null}
            </Appear>

            <Appear index={3}>
              <View style={s.actions}>
                <GlassCircle icon={ShareNetwork} label="Paylaş" showLabel onPress={() => router.push("/story/new")} />
                <GlassCircle icon={PencilSimple} label="Profili düzenle" showLabel primary onPress={editProfile} />
                <GlassCircle icon={Gear} label="Ayarlar" showLabel onPress={() => router.push("/settings")} />
              </View>
            </Appear>
          </View>
        </View>

        {/* Stats + friends */}
        <Appear index={4}>
          <View style={s.paper}>
            <View style={s.stats}>
              <Stat icon={ImagesSquare} value={done.length} label="kare" />
              <View style={s.statDivider} />
              <Stat icon={Fire} value={streak} label="gün seri" />
              <View style={s.statDivider} />
              <Stat icon={UsersThree} value={people.length} label="arkadaş" />
            </View>
            <PressScale
              onPress={() =>
                showSamples ? router.navigate("/(tabs)/explore") : router.push("/invite")
              }
              accessibilityLabel={
                showSamples ? "Arkadaşlar, Keşfet haritasını aç" : "Arkadaşlar ve davet"
              }
              style={s.friends}
            >
              {people.length ? <FriendStack images={people.map((f) => f.image)} /> : null}
              <View style={{ flex: 1 }}>
                <Text style={s.friendsTitle}>Arkadaşların</Text>
                <Text style={s.friendsBody} numberOfLines={1}>
                  {people.length
                    ? people.map((f) => f.name).join(", ")
                    : "Henüz kimse yok. Bir davetle başla."}
                </Text>
              </View>
              <Text style={s.friendsLink}>{showSamples ? "Haritada gör" : "Davet et"}</Text>
            </PressScale>
          </View>
        </Appear>

        <Text style={s.gridTitle} accessibilityRole="header">
          Kareler
        </Text>

        <View style={s.grid}>
          {grid.map((g, i) => (
            <Appear key={g.id} index={i} delay={120}>
              <PressScale
                accessibilityLabel={g.title + " karesi"}
                feedback={g.real ? "select" : "none"}
                scale={0.97}
                onPress={g.real ? () => router.push(`/todo/${g.id}`) : undefined}
                style={[s.tile, { width: tile, height: tile * 1.18 }]}
              >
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
              </PressScale>
            </Appear>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: frame.canvas },
  hero: {
    overflow: "hidden",
    borderBottomLeftRadius: 38,
    borderBottomRightRadius: 38,
    backgroundColor: "#202329",
    justifyContent: "flex-end",
  },
  topShade: { position: "absolute", left: 0, right: 0, top: 0, height: 140 },
  bottomShade: { position: "absolute", left: 0, right: 0, bottom: 0, height: "62%" },
  topBar: {
    position: "absolute",
    left: 14,
    right: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    zIndex: 2,
  },
  heroBody: { paddingHorizontal: 20, paddingBottom: 22 },
  badgeRow: { flexDirection: "row", marginBottom: 10 },
  name: {
    color: "white",
    fontSize: 44,
    lineHeight: 50,
    fontWeight: "800",
    letterSpacing: -1.6,
    textShadowColor: "rgba(0,0,0,0.25)",
    textShadowRadius: 10,
  },
  age: { fontWeight: "300", letterSpacing: -1 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  meta: { color: "white", fontSize: 16, fontWeight: "600", flexShrink: 1 },
  metaSoft: { color: "rgba(255,255,255,0.7)", fontWeight: "500" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 14 },
  bio: {
    color: "rgba(255,255,255,0.86)",
    fontSize: 15,
    lineHeight: 21,
    marginTop: 12,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "flex-start",
    gap: 18,
    marginTop: 22,
  },
  paper: {
    backgroundColor: frame.paper,
    marginHorizontal: 6,
    marginTop: 6,
    borderRadius: frame.radiusPaper,
    padding: 14,
    gap: 10,
  },
  stats: {
    flexDirection: "row",
    backgroundColor: frame.paperRaised,
    borderRadius: frame.radiusInner,
    borderWidth: 1,
    borderColor: frame.line,
    paddingVertical: 14,
  },
  stat: { flex: 1, alignItems: "center", gap: 2 },
  statTop: { flexDirection: "row", alignItems: "center", gap: 6 },
  statValue: {
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: -0.6,
    color: frame.ink,
    fontVariant: ["tabular-nums"],
  },
  statLabel: { fontSize: 13, color: frame.muted },
  statDivider: { width: StyleSheet.hairlineWidth, backgroundColor: "rgba(0,0,0,0.14)" },
  friends: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  friendsTitle: { fontSize: 15, fontWeight: "700", color: frame.ink },
  friendsBody: { fontSize: 13, color: frame.muted, marginTop: 1 },
  friendsLink: { fontSize: 13, fontWeight: "700", color: frame.accentDeep },
  stack: { flexDirection: "row", alignItems: "center" },
  stackItem: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: frame.paper,
    backgroundColor: "#C2D2C5",
  },
  gridTitle: {
    marginHorizontal: 18,
    marginTop: 22,
    marginBottom: 12,
    fontSize: 22,
    fontWeight: "600",
    letterSpacing: -0.5,
    color: frame.onCanvas,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingHorizontal: 6 },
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
});
