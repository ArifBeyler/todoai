import { router, useLocalSearchParams } from "expo-router";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  SquaresFour,
} from "phosphor-react-native";
import { useMemo, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeInDown, ReduceMotion } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFTUEStore } from "@state/useFTUEStore";
import { useSessionStore } from "@state/useSessionStore";
import {
  defaultAvatar,
  examples,
  renderScene,
  sceneFor,
} from "@/src/pixel/scene";

type Step = "welcome" | "tasks" | "scene";
const motion = (delay: number) =>
  FadeInDown.delay(delay).duration(400).reduceMotion(ReduceMotion.System);
const copy = {
  welcome: [
    "Kendi gününün karakteri ol.",
    "Fotoğrafından bir piksel karakter yap. Bugün yaptığın küçük şeyler onun dünyasında canlansın.",
    "Karakterimi oluştur",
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
    if (step === "welcome") router.push("/(onboarding)/photo");
    else if (step === "tasks" && checked !== null)
      router.push({
        pathname: "/(onboarding)/feature-two",
        params: { sample: examples[checked] },
      });
    else if (step === "scene") finish();
  }
  return (
    <SafeAreaView style={s.screen}>
      <View style={s.layout}>
        <View style={s.nav}>
          <View style={s.brand}>
            {index > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Geri"
                style={s.back}
                onPress={() =>
                  router.canGoBack()
                    ? router.back()
                    : router.replace("/(onboarding)/welcome")
                }
              >
                <ArrowLeft size={20} />
              </Pressable>
            )}
            <SquaresFour size={22} color="#5B53A3" weight="fill" />
            <Text style={s.brandText}>DayFrame</Text>
          </View>
          <Pressable accessibilityRole="button" style={s.back} onPress={finish}>
            <Text style={s.link}>{onboarded ? "Kapat" : "Turu geç"}</Text>
          </Pressable>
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
                </Animated.View>
              ))}
            </View>
          ) : step === "tasks" ? (
            <Animated.View entering={motion(0)} style={s.demo}>
              <View style={s.demoImage}>
                {checked === null ? (
                  <View style={s.hidden}>
                    <SquaresFour size={26} color="#918ABA" />
                    <Text style={s.link}>Kareyi açmak için bir görev seç</Text>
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
                {examples.map((item, i) => (
                  <Pressable
                    key={item}
                    accessibilityRole="checkbox"
                    accessibilityLabel={item}
                    aria-checked={checked === i}
                    accessibilityState={{ checked: checked === i }}
                    style={[s.chip, checked === i && s.selected]}
                    onPress={() => setChecked(checked === i ? null : i)}
                  >
                    <View style={[s.box, checked === i && s.tick]}>
                      {checked === i && (
                        <Check size={12} color="white" weight="bold" />
                      )}
                    </View>
                    <Text style={s.chipText}>{item}</Text>
                  </Pressable>
                ))}
              </View>
            </Animated.View>
          ) : (
            <View style={s.stage}>
              <Animated.View entering={motion(90)} style={s.widget}>
                <Image source={{ uri: pictures[chosen ?? 0] }} style={s.fill} />
                <View style={s.widgetLabel}>
                  <Check size={14} color="#514787" weight="bold" />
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
          <View style={s.dots} accessibilityLabel={`Adım ${index + 1} / 3`}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={[s.dot, index === i && s.active]} />
            ))}
          </View>
          <Pressable
            disabled={step === "tasks" && checked === null}
            accessibilityRole="button"
            style={[s.cta, step === "tasks" && checked === null && s.disabled]}
            onPress={advance}
          >
            <Text style={s.ctaText}>{action}</Text>
            <ArrowRight size={20} color="white" />
          </Pressable>
          {step === "welcome" && (
            <Pressable
              accessibilityRole="button"
              style={s.secondary}
              onPress={() => router.push("/(onboarding)/feature-one")}
            >
              <Text style={s.link}>Örnek karakterle dene</Text>
            </Pressable>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#fff" },
  layout: {
    flex: 1,
    width: "100%",
    maxWidth: 510,
    alignSelf: "center",
    paddingHorizontal: 22,
  },
  nav: {
    height: 55,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 7 },
  brandText: {
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: -0.8,
    color: "#19191F",
  },
  back: { minHeight: 44, minWidth: 38, justifyContent: "center" },
  link: { color: "#5F5872", fontSize: 14, fontWeight: "600" },
  body: { flexGrow: 1, justifyContent: "center", gap: 27, paddingVertical: 16 },
  stage: { height: 246, alignItems: "center", justifyContent: "center" },
  layer: { position: "absolute", width: "55%" },
  left: { left: 5, top: 50 },
  right: { right: 5, top: 53 },
  front: { top: 68, alignSelf: "center" },
  card: {
    padding: 6,
    backgroundColor: "white",
    borderRadius: 14,
    boxShadow: "0px 7px 18px rgba(41,33,65,0.14)",
    borderWidth: 1,
    borderColor: "#EAE7EF",
  },
  art: { width: "100%", aspectRatio: 1.4, borderRadius: 9 },
  caption: {
    fontSize: 13,
    fontWeight: "600",
    color: "#26252A",
    paddingVertical: 4,
    paddingHorizontal: 3,
  },
  demo: { padding: 10, borderRadius: 21, backgroundColor: "#F6F5F9", gap: 10 },
  demoImage: {
    height: 145,
    borderRadius: 13,
    overflow: "hidden",
    backgroundColor: "#ECEAF3",
  },
  fill: { width: "100%", height: "100%" },
  hidden: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    width: "49%",
    minHeight: 44,
    backgroundColor: "white",
    borderRadius: 11,
    alignItems: "center",
    paddingHorizontal: 7,
    flexDirection: "row",
    gap: 5,
  },
  selected: { backgroundColor: "#E5E0F7" },
  box: {
    width: 16,
    height: 16,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: "#ABA6B7",
    alignItems: "center",
    justifyContent: "center",
  },
  tick: { backgroundColor: "#5D5095", borderColor: "#5D5095" },
  chipText: {
    flexShrink: 1,
    fontSize: 13,
    color: "#27252C",
    fontWeight: "500",
  },
  widget: {
    width: 199,
    height: 199,
    borderRadius: 33,
    overflow: "hidden",
    backgroundColor: "#E5E1EF",
    boxShadow: "0px 8px 20px rgba(34,28,54,.12)",
  },
  widgetLabel: {
    position: "absolute",
    bottom: 12,
    left: 12,
    right: 12,
    borderRadius: 9,
    backgroundColor: "white",
    paddingHorizontal: 7,
    paddingVertical: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  widgetName: {
    fontSize: 12,
    color: "#605C67",
    fontWeight: "600",
    marginTop: 7,
  },
  textBlock: { gap: 12, alignItems: "center" },
  title: {
    fontSize: 37,
    lineHeight: 41,
    letterSpacing: -1.7,
    color: "#19191F",
    fontWeight: "700",
    textAlign: "center",
  },
  description: {
    fontSize: 16,
    lineHeight: 23,
    textAlign: "center",
    color: "#62616B",
    maxWidth: 340,
  },
  bottom: { paddingBottom: 9, gap: 9 },
  dots: { flexDirection: "row", alignSelf: "center", gap: 5, marginBottom: 4 },
  dot: { height: 5, width: 5, borderRadius: 3, backgroundColor: "#DAD8E0" },
  active: { width: 19, backgroundColor: "#6758A6" },
  cta: {
    minHeight: 54,
    borderRadius: 18,
    backgroundColor: "#25232C",
    paddingHorizontal: 19,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  disabled: { backgroundColor: "#888590" },
  ctaText: { fontSize: 16, fontWeight: "700", color: "white" },
  secondary: { minHeight: 42, alignItems: "center", justifyContent: "center" },
});
