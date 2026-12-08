import { uiText, useUiLanguage, appLocale } from "@/src/i18n/uiCopy";
import { router } from "expo-router";
import { CaretRight, CircleIcon } from "phosphor-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTodoStore } from "@state/useTodoStore";
import { calculateMockProductivityInsights } from "@/src/utils/productivityScore";
import {
  EmptyNote,
  FrameScreen,
  Inset,
  Metric,
  Paper,
  frame,
  frameText,
} from "@/src/ui/frame";

const getNearestLabel = (createdAt: string) => {
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) return uiText("Yakın");

  const diffMs = Math.abs(Date.now() - parsed.getTime());
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  if (diffMinutes < 60) return uiText("{{v1}} dk önce", [diffMinutes]);

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return uiText("{{v1}} sa önce", [diffHours]);

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return uiText("Dün");
  if (diffDays <= 7) return uiText("{{v1}} gün önce", [diffDays]);
  return parsed.toLocaleDateString(appLocale(), { day: "2-digit", month: "short" });
};

export default function ActiveStatsScreen() {
  useUiLanguage();
  const todos = useTodoStore((state) => state.todos);
  const activeTodos = todos.filter((item) => !item.isCompleted);
  const nearestTodos = [...activeTodos].sort((a, b) => {
    const aTime = new Date(a.createdAt).getTime();
    const bTime = new Date(b.createdAt).getTime();
    const now = Date.now();
    return Math.abs(now - aTime) - Math.abs(now - bTime);
  });
  const insights = calculateMockProductivityInsights(todos);
  const priorities = [
    { key: "low", label: uiText("Düşük"), value: insights.activeByPriority.low },
    { key: "medium", label: uiText("Orta"), value: insights.activeByPriority.medium },
    { key: "high", label: uiText("Yüksek"), value: insights.activeByPriority.high },
  ];
  const priorityTotal = Math.max(1, priorities.reduce((sum, p) => sum + p.value, 0));

  return (
    <FrameScreen title={uiText("Aktif Görevler")} back>
      <Text style={[frameText.onCanvas, styles.intro]}>{uiText("En yakın zamanda eklediğin aktif todo’lar burada listelenir. Her satırdan detay ekranına gidebilirsin.")}</Text>

      <Paper>
        <View style={styles.metricsRow}>
          <Metric value={activeTodos.length} label={uiText("Toplam aktif")} />
          <Metric value={insights.activeByPriority.high} label={uiText("Yüksek öncelik")} />
        </View>
      </Paper>

      <Paper title={uiText("Öncelik dağılımı")}>
        <View style={styles.bars}>
          {priorities.map((p) => (
            <View key={p.key} style={styles.barRow}>
              <Text style={styles.barLabel}>{p.label}</Text>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${(p.value / priorityTotal) * 100}%` }]} />
              </View>
              <Text style={styles.barValue}>{p.value}</Text>
            </View>
          ))}
        </View>
      </Paper>

      <Paper title={uiText("En yakındaki todo’lar")}>
        {nearestTodos.length === 0 ? (
          <EmptyNote title={uiText("Aktif görev bulunmuyor.")} />
        ) : (
          <Inset>
            {nearestTodos.map((todo, index) => (
              <Pressable
                key={todo.id}
                onPress={() => router.push(`/todo/${todo.id}`)}
                accessibilityRole="button"
                accessibilityLabel={uiText("{{v1}} detayını aç", [todo.title])}
              >
                {({ pressed }) => (
                  <View
                    style={[
                      styles.todoRow,
                      index < nearestTodos.length - 1 && styles.todoRowLine,
                      pressed && styles.pressed,
                    ]}
                  >
                    <CircleIcon size={20} color={frame.faint} />
                    <View style={styles.todoTextWrap}>
                      <Text style={styles.todoTitle} numberOfLines={1}>
                        {todo.title}
                      </Text>
                      <Text style={styles.todoSub}>
                        {todo.priority === "high"
                          ? uiText("Yüksek")
                          : todo.priority === "medium"
                            ? uiText("Orta")
                            : uiText("Düşük")}{" "}{uiText("öncelik ·") + " "}{getNearestLabel(todo.createdAt)}
                      </Text>
                    </View>
                    <CaretRight size={15} color={frame.faint} />
                  </View>
                )}
              </Pressable>
            ))}
          </Inset>
        )}
      </Paper>
    </FrameScreen>
  );
}

const styles = StyleSheet.create({
  intro: { marginHorizontal: 16, marginBottom: 14, lineHeight: 21 },
  metricsRow: { flexDirection: "row", gap: 8 },
  bars: { gap: 12 },
  barRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  barLabel: { width: 58, fontSize: 15, fontWeight: "600", color: frame.ink },
  barValue: {
    minWidth: 24,
    textAlign: "right",
    fontSize: 15,
    fontWeight: "600",
    color: frame.ink,
    fontVariant: ["tabular-nums"],
  },
  track: {
    flex: 1,
    height: 10,
    borderRadius: 5,
    backgroundColor: frame.inset,
    overflow: "hidden",
  },
  fill: { height: "100%", borderRadius: 5, backgroundColor: frame.ink },
  todoRow: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  todoRowLine: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(0,0,0,0.12)",
  },
  pressed: { opacity: 0.6 },
  todoTextWrap: { flex: 1 },
  todoTitle: { fontSize: 15, fontWeight: "600", color: frame.ink },
  todoSub: { marginTop: 2, fontSize: 13, color: frame.muted },
});
