import { useMemo, useState } from "react";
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
import {
  ArrowLeft,
  Check,
  Microphone,
  PaperPlaneTilt,
  PencilSimple,
  Sparkle,
  X,
  type Icon,
} from "phosphor-react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CanvasChip, frame, IconButton } from "@/src/ui/frame";

type SuggestedTask = {
  title: string;
  category: string;
  dateTime: string;
  priority: "Dusuk" | "Orta" | "Yuksek";
};

type Message = {
  id: string;
  role: "user" | "assistant";
  text: string;
  taskSuggestion?: SuggestedTask;
};

const QUICK_SUGGESTIONS = [
  "Bugun icin gorev ekle",
  "Haftalik plan yap",
  "Aliskanlik olustur",
  "Yarin icin hatirlatici ekle",
];

const VOICE_SAMPLE = "Yarin sabah spor yapmayi hatirlat";

const randomId = () => `${Date.now()}-${Math.floor(Math.random() * 1000)}`;

const inferMockTask = (source: string): SuggestedTask => {
  const normalized = source.toLowerCase();
  const title = source.trim() || "Yeni gorev";

  let category = "personal";
  if (normalized.includes("spor") || normalized.includes("yuruyus")) category = "health";
  if (normalized.includes("market") || normalized.includes("alisveris")) category = "errands";
  if (normalized.includes("is") || normalized.includes("toplanti")) category = "work";
  if (normalized.includes("ders") || normalized.includes("ogren")) category = "learning";

  let dateTime = "Bugun, 18:00";
  if (normalized.includes("yarin")) dateTime = "Yarin, 09:00";
  if (normalized.includes("hafta")) dateTime = "Bu hafta, tekrarlayan";
  if (normalized.includes("sabah")) dateTime = "Yarin, 08:00";

  let priority: SuggestedTask["priority"] = "Orta";
  if (normalized.includes("acil") || normalized.includes("onemli")) priority = "Yuksek";
  if (normalized.includes("hatirlat")) priority = "Dusuk";

  return {
    title: title.charAt(0).toUpperCase() + title.slice(1),
    category: category.charAt(0).toUpperCase() + category.slice(1),
    dateTime,
    priority,
  };
};

const SUGGESTION_FIELDS: { key: keyof SuggestedTask; label: string }[] = [
  { key: "title", label: "Baslik" },
  { key: "category", label: "Kategori" },
  { key: "dateTime", label: "Tarih/Saat" },
  { key: "priority", label: "Oncelik" },
];

// Small capsule action inside the suggestion card. Visuals live on the inner
// View because NativeWind drops function-form Pressable styles on iOS.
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

const TaskSuggestionCard = ({
  suggestion,
  onApprove,
  onEdit,
  onCancel,
}: {
  suggestion: SuggestedTask;
  onApprove: () => void;
  onEdit: () => void;
  onCancel: () => void;
}) => {
  return (
    <View style={styles.suggestionCard}>
      <Text style={styles.suggestionTitle}>Onerilen gorev</Text>
      <View style={styles.suggestionInset}>
        {SUGGESTION_FIELDS.map((field, i) => (
          <View
            key={field.key}
            style={[
              styles.suggestionRow,
              i < SUGGESTION_FIELDS.length - 1 && styles.suggestionRowLine,
            ]}
          >
            <Text style={styles.suggestionLabel}>{field.label}</Text>
            <Text style={styles.suggestionValue}>{suggestion[field.key]}</Text>
          </View>
        ))}
      </View>

      <View style={styles.suggestionActions}>
        <CardAction label="Duzenle" icon={PencilSimple} tone="inset" onPress={onEdit} />
        <CardAction label="Iptal" icon={X} tone="ghost" onPress={onCancel} />
        <CardAction label="Onayla" icon={Check} tone="dark" onPress={onApprove} />
      </View>
    </View>
  );
};

export default function AiAssistantScreen() {
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isRecording, setIsRecording] = useState(false);

  const handleSend = (value?: string) => {
    const text = (value ?? inputValue).trim();
    if (!text) return;

    const userMessage: Message = {
      id: randomId(),
      role: "user",
      text,
    };

    const suggestedTask = inferMockTask(text);
    const assistantMessage: Message = {
      id: randomId(),
      role: "assistant",
      text: "Anladim. Bunu gorev olarak su sekilde hazirladim:",
      taskSuggestion: suggestedTask,
    };

    setMessages((prev) => [...prev, userMessage, assistantMessage]);
    setInputValue("");
  };

  const handleSuggestionPress = (suggestion: string) => {
    handleSend(suggestion);
  };

  const handleVoice = () => {
    if (isRecording) {
      setIsRecording(false);
      return;
    }

    setIsRecording(true);
    setTimeout(() => {
      setIsRecording(false);
      handleSend(VOICE_SAMPLE);
    }, 1100);
  };

  const lastAssistantSuggestion = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === "assistant" && messages[i].taskSuggestion) {
        return messages[i].taskSuggestion;
      }
    }
    return null;
  }, [messages]);

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={8}
    >
      <StatusBar style="light" />
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <IconButton icon={ArrowLeft} label="Geri" onPress={() => router.back()} />
        <View style={styles.titleWrap}>
          <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
            AI Task Assistant
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            Gorevlerini konusarak veya yazarak yonet
          </Text>
        </View>
        <View style={styles.sparkleBadge}>
          <Sparkle size={16} color={frame.ink} weight="fill" />
        </View>
      </View>

      <ScrollView
        style={styles.chatArea}
        contentContainerStyle={styles.chatContent}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {messages.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <Sparkle size={20} color="white" weight="fill" />
            </View>
            <Text style={styles.emptyTitle}>Akilli asistanin hazir</Text>
            <Text style={styles.emptyText}>
              Dogal bir cumle yaz, sesinle konus veya hizli onerilerden birini sec. Gorevi senin icin net bir karta donustureyim.
            </Text>
          </View>
        ) : null}

        {messages.map((message) => (
          <View
            key={message.id}
            style={[
              styles.messageWrap,
              message.role === "user" ? styles.userMessageWrap : styles.assistantMessageWrap,
            ]}
          >
            <View style={[styles.messageBubble, message.role === "user" ? styles.userBubble : styles.assistantBubble]}>
              <Text style={[styles.messageText, message.role === "user" ? styles.userText : styles.assistantText]}>
                {message.text}
              </Text>
            </View>

            {message.taskSuggestion ? (
              <TaskSuggestionCard
                suggestion={message.taskSuggestion}
                onApprove={() =>
                  setMessages((prev) => [
                    ...prev,
                    { id: randomId(), role: "assistant", text: "Harika, gorevi listene kaydetmeye haziriz (mock)." },
                  ])
                }
                onEdit={() => setInputValue(message.taskSuggestion?.title ?? "")}
                onCancel={() =>
                  setMessages((prev) => [
                    ...prev,
                    { id: randomId(), role: "assistant", text: "Tamam, bu oneriyi iptal ettim. Yeni bir komut verebilirsin." },
                  ])
                }
              />
            ) : null}
          </View>
        ))}
      </ScrollView>

      <View style={styles.suggestionsWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.suggestionsContent}
        >
          {QUICK_SUGGESTIONS.map((item) => (
            <CanvasChip key={item} label={item} onPress={() => handleSuggestionPress(item)} />
          ))}
        </ScrollView>
      </View>

      <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <View style={styles.inputBar}>
          <Pressable
            onPress={handleVoice}
            accessibilityRole="button"
            accessibilityLabel="Sesle gorev ekle"
            accessibilityState={{ selected: isRecording }}
          >
            <View style={[styles.roundButton, styles.voiceButton, isRecording && styles.voiceButtonActive]}>
              <Microphone size={18} color={isRecording ? "white" : frame.ink} weight="fill" />
            </View>
          </Pressable>
          <TextInput
            value={inputValue}
            onChangeText={setInputValue}
            placeholder="Orn. Yarin sabah spor yapmayi hatirlat"
            placeholderTextColor={frame.faint}
            style={styles.input}
            returnKeyType="send"
            onSubmitEditing={() => handleSend()}
            accessibilityLabel="Asistana yaz"
          />
          <Pressable
            onPress={() => handleSend()}
            accessibilityRole="button"
            accessibilityLabel="Gonder"
          >
            <View style={[styles.roundButton, styles.sendButton]}>
              <PaperPlaneTilt size={17} color="white" weight="fill" />
            </View>
          </Pressable>
        </View>

        {lastAssistantSuggestion ? (
          <Text style={styles.footerHint}>Son onerilen gorev: {lastAssistantSuggestion.title}</Text>
        ) : (
          <Text style={styles.footerHint}>Asistan gorevlerini daha net ve planli hale getirir.</Text>
        )}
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
  sparkleBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.paper,
  },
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
    width: "92%",
    borderRadius: 28,
    backgroundColor: frame.paper,
    padding: 8,
    paddingTop: 14,
  },
  suggestionTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: frame.muted,
    marginBottom: 8,
    marginLeft: 8,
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
  voiceButton: { backgroundColor: frame.inset },
  voiceButtonActive: { backgroundColor: frame.danger },
  input: {
    flex: 1,
    minHeight: 44,
    fontSize: 16,
    color: frame.ink,
  },
  sendButton: { backgroundColor: "#191A1C" },
  footerHint: {
    marginTop: 8,
    fontSize: 12,
    color: frame.onCanvasMuted,
    textAlign: "center",
  },
});
