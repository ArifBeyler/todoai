import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useReducedMotion } from "react-native-reanimated";
import { Check, ImagesSquare, UserCircle } from "phosphor-react-native";
import { VISUAL_STYLES, type ProfileStyle } from "@/src/constants/styles";
import { resumeSetup, returnTo, useDraftKey } from "@/src/onboarding/flow";
import { Enter } from "@/src/onboarding/Enter";
import { useAccount } from "@/src/social/account";
import { useSessionStore } from "@state/useSessionStore";
import { frame, FrameScreen, PillButton } from "@/src/ui/frame";
import { visualGenerationEnabled } from "@/src/services/supabase";

const modes = [
  { key: "portrait", get label() { return uiText("Profil portresi"); }, Icon: UserCircle },
  { key: "photo", get label() { return uiText("Fotoğraflarım"); }, Icon: ImagesSquare },
] as const;
type Mode = typeof modes[number]["key"];

export default function StyleScreen() {
  useUiLanguage();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const key = useDraftKey();
  if (from !== "settings") return <Redirect href={resumeSetup()} />;
  return visualGenerationEnabled ? <StylePicker key={key} /> : <Redirect href="/settings" />;
}

function StylePicker() {
  useUiLanguage();
  const owner = useAccount(a => a.userId) ?? "local";
  const savedPortrait = useSessionStore(s => s.profileStyles[owner]);
  const savedPhoto = useSessionStore(s => s.photoStyles[owner]);
  const [draft, setDraft] = useState<Record<Mode, ProfileStyle>>({
    portrait: savedPortrait ?? "blok-avatar", photo: savedPhoto ?? "anime-piksel",
  });
  const [mode, setMode] = useState<Mode>("portrait");
  const [example, setExample] = useState<"woman" | "man">("woman");
  const [original, setOriginal] = useState(false);
  const portrait = mode === "portrait";
  const active = VISUAL_STYLES.find(item => item.value === draft[mode])!;
  const reduce = useReducedMotion();
  const transition = reduce ? 0 : 220;
  const insets = useSafeAreaInsets();

  function finish() {
    useSessionStore.getState().saveStyles(owner, draft.portrait, draft.photo);
    returnTo("settings");
  }

  return (
    <FrameScreen title={uiText("Stil stüdyosu")} back={() => returnTo("settings")} scroll={false}>
      <ScrollView style={s.flex} contentContainerStyle={s.body}>
        <View style={s.tabs}>
          {modes.map(({ key, label, Icon }) => (
            <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: mode === key }}
              onPress={() => setMode(key)} style={[s.tab, mode === key && s.activeTab]}>
              <Icon size={20} color={mode === key ? frame.accentInk : frame.onCanvasMuted} />
              <Text style={[s.tabText, mode === key && s.tabSelectedText]}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <View style={s.poster}>
          {portrait ? (
            <>
              <LinearGradient colors={["#D9DCC1", "#A3AF88", "#384334"]} style={StyleSheet.absoluteFill} />
              <View style={s.studio} accessible accessibilityLabel={active.label + uiText(", yakın çekim ve tam boy")}>
                <View style={s.medallion}><Image source={active[example].portrait} transition={transition} contentFit="cover" contentPosition="top" style={s.fill} /></View>
                <Enter active from={{ rotate: 1, y: 5 }} to={{ rotate: 7 }} float={2} style={s.print}>
                  <Image source={active[example].figure} transition={transition} contentFit="contain" style={s.fill} />
                </Enter>
              </View>
            </>
          ) : <Image source={original ? require("../../assets/images/profile-styles/original-scene.jpg") : active.scene} transition={transition} contentFit="cover" style={StyleSheet.absoluteFill} />}
          <LinearGradient pointerEvents="none" colors={["transparent", "rgba(9,13,12,0.40)", "rgba(9,13,12,0.95)"]} style={s.shade} />
          <View style={s.legend}>
            <Text style={s.title}>{!portrait && original ? uiText("Gerçek hâli") : active.label}</Text>
            <Text style={s.detail}>{portrait ? uiText("Profil portrenin görünümü") : uiText("Paylaştığın karelerin görünümü")}</Text>
          </View>
        </View>
        {portrait ? <View style={s.exampleRow}>
          <Text style={s.exampleLabel}>Model</Text>
          {(["woman", "man"] as const).map(key => (
            <Pressable key={key} accessibilityRole="button" accessibilityLabel={key === "woman" ? uiText("Kadın örneği") : uiText("Erkek örneği")}
              accessibilityState={{ selected: example === key }} onPress={() => setExample(key)} style={[s.example, example === key && s.exampleActive]}>
              <Text style={[s.exampleText, example === key && s.white]}>{key === "woman" ? uiText("Kadın") : uiText("Erkek")}</Text>
            </Pressable>
          ))}
        </View> : <View style={s.exampleRow}>
          <Text style={s.exampleLabel}>{uiText("Önizleme")}</Text>
          {[true, false].map(real => <Pressable key={String(real)} accessibilityRole="button" accessibilityState={{ selected: original === real }}
            onPress={() => setOriginal(real)} style={[s.example, original === real && s.exampleActive]}>
            <Text style={[s.exampleText, original === real && s.white]}>{real ? uiText("Gerçek hâli") : uiText("Crushdot hâli")}</Text>
          </Pressable>)}
        </View>}
        <Text accessibilityRole="header" style={s.heading}>{portrait ? uiText("Portre stilleri") : uiText("Fotoğraf stilleri")}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.gallery}>
          {VISUAL_STYLES.map(item => {
            const checked = item.value === active.value;
            return <Pressable key={item.value} accessibilityRole="radio" accessibilityLabel={item.label} accessibilityState={{ checked }}
              onPress={() => { setOriginal(false); setDraft(prev => ({ ...prev, [mode]: item.value })); }} style={s.tile}>
              <View style={[s.thumb, checked && s.selected]}>
                <Image source={portrait ? item[example].portrait : item.scene} contentFit="cover" contentPosition={portrait ? "top" : "center"} style={s.fill} />
                {checked && <View style={s.tick}><Check size={12} weight="bold" color={frame.accentInk} /></View>}
              </View>
              <Text style={[s.name, checked && s.white]}>{item.label}</Text>
            </Pressable>;
          })}
        </ScrollView>
      </ScrollView>
      <View style={[s.footer, { paddingBottom: Math.max(14, insets.bottom) }]}>
        <PillButton tone="light" label={uiText("Stilleri kaydet")} onPress={finish} />
      </View>
    </FrameScreen>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 }, fill: { width: "100%", height: "100%" },
  body: { paddingVertical: 14, gap: 12, width: "100%", maxWidth: 520, alignSelf: "center" },
  tabs: { marginHorizontal: 16, flexDirection: "row", borderRadius: 20, padding: 4, backgroundColor: frame.canvasRaised },
  tab: { flex: 1, minHeight: 46, flexDirection: "row", gap: 7, alignItems: "center", justifyContent: "center", borderRadius: 16, paddingVertical: 5 },
  activeTab: { backgroundColor: "#DAE5C5" }, tabText: { fontSize: 15, fontWeight: "600", color: frame.onCanvasMuted }, tabSelectedText: { color: frame.accentInk },
  poster: { marginHorizontal: 16, aspectRatio: 1.12, borderRadius: 28, overflow: "hidden", backgroundColor: frame.canvasRaised },
  studio: { height: "72%", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingTop: 16 },
  medallion: { width: "48%", aspectRatio: 1, borderRadius: 999, borderWidth: 5, borderColor: "#FFF9EC", overflow: "hidden", backgroundColor: frame.paper },
  print: { width: "31%", height: "85%", borderWidth: 5, borderBottomWidth: 13, borderColor: "#FFFAED", backgroundColor: "#F8F5EE", shadowColor: "#141C15", shadowOpacity: 0.26, shadowRadius: 5, shadowOffset: { width: 1, height: 4 } },
  shade: { position: "absolute", left: 0, right: 0, bottom: 0, height: "40%" },
  legend: { position: "absolute", bottom: 19, left: 19, right: 16, gap: 2 },
  title: { color: "white", fontSize: 32, fontWeight: "800", letterSpacing: -1.3 }, detail: { color: "#F1F1E8", fontSize: 14 },
  exampleRow: { flexDirection: "row", alignItems: "center", marginHorizontal: 18, gap: 4 },
  exampleLabel: { flex: 1, color: frame.onCanvasMuted, fontSize: 14 },
  example: { minHeight: 44, paddingHorizontal: 15, alignItems: "center", justifyContent: "center", borderRadius: 14 },
  exampleActive: { backgroundColor: frame.canvasButton }, exampleText: { fontSize: 14, fontWeight: "600", color: frame.onCanvasMuted },
  heading: { marginHorizontal: 18, fontSize: 20, letterSpacing: -0.5, fontWeight: "700", color: frame.onCanvas },
  gallery: { gap: 9, paddingHorizontal: 16, paddingBottom: 4 }, tile: { width: 77, gap: 6 }, thumb: { height: 77, overflow: "hidden", borderRadius: 16, borderWidth: 2, borderColor: frame.canvasButton },
  selected: { borderColor: frame.accent }, tick: { position: "absolute", right: 3, bottom: 3, backgroundColor: frame.accent, padding: 3, borderRadius: 12 },
  name: { color: frame.onCanvasMuted, fontSize: 12, fontWeight: "600", textAlign: "center" }, white: { color: frame.onCanvas },
  footer: { paddingHorizontal: 16, paddingTop: 8 },
});
