import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, Check, SquaresFour } from "phosphor-react-native";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFTUEStore } from "@state/useFTUEStore";
import { useSessionStore } from "@state/useSessionStore";
import {
  defaultAvatar,
  examples,
  renderScene,
  sceneFor,
} from "@/src/pixel/scene";
import { frame, IconButton, PillButton } from "@/src/ui/frame";
import { CanvasLink, ProgressDots } from "@/src/components/OnboardingFrame";

type Step = "welcome" | "tasks" | "scene";
const motion = (delay: number) =>
  FadeInDown.delay(delay).duration(400).reduceMotion(ReduceMotion.System);
/** Slow idle bob so the welcome cards feel alive; off with Reduce Motion. */
function Float({ delay, children }: { delay: number; children: ReactNode }) {
  const reduce = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    y.value = withDelay(
      delay,
      withRepeat(
        withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      ),
    );
  }, [delay, reduce, y]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: -7 * y.value }, { rotate: `${y.value * 1.2}deg` }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

const copy = {
  welcome: [
    "Kendi gününün karakteri ol.",
    "Fotoğrafından bir piksel karakter yap. Bugün yaptığın küçük şeyler onun dünyasında canlansın.",
    "Nasıl çalışır?",
  ],
  tasks: [
    "Bir görev, bir kare.",
    "Denemek için bir görevi tamamla. Aynı karakterin sahnesi yaptığın işe göre değişir.",
    "Widget’ta gör",
  ],
  scene: [
    "Günün, ana ekranında.",
    "DayFrame widget’ını iPhone ana ekranına eklediğinde son tamamladığın görev burada görünür.",
    "Planıma geç",
  ],
};

export function OnboardingSlide({ step }: { step: Step }) {
  const avatar = useSessionStore((s) => s.pixelAvatar);
  const onboarded = useSessionStore((s) => s.onboardingCompleted);
  const finished = useFTUEStore((s) => s.completeSlidesOnboarding);
  const { sample } = useLocalSearchParams<{ sample?: string }>();
  const [checked, setChecked] = useState<number | null>(null);
  const pictures = useMemo(
    () =>
      examples.map((t) => renderScene(sceneFor(t), avatar ?? defaultAvatar)),
    [avatar],
  );
  const index = step === "welcome" ? 0 : step === "tasks" ? 1 : 2;
  const chosen =
    step === "scene" ? Math.max(0, examples.indexOf(sample ?? "")) : checked;
  const [title, body, action] = copy[step];
  function finish() {
    finished();
    router.replace(onboarded ? "/(tabs)/home" : "/auth");
  }
  function advance() {
    if (step === "welcome") router.push("/(onboarding)/feature-one");
    else if (step === "tasks" && checked !== null)
      router.push({
        pathname: "/(onboarding)/feature-two",
        params: { sample: examples[checked] },
      });
    else if (step === "scene") finish();
  }
  return (
    <SafeAreaView style={s.screen}>
      <StatusBar style="light" />
      <View style={s.layout}>
        <View style={s.nav}>
          <View style={s.brand}>
            {index > 0 && (
              <IconButton
                icon={ArrowLeft}
                label="Geri"
                onPress={() =>
                  router.canGoBack()
                    ? router.back()
                    : router.replace("/(onboarding)/welcome")
                }
              />
            )}
            <SquaresFour size={22} color={frame.onCanvas} weight="fill" />
            <Text style={s.brandText}>DayFrame</Text>
          </View>
          <CanvasLink label={onboarded ? "Kapat" : "Turu geç"} onPress={finish} />
        </View>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.body}
        >
          {step === "welcome" ? (
            <View
              style={s.stage}
              accessible
              accessibilityLabel="Aynı piksel karakter yatak topluyor, kedi besliyor ve köpek gezdiriyor"
            >
              {[2, 0, 1].map((n, i) => (
                <Animated.View
                  key={n}
                  entering={motion(i * 110)}
                  style={[
                    s.layer,
                    i === 0 ? s.left : i === 1 ? s.right : s.front,
                  ]}
                >
                  <Float delay={i * 520}>
                  <View
                    style={[
                      s.card,
                      {
                        transform: [
                          {
                            rotate:
                              i === 0 ? "-14deg" : i === 1 ? "13deg" : "-3deg",
                          },
                        ],
                      },
                    ]}
                  >
                    <Image source={{ uri: pictures[n] }} style={s.art} />
                    <Text style={s.caption}>
                      {["Kediye mama", "Yatak toplandı", "Köpek yürüyüşü"][i]}
                    </Text>
                  </View>
                  </Float>
                </Animated.View>
              ))}
            </View>
          ) : step === "tasks" ? (
            <Animated.View entering={motion(0)} style={s.demo}>
              <View style={s.demoImage}>
                {checked === null ? (
                  <View style={s.hidden}>
                    <SquaresFour size={26} color={frame.faint} />
                    <Text style={s.hint}>Kareyi açmak için bir görev seç</Text>
                  </View>
                ) : (
                  <Animated.View
                    key={checked}
                    entering={motion(0)}
                    style={s.fill}
                  >
                    <Image
                      source={{ uri: pictures[checked] }}
                      style={s.fill}
                      accessibilityLabel={examples[checked] + " sahnesi"}
                    />
                  </Animated.View>
                )}
              </View>
              <View style={s.grid}>
                {examples.map((item, i) => {
                  const on = checked === i;
                  return (
                    <Pressable
                      key={item}
                      accessibilityRole="checkbox"
                      accessibilityLabel={item}
                      aria-checked={on}
                      accessibilityState={{ checked: on }}
                      style={s.chipCell}
                      onPress={() => setChecked(on ? null : i)}
                    >
                      <View style={[s.chip, on && s.selected]}>
                        <View style={[s.box, on && s.tick]}>
                          {on && (
                            <Check size={12} color={frame.ink} weight="bold" />
                          )}
                        </View>
                        <Text style={[s.chipText, on && s.chipTextOn]}>
                          {item}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </Animated.View>
          ) : (
            <View style={s.stage}>
              <Animated.View entering={motion(90)} style={s.widget}>
                <Image source={{ uri: pictures[chosen ?? 0] }} style={s.fill} />
                <View style={s.widgetLabel}>
                  <Check size={14} color={frame.ink} weight="bold" />
                  <Text style={s.caption}>{examples[chosen ?? 0]}</Text>
                </View>
              </Animated.View>
              <Text style={s.widgetName}>DayFrame</Text>
            </View>
          )}
          <Animated.View entering={motion(190)} style={s.textBlock}>
            <Text accessibilityRole="header" style={s.title}>
              {title}
            </Text>
            <Text style={s.description}>{body}</Text>
          </Animated.View>
        </ScrollView>
        <View style={s.bottom}>
          <ProgressDots count={3} index={index} style={s.dots} />
          <PillButton
            tone="light"
            label={action}
            disabled={step === "tasks" && checked === null}
            onPress={advance}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: frame.canvas },
  layout: {
    flex: 1,
    width: "100%",
    maxWidth: 510,
    alignSelf: "center",
    paddingHorizontal: 14,
  },
  nav: {
    minHeight: 56,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 8 },
  brandText: {
    fontSize: 20,
    fontWeight: "600",
    letterSpacing: -0.6,
    color: frame.onCanvas,
  },
  body: { flexGrow: 1, justifyContent: "center", gap: 27, paddingVertical: 16 },
  stage: { height: 246, alignItems: "center", justifyContent: "center" },
  layer: { position: "absolute", width: "55%" },
  left: { left: 5, top: 50 },
  right: { right: 5, top: 53 },
  front: { top: 68, alignSelf: "center" },
  card: {
    padding: 5,
    backgroundColor: frame.paper,
    borderRadius: 18,
    boxShadow: "0px 10px 24px rgba(0,0,0,0.45)",
  },
  art: { width: "100%", aspectRatio: 1.4, borderRadius: 14 },
  caption: {
    fontSize: 13,
    fontWeight: "600",
    color: frame.ink,
    paddingVertical: 4,
    paddingHorizontal: 3,
  },
  demo: {
    padding: 6,
    borderRadius: frame.radiusPaper,
    backgroundColor: frame.paper,
    gap: 6,
  },
  demoImage: {
    height: 160,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: frame.inset,
  },
  fill: { width: "100%", height: "100%" },
  hidden: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  hint: { color: frame.muted, fontSize: 14, fontWeight: "600" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chipCell: { width: "48.8%" },
  chip: {
    minHeight: 46,
    backgroundColor: frame.paperRaised,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: frame.line,
    alignItems: "center",
    paddingHorizontal: 10,
    flexDirection: "row",
    gap: 7,
  },
  selected: { backgroundColor: "#191A1C", borderColor: "#191A1C" },
  box: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: "#BDBBB9",
    alignItems: "center",
    justifyContent: "center",
  },
  tick: { backgroundColor: "white", borderColor: "white" },
  chipText: {
    flexShrink: 1,
    fontSize: 13,
    color: frame.ink,
    fontWeight: "500",
  },
  chipTextOn: { color: "white" },
  widget: {
    width: 199,
    height: 199,
    borderRadius: 33,
    overflow: "hidden",
    backgroundColor: frame.inset,
    borderWidth: 1,
    borderColor: frame.lineOnCanvas,
    boxShadow: "0px 12px 28px rgba(0,0,0,0.5)",
  },
  widgetLabel: {
    position: "absolute",
    bottom: 12,
    left: 12,
    right: 12,
    borderRadius: 12,
    backgroundColor: frame.paperRaised,
    paddingHorizontal: 8,
    paddingVertical: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  widgetName: {
    fontSize: 12,
    color: frame.onCanvasMuted,
    fontWeight: "600",
    marginTop: 8,
  },
  textBlock: { gap: 12, alignItems: "center", paddingHorizontal: 8 },
  title: {
    fontSize: 34,
    lineHeight: 38,
    letterSpacing: -1.2,
    color: frame.onCanvas,
    fontWeight: "600",
    textAlign: "center",
  },
  description: {
    fontSize: 16,
    lineHeight: 23,
    textAlign: "center",
    color: frame.onCanvasMuted,
    maxWidth: 340,
  },
  bottom: { paddingBottom: 9, gap: 6 },
  dots: { alignSelf: "center", marginBottom: 8 },
});
