import { uiText, useUiLanguage, appLocale } from "@/src/i18n/uiCopy";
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
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArrowLeft,
  ArrowsClockwise,
  Bell,
  Check,
  Plus,
  Repeat,
  Sparkle,
  X,
} from "phosphor-react-native";
import { parseTodosLocally, type TodoDraft } from "@/src/todos/parseTodo";
import { frame, IconButton, PillButton } from "@/src/ui/frame";
import { Appear, haptic } from "@/src/ui/motion";
import {
  CreationBackdrop,
  stepBack,
  useFinishCreation,
  useSaveDrafts,
} from "@/src/todos/creation";

const EXAMPLES = [
  "Yarın 9'da diş randevusu",
  "Her akşam 20 dk kitap",
  "Cuma market alışverişi, annemi ara",
];

const RECURRENCE_LABEL: Record<TodoDraft["recurrence"], string> = {
  get once() { return uiText("Bir kez"); },
  get daily() { return uiText("Her gün"); },
  get weekly() { return uiText("Her hafta"); },
  get weekend() { return uiText("Hafta sonu"); },
};

function whenLabel(iso: string | null) {
  if (!iso) return uiText("Hatırlatma yok");
  const at = new Date(iso);
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);
  const time = at.toLocaleTimeString(appLocale(), { hour: "2-digit", minute: "2-digit" });
  if (at.toDateString() === today.toDateString()) return uiText("Bugün {{v1}}", [time]);
  if (at.toDateString() === tomorrow.toDateString()) return uiText("Yarın {{v1}}", [time]);
  return `${at.toLocaleDateString(appLocale(), { weekday: "short", day: "numeric", month: "short" })} ${time}`;
}

type Preview = { source: string; drafts: TodoDraft[]; skipped: Set<number> };

export default function WriteTaskScreen() {
  useUiLanguage();
  const insets = useSafeAreaInsets();
  const finish = useFinishCreation();
  const { save, saving } = useSaveDrafts();
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [failed, setFailed] = useState(false);
  const input = useRef<TextInput>(null);

  const trimmed = text.trim();
  // Editing the sentence invalidates the preview it produced.
  const fresh = preview && preview.source === trimmed ? preview : null;
  const chosen = fresh ? fresh.drafts.filter((_, i) => !fresh.skipped.has(i)) : [];

  function runPreview() {
    if (!trimmed || saving) return;
    const drafts = parseTodosLocally(trimmed);
    setPreview({ source: trimmed, drafts, skipped: new Set() });
    setFailed(drafts.length === 0);
    if (drafts.length) haptic("light");
  }

  function toggle(index: number) {
    if (!fresh) return;
    const skipped = new Set(fresh.skipped);
    if (skipped.has(index)) skipped.delete(index);
    else skipped.add(index);
    setPreview({ ...fresh, skipped });
  }

  async function handleSave() {
    if (!chosen.length || saving) return;
    const count = await save(chosen);
    if (count) {
      haptic("success");
      finish();
    }
  }

  const primary = fresh && chosen.length
    ? {
        label: saving ? "Kaydediliyor" : chosen.length === 1 ? uiText("Kaydet") : uiText("{{v1}} görevi kaydet", [chosen.length]),
        onPress: () => void handleSave(),
        disabled: false,
        loading: saving,
      }
    : {
        label: uiText("Önizle"),
        onPress: runPreview,
        disabled: !trimmed || (fresh !== null && chosen.length === 0),
        loading: false,
      };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <StatusBar style="light" />
      <CreationBackdrop tone="sky" />

      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <IconButton icon={ArrowLeft} label={uiText("Geri")} onPress={stepBack} />
        <Text style={styles.topTitle} accessibilityRole="header">{uiText("Yazarak ekle")}</Text>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        <Appear index={0} style={styles.writePaper}>
          <TextInput
            ref={input}
            value={text}
            onChangeText={(v) => {
              setText(v);
              setFailed(false);
            }}
            placeholder={uiText("Yarın 9'da diş randevusu, her akşam kitap")}
            placeholderTextColor={frame.faint}
            style={styles.input}
            multiline
            maxLength={500}
            autoFocus
            editable={!saving}
            submitBehavior="blurAndSubmit"
            returnKeyType="done"
            onSubmitEditing={runPreview}
            accessibilityLabel={uiText("Görevini yaz")}
            accessibilityHint={uiText("Saat, gün ve tekrar cümleden okunur. Virgülle birden fazla görev yazabilirsin.")}
          />
          <View style={styles.hintRow}>
            <Sparkle size={14} color={frame.muted} weight="fill" />
            <Text style={styles.hint}>{uiText("Saat, gün ve tekrarı cümleden okuruz. Virgülle ayır, hepsi eklensin.")}</Text>
          </View>
        </Appear>

        {!trimmed ? (
          <Appear index={1} style={styles.examples}>
            {EXAMPLES.map(example => uiText(example)).map((example) => (
              <Pressable
                key={example}
                accessibilityRole="button"
                accessibilityLabel={uiText("Örnek: {{v1}}", [example])}
                onPress={() => {
                  setText(example);
                  input.current?.focus();
                }}
              >
                {({ pressed }) => (
                  <View style={[styles.example, pressed && { opacity: 0.7 }]}>
                    <Plus size={14} color={frame.accent} weight="bold" />
                    <Text style={styles.exampleText}>{example}</Text>
                  </View>
                )}
              </Pressable>
            ))}
          </Appear>
        ) : null}

        {failed ? (
          <Appear index={0} style={styles.notice}>
            <Text style={styles.noticeTitle}>{uiText("Burada bir görev bulamadım")}</Text>
            <Text style={styles.noticeText}>{uiText("“Cuma 14:00 toplantı” gibi bir eylem ve zaman yazmayı dene.")}</Text>
          </Appear>
        ) : null}

        {fresh && fresh.drafts.length ? (
          <View style={styles.previewWrap}>
            <View style={styles.previewHead}>
              <Text style={styles.previewTitle} accessibilityRole="header">
                {fresh.drafts.length === 1 ? uiText("Şöyle anladım") : uiText("{{v1}} görev anladım", [fresh.drafts.length])}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={uiText("Yeniden oku")}
                hitSlop={8}
                onPress={runPreview}
                disabled={saving}
              >
                <View style={styles.reparse}>
                  <ArrowsClockwise size={14} color={frame.onCanvas} weight="bold" />
                  <Text style={styles.reparseText}>{uiText("Yeniden oku")}</Text>
                </View>
              </Pressable>
            </View>
            {fresh.drafts.map((draft, i) => {
              const on = !fresh.skipped.has(i);
              return (
                <Appear key={`${draft.title}-${i}`} index={i}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on, disabled: saving }}
                    accessibilityLabel={`${draft.title}, ${RECURRENCE_LABEL[draft.recurrence]}, ${whenLabel(draft.remindAt)}`}
                    accessibilityHint={on ? uiText("Dokununca bu görev eklenmez") : uiText("Dokununca bu görev de eklenir")}
                    disabled={saving}
                    onPress={() => toggle(i)}
                  >
                    <View style={[styles.card, !on && styles.cardOff]}>
                      <View style={[styles.check, on && styles.checkOn]}>
                        {on ? <Check size={16} color={frame.accentInk} weight="bold" /> : <X size={14} color={frame.muted} weight="bold" />}
                      </View>
                      <View style={styles.flex}>
                        <Text style={[styles.cardTitle, !on && styles.cardTitleOff]} numberOfLines={2}>
                          {draft.title}
                        </Text>
                        <View style={styles.meta}>
                          <View style={styles.metaChip}>
                            <Repeat size={12} color={frame.inkSoft} weight="bold" />
                            <Text style={styles.metaText}>{RECURRENCE_LABEL[draft.recurrence]}</Text>
                          </View>
                          <View style={styles.metaChip}>
                            <Bell size={12} color={frame.inkSoft} weight={draft.remindAt ? "fill" : "regular"} />
                            <Text style={styles.metaText}>{whenLabel(draft.remindAt)}</Text>
                          </View>
                          {draft.priority === "high" ? (
                            <View style={[styles.metaChip, styles.metaHot]}>
                              <Text style={[styles.metaText, styles.metaHotText]}>{uiText("Öncelikli")}</Text>
                            </View>
                          ) : null}
                        </View>
                      </View>
                    </View>
                  </Pressable>
                </Appear>
              );
            })}
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <PillButton
          label={primary.label}
          onPress={primary.onPress}
          disabled={primary.disabled}
          loading={primary.loading}
          icon={fresh && chosen.length ? Check : Sparkle}
          style={[styles.primary, fresh && chosen.length ? styles.primarySave : null]}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: frame.canvas },
  topBar: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  topTitle: { fontSize: 20, fontWeight: "600", letterSpacing: -0.5, color: frame.onCanvas },
  content: { paddingHorizontal: 8, paddingBottom: 24, gap: 10 },
  writePaper: {
    backgroundColor: frame.paper,
    borderRadius: frame.radiusPaper,
    padding: 18,
    paddingTop: 20,
  },
  input: {
    minHeight: 132,
    maxHeight: 240,
    fontSize: 24,
    lineHeight: 31,
    fontWeight: "600",
    letterSpacing: -0.5,
    color: frame.ink,
    textAlignVertical: "top",
    paddingTop: 4,
    paddingHorizontal: 0,
  },
  hintRow: {
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(0,0,0,0.14)",
    flexDirection: "row",
    gap: 7,
    alignItems: "flex-start",
  },
  hint: { flex: 1, fontSize: 13, lineHeight: 18, color: frame.muted },
  examples: { gap: 6, paddingHorizontal: 4 },
  example: {
    minHeight: 48,
    borderRadius: frame.radiusPill,
    borderWidth: 1,
    borderColor: frame.glassLine,
    backgroundColor: "rgba(255,255,255,0.05)",
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  exampleText: { fontSize: 15, color: frame.onCanvas, fontWeight: "500" },
  notice: {
    marginHorizontal: 4,
    padding: 16,
    borderRadius: frame.radiusInner,
    backgroundColor: "rgba(255,138,115,0.14)",
    borderWidth: 1,
    borderColor: "rgba(255,138,115,0.35)",
    gap: 4,
  },
  noticeTitle: { fontSize: 16, fontWeight: "700", color: frame.onCanvas },
  noticeText: { fontSize: 14, lineHeight: 19, color: frame.onCanvasMuted },
  previewWrap: { gap: 6 },
  previewHead: {
    marginTop: 6,
    paddingHorizontal: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  previewTitle: { fontSize: 17, fontWeight: "700", color: frame.onCanvas, letterSpacing: -0.3 },
  reparse: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: frame.radiusPill,
    backgroundColor: frame.canvasButton,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  reparseText: { fontSize: 13, fontWeight: "600", color: frame.onCanvas },
  card: {
    backgroundColor: frame.paperRaised,
    borderRadius: 26,
    padding: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  cardOff: { backgroundColor: "rgba(255,255,255,0.08)" },
  check: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: frame.inset,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checkOn: { backgroundColor: frame.accent },
  cardTitle: { fontSize: 18, fontWeight: "600", letterSpacing: -0.4, color: frame.ink },
  cardTitleOff: { color: frame.onCanvasMuted, textDecorationLine: "line-through" },
  meta: { marginTop: 8, flexDirection: "row", flexWrap: "wrap", gap: 6 },
  metaChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: frame.radiusPill,
    backgroundColor: frame.insetSoft,
  },
  metaText: { fontSize: 12, fontWeight: "600", color: frame.inkSoft },
  metaHot: { backgroundColor: frame.dangerSoft },
  metaHotText: { color: frame.danger },
  bottomBar: { paddingHorizontal: 12, paddingTop: 10 },
  primary: { minHeight: 56 },
  primarySave: { backgroundColor: frame.ink, borderWidth: 2, borderColor: frame.accent },
});
