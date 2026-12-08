import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Intro scenes (docs/BIRLIKTE-PLANI.md §1): welcome orbit, photo → pixel wipe,
// task deck, tag-a-friend, AI-or-own-photo, partner's frame on the widget.
// Each scene builds itself when `active` turns on (first visit) using
// transform/opacity only; `current` gates the looping parts (the wipe carousel)
// so off-screen pages stay idle. Pictures are bundled: fictional people, made
// for the intro, so the first frame never shows an empty card.
import { DistortionWaveView } from "@/modules/distortion-wave";
import { LinearGradient } from "expo-linear-gradient";
import { Check, Globe, Heart, LockSimple, SquaresFour } from "phosphor-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Image, Pressable, useWindowDimensions, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { frame } from "@/src/ui/frame";
import { EASE_OUT, Enter, useTimeline } from "./Enter";
import { APP_NAME } from "@/src/brand";

/* eslint-disable @typescript-eslint/no-require-imports */
const IMG = {
  ceren: require("../../assets/images/onboarding/workout-ceren.jpg"),
  you: require("../../assets/images/onboarding/workout-you.jpg"),
  workoutTogether: require("../../assets/images/onboarding/workout-together.jpg"),
  kissPhoto: require("../../assets/images/onboarding/kiss-photo.jpg"),
  kissPixel: require("../../assets/images/onboarding/kiss-pixel.jpg"),
  dogPhoto: require("../../assets/images/onboarding/walk-photo.jpg"),
  bookPhoto: require("../../assets/images/onboarding/bookshop-photo.jpg"),
  bookPixel: require("../../assets/images/onboarding/bookshop-pixel.jpg"),
  pierPhoto: require("../../assets/images/onboarding/pier-photo.jpg"),
  pierPixel: require("../../assets/images/onboarding/pier-pixel.jpg"),
  dogPixel: require("../../assets/images/onboarding/walk-pixel.jpg"),
  mirrorPixel: require("../../assets/images/onboarding/mirror-pixel.png"),
  outfitPixel: require("../../assets/images/onboarding/outfit-pixel.png"),
  gymPixel: require("../../assets/images/onboarding/gym-pixel.png"),
  couplePixel: require("../../assets/images/onboarding/couple-pixel.png"),
  cafePixel: require("../../assets/images/onboarding/cafe-pixel.png"),
  coffeePhoto: require("../../assets/images/onboarding/coffee-photo.jpg"),
  coffeePixel: require("../../assets/images/onboarding/coffee-pixel.png"),
} as const;
/* eslint-enable @typescript-eslint/no-require-imports */

export type SceneProps = { active: boolean; current: boolean };
export const STAGE_H = 340;

function Chip({ icon: I, label, lime }: { icon?: typeof Heart; label: string; lime?: boolean }) {
  useUiLanguage();
  return (
    <View style={[s.chip, lime && s.chipLime]}>
      {I ? <I size={13} weight="fill" color={lime ? frame.accentInk : frame.onCanvas} /> : null}
      <Text style={[s.chipText, lime && s.chipTextLime]}>{label}</Text>
    </View>
  );
}

function Photo({ source, style }: { source: ImageSourcePropType; style?: object }) {
  useUiLanguage();
  return (
    <View style={[s.photo, style]}>
      <Image source={source} resizeMode="cover" style={s.fill} />
    </View>
  );
}

function TickBox({ active, delay }: { active: boolean; delay: number }) {
  useUiLanguage();
  const t = useTimeline(active, delay, 260);
  const fill = useAnimatedStyle(() => ({
    opacity: t.value,
    transform: [{ scale: 0.4 + 0.6 * t.value }],
  }));
  return (
    <View style={s.tickBox}>
      <Animated.View style={[StyleSheet.absoluteFill, s.tickFill, fill]}>
        <Check size={12} weight="bold" color={frame.accentInk} />
      </Animated.View>
    </View>
  );
}

/* ─────────── 0 · Welcome: logo with pixel frames orbiting ─────────── */

const ORBIT = [
  { src: IMG.dogPixel, x: -112, y: -104, r: -8 },
  { src: IMG.bookPixel, x: 110, y: -110, r: 7 },
  { src: IMG.gymPixel, x: -128, y: 36, r: 6 },
  { src: IMG.cafePixel, x: 124, y: 28, r: -6 },
  { src: IMG.pierPixel, x: -50, y: 132, r: -4 },
  { src: IMG.couplePixel, x: 62, y: 128, r: 5 },
];

export function WelcomeScene({ active }: SceneProps) {
  useUiLanguage();
  return (
    <View style={s.stage} accessible accessibilityLabel={uiText("{{v1}} logosu, etrafında piksel kareler", [APP_NAME])}>
      {ORBIT.map((o, i) => (
        <Enter
          key={i}
          active={active}
          delay={160 + i * 70}
          from={{ scale: 0.4 }}
          to={{ x: o.x, y: o.y, rotate: o.r }}
          float={i % 2 ? 4 : 3}
          style={s.orbit}
        >
          <Photo source={o.src} style={s.orbitPhoto} />
        </Enter>
      ))}
      <Enter active={active} from={{ scale: 0.7 }} style={s.logo}>
        <SquaresFour size={46} weight="fill" color={frame.accentInk} />
      </Enter>
    </View>
  );
}

/* ─────────── 1 · Same bookshop photo before and after pixelation ─────────── */


type PixelPair = { photo?: ImageSourcePropType; pixel?: ImageSourcePropType; label?: string };

export function PixelScene({
  current,
  photo = IMG.bookPhoto,
  pixel = IMG.bookPixel,
  label = uiText("Aynı kitapçı portresi fotoğraftan Crushdot piksel stiline dönüşüyor"),
}: SceneProps & PixelPair) {
  useUiLanguage();
  const { width } = useWindowDimensions();
  const reduce = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = 0;
    if (current) {
      t.value = reduce ? 0.5 : withDelay(950, withTiming(1, { duration: 1400, easing: EASE_OUT }));
    }
  }, [current, reduce, t]);

  // Transform-only wipe: the clip slides right-to-left while its content slides
  // back the same distance, so the pixel layer is revealed in place.
  const clip = useAnimatedStyle(() => ({ transform: [{ translateX: -(1 - t.value) * width }] }));
  const counter = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - t.value) * width }] }));
  const bar = useAnimatedStyle(() => ({
    opacity: t.value > 0.02 && t.value < 0.98 ? 1 : 0,
    transform: [{ translateX: t.value * width - 1.5 }],
  }));
  return (
    <View style={StyleSheet.absoluteFill} accessible accessibilityLabel={label}>
      <Image source={photo} resizeMode="cover" style={s.fill} />
      <Animated.View style={[StyleSheet.absoluteFill, s.clipPortrait, clip]}>
        <Animated.View style={[s.fill, counter]}>
          <Image source={pixel} resizeMode="cover" style={s.fill} />
        </Animated.View>
      </Animated.View>
      <Animated.View style={[s.wipeBar, bar]} />
    </View>
  );
}

/** First-run opener: the same coffee portrait wipes from photo to pixel in one frame. */
export function CoffeePixelScene(props: SceneProps) {
  useUiLanguage();
  return (
    <PixelScene
      {...props}
      photo={IMG.coffeePhoto}
      pixel={IMG.coffeePixel}
      label={uiText("Kahvesini tutan aynı portre, aynı karede fotoğraftan Crushdot piksel stiline dönüşüyor")}
    />
  );
}

/* ─────────── 2 · Stack: tick a task, the frame deck shuffles ─────────── */

const DECK_W = 156;
const DECK_H = 200;

export function StackScene({ active }: SceneProps) {
  useUiLanguage();
  const deck = [
    { src: IMG.bookPixel, photo: IMG.bookPhoto, rot: -6, x: -14 },
    { src: IMG.pierPixel, photo: IMG.pierPhoto, rot: 5, x: 14 },
    { src: IMG.dogPixel, photo: IMG.dogPhoto, rot: -2, x: 0 },
  ];
  return (
    <View
      style={s.stage}
      accessible
      accessibilityLabel={uiText("Köpeğimi gezdir görevi işaretleniyor, kare destesinin üstüne yürüyüş karesi geliyor")}
    >
      <Enter active={active} kind="timing" float={2} from={{ scale: 0.97 }} style={s.panel}>
        <View style={s.panelInner}>
          <Enter active={active} delay={200} kind="timing" from={{ y: 8 }} style={s.task}>
            <TickBox active={active} delay={520} />
            <Text style={s.taskText}>{uiText("Köpeğimi gezdir")}</Text>
            <Text style={s.taskTime}>18:30</Text>
          </Enter>
          <View style={s.deck}>
            {deck.map((d, i) => (
              <Enter
                key={i}
                active={active}
                delay={640 + i * 140}
                from={{ y: -40, rotate: d.rot * 2, scale: 0.94, x: d.x }}
                to={{ rotate: d.rot, x: d.x }}
                style={s.deckCard}
              >
                <View style={[s.deckPhoto, { overflow: "hidden" }]}>
                  <Photo source={d.photo} style={s.fill} />
                  <Enter active={active} delay={1300 + i * 180} kind="timing" from={{ opacity: 0 }} style={StyleSheet.absoluteFill}>
                    <Photo source={d.src} style={s.fill} />
                  </Enter>
                </View>
              </Enter>
            ))}
          </View>
          <View style={s.panelFoot}>
            <Enter active={active} delay={1080} kind="timing" from={{ y: 6, scale: 0.96 }}>
              <Chip label={uiText("Bugün 3 kare")} lime />
            </Enter>
            <Enter active={active} delay={1200} kind="timing" from={{ y: 6 }} style={s.likes}>
              <View style={s.faces}>
                <View style={[s.face, { backgroundColor: "#F0B98D" }]}>
                  <Text style={s.faceText}>D</Text>
                </View>
                <View style={[s.face, s.faceOver, { backgroundColor: "#9CC3F5" }]}>
                  <Text style={s.faceText}>E</Text>
                </View>
              </View>
              <Text style={s.likesText}>{uiText("Deniz ve Ece beğendi")}</Text>
            </Enter>
          </View>
        </View>
      </Enter>
    </View>
  );
}

/* ─────────── 3 · Together: tag Ceren, both tick, the joint frame opens ─────────── */

const workoutProfiles = [{ name: "Ceren", image: IMG.ceren }, { name: "Sen", image: IMG.you }] as const;
type TogetherImage = (typeof workoutProfiles)[number]["name"] | "result";

// Dark coral → peach-tinted ink, shown only while the three pictures load.
const TOGETHER_WAITING = ["#6A3430", "#2E1A19", frame.canvas] as const;

export function TogetherScene({ current }: SceneProps) {
  useUiLanguage();
  const { width } = useWindowDimensions();
  const side = Math.min(164, width * 0.39);
  const reduced = useReducedMotion();
  const merge = useSharedValue(0);
  const [run, setRun] = useState(0);
  const [loaded, setLoaded] = useState<Record<TogetherImage, boolean>>({ Ceren: false, Sen: false, result: false });
  const ready = loaded.Ceren && loaded.Sen && loaded.result;
  // React Native Web re-runs its image-loading effect whenever onLoad changes
  // identity, and fires onLoad again for an already-cached image. Inline
  // callbacks plus a fresh state object each time looped until React hit the
  // maximum update depth. Keep the callbacks stable and make the state write a
  // no-op once that image is marked loaded.
  const markLoaded = useCallback((key: TogetherImage) => {
    setLoaded((v) => (v[key] ? v : { ...v, [key]: true }));
  }, []);
  const onLoad = useMemo(
    () => ({
      result: () => markLoaded("result"),
      Ceren: () => markLoaded("Ceren"),
      Sen: () => markLoaded("Sen"),
    }),
    [markLoaded],
  );
  const portraitStyle = useMemo(() => ({ width: side - 10, height: side - 10, borderRadius: 9 }), [side]);
  useEffect(() => {
    merge.value = 0;
    if (!current || !ready) return;
    const timer = setTimeout(() => {
      merge.value = reduced ? 1 : withTiming(1, { duration: 1300, easing: EASE_OUT });
    }, 2000);
    return () => clearTimeout(timer);
  }, [current, ready, run, reduced, merge]);
  const displacement = (side + 14) / 2;
  const left = useAnimatedStyle(() => ({
    opacity: 1 - Math.max(0, (merge.value - 0.52) / 0.48),
    transform: [{ translateX: displacement * merge.value }, { rotate: `${-6 * (1 - merge.value)}deg` }],
  }));
  const right = useAnimatedStyle(() => ({
    opacity: 1 - Math.max(0, (merge.value - 0.52) / 0.48),
    transform: [{ translateX: -displacement * merge.value }, { rotate: `${6 * (1 - merge.value)}deg` }],
  }));
  const result = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, (merge.value - 0.46) / 0.54)),
    transform: [{ scale: 0.95 + 0.05 * merge.value }],
  }));
  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient colors={TOGETHER_WAITING} style={StyleSheet.absoluteFill} />
      <Animated.View style={[StyleSheet.absoluteFill, result]}>
        <Image source={IMG.workoutTogether} style={s.fill} resizeMode="cover" onLoad={onLoad.result}
          accessibilityLabel={uiText("Ceren ve sen, spor kıyafetleriyle aynı piksel karede")} />
      </Animated.View>
      <View style={s.sourceRow} pointerEvents="none">
        {workoutProfiles.map(({ name, image }, i) => (
          <Animated.View key={name} style={[s.sourceCard, { width: side }, i ? right : left]}>
            <Image source={image} style={portraitStyle} onLoad={onLoad[name]} />
            <Text style={s.sourceName}>{name}</Text>
          </Animated.View>
        ))}
      </View>
      <Pressable onPress={() => setRun(value => value + 1)} accessibilityRole="button" accessibilityLabel={uiText("İki fotoğrafın birleşmesini tekrar oynat")} style={s.replay}>
        <Text style={s.replayText}>{uiText("Tekrar izle")}</Text>
      </Pressable>
    </View>
  );
}

/* ─────────── 4 · Choice: your own photo (partner only) or the pixel frame ─────────── */

export function ChoiceScene({ active }: SceneProps) {
  useUiLanguage();
  return (
    <View
      style={s.stage}
      accessible
      accessibilityLabel={uiText("Solda kitapçıdaki anın orijinal fotoğrafı, sağda aynı fotoğrafın Keşfet’te paylaşılabilecek piksel hâli.")}
    >
      <View style={s.choiceRow}>
        <View style={s.choiceCol}>
          <Enter active={active} float={3} from={{ x: -20, rotate: -8, scale: 0.92 }} to={{ rotate: -3 }}>
            <Photo source={IMG.bookPhoto} style={s.choicePhoto} />
          </Enter>
          <Enter active={active} delay={520} kind="timing" from={{ y: 6 }} style={s.choiceLabel}>
            <View style={s.choiceHead}>
              <LockSimple size={13} weight="fill" color={frame.onCanvas} />
              <Text style={s.choiceTitle}>{uiText("Kendi fotoğrafın")}</Text>
            </View>
            <Text style={s.choiceSub}>{uiText("Yalnızca partnerin görür")}</Text>
          </Enter>
        </View>
        <View style={s.choiceCol}>
          <Enter active={active} delay={160} float={4} from={{ x: 20, rotate: 8, scale: 0.92 }} to={{ rotate: 3 }}>
            <Photo source={IMG.bookPixel} style={s.choicePhoto} />
          </Enter>
          <Enter active={active} delay={640} kind="timing" from={{ y: 6 }} style={s.choiceLabel}>
            <View style={s.choiceHead}>
              <Globe size={13} weight="fill" color={frame.accent} />
              <Text style={s.choiceTitle}>{uiText("Piksel karen")}</Text>
            </View>
            <Text style={s.choiceSub}>{uiText("Keşfet’te paylaşabilirsin")}</Text>
          </Enter>
        </View>
        <Enter active={active} delay={380} from={{ scale: 0.5 }} style={s.or}>
          <Text style={s.orText}>{uiText("ya da")}</Text>
        </Enter>
      </View>
    </View>
  );
}

/* ─────────── 5 · Widget: Ceren's frame lands on your home screen ─────────── */

export function WidgetScene({ active, current, pixel = false }: SceneProps & { pixel?: boolean }) {
  useUiLanguage();
  const reduce = useReducedMotion();
  const [waveFailed, setWaveFailed] = useState(false);
  const showWave = current && !reduce && !waveFailed && DistortionWaveView;
  const fallback = useSharedValue(pixel ? 1 : 0);
  useEffect(() => {
    fallback.value = reduce ? Number(pixel) : withTiming(Number(pixel), { duration: 850 });
  }, [pixel, reduce, fallback]);
  const pixelOpacity = useAnimatedStyle(() => ({ opacity: fallback.value }));
  // The notification thumbnail and the full widget share one image surface.
  const delivery = useTimeline(current, 740, 850);
  const incoming = useAnimatedStyle(() => {
    const t = reduce ? 1 : delivery.value;
    return { transform: [
      { translateX: 82 * (1 - t) }, { translateY: -132 * (1 - t) },
      { rotate: `${(1 - t) * 7}deg` }, { scale: 0.18 + 0.82 * t },
    ] };
  });
  const sender = useAnimatedStyle(() => ({ opacity: reduce ? 1 : Math.max(0, (delivery.value - 0.75) * 4) }));
  return (
    <View
      style={s.stage}
      accessible
      accessibilityLabel={uiText("Ceren sana bir fotoğraf gönderiyor. Ana ekranındaki widget’ta öpücük gönderen Ceren görünüyor.")}
    >
      <Enter active={active} float={3} from={{ y: 16, scale: 0.96 }} style={s.phone}>
        <LinearGradient colors={["#48583C", "#1D2520", frame.canvas]} style={StyleSheet.absoluteFill} />
        <Enter active={active} delay={100} kind="timing" from={{ y: -12, scale: 0.96 }} style={s.banner}>
          <View style={[s.miniAvatar, { backgroundColor: frame.accent }]}>
            <Text style={s.faceText}>C</Text>
          </View>
          <View style={s.bannerText}>
            <Text style={s.bannerTitle}>Ceren</Text>
            <Text style={s.bannerSub}>{uiText("Sana bir fotoğraf gönderdi")}</Text>
          </View>
        </Enter>
        <View style={s.phoneInner}>
          <Animated.View style={[s.widget, incoming]}>
              <Image source={IMG.kissPhoto} resizeMode="cover" style={s.fill} />
              {showWave && DistortionWaveView ? (
                <DistortionWaveView
                  style={StyleSheet.absoluteFill}
                  before={Image.resolveAssetSource(IMG.kissPhoto).uri}
                  after={Image.resolveAssetSource(IMG.kissPixel).uri}
                  revealed={pixel} gentle cornerRadius={0}
                  onError={() => setWaveFailed(true)}
                />
              ) : (
                <Animated.View style={[StyleSheet.absoluteFill, pixelOpacity]}>
                  <Image source={IMG.kissPixel} resizeMode="cover" style={s.fill} />
                </Animated.View>
              )}
              <Animated.View style={[s.widgetFrom, sender]}>
                <Heart size={11} weight="fill" color={frame.accentInk} />
                <Text style={s.widgetFromText}>{uiText("Ceren’den")}</Text>
              </Animated.View>
          </Animated.View>
          <Text style={s.widgetName}>{APP_NAME}</Text>
          <View style={s.icons}>
            {[0, 1, 2, 3].map((k) => (
              <View key={k} style={s.icon} />
            ))}
          </View>
        </View>
      </Enter>
    </View>
  );
}

const s = StyleSheet.create({
  stage: { height: STAGE_H, width: "100%", alignItems: "center", justifyContent: "center" },
  fill: { width: "100%", height: "100%" },
  photo: { overflow: "hidden", backgroundColor: frame.inset },

  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(24,26,31,0.92)",
    borderWidth: 1,
    borderColor: frame.glassLine,
  },
  chipLime: { backgroundColor: frame.accent, borderColor: frame.accent },
  chipText: { color: frame.onCanvas, fontSize: 12.5, fontWeight: "600" },
  chipTextLime: { color: frame.accentInk },
  caption: { color: frame.onCanvasMuted, fontSize: 13, fontWeight: "600" },

  tickBox: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.35)",
    overflow: "hidden",
  },
  tickFill: { backgroundColor: frame.accent, alignItems: "center", justifyContent: "center" },

  orbit: { position: "absolute", width: 84, height: 112 },
  orbitPhoto: {
    width: 84,
    height: 112,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: frame.paperRaised,
    boxShadow: "0px 10px 22px rgba(0,0,0,0.45)",
  },
  logo: {
    position: "absolute",
    width: 96,
    height: 96,
    borderRadius: 30,
    backgroundColor: frame.accent,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 0px 48px rgba(198,243,107,0.45)",
  },

  clipPortrait: { overflow: "hidden" },
  wipeBar: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: 3,
    backgroundColor: frame.accent,
  },
  panel: {
    width: "92%",
    maxWidth: 330,
    height: STAGE_H - 8,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.045)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.09)",
  },
  panelInner: { flex: 1, padding: 14, justifyContent: "space-between" },
  task: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.07)",
  },
  taskText: { flex: 1, color: frame.onCanvas, fontSize: 14.5, fontWeight: "600" },
  taskTime: { color: frame.onCanvasMuted, fontSize: 12.5, fontWeight: "500" },
  deck: { height: DECK_H + 12, alignItems: "center", justifyContent: "center" },
  deckCard: { position: "absolute", width: DECK_W, height: DECK_H },
  deckPhoto: {
    width: DECK_W,
    height: DECK_H,
    borderRadius: 18,
    borderWidth: 4,
    borderColor: frame.paperRaised,
    boxShadow: "0px 10px 22px rgba(0,0,0,0.45)",
  },
  panelFoot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  likes: { flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 7 },
  faces: { flexDirection: "row" },
  face: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#191B20",
  },
  faceOver: { marginLeft: -8 },
  faceText: { fontSize: 11, fontWeight: "700", color: frame.ink },
  likesText: { flexShrink: 1, color: frame.onCanvasMuted, fontSize: 12, fontWeight: "500" },

  sourceRow: { position: "absolute", left: 0, right: 0, top: "22%", flexDirection: "row", gap: 14, justifyContent: "center" },
  sourceCard: { padding: 5, borderRadius: 13, backgroundColor: "#E9E8D8", alignItems: "center" },
  sourceName: { color: frame.ink, fontSize: 16, fontWeight: "700", paddingVertical: 5 },
  replay: { position: "absolute", top: "13%", alignSelf: "center", justifyContent: "center", minHeight: 44, paddingHorizontal: 15, borderRadius: 22, backgroundColor: "rgba(13,19,16,0.8)" },
  replayText: { color: frame.onCanvas, fontWeight: "600" },
  miniAvatar: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },

  choiceRow: { flexDirection: "row", gap: 22, alignItems: "flex-start" },
  choiceCol: { alignItems: "center", gap: 14 },
  choicePhoto: {
    width: 140,
    height: 188,
    borderRadius: 20,
    borderWidth: 4,
    borderColor: frame.paperRaised,
    boxShadow: "0px 12px 26px rgba(0,0,0,0.45)",
  },
  choiceLabel: { alignItems: "center", gap: 3 },
  choiceHead: { flexDirection: "row", alignItems: "center", gap: 5 },
  choiceTitle: { color: frame.onCanvas, fontSize: 14, fontWeight: "700" },
  choiceSub: { color: frame.onCanvasMuted, fontSize: 12, fontWeight: "500" },
  or: {
    position: "absolute",
    left: "50%",
    top: 74,
    marginLeft: -24,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: frame.canvas,
    borderWidth: 1,
    borderColor: frame.lineOnCanvas,
    alignItems: "center",
    justifyContent: "center",
  },
  orText: { color: frame.onCanvas, fontSize: 12, fontWeight: "700" },

  phone: {
    width: 250,
    height: 330,
    borderRadius: 40,
    overflow: "hidden",
    borderWidth: 6,
    borderColor: "#2A2C31",
  },
  phoneInner: { flex: 1, paddingTop: 72, alignItems: "center" },
  widget: {
    width: 196,
    height: 196,
    borderRadius: 30,
    overflow: "hidden",
    backgroundColor: frame.inset,
  },
  widgetFrom: {
    position: "absolute",
    left: 10,
    bottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 22,
    paddingHorizontal: 8,
    borderRadius: 11,
    backgroundColor: frame.accent,
  },
  widgetFromText: { color: frame.accentInk, fontSize: 11, fontWeight: "700" },
  widgetName: { color: "rgba(255,255,255,0.85)", fontSize: 11, fontWeight: "600", marginTop: 6 },
  icons: { flexDirection: "row", gap: 16, marginTop: 14 },
  icon: { width: 38, height: 38, borderRadius: 11, backgroundColor: "rgba(255,255,255,0.16)" },
  banner: {
    position: "absolute",
    top: 12,
    left: 10,
    right: 10,
    height: 52,
    borderRadius: 18,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    backgroundColor: "rgba(28,30,36,0.94)",
    borderWidth: 1,
    borderColor: frame.glassLine,
  },
  bannerText: { flex: 1 },
  bannerTitle: { color: frame.onCanvas, fontSize: 12.5, fontWeight: "700" },
  bannerSub: { color: frame.onCanvasMuted, fontSize: 12, fontWeight: "500" },
});
