import { uiText, useUiLanguage, appLocale } from "@/src/i18n/uiCopy";
import { router } from "expo-router";
import { CaretRight, CheckCircle } from "phosphor-react-native";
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

export default function CompletedStatsScreen() {
  useUiLanguage();
  const todos = useTodoStore((state) => state.todos);
  const completedTodos = todos
    .filter((item) => item.isCompleted)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const insights = calculateMockProductivityInsights(todos);
  const maxCategory = Math.max(1, ...insights.completedByCategory.map((item) => item.completed));

  return (
    <FrameScreen title={uiText("Tamamlananlar")} back>
      <Text style={[frameText.onCanvas, styles.intro]}>{uiText("Tamamladığın todo listesi. Her satırdan todo detay ekranına gidebilirsin.")}</Text>

      <Paper>
        <View style={styles.metricsRow}>
          <Metric value={completedTodos.length} label={uiText("Toplam tamamlanan")} />
          <Metric value={`%${insights.completionRate}`} label={uiText("Tamamlama oranı")} />
        </View>
      </Paper>

      <Paper title={uiText("Kategoriye göre")}>
        {insights.completedByCategory.length === 0 ? (
          <EmptyNote title={uiText("Henüz tamamlanan kategori verisi yok.")} />
        ) : (
          <View style={styles.bars}>
            {insights.completedByCategory.map((item) => (
              <View key={item.category} style={styles.barRow}>
                <View style={styles.barHead}>
                  <Text style={styles.barLabel}>{item.category}</Text>
                  <Text style={styles.barValue}>{item.completed}{" " + uiText("görev")}</Text>
                </View>
                <View style={styles.track}>
                  <View
                    style={[styles.fill, { width: `${(item.completed / maxCategory) * 100}%` }]}
                  />
                </View>
              </View>
            ))}
          </View>
        )}
      </Paper>

      <Paper title={uiText("Tamamlanan görevler")}>
        {completedTodos.length === 0 ? (
          <EmptyNote title={uiText("Henüz tamamlanan görev yok.")} />
        ) : (
          <Inset>
            {completedTodos.map((todo, index) => (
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
                      index < completedTodos.length - 1 && styles.todoRowLine,
                      pressed && styles.pressed,
                    ]}
                  >
                    <CheckCircle size={20} color={frame.success} weight="fill" />
                    <View style={styles.todoTextWrap}>
                      <Text style={styles.todoTitle} numberOfLines={1}>
                        {todo.title}
                      </Text>
                      <Text style={styles.todoSub}>
                        {todo.recurrence === "once" ? uiText("Görev") : uiText("Alışkanlık")} ·{" "}
                        {new Date(todo.createdAt).toLocaleDateString(appLocale(), {
                          day: "2-digit",
                          month: "short",
                        })}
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
  bars: { gap: 14 },
  barRow: { gap: 6 },
  barHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  barLabel: { fontSize: 15, fontWeight: "600", color: frame.ink },
  barValue: {
    fontSize: 14,
    color: frame.muted,
    fontVariant: ["tabular-nums"],
  },
  track: {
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
