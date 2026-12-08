import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Entry of task creation: the + on home and the together strip land here.
// Three ways in, each its own route so back always returns to this chooser.
import { router, type Href } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArrowUpRight,
  Microphone,
  PencilSimpleLine,
  SlidersHorizontal,
  UsersThree,
  X,
  type Icon,
} from "phosphor-react-native";
import { frame, IconButton } from "@/src/ui/frame";
import { Appear, PressScale } from "@/src/ui/motion";
import { CreationBackdrop, FrameMark, stepBack } from "@/src/todos/creation";

type Option = {
  key: string;
  title: string;
  detail: string;
  icon: Icon;
  href: Href;
  tone: "paper" | "accent" | "outline";
};

const OPTIONS: Option[] = [
  {
    key: "write",
    get title() { return uiText("Yazarak ekle"); },
    get detail() { return uiText("Tek cümleyle yaz, saatini ve tekrarını biz çıkaralım."); },
    icon: PencilSimpleLine,
    href: "/todo/write" as Href,
    tone: "paper",
  },
  {
    key: "voice",
    get title() { return uiText("Konuşarak ekle"); },
    get detail() { return uiText("Söyle, metni kontrol edip kaydet."); },
    icon: Microphone,
    href: "/todo/voice" as Href,
    tone: "accent",
  },
  {
    key: "manual",
    get title() { return uiText("Manuel ekle"); },
    get detail() { return uiText("İkon, renk, tekrar ve saat tamamen sende."); },
    icon: SlidersHorizontal,
    href: "/todo/new" as Href,
    tone: "outline",
  },
  {
    key: "shared",
    get title() { return uiText("Arkadaşla planla"); },
    get detail() { return uiText("Bir arkadaşına saat, yer ve süreyle ortak görev daveti gönder."); },
    icon: UsersThree,
    href: "/todo/shared" as Href,
    tone: "outline",
  },
];

const TONE = {
  paper: { bg: frame.paper, fg: frame.ink, sub: frame.inkSoft, tile: frame.ink, tileFg: frame.accent },
  accent: { bg: frame.accent, fg: frame.accentInk, sub: frame.accentDeep, tile: frame.accentInk, tileFg: frame.accent },
  outline: { bg: "rgba(255,255,255,0.06)", fg: frame.onCanvas, sub: frame.onCanvasMuted, tile: frame.canvasButton, tileFg: frame.onCanvas },
} as const;

export default function CreateChooserScreen() {
  useUiLanguage();
  const insets = useSafeAreaInsets();
  // Four options: on short phones (SE, mini) the hero shrinks so every option
  // stays above the home indicator without scrolling.
  const compact = useWindowDimensions().height < 760;

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <CreationBackdrop />

      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <IconButton icon={X} label={uiText("Kapat")} onPress={stepBack} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.hero, compact && styles.heroCompact]}>
          <Appear index={0}>
            <FrameMark size={compact ? 60 : 96} />
          </Appear>
          <Appear index={1}>
            <Text style={[styles.title, compact && styles.titleCompact]} accessibilityRole="header">{uiText("Bugüne ne")}{"\n"}{uiText("ekleyelim?")}</Text>
          </Appear>
        </View>

        <View style={[styles.options, { paddingBottom: Math.max(insets.bottom, 14) + 4 }]}>
          {OPTIONS.map((option, i) => {
            const t = TONE[option.tone];
            const I = option.icon;
            return (
              <Appear key={option.key} index={i + 2}>
                <PressScale
                  scale={0.97}
                  accessibilityLabel={`${option.title}. ${option.detail}`}
                  onPress={() => router.push(option.href)}
                  style={[
                    styles.row,
                    compact && styles.rowCompact,
                    { backgroundColor: t.bg },
                    option.tone === "outline" && styles.rowOutline,
                  ]}
                >
                  <View style={[styles.tile, { backgroundColor: t.tile }]}>
                    <I size={26} color={t.tileFg} weight="bold" />
                  </View>
                  <View style={styles.rowText}>
                    <Text style={[styles.rowTitle, { color: t.fg }]}>{option.title}</Text>
                    <Text style={[styles.rowDetail, { color: t.sub }]}>{option.detail}</Text>
                  </View>
                  <ArrowUpRight size={22} color={t.fg} weight="bold" />
                </PressScale>
              </Appear>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: frame.canvas },
  top: { paddingHorizontal: 14, flexDirection: "row" },
  scroll: { flex: 1 },
  // flexGrow keeps the hero centred on tall screens and lets the page scroll
  // in landscape or with large Dynamic Type.
  scrollContent: { flexGrow: 1 },
  hero: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 16,
    gap: 22,
  },
  heroCompact: { paddingVertical: 8, gap: 12 },
  titleCompact: { fontSize: 32, lineHeight: 36, letterSpacing: -1 },
  rowCompact: { minHeight: 80, paddingVertical: 12 },
  title: {
    fontSize: 40,
    lineHeight: 44,
    fontWeight: "700",
    letterSpacing: -1.4,
    color: frame.onCanvas,
  },
  options: { paddingHorizontal: 10, gap: 8 },
  row: {
    minHeight: 96,
    borderRadius: frame.radiusPaper - 6,
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  rowOutline: { borderWidth: 1, borderColor: frame.glassLine },
  tile: {
    width: 56,
    height: 56,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  rowText: { flex: 1, gap: 3 },
  rowTitle: { fontSize: 21, fontWeight: "700", letterSpacing: -0.5 },
  rowDetail: { fontSize: 14, lineHeight: 19 },
});
