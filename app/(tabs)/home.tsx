import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { NotificationBell } from "@/src/notifications/NotificationBell";
import { JournalGallery } from "@/src/pixel/JournalGallery";
import { router, type Href } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  CheckCircle,
  Plus,
  ArrowUpRight,
  ListChecks,
} from "phosphor-react-native";
import { AvatarButton, GlassButton } from "@/src/components/HeaderButtons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { frame, TAB_SCROLL_PADDING } from "@/src/ui/frame";
import { PressScale } from "@/src/ui/motion";
import { useTodoStore } from "@state/useTodoStore";

export default function HomeScreen() {
  useUiLanguage();
  const insets = useSafeAreaInsets();
  const todos = useTodoStore(s => s.todos);
  const activeCount = todos.filter(t => !t.isCompleted).length;
  const today = new Date().toDateString();
  const completedToday = todos.filter(t => t.isCompleted && t.completedAt && new Date(t.completedAt).toDateString() === today).length;
  const openTasks = () => router.navigate({ pathname: "/(tabs)/tasks", params: { show: "open" } });
  const openCreate = () => router.push("/todo/create" as Href);

  return (
    <View style={styles.container}>
      <StatusBar hidden />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={[styles.header, { marginTop: insets.top + 8 }]}>
          <View style={styles.headerSide}>
            <AvatarButton />
            <Text accessibilityRole="header" style={styles.pageTitle}>{uiText("Günlüğüm")}</Text>
          </View>
          <View style={styles.headerSide}>
            <GlassButton
              icon={Plus}
              label={uiText("Yeni görev ekle")}
              tone="accent"
              onPress={openCreate}
            />
            <NotificationBell />
          </View>
        </View>
        <JournalGallery>
          {todos.length ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={uiText("Bugün {{v1}} görev tamamlandı. Ayrıntıları aç", [completedToday])}
              onPress={() => router.push("/stats/completion")}
            >
              {({ pressed }) => (
                <View style={[styles.stats, pressed && { opacity: 0.7 }]}>
                  <CheckCircle size={15} color="#515357" weight="fill" />
                  <Text style={styles.statText}>{uiText("Bugün") + " "}{completedToday}{" " + uiText("görev tamamlandı")}</Text>
                </View>
              )}
            </Pressable>
          ) : null}
        </JournalGallery>
        {todos.length > 0 && <PressScale
          accessibilityLabel={uiText("Görevlerimi gör, {{v1}} açık görev", [activeCount])}
          onPress={openTasks}
          style={styles.taskPanel}
        >
          <View style={styles.taskIcon}><ListChecks size={24} weight="bold" color={frame.ink} /></View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.taskHeaderText}>{uiText("Görevlerim")}</Text>
            <Text style={styles.count}>{activeCount ? uiText("{{v1}} açık görev", [activeCount]) : uiText("Tümü tamamlandı")}</Text>
          </View>
          <ArrowUpRight size={22} weight="bold" color={frame.ink} />
        </PressScale>}
      </ScrollView>

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: frame.canvas,
  },
  scrollContent: {
    paddingBottom: TAB_SCROLL_PADDING,
  },
  header: {
    marginHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerSide: { flexDirection: "row", alignItems: "center", gap: 10 },
  pageTitle: {
    fontSize: 23,
    fontWeight: "500",
    letterSpacing: -0.6,
    color: "#FAFAFA",
  },
  stats: {
    marginTop: 12,
    alignSelf: "center",
    minHeight: 36,
    paddingHorizontal: 16,
    borderRadius: 18,
    backgroundColor: "#DBDBDA",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statText: {
    fontSize: 13,
    color: "#45474A",
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  taskPanel: {
    marginHorizontal: 8, marginTop: 8, padding: 18, flexDirection: "row", alignItems: "center",
    gap: 14, borderRadius: frame.radiusPaper, backgroundColor: frame.paper,
  },
  taskIcon: { width: 44, height: 44, borderRadius: 16, backgroundColor: frame.inset, alignItems: "center", justifyContent: "center" },
  taskHeaderText: { fontSize: 20, fontWeight: "600", color: frame.ink, letterSpacing: -0.5 },
  count: { fontSize: 14, color: frame.inkSoft },
});
