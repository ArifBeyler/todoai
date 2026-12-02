// Keşfet: a photo-forward feed of pixel frames from nearby people, with a
// question card every third item. The map lives in its own tab (/(tabs)/map);
// "Haritada gör" opens it focused on a frame.
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Plus, UserPlus } from "phosphor-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type FlatList,
} from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSessionStore } from "@state/useSessionStore";
import { showSamples, useDiscoverFrames } from "@/src/discovery/frames";
import { buildFeed, type FeedFilter, type FeedItem } from "@/src/explore/feed";
import { FeedCard, FeedCardSkeleton } from "@/src/explore/FeedCard";
import { FilterChips } from "@/src/explore/FilterChips";
import { GlassButton } from "@/src/explore/GlassButton";
import { portraitFor } from "@/src/explore/people";
import { QuestionCard } from "@/src/explore/QuestionCard";
import { dayKey } from "@/src/explore/questions";
import { frame, TAB_SCROLL_PADDING } from "@/src/ui/frame";
import { Appear, layoutSpring, PressScale, Skeleton } from "@/src/ui/motion";

const SIDE = 16;
const GAP = 12;
const FIRST_LOAD_MS = 400;

export default function ExploreScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(width, 640) - SIDE * 2;
  const avatar = useSessionStore((s) => s.pixelAvatar);
  const frames = useDiscoverFrames();

  const [ready, setReady] = useState(false);
  const [filter, setFilter] = useState<FeedFilter>("all");
  const [seed, setSeed] = useState(0);
  const [epoch, setEpoch] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [today, setToday] = useState(() => new Date());
  const [focus, setFocus] = useState<{ key: string; n: number } | null>(null);
  const list = useRef<FlatList<FeedItem>>(null);

  useEffect(() => {
    const id = setTimeout(() => setReady(true), FIRST_LOAD_MS);
    return () => clearTimeout(id);
  }, []);

  const day = dayKey(today);
  const items = useMemo(
    () => buildFeed(frames, filter, seed, today),
    [frames, filter, seed, today],
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => {
      setSeed(Math.floor(Math.random() * 1e9) + 1);
      setToday(new Date());
      setEpoch((e) => e + 1);
      setRefreshing(false);
    }, 600);
  }, []);

  const replyFrom = useCallback(
    (index: number) => {
      const after = items.findIndex((it, i) => i > index && it.type === "question");
      const target = after !== -1 ? after : items.findIndex((it) => it.type === "question");
      if (target === -1) return;
      const item = items[target];
      setFocus((f) => ({ key: item.key, n: (f?.n ?? 0) + 1 }));
      list.current?.scrollToIndex({ index: target, viewPosition: 0.15, animated: true });
    },
    [items],
  );
  const hasQuestion = items.some((it) => it.type === "question");

  const renderItem = useCallback(
    ({ item, index }: { item: FeedItem; index: number }) => (
      <Appear index={Math.min(index, 6)}>
        {item.type === "frame" ? (
          <FeedCard
            frame={item.frame}
            distanceKm={item.distanceKm}
            width={cardWidth}
            onReply={hasQuestion ? () => replyFrom(index) : undefined}
            onShowOnMap={() =>
              router.navigate({
                pathname: "/(tabs)/map",
                params: { focus: item.frame.id },
              })
            }
          />
        ) : (
          <QuestionCard
            prompt={item.prompt}
            slot={item.slot}
            day={day}
            tone={item.slot % 2 === 0 ? "lime" : "paper"}
            focusSignal={focus?.key === item.key ? focus.n : 0}
          />
        )}
      </Appear>
    ),
    [cardWidth, day, focus, hasQuestion, replyFrom],
  );

  const header = (
    <View style={{ paddingTop: insets.top + 8, gap: 16, marginBottom: GAP + 4 }}>
      <View style={s.topBar}>
        <PressScale
          onPress={() => router.navigate("/(tabs)/profile")}
          accessibilityLabel="Profilini aç"
          style={s.avatarButton}
        >
          <Image
            source={{ uri: portraitFor(avatar) }}
            style={s.avatarImage}
            resizeMode="cover"
          />
        </PressScale>
        <Text style={s.title} accessibilityRole="header">
          Keşfet
        </Text>
        <GlassButton
          icon={Plus}
          weight="bold"
          size={46}
          label="Keşfet’te paylaş"
          onPress={() =>
            router.push({ pathname: "/story/new", params: { kind: "explore" } })
          }
        />
      </View>
      <FilterChips value={filter} onChange={setFilter} />
      {!showSamples && !frames.some((f) => !f.own) ? (
        <PressScale
          onPress={() => router.push("/invite")}
          accessibilityLabel="Keşfet’te henüz kimse yok. Arkadaşını davet et"
          style={s.invite}
        >
          <UserPlus size={20} color={frame.accentInk} weight="bold" />
          <Text style={s.inviteText}>Keşfet’te henüz kimse yok. Arkadaşını davet et</Text>
        </PressScale>
      ) : null}
    </View>
  );

  return (
    <View style={s.screen}>
      <StatusBar style="light" />
      <Animated.FlatList
        ref={list}
        data={ready ? items : []}
        keyExtractor={(it) => `${it.key}-${epoch}`}
        renderItem={renderItem}
        extraData={focus}
        itemLayoutAnimation={layoutSpring}
        ListHeaderComponent={header}
        ListEmptyComponent={
          ready ? (
            <Text style={s.empty}>
              Yakınında henüz paylaşılan bir kare yok. Herkes sekmesine göz at.
            </Text>
          ) : (
            <View style={{ gap: GAP }}>
              {[0, 1].map((i) => (
                <FeedCardSkeleton key={i} width={cardWidth}>
                  <Skeleton width={150} height={30} radius={10} />
                  <Skeleton width={110} height={14} radius={7} />
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    <Skeleton width={72} height={28} radius={14} />
                    <Skeleton width={90} height={28} radius={14} />
                  </View>
                  <Skeleton height={16} radius={8} />
                </FeedCardSkeleton>
              ))}
            </View>
          )
        }
        ItemSeparatorComponent={Separator}
        contentContainerStyle={[
          s.content,
          { paddingBottom: TAB_SCROLL_PADDING + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        onScrollToIndexFailed={(info) => {
          list.current?.scrollToOffset({
            offset: info.averageItemLength * info.index,
            animated: true,
          });
          setTimeout(
            () =>
              list.current?.scrollToIndex({
                index: info.index,
                viewPosition: 0.15,
                animated: true,
              }),
            250,
          );
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={frame.onCanvas}
            progressViewOffset={insets.top}
            accessibilityLabel="Akışı yenile"
          />
        }
      />
    </View>
  );
}

function Separator() {
  return <View style={{ height: GAP }} />;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: frame.canvas },
  content: { paddingHorizontal: SIDE, width: "100%", maxWidth: 640, alignSelf: "center" },
  topBar: { flexDirection: "row", alignItems: "center", gap: 12 },
  invite: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 18,
    backgroundColor: frame.accent,
  },
  inviteText: { flex: 1, color: frame.accentInk, fontSize: 14.5, fontWeight: "700" },
  avatarButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: frame.glassLine,
    backgroundColor: frame.canvasRaised,
  },
  avatarImage: { width: "100%", height: "100%" },
  title: {
    flex: 1,
    color: frame.onCanvas,
    fontSize: 32,
    fontWeight: "800",
    letterSpacing: -0.8,
  },
  empty: {
    color: frame.onCanvasMuted,
    fontSize: 16,
    lineHeight: 22,
    textAlign: "center",
    paddingHorizontal: 24,
    paddingTop: 40,
  },
});
