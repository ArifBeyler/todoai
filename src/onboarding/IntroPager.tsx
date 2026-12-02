// Three-screen intro (docs/ONBOARDING-PLANI.md): horizontal pager, each page a
// scene above a two-line title and a muted line, dots + white pill CTA pinned
// at the bottom. A page builds itself the first time it becomes current; the
// outgoing scene drifts at 0.3× (parallax) and fades. The CTA is pressable at
// once and brightens from 0.55 → 1 after the scene settles.
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import { SquaresFour } from "phosphor-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated, {
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFTUEStore } from "@state/useFTUEStore";
import { useSessionStore } from "@state/useSessionStore";
import { CanvasLink, ProgressDots } from "@/src/components/OnboardingFrame";
import { localFrame } from "@/src/pixel/localFrame";
import { defaultAvatar, renderScene } from "@/src/pixel/scene";
import { frame } from "@/src/ui/frame";
import { haptic, PressScale } from "@/src/ui/motion";
import { EASE_OUT, Enter } from "./Enter";
import { FanScene, StackScene, TimelineScene, type ScenePictures } from "./scenes";

const PAGES = [
  {
    Scene: FanScene,
    title: "Kendi gününün\nkarakteri ol.",
    body: "Fotoğrafından piksel karakterin çıkar. Yaptığın her şey onun sahnesine dönüşür.",
    cta: "Devam",
    textAt: 600,
    ctaAt: 1200,
  },
  {
    Scene: StackScene,
    title: "Bir görev,\nbir kare.",
    body: "Görevini tamamla, karakterin o anı yaşasın. Günün kare kare birikir.",
    cta: "Devam",
    textAt: 800,
    ctaAt: 1300,
  },
  {
    Scene: TimelineScene,
    title: "Yaz, tamamla,\npaylaş.",
    body: "Ne yapacağını yaz, gerisini DayFrame kursun. Kareni widget’ta gör, Keşfet’te paylaş.",
    cta: "Başla",
    textAt: 1000,
    ctaAt: 1400,
  },
] as const;

function Page({
  i,
  width,
  scrollX,
  active,
  pics,
}: {
  i: number;
  width: number;
  scrollX: SharedValue<number>;
  active: boolean;
  pics: ScenePictures;
}) {
  const page = PAGES[i];
  const scene = useAnimatedStyle(() => {
    const d = scrollX.value - i * width; // >0: page is leaving to the left
    const k = Math.min(1, Math.abs(d) / width);
    return {
      opacity: 1 - Math.min(1, k * 1.25),
      transform: [{ translateX: d * 0.3 }],
    };
  });
  const text = useAnimatedStyle(() => {
    const k = Math.min(1, Math.abs(scrollX.value - i * width) / width);
    return { opacity: 1 - Math.min(1, k * 1.6) };
  });
  const { Scene } = page;
  return (
    <View style={[s.page, { width }]}>
      <Animated.View style={[s.sceneWrap, scene]}>
        <Scene active={active} pics={pics} />
      </Animated.View>
      <Animated.View style={[s.copy, text]}>
        <Enter active={active} delay={page.textAt} kind="timing" from={{ y: 10, scale: 0.98 }}>
          <Text accessibilityRole="header" style={s.title}>
            {page.title}
          </Text>
        </Enter>
        <Enter active={active} delay={page.textAt + 90} kind="timing" from={{ y: 10, scale: 0.98 }}>
          <Text style={s.body}>{page.body}</Text>
        </Enter>
      </Animated.View>
    </View>
  );
}

export function IntroPager() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const avatar = useSessionStore((st) => st.pixelAvatar);
  const onboarded = useSessionStore((st) => st.onboardingCompleted);
  const completeSlides = useFTUEStore((st) => st.completeSlidesOnboarding);

  const pics = useMemo<ScenePictures>(() => {
    const a = avatar ?? defaultAvatar;
    return {
      me: localFrame ?? { uri: renderScene("day", a) },
      walk: { uri: renderScene("walk", a) },
      read: { uri: renderScene("read", a) },
      bed: { uri: renderScene("bed", a) },
      feed: { uri: renderScene("feed", a) },
    };
  }, [avatar]);

  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollX = useSharedValue(0);
  const [index, setIndex] = useState(0);
  // Highest page reached: a page builds once, then stays built when you swipe back.
  const [seen, setSeen] = useState(0);
  const first = useRef(true);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.value = e.contentOffset.x;
  });
  // Flip the current page at the halfway point of a swipe.
  useAnimatedReaction(
    () => (width > 0 ? Math.round(scrollX.value / width) : 0),
    (now, prev) => {
      if (prev !== null && now !== prev) scheduleOnRN(setIndex, now);
    },
    [width],
  );

  const cta = useSharedValue(0.55);
  useEffect(() => {
    setSeen((v) => Math.max(v, index));
    if (first.current) first.current = false;
    else haptic("select");
    cta.value = 0.55;
    cta.value = withDelay(PAGES[index].ctaAt, withTiming(1, { duration: 400, easing: EASE_OUT }));
  }, [index, cta]);
  const ctaStyle = useAnimatedStyle(() => ({ opacity: cta.value }));

  const finish = useCallback(() => {
    completeSlides();
    router.replace(onboarded ? "/(tabs)/home" : "/auth");
  }, [completeSlides, onboarded]);

  const next = useCallback(() => {
    if (index >= PAGES.length - 1) return finish();
    scrollRef.current?.scrollTo({ x: (index + 1) * width, animated: true });
  }, [index, width, finish, scrollRef]);

  return (
    <View style={s.screen}>
      <StatusBar style="light" />
      <LinearGradient
        pointerEvents="none"
        colors={["#1B2635", "rgba(13,15,19,0)"]}
        style={s.glow}
      />
      <View style={[s.nav, { paddingTop: insets.top + 6 }]}>
        <View style={s.brand}>
          <SquaresFour size={20} color={frame.onCanvas} weight="fill" />
          <Text style={s.brandText}>DayFrame</Text>
        </View>
        <CanvasLink label={onboarded ? "Kapat" : "Geç"} onPress={finish} />
      </View>

      <Animated.ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={s.pager}
      >
        {PAGES.map((_, i) => (
          <Page key={i} i={i} width={width} scrollX={scrollX} active={i <= seen} pics={pics} />
        ))}
      </Animated.ScrollView>

      <View style={[s.bottom, { paddingBottom: insets.bottom + 12 }]}>
        <ProgressDots count={PAGES.length} index={index} style={s.dots} />
        <Animated.View style={ctaStyle}>
          <PressScale
            onPress={next}
            scale={0.97}
            feedback="none"
            accessibilityLabel={PAGES[index].cta}
            style={s.cta}
          >
            <Text style={s.ctaText}>{PAGES[index].cta}</Text>
          </PressScale>
        </Animated.View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: frame.canvas },
  glow: { position: "absolute", top: 0, left: 0, right: 0, height: 380 },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 4,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 7 },
  brandText: { color: frame.onCanvas, fontSize: 16, fontWeight: "700", letterSpacing: -0.3 },
  pager: { flex: 1 },
  page: { flex: 1, justifyContent: "center", paddingHorizontal: 20, gap: 26 },
  sceneWrap: { alignItems: "center" },
  copy: { gap: 10, alignItems: "center", paddingHorizontal: 8 },
  title: {
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.8,
    fontWeight: "600",
    color: frame.onCanvas,
    textAlign: "center",
  },
  body: {
    fontSize: 15,
    lineHeight: 21,
    color: frame.onCanvasMuted,
    textAlign: "center",
    maxWidth: 320,
  },
  bottom: { paddingHorizontal: 20, gap: 16 },
  dots: { alignSelf: "center" },
  cta: {
    height: 56,
    borderRadius: 28,
    backgroundColor: "white",
    alignItems: "center",
    justifyContent: "center",
  },
  ctaText: { color: frame.ink, fontSize: 16, fontWeight: "600" },
});
