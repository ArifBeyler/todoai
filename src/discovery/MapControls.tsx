import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { PixelMapCard } from "./PixelMapCard";
import { frame as palette } from "@/src/ui/frame";
import { useEffect, useState } from "react";
import { useStoryStore } from "@/src/stories/useStoryStore";
import { useAccount } from "@/src/social/account";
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
import { useDeleteMapStory } from "@/src/discovery/mapStories";
import {
  kadikoyFrames,
  markerLabel,
  showSamples,
  useDiscoverFrames,
  useMapCenter,
  type SharedFrame,
} from "@/src/discovery/frames";
import { useFriendRequest } from "@/src/discovery/useFriendRequest";
import { TAB_BAR_HEIGHT } from "@/src/components/CustomTabBar";
import {
  groupByArea,
  NEARBY_AREA,
  NEARBY_PERSON,
  personSelection,
  useNearby,
} from "@/src/discovery/nearby";
import { NearbyAreaCard, NearbyPanel, NearbyPersonCard } from "@/src/discovery/NearbyControls";
import {
  MAP_STORY,
  MAP_STORY_TTL_MS,
  storyPersonSelection,
  useMapStories,
  type MapStory,
} from "@/src/discovery/mapStories";

function PersonCard({
  frame,
  close,
}: {
  frame: SharedFrame;
  close: () => void;
}) {
  useUiLanguage();
  const { sent, loading, failed, submit } = useFriendRequest(frame.id);
  const { height, width } = useWindowDimensions();

  return (
    <Animated.View
      testID="discover-person-card"
      style={s.card}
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
            accessibilityLabel={frame.name + " " + uiText("adlı kişinin etkinlik görseli")}
          />
          <View style={s.location}>
            <MapPin size={15} color="white" />
            <Text style={s.locationText}>
              {frame.own ? frame.area : `${frame.area} · Kadıköy`}
            </Text>
          </View>
        </View>
        <View style={s.copy}>
          <Text style={s.name}>{frame.name}</Text>
          {frame.sample ? (
            <Text style={s.sampleNote}>{uiText("Kurgusal örnek profil · gerçek bir kişi değil")}</Text>
          ) : null}
          {frame.openToMeeting && <Text style={s.sampleNote}>{uiText("Tanışmaya açık")}</Text>}
          <Text accessibilityRole="header" style={s.activity}>
            {frame.activity}
          </Text>
        </View>
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={uiText("Kareyi kapat")}
        onPress={close}
        style={s.close}
      >
        <X size={19} color="white" />
      </Pressable>
      {frame.own ? (
        <View style={[s.cta, s.sent]}>
          <Check size={18} color="#365C48" />
          <Text style={[s.ctaText, s.sentText]}>{uiText("Senin paylaşımın")}</Text>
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
            ? uiText("İstek bekliyor")
            : failed
              ? uiText("Tekrar dene")
              : loading
                ? uiText("Yükleniyor…")
                : uiText("Arkadaşlık isteği gönder")}
        </Text>
      </Pressable>
      )}
    </Animated.View>
  );
}

function StoryCard({
  story,
  close,
  openPerson,
}: {
  story: MapStory;
  close: () => void;
  openPerson?: () => void;
}) {
  useUiLanguage();
  const { height, width } = useWindowDimensions();
  const owner = useAccount((a) => a.userId);
  const remove = useDeleteMapStory();
  const [removing, setRemoving] = useState(false);
  const [removeFailed, setRemoveFailed] = useState(false);
  const removeStory = async () => {
    setRemoving(true);
    setRemoveFailed(false);
    const ok = await remove(owner);
    setRemoving(false);
    if (ok) close();
    else setRemoveFailed(true);
  };
  const hours = Math.max(1, Math.ceil(
    (MAP_STORY_TTL_MS - (Date.now() - Date.parse(story.createdAt))) / 3_600_000,
  ));
  return (
    <Animated.View
      testID="map-story-card"
      style={s.card}
      entering={SlideInDown.duration(290).reduceMotion(ReduceMotion.System)}
    >
      <ScrollView bounces={false} style={s.content} showsVerticalScrollIndicator={false}>
        <View style={[s.hero, { height: Math.min(width * 0.58, height * 0.27, 265) }]}>
          <Image
            source={{ uri: story.image }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            accessibilityLabel={story.own ? uiText("Senin piksel karen") : uiText("{{v1}} adlı kişinin piksel karesi", [story.name])}
          />
          <View style={s.location}>
            <MapPin size={15} color="white" />
            <Text style={s.locationText}>{uiText("Yaklaşık bölge ·") + " "}{hours}{" " + uiText("saat kaldı")}</Text>
          </View>
        </View>
        <View style={s.copy}>
          <Text style={s.name}>{story.own ? uiText("Senin hikâyen") : story.name}</Text>
          <Text accessibilityRole="header" style={s.activity}>{story.caption}</Text>
        </View>
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel={uiText("Hikâyeyi kapat")} onPress={close} style={s.close}>
        <X size={19} color="white" />
      </Pressable>
      {story.own ? (
        <>
          <View style={[s.cta, s.sent]}>
            <Check size={18} color="#365C48" />
            <Text style={[s.ctaText, s.sentText]}>{uiText("Haritada · 24 saat")}</Text>
          </View>
          <Pressable accessibilityRole="button" disabled={removing} onPress={() => void removeStory()} style={s.remove}>
            <Text style={s.removeText} accessibilityLiveRegion="polite">
              {removeFailed ? uiText("Silinemedi. Tekrar dene.") : removing ? uiText("Siliniyor…") : uiText("Hikâyeyi sil")}
            </Text>
          </Pressable>
        </>
      ) : openPerson ? (
        <Pressable accessibilityRole="button" onPress={openPerson} style={s.cta}>
          <UserPlus size={19} color="white" />
          <Text style={s.ctaText}>{uiText("Kişiyi gör")}</Text>
        </Pressable>
      ) : null}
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
  onClose?: () => void;
}) {
  useUiLanguage();
  const inset = useSafeAreaInsets();
  const frames = useDiscoverFrames();
  const center = useMapCenter();
  const frame = frames.find((f) => f.id === selected);
  // Live builds: real nearby people from the server (never samples).
  const live = !showSamples;
  const nearby = useNearby();
  const owner = useAccount((a) => a.userId);
  const [preview, setPreview] = useState(0);
  const [notice, setNotice] = useState<{ owner: string | null; text: string } | null>(null);
  const people = nearby.snapshot?.people ?? [];
  const person = selected?.startsWith(NEARBY_PERSON)
    ? people.find((p) => personSelection(p) === selected)
    : undefined;
  const area = selected?.startsWith(NEARBY_AREA)
    ? groupByArea(people).find((a) => a.id === selected)
    : undefined;
  const { stories, settled: storiesSettled } = useMapStories();
  const story = selected?.startsWith(MAP_STORY)
    ? stories.find((st) => st.id === selected)
    : undefined;
  const storyPerson = story ? storyPersonSelection(story) : undefined;
  useEffect(() => {
    if (!selected || frame || area || person || story) return;
    const isNearby = selected.startsWith(NEARBY_PERSON) || selected.startsWith(NEARBY_AREA);
    if (isNearby && !nearby.snapshot) return;
    if (selected.startsWith(MAP_STORY) && !storiesSettled) return;
    if (selected.startsWith("own-") && !useStoryStore.persist.hasHydrated()) return;
    setSelected(undefined);
  }, [selected, frame, area, person, story, storiesSettled, nearby.snapshot, setSelected]);
  const close = () => setSelected(undefined);
  return (
    <Animated.View
      pointerEvents="box-none"
      style={StyleSheet.absoluteFill}
      entering={FadeIn.delay(120)
        .duration(170)
        .reduceMotion(ReduceMotion.System)}
    >
      <View pointerEvents="box-none" style={[s.top, { top: onClose ? inset.top + 8 : 12 }]}>
        <View style={s.header}>
          {onClose ? <Pressable
            accessibilityRole="button"
            accessibilityLabel={uiText("Haritayı küçült")}
            onPress={onClose}
            style={s.icon}
          >
            <ArrowLeft size={22} color="white" />
          </Pressable> : <MapPin size={18} color={palette.accent} weight="fill" />}
          <View>
            <Text accessibilityRole="header" style={s.heading} numberOfLines={1}>
              {!showSamples && !center.nearby ? uiText("Yaklaşık bölge") : center.label}
            </Text>
            <Text style={s.sub}>
              {showSamples
                ? uiText("Harita · Örnek profiller Kadıköy’de")
                : uiText("Yaklaşık konum")}
            </Text>
          </View>
        </View>
        {people.length === 0 && !frame && !area && !person && (
          <View style={s.preview}>
            <Pressable accessibilityRole="button" onPress={() => setPreview((n) => n + 1)} style={s.previewButton}>
              <Text style={s.previewText}>{preview ? uiText("Tekrar oynat") : uiText("Kart önizlemesi")}</Text>
            </Pressable>
            {preview > 0 && <PixelMapCard key={preview} image={kadikoyFrames[0].image} />}
          </View>
        )}
      </View>
      <View
        style={[
          s.bottom,
          { bottom: Math.max(12, inset.bottom + 3) + TAB_BAR_HEIGHT + 8 },
        ]}
        pointerEvents="box-none"
      >
        {person ? (
          <NearbyPersonCard key={person.key} person={person} close={close} onDone={(action) => {
            if (action === "block" || action === "report") {
              setNotice({ owner, text: action === "report" ? uiText("Bildirim gönderildi ve kişi engellendi.") : uiText("Kişi engellendi.") });
              close();
            }
          }} />
        ) : story ? (
          <StoryCard
            key={story.id}
            story={story}
            close={close}
            openPerson={
              storyPerson && people.some((p) => personSelection(p) === storyPerson)
                ? () => setSelected(storyPerson)
                : undefined
            }
          />
        ) : area ? (
          <NearbyAreaCard key={area.id} area={area} close={close} onSelect={setSelected} />
        ) : frame ? (
          <PersonCard
            key={frame.id}
            frame={frame}
            close={close}
          />
        ) : (
          <ScrollView bounces={false} style={s.trayScroll} contentContainerStyle={s.tray}>
            {notice && notice.owner === owner ? <Text style={s.trayTitle} accessibilityLiveRegion="polite">{notice.text}</Text> : null}
            {(frames.length > 0 || onClose) && <View style={s.trayHead}>
              <Text style={s.trayTitle}>
                {showSamples ? uiText("Örnek kareler · kurgusal") : uiText("Kareler")}
              </Text>
              {onClose && <Pressable
                accessibilityRole="button"
                accessibilityLabel={uiText("Keşfet’te paylaş")}
                onPress={() =>
                  router.push({ pathname: "/story/new", params: { kind: "explore" } })
                }
                hitSlop={8}
                style={s.share}
              >
                <Plus size={14} color="white" weight="bold" />
                <Text style={s.shareText}>{uiText("Paylaş")}</Text>
              </Pressable>}
            </View>}
            {stories.length > 0 && <>
              <Text style={s.trayTitle}>{uiText("Haritada hikâyeler · 24 saat")}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.choices}>
                {stories.map((st) => (
                  <Pressable
                    key={st.id}
                    onPress={() => setSelected(st.id)}
                    accessibilityRole="button"
                    accessibilityLabel={uiText("{{v1}}, aç", [st.own ? uiText("Senin hikâyen") : uiText("{{v1}} adlı kişinin hikâyesi", [st.name])])}
                    style={s.choice}
                  >
                    <Image source={{ uri: st.image }} style={s.thumb} />
                    <Text style={s.choiceText}>{st.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </>}
            {frames.length > 0 && <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.choices}
            >
              {frames.map((f) => (
                <Pressable
                  key={f.id}
                  onPress={() => setSelected(f.id)}
                  accessibilityRole="button"
                  accessibilityLabel={markerLabel(f) + uiText(", karesini aç")}
                  style={s.choice}
                >
                  <Image source={{ uri: f.image }} style={s.thumb} />
                  <Text style={s.choiceText}>{f.name}</Text>
                </Pressable>
              ))}
            </ScrollView>}
            {live ? (
              <NearbyPanel
                snapshot={nearby.snapshot}
                loading={nearby.loading}
                fetching={nearby.fetching}
                failed={nearby.failed}
                refresh={() => void nearby.refresh()}
                onSelect={setSelected}
              />
            ) : null}
            {live && !frames.some((f) => !f.own) && people.length === 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={uiText("Haritada henüz kimse yok. Arkadaş davet et")}
                onPress={() => router.push("/invite")}
                style={s.invite}
              >
                <UserPlus size={18} color="white" />
                <Text style={s.inviteText}>{uiText("Arkadaşını davet et")}</Text>
              </Pressable>
            ) : null}
          </ScrollView>
        )}
      </View>
    </Animated.View>
  );
}
const s = StyleSheet.create({
  top: { position: "absolute", left: 16 },
  preview: { alignItems: "flex-start", marginTop: 6, gap: 6 },
  previewButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 22, backgroundColor: palette.canvasRaised },
  previewText: { color: palette.accent, fontSize: 13, fontWeight: "600" },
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
    maxWidth: 260,
  },
  sub: { fontSize: 12, color: "#CDD0D2", marginTop: 2 },
  bottom: {
    position: "absolute",
    top: 8,
    justifyContent: "flex-end",
    left: 7,
    right: 7,

    maxWidth: 470,
    alignSelf: "center",
    marginHorizontal: "auto",
  },
  trayScroll: { flexGrow: 0, flexShrink: 1, borderRadius: 26, backgroundColor: palette.paper },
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
    maxHeight: "100%",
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
  sampleNote: { fontSize: 12, fontWeight: "600", color: "#7A5B1E" },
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
  remove: { minHeight: 44, marginHorizontal: 9, marginBottom: 9, alignItems: "center", justifyContent: "center" },
  removeText: { color: "#A23B2E", fontSize: 14, fontWeight: "700" },
  sentText: { color: "#365C48" },
});
