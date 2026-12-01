import {
  HomeMapScroll,
  PREVIEW_HEIGHT,
  PREVIEW_WIDTH,
} from "@/src/discovery/ExpandingMap";
import Animated, { useAnimatedScrollHandler } from "react-native-reanimated";
import { JournalGallery } from "@/src/pixel/JournalGallery";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useContext, useMemo, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  CheckCircle,
  CircleDashed,
  ChartLineUp,
  Trophy,
  Sparkle,
} from "phosphor-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ProductivityScoreSheet } from "@/src/components/ProductivityScoreSheet";
import { TaskCard } from "@/src/components/TaskCard";
import { SegmentedControl } from "@/src/components/SegmentedControl";
import { useTodoStore } from "@state/useTodoStore";
import { calculateMockProductivityInsights } from "@/src/utils/productivityScore";
import { radius, spacing } from "@/src/ui/tokens";

const SEGMENTS = [
  { key: "all", label: "Tümü" },
  { key: "habits", label: "Alışkanlıklar" },
  { key: "goals", label: "Hedefler" },
];

const HOME_LAYER = {
  bg: "#0D0F13",
  panel: "#FAFAF9",
  inset: "#EDEDEB",
  border: "rgba(0, 0, 0, 0.04)",
  borderStrong: "rgba(0, 0, 0, 0.08)",
} as const;

const HOME_CARD_SHADOW = {
  shadowColor: "rgba(0, 0, 0, 0.06)",
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 1,
  shadowRadius: 24,
  elevation: 6,
} as const;

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const scrollY = useContext(HomeMapScroll);
  const onScroll = useAnimatedScrollHandler((event) => {
    if (scrollY) scrollY.value = event.contentOffset.y;
  });
  const [isScoreSheetVisible, setIsScoreSheetVisible] = useState(false);
  const [activeSegment, setActiveSegment] = useState("all");
  const { todos, toggleTodo, generationError, clearGenerationError } =
    useTodoStore();

  const completedCount = todos.filter((item) => item.isCompleted).length;
  const activeCount = todos.length - completedCount;
  const completionRate = todos.length
    ? Math.round((completedCount / todos.length) * 100)
    : 0;
  const allDone = todos.length > 0 && completedCount === todos.length;
  const productivityInsights = useMemo(
    () => calculateMockProductivityInsights(todos),
    [todos],
  );

  const filteredTodos = useMemo(() => {
    if (activeSegment === "all") return todos.filter((t) => !t.isCompleted);
    if (activeSegment === "habits") {
      return todos.filter(
        (t) =>
          (t.recurrence === "daily" ||
            t.recurrence === "weekly" ||
            t.recurrence === "weekend") &&
          !t.isCompleted,
      );
    }
    return todos.filter((t) => t.recurrence === "once" && !t.isCompleted);
  }, [todos, activeSegment]);

  return (
    <View style={styles.container}>
      <StatusBar hidden />
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={[styles.header, { marginTop: insets.top + 8 }]}>
          <Text accessibilityRole="header" style={styles.pageTitle}>
            Günlüğüm
          </Text>
          <Pressable
            style={{ height: PREVIEW_HEIGHT, width: PREVIEW_WIDTH }}
            accessibilityRole="button"
            accessibilityLabel="Kadıköy haritasını aç"
            accessibilityHint="Keşfet sekmesinde yakındaki kareleri gösterir."
            onPress={() => router.navigate("/(tabs)/explore")}
          />
        </View>
        <JournalGallery>
          <View style={styles.stats}>
            {[
              {
                icon: CheckCircle,
                label: "Tamamlanan",
                value: completedCount,
                path: "/stats/completed",
              },
              {
                icon: CircleDashed,
                label: "Aktif",
                value: activeCount,
                path: "/stats/active",
              },
              {
                icon: ChartLineUp,
                label: "Tamamlama",
                value: "%" + completionRate,
                path: "/stats/completion",
              },
            ].map(({ icon: Icon, label, value, path }) => (
              <Pressable
                key={label}
                accessibilityRole="button"
                accessibilityLabel={label + " ekranını aç"}
                onPress={() =>
                  router.push(
                    path as
                      | "/stats/completed"
                      | "/stats/active"
                      | "/stats/completion",
                  )
                }
                style={styles.statButton}
              >
                <Icon size={15} color="#515357" />
                <Text style={styles.statText}>
                  {value} {label.toLocaleLowerCase("tr-TR")}
                </Text>
              </Pressable>
            ))}
          </View>
        </JournalGallery>
        <View style={styles.taskPanel}>
          <View style={styles.taskHeader}>
            <Text style={styles.taskHeaderText}>Görevlerim</Text>
            <Text style={styles.badgeText}>{filteredTodos.length}</Text>
          </View>
          <View style={{ marginBottom: 12 }}>
            <SegmentedControl
              segments={SEGMENTS}
              activeKey={activeSegment}
              onSelect={setActiveSegment}
            />
          </View>
          {generationError ? (
            <TouchableOpacity
              onPress={clearGenerationError}
              style={styles.errorBanner}
            >
              <Text style={styles.errorText}>{generationError}</Text>
            </TouchableOpacity>
          ) : null}

          {allDone ? (
            <View style={styles.completedBanner}>
              <View style={styles.completedIconWrap}>
                <Trophy size={24} color="#111111" weight="fill" />
              </View>
              <Text style={styles.completedTitle}>Tebrikler!</Text>
              <Text style={styles.completedDesc}>
                Bugünkü tüm görevlerini tamamladın.
              </Text>
            </View>
          ) : filteredTodos.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>
                {activeCount
                  ? "Bu grupta aktif görev yok"
                  : "Henüz görev eklenmedi"}
              </Text>
              <Pressable
                accessibilityRole="button"
                style={styles.emptyAction}
                onPress={() =>
                  activeCount
                    ? setActiveSegment("all")
                    : router.push("/todo/new")
                }
              >
                <Text style={styles.emptyActionText}>
                  {activeCount ? "Tüm görevleri göster" : "İlk görevimi ekle"}
                </Text>
              </Pressable>
            </View>
          ) : (
            filteredTodos.map((item) => (
              <TaskCard
                key={item.id}
                title={item.title}
                category={item.category}
                priority={item.priority}
                isCompleted={item.isCompleted}
                recurrence={item.recurrence}
                onToggle={() => toggleTodo(item.id)}
                onPress={() => router.push(`/todo/${item.id}`)}
              />
            ))
          )}

          <View style={styles.tools}>
            <Pressable
              style={styles.toolButton}
              accessibilityRole="button"
              onPress={() => router.push("/ai-assistant")}
            >
              <Sparkle size={16} />
              <Text style={styles.toolText}>AI asistanı</Text>
            </Pressable>
            <Pressable
              style={styles.toolButton}
              accessibilityRole="button"
              onPress={() => setIsScoreSheetVisible(true)}
            >
              <Text style={styles.toolText}>
                Verimlilik puanı · {productivityInsights.score}
              </Text>
            </Pressable>
          </View>
        </View>
      </Animated.ScrollView>

      <ProductivityScoreSheet
        visible={isScoreSheetVisible}
        insights={productivityInsights}
        onClose={() => setIsScoreSheetVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HOME_LAYER.bg,
  },
  scrollContent: {
    paddingBottom: 120,
  },
  header: {
    marginHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pageTitle: {
    fontSize: 23,
    fontWeight: "500",
    letterSpacing: -0.6,
    color: "#FAFAFA",
  },
  stats: {
    marginTop: 14,
    marginHorizontal: 12,
    minHeight: 44,
    borderRadius: 23,
    backgroundColor: "#DBDBDA",
    flexDirection: "row",
    alignItems: "stretch",
  },
  statButton: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  statText: {
    fontSize: 11,
    color: "#45474A",
    fontWeight: "500",
    flexShrink: 1,
  },
  taskPanel: {
    backgroundColor: "#EEEDEC",
    marginHorizontal: 6,
    marginTop: 5,
    borderRadius: 34,
    padding: 18,
  },
  taskHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  taskHeaderText: {
    fontSize: 22,
    fontWeight: "600",
    color: "#15171A",
    letterSpacing: -0.6,
  },
  badgeText: { fontSize: 15, color: "#595B60", fontVariant: ["tabular-nums"] },
  tools: {
    marginTop: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    flexWrap: "wrap",
  },
  toolButton: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  toolText: { fontSize: 13, color: "#43444A", fontWeight: "500" },
  errorBanner: {
    marginBottom: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: HOME_LAYER.inset,
    borderWidth: 1,
    borderColor: HOME_LAYER.border,
    padding: spacing.sm,
  },
  errorText: {
    color: "rgba(17, 17, 17, 0.6)",
    fontSize: 13,
  },
  empty: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: HOME_LAYER.borderStrong,
    borderStyle: "dashed",
    paddingVertical: 16,
    paddingHorizontal: spacing.md,
    alignItems: "center",
    gap: 4,
    marginTop: 2,
    backgroundColor: HOME_LAYER.inset,
  },
  emptyTitle: {
    fontSize: 17,
    lineHeight: 21,
    fontWeight: "600",
    color: "#111111",
    textAlign: "center",
  },
  emptyAction: {
    minHeight: 44,
    marginTop: 6,
    paddingHorizontal: 17,
    borderRadius: 22,
    justifyContent: "center",
    backgroundColor: "#191A1C",
  },
  emptyActionText: { color: "white", fontWeight: "600", fontSize: 13 },
  completedBanner: {
    borderRadius: 18,
    backgroundColor: HOME_LAYER.inset,
    borderWidth: 1,
    borderColor: HOME_LAYER.border,
    paddingVertical: 20,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
    gap: 6,
    marginTop: 2,
    marginBottom: spacing.sm,
    ...HOME_CARD_SHADOW,
    shadowRadius: 12,
  },
  completedIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: HOME_LAYER.panel,
    borderWidth: 1,
    borderColor: HOME_LAYER.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  completedTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111111",
  },
  completedDesc: {
    fontSize: 13,
    color: "rgba(17, 17, 17, 0.55)",
    textAlign: "center",
  },
});
