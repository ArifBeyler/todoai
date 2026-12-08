import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Onboarding shell. Both scenes sit on the real home `frame.canvas` (no
// wallpaper, no illustrated backdrop) and share one API:
//  - "canvas" (default): thin progress capsule row, left-aligned heading,
//    floating pixel prints, content on paper cards, CTA pinned at the bottom.
//  - "sky": the first-run step layout (src/onboarding/SkyStage) — big
//    centered questions, compact light surfaces, a short segmented progress
//    bar and staggered entrances. Callers use light PillButtons.
// Text outside paper uses frame.onCanvas / onCanvasMuted in both scenes.
// Used by app/(onboarding)/* and src/onboarding/IntroPager.tsx.
import { FloatingPrints } from "@/src/onboarding/BrandArt";
import { EASE_OUT } from "@/src/onboarding/Enter";
import { SkyTag } from "@/src/onboarding/SkyStage";
import { usePathname } from "expo-router";
import type { Icon } from "phosphor-react-native";
import { createContext, useContext, useEffect, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { frame } from "@/src/ui/frame";
import { enterAt } from "@/src/ui/motion";

export type OnboardingScene = "canvas" | "sky";
const SceneContext = createContext<OnboardingScene>("canvas");
/** The scene of the surrounding OnboardingScreen ("canvas" outside one). */
export const useOnboardingScene = () => useContext(SceneContext);

/** Active segment of the sky progress bar: fills left→right on arrival. */
function GrowingFill() {
  useUiLanguage();
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(
      180,
      withTiming(1, { duration: 520, easing: EASE_OUT, reduceMotion: ReduceMotion.System }),
    );
  }, [t]);
  const fill = useAnimatedStyle(() => ({ width: `${t.value * 100}%` }));
  return <Animated.View style={[s.segFill, fill]} />;
}

/**
 * Step progress. Canvas: 4pt capsules, the active one 14pt wide (`tone`
 * picks canvas or paper colors). Sky: a short segmented bar filled up to the
 * current step.
 */
export function ProgressDots({
  count,
  index,
  tone,
  style,
}: {
  count: number;
  index: number;
  tone?: "canvas" | "paper";
  style?: StyleProp<ViewStyle>;
}) {
  useUiLanguage();
  const scene = useOnboardingScene();
  const a11y = {
    accessible: true,
    accessibilityRole: "progressbar" as const,
    accessibilityLabel: uiText("Adım {{v1}} / {{v2}}", [index + 1, count]),
  };
  if (scene === "sky" && !tone) {
    return (
      <View style={[s.bar, style]} {...a11y}>
        {Array.from({ length: count }, (_, i) => (
          <View key={i} style={[s.seg, i === index && s.segActive, i < index && s.segDone]}>
            {i === index ? <GrowingFill /> : null}
          </View>
        ))}
      </View>
    );
  }
  const paper = tone === "paper";
  const idle = paper ? "#BDBBB9" : "rgba(255,255,255,0.22)";
  const active = paper ? "#767779" : frame.onCanvas;
  return (
    <View style={[s.dots, style]} {...a11y}>
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={[
            s.dot,
            { backgroundColor: i === index ? active : idle },
            i === index && s.dotActive,
          ]}
        />
      ))}
    </View>
  );
}

/**
 * Screen heading. Canvas: big white title + muted line on the canvas. Sky: a
 * larger centered ink question that rises in, with an optional tag above.
 */
export function CanvasHeading({
  title,
  body,
  align,
  tag,
}: {
  title: string;
  body?: string;
  align?: "left" | "center";
  /** Sky only: small pill above the title, e.g. "İsteğe bağlı". */
  tag?: string;
}) {
  useUiLanguage();
  const scene = useOnboardingScene();
  if (scene === "sky") {
    const left = align === "left";
    return (
      <View style={[s.skyHeading, !left && s.centerItems]}>
        {tag ? (
          <Animated.View entering={enterAt(0, 40)}>
            <SkyTag label={tag} />
          </Animated.View>
        ) : null}
        <Animated.Text
          entering={enterAt(1, 40)}
          accessibilityRole="header"
          style={[s.skyTitle, !left && s.center]}
        >
          {title}
        </Animated.Text>
        {body ? (
          <Animated.Text entering={enterAt(2, 40)} style={[s.skyText, !left && s.center]}>
            {body}
          </Animated.Text>
        ) : null}
      </View>
    );
  }
  const center = align === "center";
  return (
    <View style={[s.heading, center && s.centerItems]}>
      <Text accessibilityRole="header" style={[s.headingTitle, center && s.center]}>
        {title}
      </Text>
      {body ? <Text style={[s.headingBody, center && s.center]}>{body}</Text> : null}
    </View>
  );
}

/** Quiet text action (skip, secondary choice). 44pt tall; follows the scene. */
export function CanvasLink({
  label,
  onPress,
  icon: I,
  disabled,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  icon?: Icon;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  useUiLanguage();
  const color = frame.onCanvasMuted;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
    >
      {({ pressed }) => (
        <View style={[s.link, (pressed || disabled) && { opacity: disabled ? 0.45 : 0.6 }]}>
          {I ? <I size={16} color={color} /> : null}
          <Text style={[s.linkText, { color }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

/**
 * Full onboarding screen: optional top bar, scrolling body, pinned footer.
 * `keyboard` wraps everything in a KeyboardAvoidingView (text input screens).
 * `scene="sky"` opts into the centered step layout; its callers use light PillButtons.
 */
export function OnboardingScreen({
  top,
  children,
  footer,
  keyboard,
  centered,
  showPrints = true,
  scene = "canvas",
}: {
  top?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  keyboard?: boolean;
  /** Vertically center the body when it is shorter than the screen. */
  centered?: boolean;
  /** Canvas only: the floating pixel prints above the content. */
  showPrints?: boolean;
  scene?: OnboardingScene;
}) {
  useUiLanguage();
  const insets = useSafeAreaInsets();
  const step = usePathname().split("/").pop();
  const theme = step === "nearby" || step === "country" ? "nearby" : step === "notifications" ? "message" : step === "character" || step === "name" || step === "age" ? "people" : "journal";
  const isSky = scene === "sky";
  const body = (
    <View style={[s.screen, { paddingTop: insets.top }]}>
      <StatusBar style="light" />
      <View style={s.column}>
        {top ? <View style={[s.top, isSky && s.skyTop]}>{top}</View> : null}
        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={isSky ? "on-drag" : undefined}
          indicatorStyle="white"
          contentContainerStyle={[s.body, isSky && s.skyBody, centered && { justifyContent: "center" }]}
        >
          {showPrints && !isSky && <FloatingPrints theme={theme} />}
          {children}
        </ScrollView>
        {footer ? (
          <View style={[s.footer, isSky && s.skyFooter, { paddingBottom: Math.max(insets.bottom, 14) }]}>
            {footer}
          </View>
        ) : null}
      </View>
    </View>
  );
  const screen = keyboard ? (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: frame.canvas }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {body}
    </KeyboardAvoidingView>
  ) : (
    body
  );
  return <SceneContext.Provider value={scene}>{screen}</SceneContext.Provider>;
}

/** Light raised text-field surface used on paper. Apply to a TextInput. */
export const fieldStyle = StyleSheet.create({
  input: {
    minHeight: 54,
    backgroundColor: frame.paperRaised,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: frame.line,
    paddingHorizontal: 16,
    fontSize: 16,
    color: frame.ink,
  },
}).input;

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: frame.canvas },
  column: { flex: 1, width: "100%", maxWidth: 520, alignSelf: "center" },
  top: {
    minHeight: 52,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  skyTop: { justifyContent: "center" },
  body: { flexGrow: 1, paddingTop: 8, paddingBottom: 16, gap: 5 },
  skyBody: { paddingTop: 4, paddingBottom: 28, gap: 6 },
  footer: { paddingHorizontal: 14, paddingTop: 10, gap: 4 },
  skyFooter: { paddingHorizontal: 18, paddingTop: 12 },
  dots: { flexDirection: "row", gap: 3, alignItems: "center" },
  dot: { width: 4, height: 4, borderRadius: 2 },
  dotActive: { width: 14 },
  bar: { flexDirection: "row", gap: 5, alignItems: "center" },
  seg: { width: 18, height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.22)", overflow: "hidden" },
  segActive: { width: 30 },
  segDone: { backgroundColor: frame.onCanvasMuted },
  segFill: { height: "100%", borderRadius: 3, backgroundColor: frame.onCanvas },
  heading: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 18, gap: 8 },
  headingTitle: {
    fontSize: 32,
    lineHeight: 36,
    fontWeight: "600",
    letterSpacing: -1,
    color: frame.onCanvas,
  },
  headingBody: { fontSize: 16, lineHeight: 22, color: frame.onCanvasMuted },
  skyHeading: { paddingHorizontal: 24, paddingTop: 14, paddingBottom: 20, gap: 10 },
  skyTitle: {
    fontSize: 31,
    lineHeight: 36,
    fontWeight: "700",
    letterSpacing: -0.9,
    color: frame.onCanvas,
  },
  skyText: { fontSize: 16, lineHeight: 23, color: frame.onCanvasMuted, maxWidth: 360 },
  centerItems: { alignItems: "center" },
  center: { textAlign: "center" },
  link: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
  },
  linkText: { fontSize: 15, fontWeight: "600" },
});
