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
  low: { label: "Düşük", accent: "#4F7A62", bg: "#E2EFE6" },
  medium: { label: "Orta", accent: "#8A5F35", bg: "#F3E8DC" },
  high: { label: "Yüksek", accent: frame.danger, bg: frame.dangerSoft },
};

const RECURRENCE_MAP: Record<string, string> = {
  once: "Bir kez",
  daily: "Her gün",
  weekly: "Her hafta",
  weekend: "Hafta sonu",
};

const CATEGORY_LABELS: Record<string, string> = {
  housework: "Ev İşi",
  sports: "Spor",
  work: "İş",
  social: "Sosyal",
  shopping: "Alışveriş",
  health: "Sağlık",
  education: "Eğitim",
  other: "Diğer",
};

const goBack = () =>
  router.canGoBack() ? router.back() : router.replace("/(tabs)/home");

export default function TodoDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const { todos, removeTodo, updateTodo, toggleTodo } = useTodoStore();
  const avatar = useSessionStore((s) => s.pixelAvatar);
  const todo = useMemo(() => todos.find((item) => item.id === params.id), [params.id, todos]);
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(todo?.title ?? "");

  // Hooks stay above the not-found return so their order never changes.
  const resolvedIcon = useMemo(
    () => (todo ? resolveTodoIcon(todo.title, todo.category) : null),
    [todo],
  );
  const frameImage = useMemo(
    () => (todo ? renderScene(sceneFor(todo.title), avatar ?? defaultAvatar) : null),
    [todo, avatar],
  );

  if (!todo || !resolvedIcon) {
    return (
      <FrameScreen title="Görev Detayı" back={goBack}>
        <Paper>
          <EmptyNote
            title="Görev bulunamadı"
            body="Bu görev silinmiş ya da taşınmış olabilir."
            action={<PillButton label="Geri dön" onPress={() => router.back()} />}
          />
        </Paper>
      </FrameScreen>
    );
  }

  const priorityMeta = PRIORITY_META[todo.priority] ?? PRIORITY_META.medium;
  const categoryLabel = CATEGORY_LABELS[todo.category] ?? todo.category;
  const CategoryIcon = resolvedIcon.Icon;
  const frameDate = new Date(todo.completedAt ?? todo.createdAt);
  const month = frameDate.toLocaleDateString("tr-TR", { month: "long" });
  const weekday = frameDate.toLocaleDateString("tr-TR", { weekday: "long" });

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
      title="Görev Detayı"
      back={goBack}
      right={
        <IconButton
          icon={isEditing ? X : NotePencil}
          label={isEditing ? "Düzenlemeyi kapat" : "Düzenle"}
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
          accessibilityLabel={`${todo.title} sahnesi`}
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
              {todo.isCompleted ? "Tamamlanan" : "Aktif"}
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
                placeholder="Görev adı"
                placeholderTextColor={frame.faint}
                accessibilityLabel="Görev adı"
              />
              <PillButton label="Değişiklikleri Kaydet" onPress={handleSave} />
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
                {todo.isCompleted ? "Tamamlandı · karen hazır" : "Tamamlayınca karen oluşur"}
              </Text>
            </>
          )}

          <View style={styles.badgeRow}>
            {todo.isCompleted ? (
              <View style={[styles.badge, { backgroundColor: frame.successSoft }]}>
                <CheckCircle size={14} color={frame.success} weight="fill" />
                <Text style={[styles.badgeText, { color: frame.success }]}>Tamamlandı</Text>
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
      <Paper title="Bilgiler">
        <Inset>
          <Row
            icon={CategoryIcon}
            label="Kategori"
            trailing={<Text style={styles.value}>{categoryLabel}</Text>}
          />
          <Row
            icon={Repeat}
            label="Tekrar"
            trailing={<Text style={styles.value}>{RECURRENCE_MAP[todo.recurrence]}</Text>}
          />
          <Row
            icon={Flag}
            label="Öncelik"
            trailing={<Text style={styles.value}>{priorityMeta.label}</Text>}
          />
          <Row
            icon={CalendarBlank}
            label="Oluşturulma"
            last
            trailing={
              <Text style={styles.value}>
                {new Date(todo.createdAt).toLocaleDateString("tr-TR", {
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
          label={todo.isCompleted ? "Tamamlandı — Geri Al" : "Tamamlandı Olarak İşaretle"}
          icon={todo.isCompleted ? CheckCircle : CircleIcon}
          tone={todo.isCompleted ? "success" : "dark"}
          onPress={() => toggleTodo(todo.id)}
        />
        <PillButton label="Görevi Sil" icon={Trash} tone="danger" onPress={handleDelete} />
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
