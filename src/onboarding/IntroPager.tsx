import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Four-screen intro (docs/BIRLIKTE-PLANI.md §1, motion rules in docs/ONBOARDING-PLANI.md): horizontal pager, each page a
// scene above a two-line title and a muted line, dots + white pill CTA pinned
// at the bottom. A page builds itself the first time it becomes current; the
// outgoing scene drifts at 0.3× (parallax) and fades. The CTA is pressable at
// once and brightens from 0.55 → 1 after the scene settles.
//
// Motion language (contact sheet /tmp/crushdot-motion7): soft coral/peach and
// sky-blue pools of light that slide between pages, a few existing Crushdot
// objects (pixel prints, the mark, the heart) anchored half off the screen
// edges and floating, and the title set as a centred paper sticker that pops
// in, tilts and settles. Everything is transform/opacity; reduce motion keeps
// the layout and drops the drift, bob and pop (Enter fades in 200 ms).
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import { Heart, SquaresFour } from "phosphor-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions, type ImageSourcePropType } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import Animated, {
  Easing,
  interpolate,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFTUEStore } from "@state/useFTUEStore";
import { useSessionStore } from "@state/useSessionStore";
import { CanvasLink, ProgressDots } from "@/src/components/OnboardingFrame";
import { frame } from "@/src/ui/frame";
import { haptic, PressScale } from "@/src/ui/motion";
import { EASE_OUT, Enter } from "./Enter";
import {
  CoffeePixelScene,
  WelcomeScene,
  PixelScene,
  WidgetScene,
} from "./scenes";
import { APP_NAME } from "@/src/brand";

/* ─────────── light + props ─────────── */

const CORAL = ["#FF7A66", "#FFB58F"] as const; // core, peach rim
const SKY = ["#6FC3FF", "#BFE5FF"] as const;
const STICKER_SHADOW = "#FF8A73";

/* eslint-disable @typescript-eslint/no-require-imports */
const PROP_IMG = {
  pier: require("../../assets/images/onboarding/pier-pixel.jpg"),
  gym: require("../../assets/images/onboarding/gym-pixel.png"),
  cafe: require("../../assets/images/onboarding/cafe-pixel.png"),
  heart: require("../../assets/images/onboarding/widget-heart-pixel.png"),
} as const;
/* eslint-enable @typescript-eslint/no-require-imports */

type Prop =
  | { kind: "print"; src: ImageSourcePropType; size: number; side: "left" | "right"; rot: number; lift: number }
  | { kind: "mark" | "heart"; size: number; side: "left" | "right"; rot: number; lift: number };

/** A soft radial pool of light; transforms come from the parent. */
function Pool({ id, colors, size, strength = 1 }: { id: string; colors: readonly [string, string]; size: number; strength?: number }) {
  useUiLanguage();
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id={id} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={colors[0]} stopOpacity={0.62 * strength} />
          <Stop offset="0.45" stopColor={colors[1]} stopOpacity={0.26 * strength} />
          <Stop offset="1" stopColor={colors[1]} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100" height="100" fill={`url(#${id})`} />
    </Svg>
  );
}

/** Existing Crushdot objects, drawn as small physical props. */
function PropBody({ prop }: { prop: Prop }) {
  useUiLanguage();
  if (prop.kind === "print") {
    return (
      <View style={[s.print, { width: prop.size, height: prop.size * 1.12 }]}>
        <Image source={prop.src} resizeMode="cover" style={s.printPhoto} />
      </View>
    );
  }
  if (prop.kind === "mark") {
    return (
      <View style={[s.token, s.markToken, { width: prop.size, height: prop.size, borderRadius: prop.size * 0.3 }]}>
        <SquaresFour size={prop.size * 0.5} weight="fill" color={frame.accentInk} />
      </View>
    );
  }
  return (
    <View style={[s.token, s.heartToken, { width: prop.size, height: prop.size, borderRadius: prop.size / 2 }]}>
      <Heart size={prop.size * 0.48} weight="fill" color="#E2483A" />
    </View>
  );
}

function EventIntroScene() {
  useUiLanguage();
  return <Image
    source={require("../../assets/images/onboarding/walk-photo.jpg")}
    style={StyleSheet.absoluteFill}
    resizeMode="cover"
    accessibilityLabel={uiText("Moda sahilinde yürüyüş")}
  />;
}

const PAGES = [
  {
    Scene: WelcomeScene,
    get title() { return uiText("Günün,\nkare kare."); },
    get body() { return uiText("Yakındaki etkinlikleri keşfet, birlikte geçirilen anlardan kareler biriktir."); },
    get cta() { return uiText("Başlayalım"); },
    textAt: 500,
    ctaAt: 1000,
    props: [] as Prop[],
  },
  {
    Scene: PixelScene,
    get title() { return uiText("Fotoğrafının\nCrushdot hâli."); },
    get body() { return uiText("Bu piksel görünümünü hikâyelerinde kullanabilirsin."); },
    get cta() { return uiText("Devam"); },
    textAt: 500,
    ctaAt: 1200,
    props: [
      { kind: "print", src: PROP_IMG.pier, size: 76, side: "left", rot: -13, lift: 4 },
      { kind: "mark", size: 54, side: "right", rot: 11, lift: 34 },
    ] as Prop[],
  },
  {
    Scene: EventIntroScene,
    get title() { return uiText("Yakınındaki\netkinlikleri keşfet."); },
    get body() { return uiText("Haritada ilgini çeken bir buluşma bul. Aynı planı seçen insanlarla tanış."); },
    get cta() { return uiText("Başla"); },
    textAt: 700,
    ctaAt: 1500,
    props: [
      { kind: "heart", size: 50, side: "left", rot: -10, lift: 30 },
      { kind: "print", src: PROP_IMG.gym, size: 74, side: "right", rot: 12, lift: 2 },
    ] as Prop[],
  },
  {
    Scene: WidgetScene,
    get title() { return uiText("Sevdiklerin,\nana ekranında."); },
    get body() { return uiText("Ana ekranındaki widget’a kimlerin fotoğraf gönderebileceğini sen seçersin."); },
    get cta() { return uiText("Başla"); },
    textAt: 900,
    ctaAt: 1500,
    props: [
      { kind: "print", src: PROP_IMG.heart, size: 72, side: "left", rot: -12, lift: 46 },
      { kind: "print", src: PROP_IMG.cafe, size: 70, side: "right", rot: 10, lift: 4 },
    ] as Prop[],
  },
] as const;

// First run is exactly one hero: the coffee portrait turning to pixel in one
// frame. "Başla" opens account signup, "Zaten hesabım var" opens signin; both
// complete the intro. Returning users still get the multi-page PAGES tour.
const COFFEE_PAGE = {
  Scene: CoffeePixelScene,
  get title() { return uiText("Fotoğrafının\nCrushdot hâli."); },
  get body() { return uiText("Aynı kare, piksel hâlinde. Keşfet’te bu hâlini paylaşabilirsin."); },
  get cta() { return uiText("Başla"); },
  textAt: 500,
  ctaAt: 1200,
  props: [
    { kind: "print", src: PROP_IMG.cafe, size: 76, side: "left", rot: -13, lift: 4 },
    { kind: "mark", size: 54, side: "right", rot: 11, lift: 34 },
  ] as Prop[],
} as const;

type IntroPage = (typeof PAGES)[number] | typeof COFFEE_PAGE;

const FIRST_RUN_PAGES: readonly IntroPage[] = [COFFEE_PAGE];

/** Which /auth tab the first-run intro opens; read by app/auth.tsx. */
export type AuthEntryMode = "signup" | "signin";

function Page({
  i,
  width,
  scrollX,
  active,
  current,
  topSpace,
  bottomSpace,
  drift,
  page,
}: {
  i: number;
  width: number;
  scrollX: SharedValue<number>;
  active: boolean;
  current: boolean;
  topSpace: number;
  bottomSpace: number;
  drift: SharedValue<number>;
  page: IntroPage;
}) {
  useUiLanguage();
  // Props sit just above the copy block, so they never reach the people in the
  // scenes and follow the copy when Dynamic Type grows it.
  const [copyTop, setCopyTop] = useState<number | null>(null);
  const edge = useAnimatedStyle(() => {
    const d = scrollX.value - i * width;
    const k = Math.min(1, Math.abs(d) / width);
    // Props lag the page a little: a second depth layer between scene and copy.
    return { opacity: 1 - Math.min(1, k * 1.4), transform: [{ translateX: d * 0.22 }] };
  });
  const floorCoral = useAnimatedStyle(() => ({
    transform: [{ translateX: -width * 0.62 + 22 * drift.value }, { translateY: -14 * drift.value }],
  }));
  const floorSky = useAnimatedStyle(() => ({
    transform: [{ translateX: width * 0.5 - 18 * drift.value }, { translateY: 12 * drift.value }],
  }));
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
  const [widgetPixel, setWidgetPixel] = useState(false);
  const widget = Scene === WidgetScene;
  const hero = Scene === PixelScene || Scene === CoffeePixelScene || Scene === EventIntroScene;
  return (
    <View style={[s.page, { width, paddingTop: hero ? 0 : topSpace + (widget ? 48 : 0), paddingBottom: bottomSpace }, hero && s.heroPage]}>
      {widget && (
        <View style={[s.widgetModes, { top: topSpace + 4 }]}>
          {[uiText("Gerçek hâli"), uiText("Crushdot hâli")].map((label, index) => {
            const pixel = index === 1;
            const selected = pixel === widgetPixel;
            return (
              <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected }}
                onPress={() => setWidgetPixel(pixel)} style={[s.mode, selected && s.modeSelected]}>
                <Text style={[s.modeText, selected && s.modeTextSelected]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <Animated.View style={hero ? StyleSheet.absoluteFill : [s.sceneWrap, scene]}>
        {widget ? <WidgetScene active={active} current={current} pixel={widgetPixel} /> : <Scene active={active} current={current} />}
      </Animated.View>
      {hero && <LinearGradient pointerEvents="none" colors={["rgba(0,0,0,0.55)", "transparent", "rgba(0,0,0,0.12)", "rgba(0,0,0,0.87)", "#08090A"]} locations={[0, 0.2, 0.46, 0.8, 1]} style={StyleSheet.absoluteFill} />}
      {hero && (
        // Pools on the dark floor under the copy; the photo itself stays untinted.
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, text]}>
          <Animated.View style={[s.floorPool, { width: width * 1.15, height: width * 1.15, bottom: -width * 0.5 }, floorCoral]}>
            <Pool id={`floor-coral-${i}`} colors={CORAL} size={width * 1.15} strength={0.75} />
          </Animated.View>
          <Animated.View style={[s.floorPool, { width: width * 1.15, height: width * 1.15, bottom: -width * 0.58 }, floorSky]}>
            <Pool id={`floor-sky-${i}`} colors={SKY} size={width * 1.15} strength={0.7} />
          </Animated.View>
        </Animated.View>
      )}
      {copyTop !== null && (
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[StyleSheet.absoluteFill, edge]}
        >
          {page.props.map((p, k) => {
            const out = p.side === "left" ? -1 : 1;
            return (
              <Enter
                key={k}
                active={active}
                delay={Math.max(0, page.textAt - 260) + k * 120}
                from={{ x: out * 70, y: 10, rotate: p.rot * 2.4, scale: 0.82 }}
                to={{ rotate: p.rot }}
                float={3 + k}
                style={[
                  s.prop,
                  { top: Math.max(topSpace + 8, copyTop - p.size * 1.12 - 6 - p.lift) },
                  p.side === "left" ? { left: -p.size * 0.3 } : { right: -p.size * 0.3 },
                ]}
              >
                <PropBody prop={p} />
              </Enter>
            );
          })}
        </Animated.View>
      )}
      <Animated.View
        onLayout={e => setCopyTop(e.nativeEvent.layout.y)}
        style={[s.copy, hero && s.heroCopy, text]}
      >
        <Enter
          active={active}
          delay={page.textAt}
          from={{ y: 12, scale: 0.86, rotate: -5 }}
          to={{ rotate: -1.2 }}
          style={s.sticker}
        >
          <Text accessibilityRole="header" style={s.title}>
            {page.title}
          </Text>
        </Enter>
        <Enter active={active} delay={page.textAt + 140} kind="timing" from={{ y: 10, scale: 0.98 }}>
          <Text style={[s.body, hero && s.heroBody]}>{page.body}</Text>
        </Enter>
      </Animated.View>
    </View>
  );
}

export function IntroPager() {
  useUiLanguage();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [topSpace, setTopSpace] = useState(insets.top + 42);
  const [bottomSpace, setBottomSpace] = useState(insets.bottom + 96);
  const onboarded = useSessionStore((st) => st.onboardingCompleted);
  const pages: readonly IntroPage[] = onboarded ? PAGES : FIRST_RUN_PAGES;
  const completeSlides = useFTUEStore((st) => st.completeSlidesOnboarding);

  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  // A first run reopens on the intro page it was left on (clamped: older
  // installs may have saved an index from a longer pager).
  const [firstPage] = useState(() =>
    onboarded ? 0 : Math.max(0, Math.min(useFTUEStore.getState().introPage ?? 0, pages.length - 1)),
  );
  const scrollX = useSharedValue(firstPage * width);
  const [index, setIndex] = useState(firstPage);
  // Highest page reached: a page builds once, then stays built when you swipe back.
  const [seen, setSeen] = useState(firstPage);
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
    if (!onboarded) useFTUEStore.setState({ introPage: index });
    setSeen((v) => Math.max(v, index));
    if (first.current) first.current = false;
    else haptic("select");
    cta.value = 0.55;
    cta.value = withDelay(pages[index].ctaAt, withTiming(1, { duration: 400, easing: EASE_OUT }));
  }, [index, cta, pages, onboarded]);
  const ctaStyle = useAnimatedStyle(() => ({ opacity: cta.value }));

  // Slow breathing shared by every pool; off under reduce motion.
  const reduce = useReducedMotion();
  const drift = useSharedValue(0);
  useEffect(() => {
    drift.value = 0;
    if (reduce) return;
    drift.value = withRepeat(withTiming(1, { duration: 7000, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [reduce, drift]);

  // Screen pools travel with the swipe: coral leads on the left, sky answers on
  // the right, and they trade corners by the last page.
  const poolSize = width * 1.3;
  const coralPool = useAnimatedStyle(() => {
    const p = width > 0 ? scrollX.value / width : 0;
    return {
      transform: [
        { translateX: interpolate(Math.min(2, Math.max(0, p - 1)), [0, 1, 2], [-0.55, -0.2, -0.62]) * width + 26 * drift.value },
        { translateY: interpolate(Math.min(2, Math.max(0, p - 1)), [0, 1, 2], [-0.3, -0.12, 0.02]) * width + 30 * drift.value },
      ],
    };
  });
  const skyPool = useAnimatedStyle(() => {
    const p = width > 0 ? scrollX.value / width : 0;
    return {
      transform: [
        { translateX: interpolate(Math.min(2, Math.max(0, p - 1)), [0, 1, 2], [0.45, 0.35, 0.32]) * width - 22 * drift.value },
        { translateY: interpolate(Math.min(2, Math.max(0, p - 1)), [0, 1, 2], [0.55, 0.7, 0.62]) * width - 24 * drift.value },
      ],
    };
  });

  const finish = useCallback((mode: AuthEntryMode = "signup") => {
    if (onboarded) {
      if (router.canGoBack()) router.back();
      else router.replace("/(tabs)/explore");
    } else {
      completeSlides();
      router.replace({ pathname: "/auth", params: { mode } });
    }
  }, [completeSlides, onboarded]);

  const signIn = useCallback(() => {
    haptic("select");
    finish("signin");
  }, [finish]);

  const next = useCallback(() => {
    if (index >= pages.length - 1) return finish("signup");
    scrollRef.current?.scrollTo({ x: (index + 1) * width, animated: true });
  }, [index, width, finish, scrollRef, pages.length]);

  return (
    <View style={s.screen}>
      <StatusBar style="light" />
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Animated.View style={[s.pool, { width: poolSize, height: poolSize }, coralPool]}>
          <Pool id="screen-coral" colors={CORAL} size={poolSize} />
        </Animated.View>
        <Animated.View style={[s.pool, { width: poolSize, height: poolSize }, skyPool]}>
          <Pool id="screen-sky" colors={SKY} size={poolSize} strength={0.85} />
        </Animated.View>
      </View>
      <View pointerEvents="box-none" onLayout={e => setTopSpace(e.nativeEvent.layout.height)} style={[s.nav, { paddingTop: insets.top + 6 }]}>
        <View style={s.brand}>
          <SquaresFour size={20} color={frame.onCanvas} weight="fill" />
          <Text style={s.brandText}>{APP_NAME}</Text>
        </View>
        {onboarded && <CanvasLink label={uiText("Kapat")} onPress={() => finish()} />}
      </View>

      <Animated.ScrollView
        ref={scrollRef}
        contentOffset={{ x: firstPage * width, y: 0 }}
        horizontal
        scrollEnabled={pages.length > 1}
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={s.pager}
      >
        {pages.map((page, i) => (
          <Page key={i} page={page} i={i} width={width} scrollX={scrollX} active={i <= seen} current={i === index} topSpace={topSpace} bottomSpace={bottomSpace} drift={drift} />
        ))}
      </Animated.ScrollView>

      {/* The footer's measured height pads every page, so the copy always sits
          above it — including when Dynamic Type grows the buttons. */}
      <View pointerEvents="box-none" onLayout={e => setBottomSpace(e.nativeEvent.layout.height)} style={[s.bottom, { paddingBottom: insets.bottom + (onboarded ? 12 : 4) }]}>
        {pages.length > 1 && <ProgressDots count={pages.length} index={index} style={s.dots} />}
        <Animated.View style={ctaStyle}>
          <PressScale
            onPress={next}
            scale={0.97}
            feedback="none"
            accessibilityLabel={onboarded ? pages[index].cta : uiText("{{v1}}, yeni hesap oluştur", [pages[index].cta])}
            style={s.cta}
          >
            <Text style={s.ctaText} maxFontSizeMultiplier={1.6}>{pages[index].cta}</Text>
          </PressScale>
        </Animated.View>
        {!onboarded && (
          <PressScale
            onPress={signIn}
            scale={0.97}
            feedback="none"
            accessibilityLabel={uiText("Zaten hesabım var, giriş yap")}
            style={s.secondary}
          >
            <Text style={s.secondaryText} maxFontSizeMultiplier={1.6}>{uiText("Zaten hesabım var")}</Text>
          </PressScale>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: frame.canvas },
  pool: { position: "absolute", top: 0, left: 0 },
  floorPool: { position: "absolute", left: 0 },
  prop: { position: "absolute" },
  print: {
    padding: 3,
    paddingBottom: 8,
    borderRadius: 7,
    backgroundColor: "#F4EFE6",
    boxShadow: "0px 8px 18px rgba(0,0,0,0.4)",
  },
  printPhoto: { width: "100%", height: "100%", borderRadius: 4 },
  token: { alignItems: "center", justifyContent: "center", boxShadow: "0px 8px 18px rgba(0,0,0,0.4)" },
  markToken: { backgroundColor: frame.accent },
  heartToken: { backgroundColor: "#FFD9C7", borderWidth: 3, borderColor: "#FFFFFF" },
  sticker: {
    alignSelf: "center",
    maxWidth: "92%",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#FFFDF8",
    borderWidth: 2,
    borderColor: frame.ink,
    boxShadow: `4px 5px 0px ${STICKER_SHADOW}`,
  },
  nav: {
    position: "absolute", top: 0, left: 0, right: 0, zIndex: 2,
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
  widgetModes: { position: "absolute", alignSelf: "center", flexDirection: "row", padding: 3, borderRadius: 26, backgroundColor: "#30343B", zIndex: 1 },
  mode: { minHeight: 44, justifyContent: "center", paddingHorizontal: 16, borderRadius: 23 },
  modeSelected: { backgroundColor: frame.accent },
  modeText: { color: frame.onCanvas, fontWeight: "600", fontSize: 14 },
  modeTextSelected: { color: frame.accentInk },
  heroPage: { justifyContent: "flex-end", overflow: "hidden" },
  heroCopy: { paddingBottom: 20 },
  heroBody: { color: "#F3F1EE" },
  sceneWrap: { alignItems: "center" },
  copy: { gap: 14, alignItems: "center", paddingHorizontal: 8 },
  title: {
    fontSize: 27,
    lineHeight: 31,
    letterSpacing: -0.6,
    fontWeight: "700",
    color: frame.ink,
    textAlign: "center",
  },
  body: {
    fontSize: 15,
    lineHeight: 21,
    color: frame.onCanvasMuted,
    textAlign: "center",
    maxWidth: 320,
  },
  bottom: { position: "absolute", bottom: 0, left: 0, right: 0, paddingHorizontal: 20, gap: 12 },
  dots: { alignSelf: "center" },
  cta: {
    minHeight: 56,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 28,
    backgroundColor: "white",
    alignItems: "center",
    justifyContent: "center",
  },
  ctaText: { color: frame.ink, fontSize: 16, fontWeight: "600", textAlign: "center" },
  secondary: { minHeight: 44, paddingHorizontal: 16, alignSelf: "center", alignItems: "center", justifyContent: "center", borderRadius: 22 },
  secondaryText: { color: frame.onCanvas, fontSize: 15, fontWeight: "600", textAlign: "center" },
});
