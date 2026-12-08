import { useTranslation } from "react-i18next";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { frame } from "@/src/ui/frame";
import { useCrushAction, useCrushPreferences } from "./crushPreferences";
import { localizedPrompt, type Prompt } from "./questions";

export function ChoiceQuestion({ prompt: original, onAnswered }: { prompt: Prompt; onAnswered?: () => void }) {
  const { t, i18n } = useTranslation("crush");
  const prompt = localizedPrompt(original, i18n.resolvedLanguage ?? i18n.language);
  const { owner, real, prefs } = useCrushPreferences();
  const save = useCrushAction(owner, "crush_save_answer");
  const answer = prefs.data?.answers[prompt.id];
  const options = (prompt.choices ?? []).map((label, index) => ({ label, choice: index + 1 }));
  options.push({ label: t("indifferent"), choice: 0 });
  return <View style={s.card}>
    <Text style={s.topic}>{prompt.topic}</Text>
    <Text accessibilityRole="header" style={s.title}>{prompt.text}</Text>
    {options.map(({ label, choice }) => (
      <Pressable key={choice} accessibilityRole="radio" accessibilityState={{ checked: answer === choice }}
        disabled={real && (!prefs.data || save.isPending)}
        onPress={() => real ? save.mutate({ p_question: prompt.id, p_choice: choice }, { onSuccess: onAnswered }) : router.push("/account")}
        style={[s.option, answer === choice && s.selected]}>
        <Text style={s.label}>{answer === choice ? "✓  " : ""}{label}</Text>
      </Pressable>
    ))}
    {answer !== undefined && <Text accessibilityRole="button" disabled={save.isPending}
      onPress={() => save.mutate({ p_question: prompt.id, p_choice: null })}>{t("removeAnswer")}</Text>}
    <Text style={s.note}>{save.isError ? t("saveFailed") : save.isPending ? t("saving")
      : !real ? t("signInAnswer") : prefs.isError ? t("answersFailed")
      : answer !== undefined ? t("saved") : t("privateAnswer")}</Text>
    {prefs.isError && <Text accessibilityRole="button" onPress={() => prefs.refetch()}>{t("retry")}</Text>}
  </View>;
}
const s = StyleSheet.create({
  card: { backgroundColor: frame.paper, borderRadius: frame.radiusPaper, padding: 20, gap: 9 },
  topic: { color: frame.accentInk, alignSelf: "flex-start", backgroundColor: frame.accent, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, overflow: "hidden", fontSize: 13, fontWeight: "700" },
  title: { color: frame.ink, fontSize: 23, fontWeight: "700", marginBottom: 4 },
  option: { backgroundColor: frame.insetSoft, borderRadius: 15, paddingHorizontal: 14, minHeight: 44, justifyContent: "center" },
  selected: { backgroundColor: frame.accent },
  label: { color: frame.ink, fontWeight: "600" },
  note: { color: frame.muted, fontSize: 13 },
});
