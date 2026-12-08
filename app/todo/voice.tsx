import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Voice capture for a single todo. Speech is turned into text on the phone
// (modules/crushdot-speech, iOS only); nothing is parsed by AI and nothing is saved
// until the user taps "Görevi kaydet". When voice can't be used, the screen says why in
// plain words and offers the writing screen at /todo/write.
import { useRouter } from "expo-router";
import { Microphone, PencilSimple, Stop } from "phosphor-react-native";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CreationBackdrop, stepBack, useFinishCreation, useSaveDrafts } from "@/src/todos/creation";
import { DotLoader } from "@/src/pixel/DotLoader";
import {
  MAX_VOICE_TODO_LENGTH,
  useVoiceTodo,
  type VoiceBlock,
  type VoiceNotice,
  type VoicePhase,
} from "@/src/todos/useVoiceTodo";
import { resolveTodoIcon } from "@/src/utils/resolveTodoIcon";
import { Caption, FrameHeader, Paper, PillButton, frame, frameText } from "@/src/ui/frame";

const BLOCK_COPY: Record<VoiceBlock, { title: string; body: string }> = {
  unsupported: {
    get title() { return Platform.OS === "ios" ? uiText("Klavyenden dikte et") : uiText("Bu cihazda sesle ekleme yok"); },
    get body() { return Platform.OS === "ios"
        ? uiText("Görevi söylemek için klavyeyi açıp mikrofonuna dokun. Metni kaydetmeden önce düzeltebilirsin.")
        : uiText("Sesle ekleme şimdilik yalnızca iPhone'da var. Görevini yazarak ekleyebilirsin."); },
  },
  denied: {
    get title() { return uiText("Mikrofon izni kapalı"); },
    get body() { return uiText("Ayarlar'da Crushdot için Mikrofon ve Konuşma Tanıma'yı açabilirsin. Ya da görevini yazarak ekle."); },
  },
  restricted: {
    get title() { return uiText("Bu cihazda mikrofon kısıtlı"); },
    get body() { return uiText("Ekran Süresi ya da cihaz yönetimi mikrofonu engelliyor. Görevini yazarak ekleyebilirsin."); },
  },
};

const NOTICE_COPY: Record<VoiceNotice, string> = {
  get noSpeech() { return uiText("Ses duyamadım. Telefonu biraz yaklaştırıp tekrar dene."); },
  get interrupted() { return uiText("Kayıt başka bir sesle kesildi. Yazılanlar duruyor."); },
  get background() { return uiText("Uygulamadan çıkınca kayıt durdu. Yazılanlar duruyor."); },
  get unavailable() { return uiText("Ses tanıma şu an hazır değil. Biraz sonra tekrar dene ya da yazarak ekle."); },
  get failed() { return uiText("Kayıt beklenmedik şekilde durdu. Tekrar dene ya da yazarak ekle."); },
};

// iOS fallback when on-device recognition is unsupported: the app records nothing itself,
// it only opens the keyboard so the user can use iOS keyboard dictation.
const KEYBOARD_DICTATION_HINT =
  "Klavyedeki mikrofon simgesine dokunup konuş. Simge yoksa Ayarlar > Genel > Klavye > Dikte’yi Etkinleştir. Dikte, iOS klavye ayarlarına göre çalışır.";

function statusLine(phase: VoicePhase, hasText: boolean) {
  switch (phase) {
    case "requesting":
      return uiText("İzin bekleniyor…");
    case "listening":
      return uiText("Dinliyorum. Bitince durdur.");
    case "stopping":
      return uiText("Son kelimeler yazılıyor…");
    default:
      return hasText
        ? uiText("Metni düzeltebilir ya da eklemek için yeniden konuşabilirsin.")
        : uiText("Mikrofona dokun ve görevini söyle.");
  }
}

export default function VoiceTodoScreen() {
  useUiLanguage();
  const router = useRouter();
  const { save, saving } = useSaveDrafts();
  const finishCreation = useFinishCreation();
  const insets = useSafeAreaInsets();
  const voice = useVoiceTodo();
  const inputRef = useRef<TextInput>(null);
  const [dictationHint, setDictationHint] = useState(false);

  const hasText = voice.text.trim().length > 0;
  const listening = voice.phase === "listening";
  const busy = voice.phase === "requesting" || voice.phase === "stopping";
  const status = statusLine(voice.phase, hasText);
  const notice = voice.notice ? NOTICE_COPY[voice.notice] : null;

  // VoiceOver: speak state changes; Android reads the live regions below.
  const firstAnnouncement = useRef(true);
  useEffect(() => {
    if (firstAnnouncement.current) {
      firstAnnouncement.current = false;
      return;
    }
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(notice ?? status);
  }, [notice, status]);

  const openTyped = () => {
    voice.detach();
    router.replace("/todo/write");
  };

  const handleMic = () => {
    if (listening) voice.stop();
    else if (voice.phase === "idle") void voice.start();
  };

  const handleSave = async () => {
    if (saving) return;
    const title = voice.takeText();
    if (!title) return;
    const added = await save([{
      kind: "task", remindAt: null,
      title,
      category: resolveTodoIcon(title, "other").category,
      priority: "medium",
      recurrence: "once",
    }]);
    if (!added) return;
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(uiText("Görev kaydedildi."));
    finishCreation();
  };

  const block = voice.block ? BLOCK_COPY[voice.block] : null;
  const keyboardFallback = Platform.OS === "ios" && voice.block === "unsupported";

  const startKeyboardDictation = () => {
    setDictationHint(true);
    inputRef.current?.focus();
    AccessibilityInfo.announceForAccessibility(uiText(KEYBOARD_DICTATION_HINT));
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <CreationBackdrop />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}>
        <FrameHeader title={uiText("Konuşarak ekle")} back={stepBack} top={insets.top} />
        {block ? (
          <Paper>
            <View accessible accessibilityRole="summary" style={styles.blockText}>
              <Text style={frameText.display}>{block.title}</Text>
              <Text style={frameText.body}>{block.body}</Text>
            </View>
            <View style={styles.actions}>
              {keyboardFallback ? (
                <PillButton
                  label={uiText("Klavyeyle dikte et")}
                  onPress={startKeyboardDictation}
                />
              ) : null}
              {voice.block === "denied" ? (
                <PillButton label={uiText("Ayarları aç")} onPress={() => void Linking.openSettings()} />
              ) : null}
              <PillButton
                label={uiText("Yazarak ekle")}
                icon={PencilSimple}
                tone={voice.block === "denied" || keyboardFallback ? "light" : "dark"}
                onPress={openTyped}
              />
            </View>
          </Paper>
        ) : (
          <Paper style={styles.micPaper}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={listening ? uiText("Kaydı durdur") : uiText("Kaydı başlat")}
              accessibilityHint={uiText("Söylediklerin aşağıdaki kutuya yazılır.")}
              accessibilityState={{ disabled: busy, busy }}
              disabled={busy}
              onPress={handleMic}
              hitSlop={12}
            >
              {({ pressed }) => (
                <View style={[styles.micRing, listening && styles.micRingLive]}>
                  <View
                    style={[
                      styles.mic,
                      listening && styles.micLive,
                      (pressed || busy) && styles.micDim,
                    ]}
                  >
                    {busy ? (
                      <DotLoader color="white" size={34} />
                    ) : listening ? (
                      <Stop size={54} color={frame.accentInk} weight="fill" />
                    ) : (
                      <Microphone size={60} color="white" weight="fill" />
                    )}
                  </View>
                </View>
              )}
            </Pressable>
            <Text style={styles.micLabel}>{listening ? uiText("Durdur") : uiText("Başlat")}</Text>
            <Text style={styles.status} accessibilityLiveRegion="polite">
              {status}
            </Text>
            {notice ? (
              <Pressable
                accessibilityRole="alert"
                accessibilityLabel={uiText("{{v1}} Kapatmak için dokun.", [notice])}
                accessibilityLiveRegion="assertive"
                onPress={voice.dismissNotice}
              >
                <View style={styles.notice}>
                  <Text style={styles.noticeText}>{notice}</Text>
                </View>
              </Pressable>
            ) : null}
            <Text style={styles.privacy}>{uiText("Sesin telefondan çıkmaz, yazıya bu cihazda çevrilir.")}</Text>
          </Paper>
        )}

        {!block || hasText || keyboardFallback ? (
          <Paper>
            <Caption>{uiText("Görev")}</Caption>
            {keyboardFallback && dictationHint ? (
              <Text style={styles.dictationHint} accessibilityLiveRegion="polite">
                {uiText(KEYBOARD_DICTATION_HINT)}
              </Text>
            ) : null}
            <TextInput
              ref={inputRef}
              value={voice.text}
              onChangeText={voice.setText}
              placeholder={
                keyboardFallback
                  ? uiText("Görevini yaz ya da klavyeyle dikte et.")
                  : uiText("Söylediklerin burada görünür. İstersen düzelt.")
              }
              placeholderTextColor={frame.faint}
              accessibilityLabel={uiText("Görev metni")}
              accessibilityHint={
                keyboardFallback
                  ? uiText("Klavyenin mikrofonuyla dikte edebilir ya da yazabilirsin.")
                  : uiText("Kayıt sırasında yazarsan kayıt durur, yazılanlar korunur.")
              }
              multiline
              maxLength={MAX_VOICE_TODO_LENGTH}
              style={styles.input}
              textAlignVertical="top"
            />
            <Text style={styles.counter}>
              {voice.text.length}/{MAX_VOICE_TODO_LENGTH}
            </Text>
            <View style={styles.actions}>
              <PillButton label={uiText("Görevi kaydet")} onPress={handleSave} disabled={!hasText || saving} />
              {block || hasText ? null : (
                <PillButton label={uiText("Yazarak ekle")} icon={PencilSimple} tone="light" onPress={openTyped} />
              )}
            </View>
          </Paper>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const MIC = 152;

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: frame.canvas },
  blockText: { gap: 8 },
  actions: { gap: 8, marginTop: 16 },
  micPaper: { alignItems: "center", paddingVertical: 28 },
  micRing: {
    width: MIC + 24,
    height: MIC + 24,
    borderRadius: (MIC + 24) / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.insetSoft,
  },
  micRingLive: { backgroundColor: "rgba(198,243,107,0.35)" },
  mic: {
    width: MIC,
    height: MIC,
    borderRadius: MIC / 2,
    backgroundColor: "#191A1C",
    alignItems: "center",
    justifyContent: "center",
  },
  micLive: { backgroundColor: frame.accent },
  micDim: { opacity: 0.85 },
  micLabel: { marginTop: 14, fontSize: 17, fontWeight: "700", color: frame.ink },
  status: { ...frameText.body, marginTop: 6, textAlign: "center", paddingHorizontal: 12 },
  notice: {
    marginTop: 14,
    backgroundColor: frame.dangerSoft,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  noticeText: { fontSize: 14, lineHeight: 19, color: frame.danger, textAlign: "center" },
  privacy: { marginTop: 16, fontSize: 13, color: frame.muted, textAlign: "center" },
  input: {
    minHeight: 120,
    backgroundColor: frame.paperRaised,
    borderRadius: frame.radiusInner,
    borderWidth: 1,
    borderColor: frame.line,
    padding: 14,
    fontSize: 17,
    lineHeight: 23,
    color: frame.ink,
  },
  dictationHint: { ...frameText.body, marginBottom: 10 },
  counter: { marginTop: 6, marginRight: 6, fontSize: 12, color: frame.faint, textAlign: "right" },
});
