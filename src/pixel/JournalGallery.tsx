import { HomeAreaCard } from "@/src/discovery/HomeAreaCard";
import { useProfileAge } from "@/src/profile/useProfileAge";
import { uiText, useUiLanguage, appLocale } from "@/src/i18n/uiCopy";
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
import { ArrowUpRight, CaretLeft, CaretRight, CaretUp, Plus } from "phosphor-react-native";
import { router } from "expo-router";
import { kadikoyFrames, showSamples } from "@/src/discovery/frames";
import { useFriends } from "@/src/social/friends";
import { useTodoStore } from "@/src/state/useTodoStore";
import { useExplorePosts } from "@/src/stories/useStoryStore";
import { DISCOVERY_ACTIVITIES } from "@/src/discovery/activities";
import { useEventFrames } from "@/src/together/eventFrames";
import { useSharedFrames } from "@/src/together/sharedFrames";
import { CompletionDots } from "./DotMatrix";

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
/** Strip slot of the shared frames; the card shows the picked one. */
const TOGETHER_ID = "together";

type Entry = {
  id: string;
  label: string;
  title: string;
  image: string;
  /** Friend id for the message action. */
  friendId?: string;
  /** A real (server) friend: the action opens the friends screen. */
  realFriend?: boolean;
  /** Frozen shared-task frame: the action opens that task in Görevler. */
  sharedTaskId?: string;
  /** Completed event plan: shown as an event, never as a task; no action. */
  eventActivity?: string;
  date?: string;
};

/** One page of the "together" slot: a shared task or a completed event plan. */
type Joint = {
  id: string;
  title: string;
  peerName: string;
  /** Shown on the card and used for ordering. */
  date: string;
  /** When the frame came to be (focus a fresh one once). */
  doneAt: string;
  image: string;
  sharedTaskId?: string;
  eventActivity?: string;
};

export function JournalGallery({ children }: { children: ReactNode }) {
  const uiLanguage = useUiLanguage();
  const { age } = useProfileAge();
  const todos = useTodoStore((st) => st.todos);
  const photo = useExplorePosts().find((post) => post.format === "photo");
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

  const mine = useMemo<Entry>(() => ({
    id: "me",
    label: uiText("Sen"),
    title: photo?.caption ?? "",
    image: photo?.image ?? "",
    date: photo?.createdAt,
  }), [photo, uiLanguage]);

  const photoId = photo?.id;
  useEffect(() => {
    if (photoId) setSelectedId("me");
  }, [photoId]);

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
  // Frozen shared-task frames of the signed-in account (identical on both
  // phones), newest first. One "together" slot sits next to "Sen" and never
  // replaces your own frame; the card pages through every retained frame.
  const { frames: sharedFrames, settled: sharedSettled } = useSharedFrames();
  // Completed event plans of the same account join the slot as events (ids
  // "event:<planId>" never collide with "shared:<taskId>").
  const eventFrames = useEventFrames();
  const jointFrames = useMemo<Joint[]>(() => {
    const byId = new Map<string, Joint>();
    for (const f of sharedFrames)
      byId.set(f.id, {
        id: f.id,
        title: f.title,
        peerName: f.peerName,
        date: f.finishedAt,
        doneAt: f.finishedAt,
        image: f.image,
        sharedTaskId: f.taskId,
      });
    for (const f of eventFrames)
      if (!byId.has(f.id))
        byId.set(f.id, {
          id: f.id,
          title: f.title,
          peerName: f.peerName,
          date: f.date,
          doneAt: f.completedAt,
          get image() { return f.image; },
          eventActivity: DISCOVERY_ACTIVITIES.find((activity) => activity.id === f.activity)?.label ?? uiText("Etkinlik"),
        });
    return [...byId.values()].sort(
      (a, b) => Date.parse(b.date) - Date.parse(a.date) || a.id.localeCompare(b.id),
    );
  }, [sharedFrames, eventFrames, uiLanguage]);
  // Freshest by completion (an event from last week confirmed just now counts).
  const joint = useMemo(
    () =>
      jointFrames.reduce<Joint | undefined>(
        (best, f) => (!best || Date.parse(f.doneAt) > Date.parse(best.doneAt) ? f : best),
        undefined,
      ),
    [jointFrames],
  );
  // Picked by frame id, so a newly frozen frame doesn't shift what you look at.
  const [sharedPick, setSharedPick] = useState<string>();
  const pickedIndex = Math.max(0, jointFrames.findIndex((f) => f.id === sharedPick));
  const picked = jointFrames[pickedIndex];
  const together = useMemo<Entry | null>(
    () =>
      picked
        ? {
            id: TOGETHER_ID,
            label: uiText("{{v1}} ile", [picked.peerName]),
            title: picked.title,
            image: picked.image,
            date: picked.date,
            sharedTaskId: picked.sharedTaskId,
            eventActivity: picked.eventActivity,
          }
        : null,
    [picked, uiLanguage],
  );
  // A frame that froze while the app was open (the friend finished second)
  // comes into view once; frames already known at launch don't steal focus.
  const seenJoint = useRef<string | undefined>(undefined);
  const jointKnown = useRef(false);
  useEffect(() => {
    if (!sharedSettled) return;
    if (
      jointKnown.current &&
      joint &&
      joint.id !== seenJoint.current &&
      Date.now() - Date.parse(joint.doneAt) < 10 * 60_000
    ) {
      setSharedPick(joint.id);
      setSelectedId(TOGETHER_ID);
    }
    jointKnown.current = true;
    seenJoint.current = joint?.id;
  }, [joint, sharedSettled]);

  const entries: Entry[] = useMemo(
    () => (together ? [mine, together, ...others] : [mine, ...others]),
    [mine, together, others],
  );

  const entry = (!collapsed && entries.find((e) => e.id === selectedId)) || mine;
  const date = entry.date ? new Date(entry.date) : new Date();
  const month = date.toLocaleDateString(appLocale(), { month: "long" });
  const weekday = date.toLocaleDateString(appLocale(), { weekday: "long" });

  const toggle = () => {
    const next = !collapsed;
    progress.value = withTiming(next ? 1 : 0, COLLAPSE);
    setCollapsed(next);
    if (next) setSelectedId("me");
    AsyncStorage.setItem(COLLAPSED_KEY, next ? "1" : "0").catch(() => {});
  };

  // An event frame is a memory, not a task: no task screen behind it, and the
  // pilot has no plan detail screen, so the card only tells what it was.
  const homeMap = entry.id === "me" && !entry.image && age != null && age >= 18;
  const isEvent = !!entry.eventActivity;
  const open = () => {
    if (isEvent) return;
    if (entry.sharedTaskId)
      router.navigate({ pathname: "/(tabs)/tasks", params: { shared: entry.sharedTaskId } });
    else if (entry.realFriend) router.push("/invite");
    else if (entry.friendId) router.push(`/messages/${entry.friendId}`);
    else router.push({ pathname: "/story/new", params: { kind: "explore", from: "home" } });
  };
  const actionLabel = entry.eventActivity
    ? uiText("Ortak etkinlik · {{v1}}", [entry.eventActivity])
    : entry.sharedTaskId
    ? uiText("Ortak görevi aç")
    : entry.realFriend
    ? uiText("Arkadaşların")
    : entry.friendId
    ? uiText("{{v1}}’e yaz", [entry.label])
    : uiText("Fotoğraf paylaş");

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={collapsed ? uiText("Arkadaş karelerini göster") : uiText("Arkadaş karelerini gizle")}
        accessibilityState={{ expanded: !collapsed }}
        onPress={toggle}
        hitSlop={6}
      >
        {({ pressed }) => (
          <View style={[s.toggle, pressed && { opacity: 0.6 }]}>
            <Text style={s.toggleText}>{uiText("Arkadaşların")}</Text>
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
          {entries.map((item) => {
            const selected = item.id === entry.id;
            const thumb = (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={[item.label, item.title].filter(Boolean).join(", ")}
                accessibilityState={{ selected }}
                onPress={() => setSelectedId(item.id)}
                style={s.person}
              >
                <View style={[s.thumb, selected && s.selected]}>
                  {item.image ? (
                    <Image source={{ uri: item.image }} style={[s.thumbImage, !selected && s.muted]} />
                  ) : (
                    <View style={s.emptyThumb}><Plus size={21} color="#C6C8CB" /></View>
                  )}
                </View>
                <Text style={[s.personName, selected && s.personNameOn]} numberOfLines={1}>
                  {item.label}
                </Text>
              </Pressable>
            );
            if (item.id !== "me") return thumb;
            // The badge is a sibling (not nested), so the thumbnail still only
            // selects and the badge is its own accessibility element.
            return (
              <View key={item.id} style={s.meSlot}>
                {thumb}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={uiText("Haritada hikâye paylaş")}
                  accessibilityHint={uiText("24 saat Keşfet haritasında görünen bir piksel kare paylaşırsın")}
                  onPress={() => router.push({ pathname: "/story/new", params: { kind: "map" } })}
                  hitSlop={5}
                  style={[s.badgeHit, { top: (selected ? 60 : 52) - 26 }]}
                >
                  {({ pressed }) => (
                    <View style={[s.badge, pressed && { opacity: 0.7 }]}>
                      <Plus size={13} color="#101216" weight="bold" />
                    </View>
                  )}
                </Pressable>
              </View>
            );
          })}
        </View>
      </Animated.View>

      <View style={s.paper}>
        <Animated.View style={[s.photo, photoStyle]}>
          {homeMap ? <HomeAreaCard /> : entry.id === "me" && !entry.image ? (
            <Pressable accessibilityRole="button" accessibilityLabel={actionLabel} onPress={open}
              style={s.emptyPhoto}>
              <View style={s.addCircle}><Plus size={30} weight="regular" color="#202225" /></View>
              <Text style={s.emptyLabel}>{actionLabel}</Text>
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole={isEvent ? "image" : "button"}
              accessibilityLabel={
                isEvent
                  ? uiText("{{v1}}. {{v2}} tamamlanan ortak etkinlik: {{v3}}, {{v4}}", [entry.title, entry.label, entry.eventActivity, date.toLocaleDateString(appLocale(), { day: "numeric", month: "long" })])
                  : `${entry.title}. ${actionLabel}`
              }
              disabled={isEvent}
              onPress={open}
              style={StyleSheet.absoluteFill}
            >
              <Image
                source={{ uri: entry.image }}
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
                <Text style={s.actionText} numberOfLines={1}>{actionLabel}</Text>
                {isEvent ? null : <ArrowUpRight size={14} color="white" />}
              </View>
            </Pressable>
          )}
          {entry.id === TOGETHER_ID && jointFrames.length > 1 ? (
            <View style={s.pager}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={uiText("Daha yeni ortak kare")}
                accessibilityState={{ disabled: pickedIndex === 0 }}
                disabled={pickedIndex === 0}
                onPress={() => setSharedPick(jointFrames[pickedIndex - 1]?.id)}
                hitSlop={8}
                style={({ pressed }) => [s.pagerButton, (pressed || pickedIndex === 0) && { opacity: 0.4 }]}
              >
                <CaretLeft size={14} color="white" weight="bold" />
              </Pressable>
              <Text style={s.pagerText} accessibilityLabel={uiText("{{v1}} ortak kareden {{v2}}.", [jointFrames.length, pickedIndex + 1])}>
                {pickedIndex + 1}/{jointFrames.length}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={uiText("Daha eski ortak kare")}
                accessibilityState={{ disabled: pickedIndex === jointFrames.length - 1 }}
                disabled={pickedIndex === jointFrames.length - 1}
                onPress={() => setSharedPick(jointFrames[pickedIndex + 1]?.id)}
                hitSlop={8}
                style={({ pressed }) => [
                  s.pagerButton,
                  (pressed || pickedIndex === jointFrames.length - 1) && { opacity: 0.4 },
                ]}
              >
                <CaretRight size={14} color="white" weight="bold" />
              </Pressable>
            </View>
          ) : null}
          {burst && entry.id === "me" ? (
            <CompletionDots key={burst} onDone={() => setBurst(undefined)} />
          ) : null}
        </Animated.View>
        {homeMap && <Pressable accessibilityRole="button" onPress={open} style={s.shareRow}><Plus size={18} color="#212321"/><Text style={s.emptyLabel}>{actionLabel}</Text></Pressable>}
        {entry.title ? <Text style={s.title}>{entry.title}</Text> : null}
        {children}
      </View>
    </>
  );
}

const s = StyleSheet.create({
  shareRow: { minHeight: 44, flexDirection: "row", gap: 7, alignItems: "center", justifyContent: "center" },
  emptyThumb: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyPhoto: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: "#E2E1DD" },
  addCircle: { width: 62, height: 62, borderRadius: 31, backgroundColor: "#F8F8F6", alignItems: "center", justifyContent: "center" },
  emptyLabel: { fontSize: 15, fontWeight: "600", color: "#43464A" },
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
  meSlot: { position: "relative" },
  // 34pt target + 5pt hitSlop each side ≈ 44pt; the visible badge is 24pt.
  badgeHit: {
    position: "absolute",
    right: -6,
    width: 34,
    height: 34,
    alignItems: "flex-end",
    justifyContent: "flex-end",
  },
  badge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#C6F36B",
    borderWidth: 2,
    borderColor: "#0D0F13",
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
    // Leaves room for the pager on the left; long event labels truncate.
    maxWidth: "58%",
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
  actionText: { color: "white", fontSize: 12, fontWeight: "600", flexShrink: 1 },
  // Same glass as the action pill, mirrored to the left corner.
  pager: {
    position: "absolute",
    left: 12,
    bottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: "rgba(28,32,32,.74)",
    borderWidth: 1,
    borderColor: "#a6aaa680",
    borderRadius: 22,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  pagerButton: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
  pagerText: {
    color: "white",
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    minWidth: 30,
    textAlign: "center",
  },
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
