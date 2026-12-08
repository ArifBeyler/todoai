import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { TrendDown, TrendUp } from "phosphor-react-native";
import { StyleSheet, Text, View } from "react-native";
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

const TrendChip = ({ delta }: { delta: number }) => {
  useUiLanguage();
  if (delta > 0) {
    return (
      <View style={[styles.trendChip, { backgroundColor: frame.successSoft }]}>
        <TrendUp size={14} color={frame.success} weight="bold" />
        <Text style={[styles.trendText, { color: frame.success }]}>+{delta}{" " + uiText("haftalık ivme")}</Text>
      </View>
    );
  }

  if (delta < 0) {
    return (
      <View style={[styles.trendChip, { backgroundColor: frame.dangerSoft }]}>
        <TrendDown size={14} color={frame.danger} weight="bold" />
        <Text style={[styles.trendText, { color: frame.danger }]}>{delta}{" " + uiText("haftalık ivme")}</Text>
      </View>
    );
  }

  return (
    <View style={styles.trendChip}>
      <View style={styles.trendDot} />
      <Text style={styles.trendText}>{uiText("Dengeli ivme")}</Text>
    </View>
  );
};

export default function CompletionStatsScreen() {
  useUiLanguage();
  const todos = useTodoStore((state) => state.todos);
  const insights = calculateMockProductivityInsights(todos);
  const maxCategory = Math.max(1, ...insights.completedByCategory.map((item) => item.completed));
  const breakdown = [
    { label: uiText("Görev ekleme puanı"), value: insights.pointBreakdown.addedPoints },
    { label: uiText("Tamamlama puanı"), value: insights.pointBreakdown.completedPoints },
    { label: uiText("Tutarlılık bonusu"), value: insights.pointBreakdown.consistencyBonus },
  ];

  return (
    <FrameScreen title={uiText("Tamamlama Analizi")} back>
      <Text style={[frameText.onCanvas, styles.intro]}>{uiText("Skor mantığını, puan kırılımlarını ve haftalık performansını detaylı inceleyebilirsin.")}</Text>

      <Paper>
        <Text style={styles.scoreLabel}>{uiText("Productivity Skoru")}</Text>
        <Text
          style={styles.scoreValue}
          accessibilityLabel={uiText("Productivity skoru {{v1}}", [insights.score])}
        >
          {insights.score}
        </Text>
        <TrendChip delta={insights.scoreDeltaWeekly} />

        <View style={styles.metricsGrid}>
          <View style={styles.metricsRow}>
            <Metric value={`%${insights.completionRate}`} label={uiText("Tamamlama oranı")} />
            <Metric value={uiText("{{v1}} gün", [insights.streakDays])} label="Streak" />
          </View>
          <View style={styles.metricsRow}>
            <Metric value={insights.streakLevel} label={uiText("Seviye")} />
            <Metric value={`%${insights.onTimeRate}`} label={uiText("Zamanında oran")} />
          </View>
        </View>
      </Paper>

      <Paper title={uiText("Puan kırılımı")}>
        <Inset>
          {breakdown.map((item) => (
            <View key={item.label} style={[styles.line, styles.lineDivider]}>
              <Text style={styles.lineLabel}>{item.label}</Text>
              <Text style={styles.lineValue}>+{item.value}</Text>
            </View>
          ))}
          <View style={styles.line}>
            <Text style={styles.totalLabel}>{uiText("Toplam etki")}</Text>
            <Text style={styles.totalValue}>{insights.pointBreakdown.total}</Text>
          </View>
        </Inset>
      </Paper>

      <Paper title={uiText("Kategori performansı")}>
        {insights.topCategories.length > 0 ? (
          <View style={styles.chipsWrap}>
            {insights.topCategories.map((item) => (
              <View key={item.category} style={styles.chip}>
                <Text style={styles.chipText}>
                  {item.category} +{item.points}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {insights.completedByCategory.length === 0 ? (
          <EmptyNote title={uiText("Henüz kategori bazlı tamamlanan veri yok.")} />
        ) : (
          <View style={styles.bars}>
            {insights.completedByCategory.map((item) => (
              <View key={item.category} style={styles.barBlock}>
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

      <Paper title={uiText("Son 7 günlük akış")}>
        <View style={styles.bars}>
          {insights.last7Days.map((day) => {
            const ratio = day.total > 0 ? day.completed / day.total : 0;
            return (
              <View
                key={day.key}
                style={styles.dayRow}
                accessible
                accessibilityLabel={uiText("{{v1}}: {{v2}}/{{v3}} görev, {{v4}} puan", [day.label, day.completed, day.total, day.points])}
              >
                <Text style={styles.dayLabel} numberOfLines={1}>
                  {day.label}
                </Text>
                <View style={[styles.track, { flex: 1 }]}>
                  <View style={[styles.fill, { width: `${ratio * 100}%` }]} />
                </View>
                <Text style={styles.dayValue}>
                  {day.completed}/{day.total} · {day.points}{" " + uiText("puan")}</Text>
              </View>
            );
          })}
        </View>
      </Paper>

      <Paper title={uiText("Skor neden bu seviyede?")}>
        <Text style={frameText.body}>{insights.explanation}</Text>
      </Paper>
    </FrameScreen>
  );
}

const styles = StyleSheet.create({
  intro: { marginHorizontal: 16, marginBottom: 14, lineHeight: 21 },
  scoreLabel: { fontSize: 14, fontWeight: "600", color: frame.muted },
  scoreValue: {
    marginTop: 2,
    fontSize: 64,
    lineHeight: 70,
    fontWeight: "600",
    letterSpacing: -2,
    color: frame.ink,
    fontVariant: ["tabular-nums"],
  },
  trendChip: {
    marginTop: 6,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: frame.inset,
    borderRadius: frame.radiusPill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  trendDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: frame.muted },
  trendText: { fontSize: 13, fontWeight: "600", color: frame.inkSoft },
  metricsGrid: { marginTop: 16, gap: 8 },
  metricsRow: { flexDirection: "row", gap: 8 },
  line: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
  },
  lineDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(0,0,0,0.12)",
  },
  lineLabel: { fontSize: 15, color: frame.inkSoft },
  lineValue: {
    fontSize: 15,
    fontWeight: "600",
    color: frame.ink,
    fontVariant: ["tabular-nums"],
  },
  totalLabel: { fontSize: 15, fontWeight: "700", color: frame.ink },
  totalValue: {
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: -0.4,
    color: frame.ink,
    fontVariant: ["tabular-nums"],
  },
  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  chip: {
    borderRadius: frame.radiusPill,
    backgroundColor: "#191A1C",
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
    color: "white",
    fontVariant: ["tabular-nums"],
  },
  bars: { gap: 12 },
  barBlock: { gap: 6 },
  barHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  barLabel: { fontSize: 15, fontWeight: "600", color: frame.ink },
  barValue: { fontSize: 14, color: frame.muted, fontVariant: ["tabular-nums"] },
  track: {
    height: 10,
    borderRadius: 5,
    backgroundColor: frame.inset,
    overflow: "hidden",
  },
  fill: { height: "100%", borderRadius: 5, backgroundColor: frame.ink },
  dayRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  dayLabel: { width: 44, fontSize: 14, fontWeight: "600", color: frame.ink },
  dayValue: {
    minWidth: 92,
    textAlign: "right",
    fontSize: 13,
    color: frame.muted,
    fontVariant: ["tabular-nums"],
  },
});
