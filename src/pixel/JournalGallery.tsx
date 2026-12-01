import { useMemo, useState, type ReactNode } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { ArrowUpRight } from "phosphor-react-native";
import { router } from "expo-router";
import { useSessionStore } from "@/src/state/useSessionStore";
import { useTodoStore } from "@/src/state/useTodoStore";
import { defaultAvatar, renderScene, sceneFor, type Scene } from "./scene";

type Entry = { id: string; title: string; scene: Scene; completed?: string };
const samples: Entry[] = [
  { id: "sample-walk", title: "Köpeğimle yürüyüş", scene: "walk" },
  { id: "sample-bed", title: "Yatağımı toplamak", scene: "bed" },
  { id: "sample-read", title: "Kitap molası", scene: "read" },
  { id: "sample-feed", title: "Mahallenin kedileri", scene: "feed" },
  { id: "sample-shop", title: "Mama alışverişi", scene: "shop" },
];

export function JournalGallery({ children }: { children: ReactNode }) {
  const avatar = useSessionStore((s) => s.pixelAvatar);
  const todos = useTodoStore((s) => s.todos);
  const [choice, setChoice] = useState<{ id: string; latest: string }>();
  const entries = useMemo(() => {
    const recent = todos
      .filter((t) => t.isCompleted)
      .sort((a, b) =>
        (b.completedAt ?? b.createdAt).localeCompare(
          a.completedAt ?? a.createdAt,
        ),
      )
      .slice(0, 5)
      .map((t) => ({
        id: t.id,
        title: t.title,
        scene: sceneFor(t.title),
        completed: t.completedAt ?? t.createdAt,
      }));
    const used = new Set(recent.map((item) => item.scene));
    return [
      ...recent,
      ...samples.filter((item) => !used.has(item.scene)),
    ].slice(0, 5);
  }, [todos]);
  const images = useMemo(() => {
    const scenes = new Map<Scene, string>();
    for (const item of entries)
      if (!scenes.has(item.scene))
        scenes.set(
          item.scene,
          renderScene(item.scene, avatar ?? defaultAvatar),
        );
    return scenes;
  }, [entries, avatar]);
  const latest = entries[0].id;
  const entry =
    entries.find(
      (item) => choice?.latest === latest && item.id === choice.id,
    ) ?? entries[0];
  const date = entry.completed ? new Date(entry.completed) : new Date();
  const month = date.toLocaleDateString("tr-TR", { month: "long" });
  const weekday = date.toLocaleDateString("tr-TR", { weekday: "long" });

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.strip}
      >
        {entries.map((item) => {
          const selected = item.id === entry.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={item.title + " karesini göster"}
              accessibilityState={{ selected }}
              onPress={() => setChoice({ id: item.id, latest })}
              style={[s.thumb, selected && s.selected]}
            >
              <Image
                source={{ uri: images.get(item.scene) }}
                style={[s.thumbImage, !selected && s.muted]}
              />
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={s.paper}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            entry.completed ? entry.title + " sahnesi" : "Karakterimi düzenle"
          }
          onPress={() =>
            entry.completed
              ? router.push(`/todo/${entry.id}`)
              : router.push({
                  pathname: "/(onboarding)/photo",
                  params: { from: "profile" },
                })
          }
          style={s.photo}
        >
          <Image
            source={{ uri: images.get(entry.scene) }}
            style={StyleSheet.absoluteFill}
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
            <Text style={s.actionText}>
              {entry.completed ? "Görevi aç" : "Karakterim"}
            </Text>
            <ArrowUpRight size={14} color="white" />
          </View>
        </Pressable>
        <View style={s.dots}>
          {entries.map((item) => (
            <View
              key={item.id}
              style={[s.dot, item.id === entry.id && s.longDot]}
            />
          ))}
        </View>
        <Text style={s.title}>{entry.title}</Text>
        <Text style={s.subtitle}>
          {entry.completed ? "Tamamladığın görev" : "Örnek piksel karesi"}
        </Text>
        {children}
      </View>
    </>
  );
}

const s = StyleSheet.create({
  strip: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 12,
    paddingVertical: 12,
    minHeight: 84,
  },
  thumb: {
    width: 46,
    height: 46,
    borderRadius: 13,
    overflow: "hidden",
    backgroundColor: "#202329",
  },
  selected: {
    width: 62,
    height: 62,
    borderRadius: 17,
    borderWidth: 3,
    borderColor: "#92999B",
  },
  thumbImage: { width: "100%", height: "100%" },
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
  dots: {
    flexDirection: "row",
    gap: 3,
    alignSelf: "center",
    marginVertical: 10,
  },
  dot: { width: 4, height: 4, borderRadius: 4, backgroundColor: "#BDBBB9" },
  longDot: { width: 14, backgroundColor: "#767779" },
  title: {
    fontSize: 22,
    letterSpacing: -0.65,
    fontWeight: "600",
    color: "#191A1C",
    textAlign: "center",
    paddingHorizontal: 12,
  },
  subtitle: {
    fontSize: 14,
    color: "#626367",
    textAlign: "center",
    marginTop: 3,
  },
});
