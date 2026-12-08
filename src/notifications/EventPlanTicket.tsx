import { router } from "expo-router";
import { ArrowUpRight, CalendarCheck } from "phosphor-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { uiText, appLocale, useUiLanguage } from "@/src/i18n/uiCopy";
import { frame } from "@/src/ui/frame";
import { haptic } from "@/src/ui/motion";
import { agoLabel, type AppNotification } from "./notifications";

type Plan = NonNullable<AppNotification["eventPlan"]>;

export function EventPlanTicket({ plan, at, unread }: { plan: Plan; at: string; unread: boolean }) {
  useUiLanguage();
  const date = new Date(plan.startsAt);
  const description = uiText(plan.hosting ? "{{v1}} etkinliğine katıldı." : "{{v1}} ile planın oluştu.", [plan.name]);
  return (
    <Pressable accessibilityRole="button"
      accessibilityLabel={[plan.title, description, date.toLocaleString(appLocale()), uiText("Planı aç")].join(". ")}
      onPress={() => { haptic(); router.push({ pathname: "/events/plans", params: { plan: plan.id } }); }}
      style={({ pressed }) => [s.ticket, pressed && s.pressed]}>
      <View style={[s.stub, unread && s.unread]}>
        <Text style={s.month}>{date.toLocaleDateString(appLocale(), { month: "short" })}</Text>
        <Text style={s.day}>{date.getDate()}</Text>
        <CalendarCheck color={frame.accentInk} size={18} weight="bold" />
      </View>
      <View style={s.main}>
        <Text style={s.title}>{plan.title}</Text>
        <Text style={s.name}>{description}</Text>
        <Text style={s.time}>{agoLabel(at)}</Text>
      </View>
      <ArrowUpRight color={frame.onCanvas} size={17} weight="bold" />
    </Pressable>
  );
}

const s = StyleSheet.create({
  ticket: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 17, paddingRight: 12,
    marginVertical: 6, overflow: "hidden", backgroundColor: frame.canvasRaised },
  pressed: { opacity: 0.78 },
  stub: { alignSelf: "stretch", justifyContent: "center", alignItems: "center", backgroundColor: frame.paper,
    minWidth: 58, paddingVertical: 12, paddingHorizontal: 6, gap: 2, borderRightWidth: 2, borderStyle: "dashed", borderColor: frame.canvasRaised },
  unread: { backgroundColor: frame.accent },
  month: { fontSize: 12, fontWeight: "800", color: frame.accentInk, textTransform: "uppercase" },
  day: { fontSize: 25, fontWeight: "800", color: frame.accentInk, fontVariant: ["tabular-nums"] },
  main: { flex: 1, minWidth: 0, paddingVertical: 14, gap: 4 },
  title: { fontSize: 17, fontWeight: "800", color: frame.onCanvas },
  name: { color: frame.onCanvas, fontSize: 14, lineHeight: 20 },
  time: { color: frame.onCanvasMuted, fontSize: 12 },
});
