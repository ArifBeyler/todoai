import { uiText, useUiLanguage, appLocale } from "@/src/i18n/uiCopy";
// Chat-style quick add: the user types the way they would text a friend
// ("her sabah 8'de koşu, yarın akşam annemi ara") and each task is created
// right away, with Geri al on every card. Parsing lives in src/todos/parseTodo
// (Claude via the parse-todo function, on-device rules as the fallback).
import { useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import * as Notifications from "expo-notifications";
import {
  ArrowCounterClockwise,
  ArrowLeft,
  Check,
  PaperPlaneTilt,
  PencilSimple,
  Sparkle,
  type Icon,
} from "phosphor-react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTodoStore } from "@state/useTodoStore";
import { usePushNotifications } from "@/src/hooks/usePushNotifications";
import { scheduleLocalNotification } from "@/src/services/pushNotifications";
import { useSettingsStore } from "@/src/state/useSettingsStore";
import { parseTodos, type TodoDraft } from "@/src/todos/parseTodo";
import { CanvasChip, frame, IconButton } from "@/src/ui/frame";
import Animated from "react-native-reanimated";
import { Appear, enterAt, layoutSpring, TypingDots, Typewriter } from "@/src/ui/motion";

type AddedTask = {
  draft: TodoDraft;
  todoId: string;
  notificationId?: string;
  undone: boolean;
};

type Message =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "assistant"; text: string; tasks?: AddedTask[]; pending?: boolean };

const EXAMPLES = [
  "Her sabah 8'de 20 dk koşu",
  "Yarın akşam annemi ara",
  "Hafta sonu uzun yürüyüş",
  "Cuma 14:00 diş randevusu, market alışverişi",
];

const RECURRENCE_LABEL: Record<TodoDraft["recurrence"], string> = {
  get once() { return uiText("Bir kez"); },
  get daily() { return uiText("Her gün"); },
  get weekly() { return uiText("Her hafta"); },
  get weekend() { return uiText("Hafta sonu"); },
};

const CATEGORY_LABEL: Record<string, string> = {
  get sports() { return uiText("Spor"); },
  get work() { return uiText("Kariyer"); },
  get education() { return uiText("Öğrenme"); },
  get health() { return uiText("Sağlık"); },
  get other() { return uiText("Hedef"); },
};

const randomId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function whenLabel(iso: string | null) {
  if (!iso) return uiText("Yok");
  const at = new Date(iso);
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);
  const time = at.toLocaleTimeString(appLocale(), { hour: "2-digit", minute: "2-digit" });
  if (at.toDateString() === today.toDateString()) return uiText("Bugün {{v1}}", [time]);
  if (at.toDateString() === tomorrow.toDateString()) return uiText("Yarın {{v1}}", [time]);
  return `${at.toLocaleDateString(appLocale(), { weekday: "long", day: "numeric", month: "short" })} ${time}`;
}

// Small capsule action inside a card. Visuals live on the inner View because
// NativeWind drops function-form Pressable styles on iOS.
const CardAction = ({
  label,
  icon: I,
  tone,
  onPress,
}: {
  label: string;
  icon?: Icon;
  tone: "inset" | "ghost" | "dark";
  onPress: () => void;
}) => {
  useUiLanguage();
  const fg = tone === "dark" ? "white" : tone === "ghost" ? frame.muted : frame.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={tone === "dark" ? styles.actionPush : null}
    >
      {({ pressed }) => (
        <View
          style={[
            styles.action,
            tone === "inset" && styles.actionInset,
            tone === "ghost" && styles.actionGhost,
            tone === "dark" && styles.actionDark,
            pressed && { opacity: 0.75 },
          ]}
        >
          {I ? <I size={14} color={fg} weight="bold" /> : null}
          <Text style={[styles.actionText, { color: fg }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
};

const TaskCard = ({
  task,
  onUndo,
  onRedo,
}: {
  task: AddedTask;
  onUndo: () => void;
  onRedo: () => void;
}) => {
  useUiLanguage();
  const { draft } = task;
  const rows: [string, string][] = [
    [uiText("Tür"), draft.kind === "habit" ? uiText("Alışkanlık") : uiText("Görev")],
    [uiText("Tekrar"), RECURRENCE_LABEL[draft.recurrence]],
    [uiText("Hatırlatma"), whenLabel(draft.remindAt)],
    [uiText("Kategori"), CATEGORY_LABEL[draft.category] ?? uiText("Hedef")],
  ];
  if (draft.priority === "high") rows.push([uiText("Öncelik"), uiText("Yüksek")]);

  return (
    <View
      style={[styles.suggestionCard, task.undone && styles.cardUndone]}
      accessibilityLabel={`${draft.title}, ${task.undone ? uiText("geri alındı") : uiText("eklendi")}`}
    >
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {draft.title}
        </Text>
        <View style={[styles.badge, task.undone && styles.badgeOff]}>
          {task.undone ? null : <Check size={12} color="white" weight="bold" />}
          <Text style={styles.badgeText}>{task.undone ? uiText("Geri alındı") : uiText("Eklendi")}</Text>
        </View>
      </View>
      <View style={styles.suggestionInset}>
        {rows.map(([label, value], i) => (
          <View
            key={label}
            style={[styles.suggestionRow, i < rows.length - 1 && styles.suggestionRowLine]}
          >
            <Text style={styles.suggestionLabel}>{label}</Text>
            <Text style={styles.suggestionValue}>{value}</Text>
          </View>
        ))}
      </View>
      <View style={styles.suggestionActions}>
        {task.undone ? (
          <CardAction label={uiText("Yine de ekle")} icon={Check} tone="dark" onPress={onRedo} />
        ) : (
          <CardAction label={uiText("Geri al")} icon={ArrowCounterClockwise} tone="inset" onPress={onUndo} />
        )}
      </View>
    </View>
  );
};

export default function AiAssistantScreen() {
  useUiLanguage();
  const insets = useSafeAreaInsets();
  const addTodo = useTodoStore((s) => s.addTodo);
  const removeTodo = useTodoStore((s) => s.removeTodo);
  const { requestPermissions } = usePushNotifications();
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ScrollView>(null);

  const added = messages.reduce(
    (n, m) => n + (m.role === "assistant" && m.tasks ? m.tasks.filter((t) => !t.undone).length : 0),
    0,
  );

  async function create(draft: TodoDraft): Promise<AddedTask> {
    const todoId = addTodo({
      title: draft.title,
      category: draft.category,
      priority: draft.priority,
      recurrence: draft.recurrence,
    });
    let notificationId: string | undefined;
    if (
      draft.remindAt &&
      new Date(draft.remindAt) > new Date() &&
      useSettingsStore.getState().notifyReminders
    ) {
      try {
        if (await requestPermissions()) {
          notificationId = await scheduleLocalNotification(
            draft.title,
            draft.kind === "habit" ? uiText("Alışkanlık zamanın geldi.") : uiText("Görev zamanın geldi."),
            new Date(draft.remindAt),
          );
        }
      } catch {
        // The task is saved either way; a missing reminder is not worth an error.
      }
    }
    return { draft, todoId, notificationId, undone: false };
  }

  function updateTask(messageId: string, index: number, next: AddedTask) {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId && m.role === "assistant" && m.tasks
          ? { ...m, tasks: m.tasks.map((t, i) => (i === index ? next : t)) }
          : m,
      ),
    );
  }

  function undo(messageId: string, index: number, task: AddedTask) {
    removeTodo(task.todoId);
    if (task.notificationId)
      void Notifications.cancelScheduledNotificationAsync(task.notificationId).catch(() => {});
    updateTask(messageId, index, { ...task, undone: true, notificationId: undefined });
  }

  async function redo(messageId: string, index: number, task: AddedTask) {
    updateTask(messageId, index, await create(task.draft));
  }

  async function handleSend(value?: string) {
    const text = (value ?? inputValue).trim();
    if (!text || busy) return;
    const replyId = randomId();
    setInputValue("");
    setBusy(true);
    setMessages((prev) => [
      ...prev,
      { id: randomId(), role: "user", text },
      { id: replyId, role: "assistant", text: uiText("Anlıyorum…"), pending: true },
    ]);

    // A short beat so the typing dots read as "thinking" even when parsing is instant.
    const [{ drafts }] = await Promise.all([
      parseTodos(text),
      new Promise((r) => setTimeout(r, 650)),
    ]);
    const tasks: AddedTask[] = [];
    for (const draft of drafts) tasks.push(await create(draft));

    setMessages((prev) =>
      prev.map((m) =>
        m.id === replyId
          ? {
              id: replyId,
              role: "assistant",
              text: tasks.length
                ? tasks.length === 1
                  ? uiText("Ekledim. Yanlışsa geri alabilirsin.")
                  : uiText("{{v1}} şey ekledim. Yanlış olanı geri alabilirsin.", [tasks.length])
                : uiText("Burada bir görev bulamadım. “Yarın 9’da toplantı” gibi yazabilirsin."),
              tasks,
            }
          : m,
      ),
    );
    setBusy(false);
  }

  const canSend = !busy && inputValue.trim().length > 0;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={8}
    >
      <StatusBar style="light" />
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <IconButton
          icon={ArrowLeft}
          label={uiText("Geri")}
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/home"))}
        />
        <View style={styles.titleWrap}>
          <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>{uiText("Yaz, ekleyeyim")}</Text>
          <Text style={styles.subtitle} numberOfLines={1}>{uiText("Aklına geldiği gibi yaz")}</Text>
        </View>
        <IconButton
          icon={PencilSimple}
          label={uiText("Formla ekle")}
          onPress={() => router.replace("/todo/new")}
        />
      </View>

      <ScrollView
        ref={scroll}
        style={styles.chatArea}
        contentContainerStyle={styles.chatContent}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
      >
        {messages.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <Sparkle size={20} color="white" weight="fill" />
            </View>
            <Text style={styles.emptyTitle}>{uiText("Mesaj atar gibi yaz")}</Text>
            <Text style={styles.emptyText}>{uiText("Saatini, gününü, her gün mü olacağını cümleden anlarım. Bir mesajda birden fazla şey yazabilirsin.")}</Text>
          </View>
        ) : null}

        {messages.map((message) => (
          <Animated.View
            key={message.id}
            entering={enterAt(0)}
            layout={layoutSpring}
            style={[
              styles.messageWrap,
              message.role === "user" ? styles.userMessageWrap : styles.assistantMessageWrap,
            ]}
          >
            <View
              style={[
                styles.messageBubble,
                message.role === "user" ? styles.userBubble : styles.assistantBubble,
              ]}
            >
              {message.role === "assistant" && message.pending ? (
                <TypingDots label={uiText("Yazdığın anlaşılıyor")} />
              ) : message.role === "assistant" ? (
                <Typewriter text={message.text} style={[styles.messageText, styles.assistantText]} />
              ) : (
                <Text
                  style={[
                    styles.messageText,
                    message.role === "user" ? styles.userText : styles.assistantText,
                  ]}
                >
                  {message.text}
                </Text>
              )}
            </View>

            {message.role === "assistant" && message.tasks
              ? message.tasks.map((task, i) => (
                  <Appear key={`${message.id}-${i}`} index={i} delay={220} style={styles.cardWrap}>
                    <TaskCard
                      task={task}
                      onUndo={() => undo(message.id, i, task)}
                      onRedo={() => void redo(message.id, i, task)}
                    />
                  </Appear>
                ))
              : null}
          </Animated.View>
        ))}
      </ScrollView>

      {messages.length === 0 ? (
        <View style={styles.suggestionsWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.suggestionsContent}
          >
            {EXAMPLES.map(example => uiText(example)).map((item) => (
              <CanvasChip key={item} label={item} onPress={() => setInputValue(item)} />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <View style={styles.inputBar}>
          <TextInput
            value={inputValue}
            onChangeText={setInputValue}
            placeholder={uiText("Ör. Yarın akşam annemi ara")}
            placeholderTextColor={frame.faint}
            style={styles.input}
            multiline
            maxLength={1000}
            returnKeyType="send"
            submitBehavior="submit"
            onSubmitEditing={() => void handleSend()}
            // react-native-web ignores submitBehavior on a textarea: Enter sends,
            // Shift+Enter keeps a new line.
            onKeyPress={(e) => {
              const ev = e.nativeEvent as { key: string; shiftKey?: boolean };
              if (Platform.OS === "web" && ev.key === "Enter" && !ev.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            accessibilityLabel={uiText("Ne eklemek istersin?")}
            autoFocus
          />
          <Pressable
            onPress={() => void handleSend()}
            accessibilityRole="button"
            accessibilityLabel={uiText("Gönder")}
            accessibilityState={{ disabled: !canSend }}
            disabled={!canSend}
          >
            <View style={[styles.roundButton, styles.sendButton, !canSend && styles.sendDisabled]}>
              <PaperPlaneTilt size={17} color="white" weight="fill" />
            </View>
          </Pressable>
        </View>

        <Text style={styles.footerHint}>
          {added
            ? uiText("Bu oturumda {{v1}} şey eklendi. Bugün ekranında görünür.", [added])
            : uiText("Yazdığın görev hemen listene eklenir, istersen geri alırsın.")}
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: frame.canvas },
  topBar: {
    paddingHorizontal: 14,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  titleWrap: { flex: 1 },
  title: {
    fontSize: 20,
    fontWeight: "500",
    letterSpacing: -0.5,
    color: frame.onCanvas,
  },
  subtitle: { marginTop: 2, fontSize: 13, color: frame.onCanvasMuted },
  chatArea: { flex: 1 },
  chatContent: { paddingHorizontal: 12, paddingBottom: 14, gap: 8 },
  emptyState: {
    backgroundColor: frame.paper,
    borderRadius: frame.radiusPaper,
    marginHorizontal: -6,
    paddingVertical: 26,
    paddingHorizontal: 22,
    alignItems: "center",
    marginTop: 4,
  },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#191A1C",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "600",
    letterSpacing: -0.5,
    color: frame.ink,
  },
  emptyText: {
    marginTop: 6,
    fontSize: 15,
    lineHeight: 21,
    color: frame.inkSoft,
    textAlign: "center",
  },
  messageWrap: { gap: 6 },
  userMessageWrap: { alignItems: "flex-end" },
  assistantMessageWrap: { alignItems: "flex-start" },
  messageBubble: {
    maxWidth: "82%",
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  userBubble: { backgroundColor: frame.paper, borderBottomRightRadius: 8 },
  assistantBubble: { backgroundColor: "#24262B", borderBottomLeftRadius: 8 },
  messageText: { fontSize: 16, lineHeight: 21 },
  userText: { color: frame.ink },
  assistantText: { color: frame.onCanvas },
  suggestionCard: {
    borderRadius: 28,
    backgroundColor: frame.paper,
    padding: 8,
    paddingTop: 14,
  },
  suggestionInset: {
    backgroundColor: frame.paperRaised,
    borderRadius: frame.radiusInner,
    borderWidth: 1,
    borderColor: frame.line,
    paddingHorizontal: 14,
  },
  suggestionRow: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 8,
  },
  suggestionRowLine: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(0,0,0,0.12)",
  },
  suggestionLabel: { fontSize: 14, color: frame.muted },
  suggestionValue: {
    flex: 1,
    textAlign: "right",
    fontSize: 14,
    color: frame.ink,
    fontWeight: "600",
  },
  suggestionActions: {
    marginTop: 8,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
  },
  actionPush: { marginLeft: "auto" },
  action: {
    minHeight: 44,
    borderRadius: frame.radiusPill,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  actionInset: { backgroundColor: frame.inset },
  actionGhost: { borderWidth: 1, borderColor: "rgba(0,0,0,0.12)" },
  actionDark: { backgroundColor: "#191A1C", paddingHorizontal: 18 },
  actionText: { fontSize: 14, fontWeight: "700" },
  suggestionsWrap: { marginTop: 4, marginBottom: 8 },
  suggestionsContent: { gap: 8, paddingHorizontal: 12 },
  composer: { paddingHorizontal: 10, paddingTop: 2 },
  inputBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: frame.paper,
    borderRadius: 28,
    padding: 6,
  },
  roundButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    paddingTop: 11,
    paddingHorizontal: 10,
    fontSize: 16,
    color: frame.ink,
  },
  sendButton: { backgroundColor: "#191A1C" },
  sendDisabled: { opacity: 0.35 },
  cardWrap: { width: "92%" },
  cardUndone: { opacity: 0.6 },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginBottom: 10,
    marginHorizontal: 8,
  },
  cardTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: "600",
    letterSpacing: -0.4,
    color: frame.ink,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "#191A1C",
  },
  badgeOff: { backgroundColor: frame.muted },
  badgeText: { color: "white", fontSize: 12, fontWeight: "700" },
  footerHint: {
    marginTop: 8,
    fontSize: 12,
    color: frame.onCanvasMuted,
    textAlign: "center",
  },
});
