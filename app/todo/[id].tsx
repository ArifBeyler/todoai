import { uiText, useUiLanguage, appLocale } from "@/src/i18n/uiCopy";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Image, StyleSheet, Text, TextInput, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import {
  CalendarBlank,
  CheckCircle,
  CircleIcon,
  Flag,
  NotePencil,
  Repeat,
  Trash,
  X,
} from "phosphor-react-native";
import { useTodoStore } from "@state/useTodoStore";
import { useSessionStore } from "@/src/state/useSessionStore";
import { resolveTodoIcon } from "@/src/utils/resolveTodoIcon";
import { defaultAvatar, renderScene, sceneFor } from "@/src/pixel/scene";
import {
  EmptyNote,
  FrameScreen,
  IconButton,
  Inset,
  Paper,
  PillButton,
  Row,
  frame,
} from "@/src/ui/frame";

const PRIORITY_META: Record<string, { label: string; accent: string; bg: string }> = {
  low: { get label() { return uiText("Düşük"); }, accent: "#4F7A62", bg: "#E2EFE6" },
  medium: { get label() { return uiText("Orta"); }, accent: "#8A5F35", bg: "#F3E8DC" },
  high: { get label() { return uiText("Yüksek"); }, accent: frame.danger, bg: frame.dangerSoft },
};

const RECURRENCE_MAP: Record<string, string> = {
  get once() { return uiText("Bir kez"); },
  get daily() { return uiText("Her gün"); },
  get weekly() { return uiText("Her hafta"); },
  get weekend() { return uiText("Hafta sonu"); },
  get weekdays() { return uiText("Hafta içi"); },
};

const CATEGORY_LABELS: Record<string, string> = {
  get housework() { return uiText("Ev İşi"); },
  get sports() { return uiText("Spor"); },
  get work() { return uiText("İş"); },
  get social() { return uiText("Sosyal"); },
  get shopping() { return uiText("Alışveriş"); },
  get health() { return uiText("Sağlık"); },
  get education() { return uiText("Eğitim"); },
  get other() { return uiText("Diğer"); },
};

const goBack = () =>
  router.canGoBack() ? router.back() : router.replace("/(tabs)/home");

export default function TodoDetailScreen() {
  useUiLanguage();
  const params = useLocalSearchParams<{ id: string }>();
  const { todos, removeTodo, updateTodo, toggleTodo } = useTodoStore();
  const avatar = useSessionStore((s) => s.pixelAvatar);
  const todo = useMemo(() => todos.find((item) => item.id === params.id), [params.id, todos]);
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(todo?.title ?? "");

  // Hooks stay above the not-found return so their order never changes.
  const resolvedIcon = useMemo(
    () => (todo ? resolveTodoIcon(todo.title, todo.category, todo.manualIcon) : null),
    [todo],
  );
  const frameImage = useMemo(
    () => (todo ? renderScene(sceneFor(todo.title), avatar ?? defaultAvatar) : null),
    [todo, avatar],
  );

  if (!todo || !resolvedIcon) {
    return (
      <FrameScreen title={uiText("Görev Detayı")} back={goBack}>
        <Paper>
          <EmptyNote
            title={uiText("Görev bulunamadı")}
            body={uiText("Bu görev silinmiş ya da taşınmış olabilir.")}
            action={<PillButton label={uiText("Geri dön")} onPress={() => router.back()} />}
          />
        </Paper>
      </FrameScreen>
    );
  }

  const priorityMeta = PRIORITY_META[todo.priority] ?? PRIORITY_META.medium;
  const categoryLabel = CATEGORY_LABELS[todo.category] ?? todo.category;
  const CategoryIcon = resolvedIcon.Icon;
  const frameDate = new Date(todo.completedAt ?? todo.createdAt);
  const month = frameDate.toLocaleDateString(appLocale(), { month: "long" });
  const weekday = frameDate.toLocaleDateString(appLocale(), { weekday: "long" });

  const handleSave = () => {
    updateTodo(todo.id, { title: editTitle.trim() || todo.title });
    setIsEditing(false);
  };

  const handleDelete = () => {
    removeTodo(todo.id);
    router.back();
  };

  return (
    <FrameScreen
      title={uiText("Görev Detayı")}
      back={goBack}
      right={
        <IconButton
          icon={isEditing ? X : NotePencil}
          label={isEditing ? uiText("Düzenlemeyi kapat") : uiText("Düzenle")}
          onPress={() => setIsEditing(!isEditing)}
        />
      }
    >
      {/* Hero: the task's pixel frame, like the home journal card */}
      <View style={styles.heroPaper}>
        <View
          style={styles.photo}
          accessible
          accessibilityRole="image"
          accessibilityLabel={uiText("{{v1}} sahnesi", [todo.title])}
        >
          {frameImage ? (
            <Image
              source={{ uri: frameImage }}
              style={[StyleSheet.absoluteFill, !todo.isCompleted && styles.photoPending]}
              resizeMode="cover"
            />
          ) : null}
          <LinearGradient
            pointerEvents="none"
            colors={["rgba(0,0,0,.10)", "transparent", "rgba(13,15,19,.37)"]}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.dateChip}>
            <Text style={styles.dateDay}>{String(frameDate.getDate()).padStart(2, "0")}</Text>
            <View>
              <Text style={styles.dateMonth}>{month}</Text>
              <Text style={styles.dateWeekday}>{weekday}</Text>
            </View>
          </View>
          <View style={styles.statusChip}>
            {todo.isCompleted ? (
              <CheckCircle size={14} color="white" weight="fill" />
            ) : (
              <CircleIcon size={14} color="white" />
            )}
            <Text style={styles.statusChipText}>
              {todo.isCompleted ? uiText("Tamamlanan") : uiText("Aktif")}
            </Text>
          </View>
        </View>

        <View style={styles.heroBody}>
          {isEditing ? (
            <>
              <TextInput
                style={styles.titleInput}
                value={editTitle}
                onChangeText={setEditTitle}
                multiline
                autoFocus
                placeholder={uiText("Görev adı")}
                placeholderTextColor={frame.faint}
                accessibilityLabel={uiText("Görev adı")}
              />
              <PillButton label={uiText("Değişiklikleri Kaydet")} onPress={handleSave} />
            </>
          ) : (
            <>
              <Text
                accessibilityRole="header"
                style={[styles.taskTitle, todo.isCompleted && styles.taskTitleDone]}
              >
                {todo.title}
              </Text>
              <Text style={styles.subtitle}>
                {todo.isCompleted ? uiText("Tamamlandı · karen hazır") : uiText("Tamamlayınca karen oluşur")}
              </Text>
            </>
          )}

          <View style={styles.badgeRow}>
            {todo.isCompleted ? (
              <View style={[styles.badge, { backgroundColor: frame.successSoft }]}>
                <CheckCircle size={14} color={frame.success} weight="fill" />
                <Text style={[styles.badgeText, { color: frame.success }]}>{uiText("Tamamlandı")}</Text>
              </View>
            ) : null}
            <View style={[styles.badge, { backgroundColor: priorityMeta.bg }]}>
              <View style={[styles.priorityDot, { backgroundColor: priorityMeta.accent }]} />
              <Text style={[styles.badgeText, { color: priorityMeta.accent }]}>
                {priorityMeta.label}
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* Details */}
      <Paper title={uiText("Bilgiler")}>
        <Inset>
          <Row
            icon={CategoryIcon}
            label={uiText("Kategori")}
            trailing={<Text style={styles.value}>{categoryLabel}</Text>}
          />
          <Row
            icon={Repeat}
            label={uiText("Tekrar")}
            trailing={<Text style={styles.value}>{RECURRENCE_MAP[todo.recurrence]}</Text>}
          />
          <Row
            icon={Flag}
            label={uiText("Öncelik")}
            trailing={<Text style={styles.value}>{priorityMeta.label}</Text>}
          />
          <Row
            icon={CalendarBlank}
            label={uiText("Oluşturulma")}
            last
            trailing={
              <Text style={styles.value}>
                {new Date(todo.createdAt).toLocaleDateString(appLocale(), {
                  day: "numeric",
                  month: "long",
                })}
              </Text>
            }
          />
        </Inset>
      </Paper>

      {/* Actions */}
      <Paper style={styles.actions}>
        <PillButton
          label={todo.isCompleted ? uiText("Tamamlandı — Geri Al") : uiText("Tamamlandı Olarak İşaretle")}
          icon={todo.isCompleted ? CheckCircle : CircleIcon}
          tone={todo.isCompleted ? "success" : "dark"}
          onPress={() => toggleTodo(todo.id)}
        />
        <PillButton label={uiText("Görevi Sil")} icon={Trash} tone="danger" onPress={handleDelete} />
      </Paper>
    </FrameScreen>
  );
}

const styles = StyleSheet.create({
  heroPaper: {
    marginHorizontal: 6,
    marginBottom: 5,
    padding: 4,
    paddingBottom: 18,
    backgroundColor: frame.paper,
    borderRadius: 36,
  },
  photo: {
    aspectRatio: 1.37,
    width: "100%",
    borderRadius: 33,
    overflow: "hidden",
    backgroundColor: "#B7CABD",
  },
  photoPending: { opacity: 0.55 },
  dateChip: {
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
  dateDay: {
    fontSize: 22,
    fontFamily: "Menlo",
    fontVariant: ["tabular-nums"],
    color: "#F6F6F4",
  },
  dateMonth: { fontSize: 11, color: "#F6F6F4", fontWeight: "600" },
  dateWeekday: { fontSize: 10, color: "#C3C4C7" },
  statusChip: {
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
  statusChipText: { color: "white", fontSize: 12, fontWeight: "600" },
  heroBody: {
    paddingHorizontal: 14,
    paddingTop: 16,
    gap: 10,
  },
  taskTitle: {
    fontSize: 22,
    letterSpacing: -0.65,
    fontWeight: "600",
    color: frame.ink,
    textAlign: "center",
  },
  taskTitleDone: { color: frame.inkSoft },
  subtitle: {
    fontSize: 14,
    color: frame.muted,
    textAlign: "center",
    marginTop: -6,
  },
  titleInput: {
    minHeight: 56,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "600",
    color: frame.ink,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: frame.line,
    backgroundColor: frame.paperRaised,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
  },
  badgeRow: {
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: frame.radiusPill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  badgeText: { fontSize: 12, fontWeight: "700" },
  priorityDot: { width: 7, height: 7, borderRadius: 4 },
  value: { fontSize: 15, fontWeight: "600", color: frame.ink },
  actions: { gap: 8, padding: 12 },
});
