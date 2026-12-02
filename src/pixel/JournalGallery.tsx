import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import { ArrowUpRight, CaretUp, Plus } from "phosphor-react-native";
import { router } from "expo-router";
import { kadikoyFrames, showSamples } from "@/src/discovery/frames";
import { useFriends } from "@/src/social/friends";
import { useSessionStore } from "@/src/state/useSessionStore";
import { useTodoStore } from "@/src/state/useTodoStore";
import { useActiveStory } from "@/src/stories/useStoryStore";
import { CompletionDots } from "./DotMatrix";
import { defaultAvatar, renderScene, sceneFor } from "./scene";
import { localFrame, localFrameTitle } from "./localFrame";

const COLLAPSED_KEY = "dayframe:home:friendsCollapsed";
// One timing curve drives the whole collapse (strip height, photo height, caret,
// mini avatars) so the pieces move as one and never overshoot.
const COLLAPSE = {
  duration: 260,
  easing: Easing.bezier(0.2, 0, 0, 1),
  reduceMotion: ReduceMotion.System,
};
// Strip height before it is measured: 6 top + 60 thumb + 5 gap + ~16 name + 12 bottom.
const STRIP_FALLBACK = 100;
const WIDE = 1 / 1.37; // photo height / width when friends are shown
const TALL = 1 / 0.95; // … and when they are hidden

type Entry = {
  id: string;
  label: string;
  title: string;
  image: string;
  /** Bundled image (require id); wins over `image` when set. */
  asset?: number;
  /** Own completed task id, if the frame belongs to one. */
  taskId?: string;
  /** Friend id for the message action. */
  friendId?: string;
  /** A real (server) friend: the action opens the friends screen. */
  realFriend?: boolean;
  date?: string;
};

export function JournalGallery({ children }: { children: ReactNode }) {
  const avatar = useSessionStore((st) => st.pixelAvatar);
  const todos = useTodoStore((st) => st.todos);
  const story = useActiveStory();
  const [selectedId, setSelectedId] = useState("me");
  const [collapsed, setCollapsed] = useState(false);
  // 0 = friends shown, 1 = hidden.
  const progress = useSharedValue(0);
  const stripHeight = useSharedValue(0);

  useEffect(() => {
    AsyncStorage.getItem(COLLAPSED_KEY)
      .then((v) => {
        if (v !== "1") return;
        progress.value = 1;
        setCollapsed(true);
      })
      .catch(() => {});
  }, [progress]);

  const stripStyle = useAnimatedStyle(() => {
    const p = progress.value;
    // Always an explicit height: returning {} would leave a stale height on
    // native (Reanimated keeps the last value), which clipped the strip after
    // starting collapsed. Until measured, use the designed height.
    const full = stripHeight.value || STRIP_FALLBACK;
    return {
      height: full * (1 - p),
      opacity: 1 - Math.min(1, p * 1.6),
      transform: [{ translateY: -8 * p }],
    };
  });
  const photoStyle = useAnimatedStyle(() => ({
    // Interpolate height/width, so the photo's height grows linearly with the strip.
    aspectRatio: 1 / (WIDE + (TALL - WIDE) * progress.value),
  }));
  const caretStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${180 * progress.value}deg` }],
  }));
  const miniStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateX: 6 * (1 - progress.value) }],
  }));

  const mine = useMemo<Entry>(() => {
    // A live story (24 h) takes the "Sen" slot; otherwise the latest task frame.
    if (story)
      return {
        id: "me",
        label: "Sen",
        title: story.caption,
        image: story.image,
        date: story.createdAt,
      };
    if (localFrame != null)
      return {
        id: "me",
        label: "Sen",
        title: localFrameTitle,
        image: "",
        asset: localFrame,
      };
    const latest = todos
      .filter((t) => t.isCompleted)
      .sort((a, b) =>
        (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt),
      )[0];
    return {
      id: "me",
      label: "Sen",
      title: latest?.title ?? "Köpeğimle yürüyüş",
      image: renderScene(latest ? sceneFor(latest.title) : "walk", avatar ?? defaultAvatar),
      taskId: latest?.id,
      date: latest ? (latest.completedAt ?? latest.createdAt) : undefined,
    };
  }, [todos, avatar, story]);

  // A task finished just now: the dots draw a check over your frame, then the
  // scene shows through. Keyed by id + time so re-completing plays again.
  const lastDone = useMemo(() => {
    const t = todos
      .filter((x) => x.isCompleted && x.completedAt)
      .sort((a, b) => b.completedAt!.localeCompare(a.completedAt!))[0];
    return t ? { key: `${t.id}:${t.completedAt}`, at: t.completedAt! } : undefined;
  }, [todos]);
  const seenDone = useRef(lastDone?.key);
  const [burst, setBurst] = useState<string>();
  useEffect(() => {
    if (lastDone && lastDone.key !== seenDone.current && Date.now() - Date.parse(lastDone.at) < 8000) {
      setSelectedId("me");
      setBurst(lastDone.key);
    }
    seenDone.current = lastDone?.key;
  }, [lastDone]);

  // Pilot: the sample people with their sample chats. Backend: real friends'
  // pixel portraits (their frames and chats arrive in later slices).
  const { friends } = useFriends();
  const others: Entry[] = useMemo(
    () =>
      showSamples
        ? kadikoyFrames.map((f) => ({
            id: f.id,
            label: f.name,
            title: f.activity,
            image: f.image,
            friendId: f.id,
          }))
        : friends.map((f) => ({
            id: `friend-${f.id}`,
            label: f.name,
            title: f.name,
            image: f.image,
            realFriend: true,
          })),
    [friends],
  );
  const entries: Entry[] = useMemo(() => [mine, ...others], [mine, others]);

  const entry = (!collapsed && entries.find((e) => e.id === selectedId)) || mine;
  const date = entry.date ? new Date(entry.date) : new Date();
  const month = date.toLocaleDateString("tr-TR", { month: "long" });
  const weekday = date.toLocaleDateString("tr-TR", { weekday: "long" });

  const toggle = () => {
    const next = !collapsed;
    progress.value = withTiming(next ? 1 : 0, COLLAPSE);
    setCollapsed(next);
    if (next) setSelectedId("me");
    AsyncStorage.setItem(COLLAPSED_KEY, next ? "1" : "0").catch(() => {});
  };

  const open = () => {
    if (entry.realFriend) router.push("/invite");
    else if (entry.friendId) router.push(`/messages/${entry.friendId}`);
    else if (entry.taskId) router.push(`/todo/${entry.taskId}`);
    else if (story) router.push("/story/new");
    else router.push({ pathname: "/(onboarding)/character", params: { from: "profile" } });
  };
  const actionLabel = entry.realFriend
    ? "Arkadaşların"
    : entry.friendId
    ? `${entry.label}’e yaz`
    : entry.taskId
      ? "Görevi aç"
      : story
        ? "Yeni paylaşım"
        : "Karakterim";

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={collapsed ? "Arkadaş karelerini göster" : "Arkadaş karelerini gizle"}
        accessibilityState={{ expanded: !collapsed }}
        onPress={toggle}
        hitSlop={6}
      >
        {({ pressed }) => (
          <View style={[s.toggle, pressed && { opacity: 0.6 }]}>
            <Text style={s.toggleText}>Arkadaşların</Text>
            <Animated.View style={[s.miniStack, miniStyle]} pointerEvents="none">
              {others.slice(0, 3).map((f, i) => (
                <Image
                  key={f.id}
                  source={{ uri: f.image }}
                  style={[s.mini, { marginLeft: i ? -8 : 0 }]}
                />
              ))}
            </Animated.View>
            <View style={s.toggleIcon}>
              <Animated.View style={caretStyle}>
                <CaretUp size={14} color="#E6E7E9" weight="bold" />
              </Animated.View>
            </View>
          </View>
        )}
      </Pressable>

      <Animated.View
        style={[s.stripClip, stripStyle]}
        pointerEvents={collapsed ? "none" : "auto"}
        accessibilityElementsHidden={collapsed}
        importantForAccessibility={collapsed ? "no-hide-descendants" : "auto"}
      >
        <View
          style={s.strip}
          onLayout={(e) => {
            const h = e.nativeEvent.layout.height;
            if (h > 40) stripHeight.value = h;
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Hikâye ya da Keşfet paylaşımı ekle"
            onPress={() => router.push("/story/new")}
            style={s.person}
          >
            {({ pressed }) => (
              <>
                <View style={[s.thumb, s.add, pressed && { opacity: 0.7 }]}>
                  <Plus size={20} color="#E6E7E9" weight="bold" />
                </View>
                <Text style={s.personName}>Paylaş</Text>
              </>
            )}
          </Pressable>
          {entries.map((item) => {
            const selected = item.id === entry.id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={`${item.label}: ${item.title}`}
                accessibilityState={{ selected }}
                onPress={() => setSelectedId(item.id)}
                style={s.person}
              >
                <View style={[s.thumb, selected && s.selected]}>
                  <Image
                    source={item.asset ?? { uri: item.image }}
                    style={[s.thumbImage, !selected && s.muted]}
                  />
                </View>
                <Text style={[s.personName, selected && s.personNameOn]} numberOfLines={1}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Animated.View>

      <View style={s.paper}>
        <Animated.View style={[s.photo, photoStyle]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${entry.title}. ${actionLabel}`}
            onPress={open}
            style={StyleSheet.absoluteFill}
          >
            <Image
              source={entry.asset ?? { uri: entry.image }}
              // Explicit size: bundled images otherwise keep their pixel size.
              style={[StyleSheet.absoluteFill, s.fill]}
              resizeMode="cover"
            />
            <LinearGradient
              pointerEvents="none"
              colors={["rgba(0,0,0,.10)", "transparent", "rgba(13,15,19,.37)"]}
              style={StyleSheet.absoluteFill}
            />
            <View style={s.date}>
              <Text style={s.day}>{String(date.getDate()).padStart(2, "0")}</Text>
              <View>
                <Text style={s.month}>{month}</Text>
                <Text style={s.weekday}>{weekday}</Text>
              </View>
            </View>
            <View style={s.action}>
              <Text style={s.actionText}>{actionLabel}</Text>
              <ArrowUpRight size={14} color="white" />
            </View>
          </Pressable>
          {burst && entry.id === "me" ? (
            <CompletionDots key={burst} onDone={() => setBurst(undefined)} />
          ) : null}
        </Animated.View>
        <Text style={s.title}>{entry.title}</Text>
        {children}
      </View>
    </>
  );
}

const s = StyleSheet.create({
  toggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 14,
    marginTop: 14,
    minHeight: 32,
  },
  toggleText: { color: "#A9ABAF", fontSize: 13, fontWeight: "600", flex: 1 },
  miniStack: { flexDirection: "row" },
  mini: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: "#0D0F13",
  },
  toggleIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#24262B",
    alignItems: "center",
    justifyContent: "center",
  },
  stripClip: { overflow: "hidden" },
  // Absolute, so the shrinking clip never squeezes it: onLayout always reports
  // the full height (in-flow it shrank with the clip and later re-opened at ~12pt).
  strip: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "flex-start",
    gap: 6,
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 12,
  },
  person: { alignItems: "center", gap: 5, width: 62 },
  personName: { color: "#7C7F84", fontSize: 12, fontWeight: "600" },
  personNameOn: { color: "#F2F2F2" },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 15,
    overflow: "hidden",
    backgroundColor: "#202329",
  },
  selected: {
    width: 60,
    height: 60,
    borderRadius: 18,
    borderWidth: 3,
    borderColor: "#92999B",
  },
  add: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#4A4D53",
    backgroundColor: "#16181C",
  },
  thumbImage: { width: "100%", height: "100%" },
  fill: { width: "100%", height: "100%" },
  muted: { opacity: 0.54 },
  paper: {
    marginHorizontal: 6,
    padding: 4,
    paddingBottom: 16,
    backgroundColor: "#EEEDEC",
    borderRadius: 36,
  },
  photo: {
    aspectRatio: 1.37,
    width: "100%",
    borderRadius: 33,
    overflow: "hidden",
    backgroundColor: "#b7cabd",
  },
  date: {
    position: "absolute",
    alignSelf: "center",
    top: 10,
    flexDirection: "row",
    gap: 9,
    alignItems: "center",
    borderRadius: 13,
    paddingVertical: 6,
    paddingHorizontal: 13,
    backgroundColor: "#101216",
  },
  day: {
    fontSize: 22,
    fontFamily: "Menlo",
    fontVariant: ["tabular-nums"],
    color: "#F6F6F4",
  },
  month: { fontSize: 11, color: "#F6F6F4", fontWeight: "600" },
  weekday: { fontSize: 10, color: "#C3C4C7" },
  action: {
    position: "absolute",
    right: 12,
    bottom: 12,
    flexDirection: "row",
    gap: 5,
    alignItems: "center",
    backgroundColor: "rgba(28,32,32,.74)",
    borderWidth: 1,
    borderColor: "#a6aaa680",
    borderRadius: 22,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  actionText: { color: "white", fontSize: 12, fontWeight: "600" },
  title: {
    fontSize: 22,
    letterSpacing: -0.65,
    fontWeight: "600",
    color: "#191A1C",
    textAlign: "center",
    paddingHorizontal: 12,
    marginTop: 14,
  },
});
