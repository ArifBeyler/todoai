import { useLocalSearchParams, router, type Href } from "expo-router";
import { uiText } from "@/src/i18n/uiCopy";
import { introError } from "@/src/social/introductions";
import { IntroControls } from "@/src/social/IntroControls";
import { useCrushPassStore } from "./crushPass";
import { CrushAlertNote } from "./CrushAlertNote";
import { Check, SlidersHorizontal } from "phosphor-react-native";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Image, ScrollView, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import { toAvatar } from "@/src/discovery/nearby";
import { frame, TAB_SCROLL_PADDING } from "@/src/ui/frame";
import { PressScale } from "@/src/ui/motion";
import { useCrushAction, useCrushList, useCrushPreferences, useRequestCrush } from "./crushPreferences";
import { useMatchPreferences } from "./matchingPreferences";
import { crushProgress, crushQuestionGoal, localizedPrompt, preferencePrompts } from "./questions";
import { portraitFor } from "./people";

const art = {
  intro: require("../../assets/crush/intro.jpg"),
  question: require("../../assets/crush/question.jpg"),
  ready: require("../../assets/crush/ready.jpg"),
  waiting: require("../../assets/crush/waiting.jpg"),
};

function Card({ image, compact, children, testID }: {
  image: ImageSourcePropType; compact?: boolean; children: ReactNode; testID: string;
}) {
  return <View style={s.card} testID={testID}>
    <Image source={image} resizeMode="cover" accessible={false} style={[s.art, compact && s.shortArt]} />
    <View style={s.panel}>{children}</View>
  </View>;
}

function Action({ label, onPress, testID, quiet, disabled }: {
  label: string; onPress: () => void; testID?: string; quiet?: boolean; disabled?: boolean;
}) {
  return <PressScale accessibilityLabel={label} testID={testID} disabled={disabled} onPress={onPress}
    style={quiet ? s.quiet : s.primary}>
    <Text style={quiet ? s.quietText : s.primaryText}>{label}</Text>
  </PressScale>;
}

export function PotentialCrushes({ openQuestions }: { openQuestions: () => void }) {
  const { t, i18n } = useTranslation("crush");
  const language = i18n.resolvedLanguage ?? i18n.language;
  const { owner, real, prefs } = useCrushPreferences();
  const request = useRequestCrush(owner);
  const passedKeys = useCrushPassStore((st) => (owner ? st.passed[owner] : undefined));
  const pass = useCrushPassStore((st) => st.pass);
  const [safetyFor, setSafetyFor] = useState<string | null>(null);
  const matching = useMatchPreferences(owner, real);
  const toggle = useCrushAction(owner, "crush_set_visibility");
  const save = useCrushAction(owner, "crush_save_answer");
  const enabled = prefs.data?.enabled === true;
  const configured = matching.isSuccess && !!matching.data;
  const { count, next } = crushProgress(prefs.data?.answers ?? {});
  const complete = count >= crushQuestionGoal;
  const list = useCrushList(owner, real && enabled && configured && complete);
  const params = useLocalSearchParams<{ crushList?: string }>();
  const [settings, setSettings] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [pending, setPending] = useState<{ id: string; choice: number } | null>(null);
  const writing = useRef(false);
  useEffect(() => {
    if (params.crushList === "1") { setSettings(false); setListOpen(true); }
  }, [params.crushList]);
  function closeList() {
    setListOpen(false);
    if (params.crushList) router.setParams({ crushList: "" });
  }
  const edit = () => router.push("/(onboarding)/matching?from=crush" as Href);
  const changeVisibility = (value: boolean) => {
    if (writing.current) return;
    writing.current = true;
    toggle.mutate({ p_enabled: value }, {
      onSuccess: () => { setSettings(false); closeList(); },
      onSettled: () => { writing.current = false; },
    });
  };
  const answer = (id: string, choice: number) => {
    if (writing.current) return;
    writing.current = true;
    setPending({ id, choice });
    save.mutate({ p_question: id, p_choice: choice }, {
      onSettled: () => { writing.current = false; setPending(null); },
    });
  };
  const dataError = prefs.isError || matching.isError;
  const loading = !prefs.data || matching.isPending;
  const people = (list.data ?? []).filter((p) => !p.card_key || !passedKeys?.includes(p.card_key));
  function sharedChoice(person: (typeof people)[number]) {
    const original = preferencePrompts.find(p => p.id === person.reason);
    if (!original) return null;
    const prompt = localizedPrompt(original, language);
    const choice = prompt.choices?.[person.choice - 1];
    return choice ? t("common", { choice }) : null;
  }
  let content: ReactNode;
  if (!real) {
    content = <Card image={art.intro} testID="crush-intro"><Text style={s.title}>{t("intro")}</Text>
      <Text style={s.body}>{t("login")}</Text><Action label={t("signIn")} onPress={() => router.push("/account")} /></Card>;
  } else if (dataError || loading) {
    content = <View style={s.status}><Text style={s.body}>{t(dataError ? "loadFailed" : "loading")}</Text>
      {dataError && <Action quiet label={t("retry")} onPress={() => { void prefs.refetch(); void matching.refetch(); }} />}</View>;
  } else if (settings) {
    content = <View style={s.status}><Action testID="crush-configure" label={t(configured ? "edit" : "configure")} onPress={edit} />
      {enabled && <Action quiet testID="crush-leave" label={t("leave")} disabled={toggle.isPending}
        onPress={() => changeVisibility(false)} />}
      <Action quiet label={t("more")} onPress={openQuestions} />
      <Action quiet label={t("settingsClose")} onPress={() => setSettings(false)} /></View>;
  } else if (!enabled || !configured) {
    content = <Card image={art.intro} testID="crush-intro">
      <Text accessibilityRole="header" style={s.title}>{t("intro")}</Text>
      <Text style={s.body}>{t("introBody")}</Text>
      <Text style={s.small}>{t("consent")}</Text>
      <Action testID="crush-start" label={t("start")} disabled={toggle.isPending}
        onPress={() => configured ? changeVisibility(true) : edit()} />
    </Card>;
  } else if (!complete && next) {
    const prompt = localizedPrompt(next, language);
    const progressLabel = t("question", { current: count + 1, total: crushQuestionGoal });
    content = <Card image={art.question} compact testID="crush-question">
      <View style={s.progressRow}>
        <View accessibilityRole="progressbar" accessibilityLabel={progressLabel}
          accessibilityValue={{ min: 0, max: crushQuestionGoal, now: count }} style={s.track}>
          <View style={[s.fill, { width: `${(count + 1) / crushQuestionGoal * 100}%` }]} />
        </View>
        <Text testID="crush-progress" style={s.small}>{progressLabel}</Text>
      </View>
      <Text accessibilityRole="header" style={s.question}>{prompt.text}</Text>
      {prompt.choices?.map((label, index) => {
        const choice = index + 1;
        const selected = pending?.id === prompt.id && pending.choice === choice;
        return <PressScale key={prompt.id + choice} testID={`crush-choice-${choice}`} accessibilityLabel={label}
          accessibilityRole="radio" accessibilityState={{ checked: selected }} disabled={save.isPending}
          onPress={() => answer(prompt.id, choice)} style={[s.option, selected && s.selected]}>
          <View style={[s.radio, selected && s.checked]}>{selected && <Check size={13} weight="bold" color={frame.ink} />}</View>
          <Text style={s.optionText}>{label}</Text>
        </PressScale>;
      })}
      <Action quiet testID="crush-choice-0" label={t("indifferent")} disabled={save.isPending} onPress={() => answer(prompt.id, 0)} />
      {save.isError && <Text accessibilityLiveRegion="polite" style={s.small}>{t("saveFailed")}</Text>}
    </Card>;
  } else if (list.isError || list.isFetching || !list.isSuccess) {
    content = <View style={s.status}><Text style={s.body}>{t(list.isError ? "listFailed" : "checking")}</Text>
      {list.isError && <Action quiet label={t("retry")} onPress={() => void list.refetch()} />}</View>;
  } else if (!people.length) {
    content = <Card image={art.waiting} testID="crush-waiting"><Text style={s.title}>{t("waiting")}</Text>
      <Text style={s.body}>{t("noMatch")}</Text>
      <CrushAlertNote /></Card>;
  } else if (!listOpen) {
    content = <Card image={art.ready} testID="crush-ready"><Text style={s.title}>{t("ready")}</Text>
      <Text style={s.body}>{sharedChoice(people[0])}</Text>
      <Action testID="crush-open-list" label={t("seeList")} onPress={() => setListOpen(true)} /></Card>;
  } else {
    content = <View testID="crush-list" style={s.list}>{people.map((person, index) =>
      <View key={person.card_key ?? index} style={s.person}><Image style={s.avatar} source={{ uri: portraitFor(toAvatar(person.avatar, person.name)) }} />
        <View style={s.details}><Text style={s.name}>{person.name}, {person.years}</Text>
          <Text style={s.small}>{sharedChoice(person)}</Text>
          {person.card_key && <Action quiet label={uiText("Tanışma isteği gönder")} disabled={request.isPending}
            onPress={() => { if (person.card_key) request.mutate(person.card_key); }} />}
          {person.card_key && owner && <Action quiet label={uiText("Geç")}
            onPress={() => { if (person.card_key) pass(owner, person.card_key); }} />}
          {person.card_key && (safetyFor === person.card_key
            ? <View style={s.safety}><IntroControls name={person.name} target={{ kind: "crush", id: person.card_key }} startOpen
                onClose={() => setSafetyFor(null)} onDone={() => setSafetyFor(null)} /></View>
            : <Action quiet label={uiText("Engelle veya bildir")} onPress={() => setSafetyFor(person.card_key ?? null)} />)}</View></View>)}
      <Action quiet label={t("back")} onPress={closeList} /></View>;
  }

  return <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
    <View style={s.headingRow}><Text accessibilityRole="header" style={s.heading}>Crush</Text>
      {real && <PressScale accessibilityLabel={t("settings")} testID="crush-settings" onPress={() => setSettings(!settings)}
        style={s.settings}><SlidersHorizontal size={22} color={frame.onCanvas} /></PressScale>}
    </View>
    {content}
    {request.isSuccess && <Text accessibilityLiveRegion="polite" style={s.small}>{uiText("Tanışma isteğin gönderildi. Mesajlar’dan takip edebilirsin.")}</Text>}
    {request.isError && <Text accessibilityRole="alert" style={s.small}>{introError(request.error)}</Text>}
    {toggle.isError && <Text accessibilityLiveRegion="polite" style={s.small}>{t("visibilityFailed")}</Text>}
  </ScrollView>;
}

const s = StyleSheet.create({
  content: { width: "100%", maxWidth: 640, alignSelf: "center", paddingHorizontal: 16,
    paddingBottom: TAB_SCROLL_PADDING, gap: 10 },
  headingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  heading: { fontSize: 22, fontWeight: "700", color: frame.onCanvas },
  settings: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  card: { borderRadius: 24, overflow: "hidden", backgroundColor: "#212124", borderWidth: 1, borderColor: "#303034" },
  art: { width: "100%", aspectRatio: 1.62 }, shortArt: { aspectRatio: 3.12 },
  panel: { gap: 11, padding: 19 },
  title: { color: frame.onCanvas, fontSize: 24, fontWeight: "700", letterSpacing: -0.6 },
  question: { color: frame.onCanvas, fontSize: 21, fontWeight: "700", letterSpacing: -0.4 },
  body: { color: frame.onCanvas, fontSize: 17, lineHeight: 23 },
  small: { color: frame.onCanvasMuted, fontSize: 14, lineHeight: 20 },
  primary: { marginTop: 4, backgroundColor: frame.accent, minHeight: 48, borderRadius: 30,
    justifyContent: "center", alignItems: "center", paddingHorizontal: 18, paddingVertical: 10 },
  primaryText: { color: frame.accentInk, fontWeight: "700", fontSize: 17, textAlign: "center" },
  quiet: { minHeight: 44, justifyContent: "center", alignItems: "center" },
  quietText: { color: frame.onCanvasMuted, fontSize: 15, fontWeight: "600" },
  progressRow: { flexDirection: "row", gap: 15, alignItems: "center" },
  track: { flex: 1, height: 8, borderRadius: 4, overflow: "hidden", backgroundColor: "#444448" },
  fill: { height: "100%", borderRadius: 4, backgroundColor: frame.accent },
  option: { minHeight: 46, borderRadius: 24, paddingHorizontal: 13, paddingVertical: 9, flexDirection: "row", gap: 12,
    alignItems: "center", backgroundColor: "#2b2b2e", borderWidth: 1, borderColor: "#48484c" },
  selected: { borderColor: frame.accent }, radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5,
    borderColor: "#8b8b90", alignItems: "center", justifyContent: "center" }, checked: { backgroundColor: frame.accent, borderColor: frame.accent },
  optionText: { flex: 1, color: frame.onCanvas, fontSize: 16, fontWeight: "500" },
  status: { gap: 9, paddingVertical: 12 }, notice: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4 },
  safety: { backgroundColor: frame.paper, borderRadius: 16, padding: 10 },
  list: { gap: 10 }, person: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: "#212124", padding: 16, borderRadius: 22 },
  details: { flex: 1, gap: 5 }, name: { color: frame.onCanvas, fontSize: 18, fontWeight: "700" },
  avatar: { width: 60, height: 60, borderRadius: 19 },
});
