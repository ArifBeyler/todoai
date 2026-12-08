import { useLocalPhoto } from "@/src/profile/localPhoto";
// Profile: a full-height pixel portrait hero (name, city, interests, bio,
// round glass actions) above stats and the grid of completed frames.
import { useTranslation } from "react-i18next";
import { router, type Href } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import {
  CaretRight,
  Crown,
  Fire,
  LockSimple,
  SquaresFour,
  Gear,
  ImagesSquare,
  MapPin,
  PencilSimple,
  Plus,
  ShareNetwork,
  Sparkle,
  UsersThree,
} from "phosphor-react-native";
import { useEffect, useMemo } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSessionStore } from "@state/useSessionStore";
import { useTodoStore } from "@state/useTodoStore";
import { kadikoyFrames, showSamples } from "@/src/discovery/frames";
import { useFriends } from "@/src/social/friends";
import { useAccount } from "@/src/social/account";
import { useProfileOwner } from "@/src/social/appleAccount";
import { backendEnabled, visualGenerationEnabled } from "@/src/services/supabase";
import { defaultAvatar, renderScene, sceneFor, type Scene } from "@/src/pixel/scene";
import { GlassChip, GlassCircle } from "@/src/profile/GlassAction";
import { COLLAGE_MIN } from "@/src/premium/collage";
import { useEntitlementStore } from "@/src/premium/entitlement";
import { useProfileAge } from "@/src/profile/useProfileAge";
import { handleFor, interestLabel, streakFrom } from "@/src/profile/profileModel";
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
        <I size={16} color="#C4C2C1" weight="bold" />
        <Text style={s.statValue}>{value}</Text>
      </View>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

export default function ProfileScreen() {
  const { i18n } = useTranslation();
  const english = i18n.language === "en";
  const copy = (tr: string, en: string) => english ? en : tr;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const {
    profileName,
    pixelPortrait,
    pixelAvatar,
    bio,
    city,
    interests,
    handle,
  } = useSessionStore();
  // Pro badge and collage lock follow the store-verified entitlement only.
  const isPremium = useEntitlementStore((e) => e.active);
  const refreshEntitlement = useEntitlementStore((e) => e.refresh);
  useEffect(() => {
    void refreshEntitlement();
  }, [refreshEntitlement]);
  // Until a signed-in real account owns the local profile (reconciliation
  // pending or retrying), the store may still hold another profile's name,
  // handle, city, bio, interests, year and character, so none of it is shown.
  const userId = useAccount((a) => a.userId);
  const isAnonymous = useAccount((a) => a.isAnonymous);
  const owner = useProfileOwner((o) => o.owner);
  const pending = backendEnabled && !!userId && !isAnonymous && owner !== userId;
  const { age } = useProfileAge();
  const yearLine = age == null ? null : copy(`${age} yaşında`, `Age ${age}`);
  const todos = useTodoStore((st) => st.todos);
  const { friends } = useFriends();
  const people: { name: string; image: string }[] = showSamples ? kadikoyFrames : friends;
  const localPhoto = useLocalPhoto();
  const avatar = pending ? defaultAvatar : (pixelAvatar ?? defaultAvatar);
  const name = pending ? copy("Profilin hazırlanıyor", "Loading profile") : profileName?.trim() || copy("Misafir", "Guest");
  // No invented city: an empty one is simply not shown.
  const place = pending ? "" : (city?.trim() ?? "");
  const tags = pending ? [] : (interests ?? []);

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

  const exampleTitles: Record<string, string> = { "s-walk": "Walking my dog", "s-read": "Reading break", "s-feed": "Neighborhood cats", "s-bed": "Made my bed" };
  const grid = (done.length
    ? done.map((t) => ({
        id: t.id,
        title: t.title,
        scene: sceneFor(t.title),
        date: t.completedAt ?? t.createdAt,
        real: true,
      }))
    : (showSamples ? SAMPLE_FRAMES : []).map((f) => ({ ...f, title: english ? exampleTitles[f.id] : f.title, date: undefined, real: false }))
  ).slice(0, 12);

  const tile = Math.min(width * 0.42, 200);
  const heroHeight = Math.max(395, Math.min(height * 0.55, 530));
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
        {/* Personal cover, identity and profile actions */}
        <View style={[s.hero, { minHeight: heroHeight }]}>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Image
              source={!pending && pixelPortrait ? { uri: pixelPortrait } : require("../../assets/crush/waiting.jpg")}
              style={s.coverImage}
              resizeMode="cover"
              accessibilityIgnoresInvertColors
              accessible={false}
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
          </View>

          <View style={[s.topBar, { top: insets.top + 8 }]}>
            <View style={s.identity}>
              <Image source={{ uri: (!pending && (localPhoto.uri || pixelPortrait)) || images.portrait }} style={s.identityAvatar} />
              <View style={{ flexShrink: 1 }}>
                <Text style={s.kicker}>{copy("Profilim", "My profile")}</Text>
                <Text style={s.identityName} numberOfLines={1}>{name}</Text>
              </View>
            </View>
            {place ? <View style={s.location}><MapPin size={13} color="white" weight="fill" /><Text numberOfLines={1} style={s.kicker}>{place}</Text></View> : null}
            <GlassCircle icon={Gear} label={copy("Ayarlar", "Settings")} size={40} onPress={() => router.push("/settings")} />
            {visualGenerationEnabled && <GlassCircle
              icon={PencilSimple}
              label={copy("Karakterimi düzenle", "Edit character")}
              size={44}
              onPress={editCharacter}
            />}
          </View>

          <View style={[s.heroBody, { marginTop: insets.top + 100 }]}>
            <Appear index={0}>
              {isPremium ? (
                <View style={s.badgeRow}>
                  <GlassChip icon={Crown} label="Premium" tone="accent" />
                </View>
              ) : (
                <View style={s.badgeRow}>
                  <GlassChip
                    icon={Sparkle}
                    label={copy("Pro'ya geç", "Get Pro")}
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
              >
                {copy("Piksel günlüğüm", "My pixel journal")}
              </Text>
              <View style={s.metaRow}>

                <Text style={s.meta} numberOfLines={1}>
                  <Text style={s.metaSoft}>{`${pending ? "" : "@" + handleFor(handle ?? "", name)}`}</Text>
                </Text>
              </View>
              {yearLine ? (
                <Text style={s.yearLine} numberOfLines={1}>
                  {yearLine}
                </Text>
              ) : null}
            </Appear>

            <Appear index={2}>
              <View style={s.chips}>
                {tags.length ? (
                  tags.map((tag) => <GlassChip key={tag} label={interestLabel(tag, i18n.language)} />)
                ) : (
                  <GlassChip icon={Plus} label={copy("İlgi alanı ekle", "Add interests")} onPress={editProfile} />
                )}
              </View>
              {!pending && bio?.trim() ? (
                <Text style={s.bio} numberOfLines={3}>
                  {bio.trim()}
                </Text>
              ) : null}
            </Appear>

            <Appear index={3}>
              <View style={s.actions}>
                <GlassCircle icon={ShareNetwork} label={copy("Paylaş", "Share")} size={36} onPress={() => router.push("/story/new")} />
                <PressScale style={s.editButton} onPress={editProfile}><Text style={s.editText}>{copy("Profili düzenle", "Edit profile")}</Text><CaretRight size={14} color="#17191C" /></PressScale>

              </View>
            </Appear>
          </View>
        </View>

        {/* Stats + friends */}
        <Appear index={4}>
          <View style={s.paper}>
            <View style={s.stats}>
              <Stat icon={ImagesSquare} value={done.length} label={copy("kare", "frames")} />
              <View style={s.statDivider} />
              <Stat icon={Fire} value={streak} label={copy("gün seri", "day streak")} />
              <View style={s.statDivider} />
              <Stat icon={UsersThree} value={people.length} label={copy("arkadaş", "friends")} />
            </View>
            <Text style={s.gridTitle} accessibilityRole="header">
              {copy("Karelerim", "My frames")}
            </Text>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.grid}>
              {!grid.length && [
                { title: copy("İlk kareni oluştur", "Create your first frame"), image: require("../../assets/crush/question.jpg"), route: "/todo/create" },
                { title: copy("Hikâye paylaş", "Share a story"), image: require("../../assets/crush/intro.jpg"), route: "/story/new" },
              ].map(action => (
                <PressScale key={action.route} accessibilityLabel={action.title} onPress={() => router.push(action.route as Href)}
                  style={[s.tile, { width: tile, height: tile * 1.18 }]}>
                  <Image source={action.image} resizeMode="cover" style={s.coverImage} />
                  <LinearGradient colors={["transparent", "rgba(8,10,14,0.9)"]} style={s.tileShade} />
                  <Text style={s.tileTitle}>{action.title}</Text>
                </PressScale>
              ))}
              {grid.map((g, i) => (
                <Appear key={g.id} index={i} delay={120}>
                  <PressScale
                    accessibilityLabel={copy(g.title + " karesi", g.title + " frame")}
                    feedback={g.real ? "select" : "none"}
                    scale={0.97}
                    onPress={g.real ? () => router.push(`/todo/${g.id}`) : undefined}
                    style={[s.tile, { width: tile, height: tile * 1.18 }]}
                  >
                    <Image
                      source={{ uri: images.get(g.scene) }}
                      style={s.coverImage}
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
                          {new Date(g.date).toLocaleDateString(english ? "en-US" : "tr-TR", {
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
            </ScrollView>
            <PressScale
              onPress={() =>
                showSamples ? router.navigate("/(tabs)/explore") : router.push("/invite")
              }
              accessibilityLabel={
                showSamples ? copy("Arkadaşlar, Keşfet haritasını aç", "Friends, open discovery map") : copy("Arkadaşlar ve davet", "Friends and invites")
              }
              style={s.friends}
            >
              {people.length ? <FriendStack images={people.map((f) => f.image)} /> : null}
              <View style={{ flex: 1 }}>
                <Text style={s.friendsTitle}>{copy("Arkadaşların", "Friends")}</Text>
                <Text style={s.friendsBody} numberOfLines={1}>
                  {people.length
                    ? people.map((f) => f.name).join(", ")
                    : copy("Henüz kimse yok. Bir davetle başla.", "Invite someone to get started.")}
                </Text>
              </View>
              <Text style={s.friendsLink}>{showSamples ? copy("Haritada gör", "View map") : copy("Davet et", "Invite")}</Text>
            </PressScale>
            <PressScale
              onPress={() => router.push("/collage")}
              scale={0.98}
              accessibilityLabel={copy("Piksel günlük kolajı", "Pixel journal collage") + (isPremium ? "" : ", Pro")}
              style={s.collageRow}
            >
              <View style={s.collageIcon}>
                <SquaresFour size={20} color={frame.accent} weight="bold" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.friendsTitle}>{copy("Piksel günlük kolajı", "Pixel journal collage")}</Text>
                <Text style={s.friendsBody} numberOfLines={1}>
                  {done.length >= COLLAGE_MIN
                    ? copy("Son karelerinden kaydedilebilir kolaj", "Create a collage from your latest frames")
                    : copy(`${COLLAGE_MIN} kare gerekir · şu an ${done.length}`, `${done.length} of ${COLLAGE_MIN} frames`)}
                </Text>
              </View>
              {isPremium ? null : (
                <View style={s.proTag}>
                  <LockSimple size={11} color={frame.accentInk} weight="bold" />
                  <Text style={s.proTagText}>PRO</Text>
                </View>
              )}
              <CaretRight size={16} color={frame.muted} weight="bold" />
            </PressScale>
          </View>
        </Appear>

      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: frame.canvas },
  coverImage: { ...StyleSheet.absoluteFillObject, width: "100%", height: "100%" },
  hero: {
    overflow: "hidden",
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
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
    alignItems: "center", gap: 8,
    zIndex: 2,
  },
  identity: {flex: 1, flexDirection: "row", alignItems: "center", gap: 9},
  identityAvatar: {width: 38,height:38,borderRadius:19},
  identityName: {fontSize:15,fontWeight:"700",color:"white"},
  kicker: {fontSize:12,fontWeight:"600",color:"white"},
  location: {maxWidth:"32%",flexShrink:1,flexDirection:"row",alignItems:"center",gap:3},
  editButton: {minHeight:40,paddingHorizontal:16,borderRadius:24,backgroundColor:"white",flexDirection:"row",alignItems:"center",gap:4},
  editText: {fontWeight:"700",color:"#17191C"},
  heroBody: { paddingHorizontal: 20, paddingBottom: 22 },
  badgeRow: { flexDirection: "row", marginBottom: 10 },
  name: {
    color: "white",
    fontSize: 35,
    lineHeight: 40,
    fontWeight: "800",
    letterSpacing: -1.6,
    textShadowColor: "rgba(0,0,0,0.25)",
    textShadowRadius: 10,
  },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  meta: { color: "white", fontSize: 16, fontWeight: "600", flexShrink: 1 },
  metaSoft: { color: "rgba(255,255,255,0.7)", fontWeight: "500" },
  yearLine: { color: "rgba(255,255,255,0.7)", fontSize: 14, fontWeight: "500", marginTop: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 14 },
  bio: {
    color: "rgba(255,255,255,0.86)",
    fontSize: 15,
    lineHeight: 21,
    marginTop: 12,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-start",
    alignItems: "center",
    gap: 18,
    marginTop: 12,
  },
  paper: {
    backgroundColor: "#171719",
    marginHorizontal: 0,
    marginTop: 6,
    borderRadius: frame.radiusPaper,
    padding: 14,
    gap: 10,
  },
  stats: {
    flexDirection: "row",
    backgroundColor: "#29292B",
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
    color: "#FAF9F7",
    fontVariant: ["tabular-nums"],
  },
  statLabel: { fontSize: 13, color: "#C4C2C1" },
  statDivider: { width: StyleSheet.hairlineWidth, backgroundColor: "rgba(0,0,0,0.14)" },
  friends: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  friendsTitle: { fontSize: 15, fontWeight: "700", color: frame.ink },
  friendsBody: { fontSize: 13, color: "#C4C2C1", marginTop: 1 },
  friendsLink: { fontSize: 13, fontWeight: "700", color: frame.accent },
  collageRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(0,0,0,0.12)",
  },
  collageIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.ink,
  },
  proTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: frame.radiusPill,
    backgroundColor: frame.accent,
  },
  proTagText: { fontSize: 11, fontWeight: "800", letterSpacing: 0.8, color: frame.accentInk },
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
    marginHorizontal: 6,
    marginTop: 22,
    marginBottom: 12,
    fontSize: 22,
    fontWeight: "600",
    letterSpacing: -0.5,
    color: frame.onCanvas,
  },
  grid: {gap: 10, paddingHorizontal: 4, paddingBottom: 12},
  tile: {
    borderRadius: 16,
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
