// "Bazen fotoğraf yerine sorular çıkabilir": a prompt, a few short written
// answers from nearby people, and the user's own answer (text only).
import { ArrowUp, ChatsCircle, PencilSimple } from "phosphor-react-native";
import { memo, useEffect, useRef, useState } from "react";
import { Image, StyleSheet, Text, TextInput, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSessionStore } from "@state/useSessionStore";
import { frame } from "@/src/ui/frame";
import { enterAt, exitFade, haptic, layoutSpring, PressScale } from "@/src/ui/motion";
import { showSamples } from "@/src/discovery/frames";
import { portraitFor, samplePeople } from "./people";
import { ANSWER_MAX, sampleAnswersFor, type Prompt } from "./questions";
import { useMyAnswer, useQuestionStore } from "./useQuestionStore";

type Props = {
  prompt: Prompt;
  slot: number;
  day: string;
  tone: "lime" | "paper";
  /** Increment to focus the answer field (reply button on photo cards). */
  focusSignal?: number;
};

function QuestionCardBase({ prompt, slot, day, tone, focusSignal = 0 }: Props) {
  const lime = tone === "lime";
  const ink = lime ? frame.accentInk : frame.ink;
  const soft = lime ? "rgba(24,33,10,0.7)" : frame.muted;
  const avatar = useSessionStore((s) => s.pixelAvatar);
  const mine = useMyAnswer(prompt.id, day);
  const save = useQuestionStore((s) => s.answer);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const input = useRef<TextInput>(null);
  // Fictional answers only in the single-phone pilot (no backend).
  const samples = showSamples ? sampleAnswersFor(prompt, slot) : [];
  const showField = !mine || editing;

  useEffect(() => {
    if (focusSignal > 0) {
      if (mine) {
        setDraft(mine.text);
        setEditing(true);
      }
      const id = setTimeout(() => input.current?.focus(), 350);
      return () => clearTimeout(id);
    }
    // Only react to new focus requests.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusSignal]);

  const submit = () => {
    if (!draft.trim()) return;
    save(prompt.id, day, draft);
    haptic("success");
    setDraft("");
    setEditing(false);
    input.current?.blur();
  };

  return (
    <View style={[s.card, { backgroundColor: lime ? frame.accent : frame.paper }]}>
      <View style={s.kicker}>
        <ChatsCircle size={16} weight="fill" color={soft} />
        <Text style={[s.kickerText, { color: soft }]}>Günün sorusu</Text>
      </View>
      <Text style={[s.prompt, { color: ink }]} accessibilityRole="header">
        {prompt.text}
      </Text>

      <View style={s.answers}>
        {samples.map((a) => {
          const person = samplePeople[a.personId];
          if (!person) return null;
          return (
            <View
              key={a.personId}
              style={[s.answer, lime ? s.answerLime : s.answerPaper]}
              accessible
              accessibilityLabel={`${person.name}: ${a.text}`}
            >
              <Image source={{ uri: portraitFor(person.avatar) }} style={s.avatar} />
              <View style={s.answerBody}>
                <Text style={[s.answerName, { color: ink }]}>{person.name}</Text>
                <Text style={[s.answerText, { color: ink }]}>{a.text}</Text>
              </View>
            </View>
          );
        })}

        {mine && !editing ? (
          <Animated.View
            entering={enterAt(0)}
            exiting={exitFade}
            layout={layoutSpring}
            style={[s.answer, s.answerMine]}
          >
            <Image source={{ uri: portraitFor(avatar) }} style={s.avatar} />
            <View
              style={s.answerBody}
              accessible
              accessibilityLabel={`Senin cevabın: ${mine.text}`}
            >
              <Text style={[s.answerName, { color: frame.accent }]}>Sen</Text>
              <Text style={[s.answerText, { color: frame.onCanvas }]}>{mine.text}</Text>
            </View>
            <PressScale
              onPress={() => {
                setDraft(mine.text);
                setEditing(true);
                setTimeout(() => input.current?.focus(), 50);
              }}
              accessibilityLabel="Cevabını düzenle"
              style={s.edit}
            >
              <PencilSimple size={16} color={frame.onCanvas} />
            </PressScale>
          </Animated.View>
        ) : null}
      </View>

      {showField ? (
        <Animated.View layout={layoutSpring} style={[s.field, lime ? s.fieldLime : s.fieldPaper]}>
          <TextInput
            ref={input}
            value={draft}
            onChangeText={setDraft}
            placeholder="Kısa bir cevap yaz…"
            placeholderTextColor={lime ? "rgba(24,33,10,0.55)" : frame.faint}
            maxLength={ANSWER_MAX}
            multiline
            submitBehavior="submit"
            returnKeyType="send"
            onSubmitEditing={submit}
            accessibilityLabel={`${prompt.text} Cevabın`}
            accessibilityHint="Cevaplar yalnızca yazıdır, fotoğraf eklenmez."
            style={[s.input, { color: ink }]}
          />
          <PressScale
            onPress={submit}
            disabled={!draft.trim()}
            accessibilityLabel="Cevabı gönder"
            style={[s.send, { backgroundColor: lime ? frame.accentInk : frame.ink }]}
          >
            <ArrowUp size={18} weight="bold" color={lime ? frame.accent : "white"} />
          </PressScale>
        </Animated.View>
      ) : null}
      <Text style={[s.note, { color: soft }]}>
        Cevaplar yalnızca yazı. Şimdilik bu cihazda kalır.
      </Text>
    </View>
  );
}

export const QuestionCard = memo(QuestionCardBase);

const s = StyleSheet.create({
  card: { borderRadius: frame.radiusPaper, padding: 22, gap: 14 },
  kicker: { flexDirection: "row", alignItems: "center", gap: 6 },
  kickerText: {
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  prompt: { fontSize: 26, lineHeight: 31, fontWeight: "800", letterSpacing: -0.5 },
  answers: { gap: 8 },
  answer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: frame.radiusInner,
  },
  answerLime: { backgroundColor: "rgba(24,33,10,0.08)" },
  answerPaper: { backgroundColor: frame.insetSoft },
  answerMine: { backgroundColor: frame.ink },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: frame.canvasRaised,
  },
  answerBody: { flex: 1, gap: 1 },
  answerName: { fontSize: 13, fontWeight: "800" },
  answerText: { fontSize: 15, lineHeight: 20 },
  edit: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  field: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    borderRadius: 24,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
  },
  fieldLime: { backgroundColor: "rgba(255,255,255,0.55)" },
  fieldPaper: { backgroundColor: frame.paperRaised },
  input: {
    flex: 1,
    fontSize: 16,
    minHeight: 40,
    maxHeight: 110,
    paddingTop: 10,
    paddingBottom: 10,
  },
  send: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  note: { fontSize: 12, fontWeight: "500" },
});
