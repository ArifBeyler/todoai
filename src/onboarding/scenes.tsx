// Intro scenes (docs/BIRLIKTE-PLANI.md §1): welcome orbit, photo → pixel wipe,
// task deck, tag-a-friend, AI-or-own-photo, partner's frame on the widget.
// Each scene builds itself when `active` turns on (first visit) using
// transform/opacity only; `current` gates the looping parts (the wipe carousel)
// so off-screen pages stay idle. Pictures are bundled: fictional people, made
// for the intro, so the first frame never shows an empty card.
import { LinearGradient } from "expo-linear-gradient";
import { Check, Globe, Heart, LockSimple, SquaresFour } from "phosphor-react-native";
import { useEffect, useState } from "react";
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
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
  dogPhoto: require("../../assets/images/onboarding/dog-photo.jpg"),
  dogPixel: require("../../assets/images/onboarding/dog-pixel.png"),
  mirrorPhoto: require("../../assets/images/onboarding/mirror-photo.jpg"),
  mirrorPixel: require("../../assets/images/onboarding/mirror-pixel.png"),
  outfitPhoto: require("../../assets/images/onboarding/outfit-photo.jpg"),
  outfitPixel: require("../../assets/images/onboarding/outfit-pixel.png"),
  gymPhoto: require("../../assets/images/onboarding/gym-photo.jpg"),
  gymPixel: require("../../assets/images/onboarding/gym-pixel.png"),
  couplePhoto: require("../../assets/images/onboarding/couple-photo.jpg"),
  couplePixel: require("../../assets/images/onboarding/couple-pixel.png"),
  cafePixel: require("../../assets/images/onboarding/cafe-pixel.png"),
} as const;
/* eslint-enable @typescript-eslint/no-require-imports */

export type SceneProps = { active: boolean; current: boolean };
export const STAGE_H = 340;

function Chip({ icon: I, label, lime }: { icon?: typeof Heart; label: string; lime?: boolean }) {
  return (
    <View style={[s.chip, lime && s.chipLime]}>
      {I ? <I size={13} weight="fill" color={lime ? frame.accentInk : frame.onCanvas} /> : null}
      <Text style={[s.chipText, lime && s.chipTextLime]}>{label}</Text>
    </View>
  );
}

function Photo({ source, style }: { source: ImageSourcePropType; style?: object }) {
  return (
    <View style={[s.photo, style]}>
      <Image source={source} resizeMode="cover" style={s.fill} />
    </View>
  );
}

function TickBox({ active, delay }: { active: boolean; delay: number }) {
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
  { src: IMG.mirrorPixel, x: 110, y: -110, r: 7 },
  { src: IMG.gymPixel, x: -128, y: 36, r: 6 },
  { src: IMG.cafePixel, x: 124, y: 28, r: -6 },
  { src: IMG.outfitPixel, x: -50, y: 132, r: -4 },
  { src: IMG.couplePixel, x: 62, y: 128, r: 5 },
];

export function WelcomeScene({ active }: SceneProps) {
  return (
    <View style={s.stage} accessible accessibilityLabel={`${APP_NAME} logosu, etrafında piksel kareler`}>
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

/* ─────────── 1 · Photo → pixel: a wipe that loops through four shots ─────────── */

const SHOTS = [
  { photo: IMG.dogPhoto, pixel: IMG.dogPixel, label: "Köpeğimle yürüyüş" },
  { photo: IMG.mirrorPhoto, pixel: IMG.mirrorPixel, label: "Ayna selfie" },
  { photo: IMG.outfitPhoto, pixel: IMG.outfitPixel, label: "Bugünün kombini" },
  { photo: IMG.gymPhoto, pixel: IMG.gymPixel, label: "Spor salonu" },
];
const WIPE_W = 228;
const WIPE_H = 304;

export function PixelScene({ active, current }: SceneProps) {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  const t = useSharedValue(0);
  const fade = useSharedValue(1);

  useEffect(() => {
    if (!active) return;
    fade.value = 0;
    fade.value = withTiming(1, { duration: 220 });
    t.value = 0;
    t.value = reduce ? 1 : withDelay(600, withTiming(1, { duration: 1100, easing: EASE_OUT }));
  }, [i, active, reduce, t, fade]);

  useEffect(() => {
    if (!current) return;
    const id = setInterval(() => setI((v) => (v + 1) % SHOTS.length), 3200);
    return () => clearInterval(id);
  }, [current]);

  // Transform-only wipe: the clip slides right-to-left while its content slides
  // back the same distance, so the pixel layer is revealed in place.
  const clip = useAnimatedStyle(() => ({ transform: [{ translateX: -(1 - t.value) * WIPE_W }] }));
  const counter = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - t.value) * WIPE_W }] }));
  const bar = useAnimatedStyle(() => ({
    opacity: t.value > 0.02 && t.value < 0.98 ? 1 : 0,
    transform: [{ translateX: t.value * WIPE_W - 1.5 }],
  }));
  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const photoTag = useAnimatedStyle(() => ({ opacity: 1 - t.value }));
  const pixelTag = useAnimatedStyle(() => ({ opacity: t.value }));
  const shot = SHOTS[i];

  return (
    <View style={s.stage} accessible accessibilityLabel={`${shot.label}: fotoğraf piksel kareye dönüşüyor`}>
      <Enter active={active} from={{ scale: 0.9 }} style={s.wipeCard}>
        <Animated.View style={[s.fill, fadeStyle]}>
          <Image source={shot.photo} resizeMode="cover" style={StyleSheet.absoluteFill} />
          <Animated.View style={[s.wipeClip, clip]}>
            <Animated.View style={[s.wipeInner, counter]}>
              <Image source={shot.pixel} resizeMode="cover" style={s.fill} />
            </Animated.View>
          </Animated.View>
          <Animated.View style={[s.wipeBar, bar]} />
          <Animated.View style={[s.wipeTag, photoTag]}>
            <Chip label="Fotoğraf" />
          </Animated.View>
          <Animated.View style={[s.wipeTag, pixelTag]}>
            <Chip label="Piksel" lime />
          </Animated.View>
        </Animated.View>
      </Enter>
      <Enter active={active} delay={300} kind="timing" from={{ y: 8 }} style={s.wipeCaption}>
        <Text key={i} style={s.caption}>
          {shot.label}
        </Text>
      </Enter>
    </View>
  );
}

/* ─────────── 2 · Stack: tick a task, the frame deck shuffles ─────────── */

const DECK_W = 156;
const DECK_H = 200;

export function StackScene({ active }: SceneProps) {
  const deck = [
    { src: IMG.outfitPixel, rot: -6, x: -14 },
    { src: IMG.gymPixel, rot: 5, x: 14 },
    { src: IMG.dogPixel, rot: -2, x: 0 },
  ];
  return (
    <View
      style={s.stage}
      accessible
      accessibilityLabel="Köpeğimi gezdir görevi işaretleniyor, kare destesinin üstüne yürüyüş karesi geliyor"
    >
      <Enter active={active} kind="timing" from={{ scale: 0.97 }} style={s.panel}>
        <View style={s.panelInner}>
          <Enter active={active} delay={200} kind="timing" from={{ y: 8 }} style={s.task}>
            <TickBox active={active} delay={520} />
            <Text style={s.taskText}>Köpeğimi gezdir</Text>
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
                <Photo source={d.src} style={s.deckPhoto} />
              </Enter>
            ))}
          </View>
          <View style={s.panelFoot}>
            <Enter active={active} delay={1080} kind="timing" from={{ y: 6, scale: 0.96 }}>
              <Chip label="Bugün 3 kare" lime />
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
              <Text style={s.likesText}>Deniz ve Ece beğendi</Text>
            </Enter>
          </View>
        </View>
      </Enter>
    </View>
  );
}

/* ─────────── 3 · Together: tag Ceren, both tick, the joint frame opens ─────────── */

const TYPED = "Ceren ile spor yap";

function PhoneCard({
  name,
  color,
  active,
  delay,
  tickAt,
}: {
  name: string;
  color: string;
  active: boolean;
  delay: number;
  tickAt: number;
}) {
  return (
    <Enter active={active} delay={delay} kind="timing" from={{ y: 14 }} style={s.mini}>
      <View style={s.miniHead}>
        <View style={[s.miniAvatar, { backgroundColor: color }]}>
          <Text style={s.faceText}>{name[0]}</Text>
        </View>
        <Text style={s.miniName}>{name}</Text>
      </View>
      <View style={s.miniTask}>
        <TickBox active={active} delay={tickAt} />
        <Text style={s.miniTaskText}>Spor yap</Text>
      </View>
    </Enter>
  );
}

export function TogetherScene({ active }: SceneProps) {
  const reduce = useReducedMotion();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!active) return;
    if (reduce) {
      setN(TYPED.length);
      return;
    }
    let k = 0;
    let id: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      id = setInterval(() => {
        k += 1;
        setN(k);
        if (k >= TYPED.length && id) clearInterval(id);
      }, 42);
    }, 250);
    return () => {
      clearTimeout(start);
      if (id) clearInterval(id);
    };
  }, [active, reduce]);
  const typed = n >= TYPED.length;

  return (
    <View
      style={s.stage}
      accessible
      accessibilityLabel="Ceren ile spor yap yazılıyor, görev iki kişinin listesine düşüyor, ikisi de tamamlayınca ortak kare açılıyor"
    >
      <View style={s.together}>
        <Enter active={active} kind="timing" from={{ y: 8 }} style={s.input}>
          {typed ? (
            <View style={s.inputRow}>
              <View style={s.tag}>
                <Text style={s.tagText}>@Ceren</Text>
              </View>
              <Text style={s.inputText}> ile spor yap</Text>
            </View>
          ) : (
            <Text style={s.inputText}>
              {TYPED.slice(0, n)}
              <Text style={s.caret}>|</Text>
            </Text>
          )}
        </Enter>
        <View style={s.miniRow}>
          <PhoneCard name="Sen" color="#C6F36B" active={active} delay={1050} tickAt={1500} />
          <PhoneCard name="Ceren" color="#F4A9B8" active={active} delay={1150} tickAt={1850} />
        </View>
        <Enter active={active} delay={2150} from={{ y: 12, scale: 0.88 }} style={s.joint}>
          <Photo source={IMG.couplePixel} style={s.fill} />
          <View style={s.jointTag}>
            <Chip icon={Heart} label="Ortak kareniz hazır" lime />
          </View>
        </Enter>
      </View>
    </View>
  );
}

/* ─────────── 4 · Choice: your own photo (partner only) or the pixel frame ─────────── */

export function ChoiceScene({ active }: SceneProps) {
  return (
    <View
      style={s.stage}
      accessible
      accessibilityLabel="Solda gerçek fotoğraf, yalnızca partnerin görür. Sağda piksel kare, Keşfet'te herkes görür."
    >
      <View style={s.choiceRow}>
        <View style={s.choiceCol}>
          <Enter active={active} from={{ x: -20, rotate: -8, scale: 0.92 }} to={{ rotate: -3 }}>
            <Photo source={IMG.couplePhoto} style={s.choicePhoto} />
          </Enter>
          <Enter active={active} delay={520} kind="timing" from={{ y: 6 }} style={s.choiceLabel}>
            <View style={s.choiceHead}>
              <LockSimple size={13} weight="fill" color={frame.onCanvas} />
              <Text style={s.choiceTitle}>Kendi fotoğrafın</Text>
            </View>
            <Text style={s.choiceSub}>Yalnızca partnerin görür</Text>
          </Enter>
        </View>
        <View style={s.choiceCol}>
          <Enter active={active} delay={160} from={{ x: 20, rotate: 8, scale: 0.92 }} to={{ rotate: 3 }}>
            <Photo source={IMG.couplePixel} style={s.choicePhoto} />
          </Enter>
          <Enter active={active} delay={640} kind="timing" from={{ y: 6 }} style={s.choiceLabel}>
            <View style={s.choiceHead}>
              <Globe size={13} weight="fill" color={frame.accent} />
              <Text style={s.choiceTitle}>Piksel karen</Text>
            </View>
            <Text style={s.choiceSub}>Keşfet’te herkes görür</Text>
          </Enter>
        </View>
        <Enter active={active} delay={380} from={{ scale: 0.5 }} style={s.or}>
          <Text style={s.orText}>ya da</Text>
        </Enter>
      </View>
    </View>
  );
}

/* ─────────── 5 · Widget: Ceren's frame lands on your home screen ─────────── */

export function WidgetScene({ active }: SceneProps) {
  const swap = useTimeline(active, 1250, 520);
  const incoming = useAnimatedStyle(() => ({
    opacity: swap.value,
    transform: [{ scale: 1.04 - 0.04 * swap.value }],
  }));
  return (
    <View
      style={s.stage}
      accessible
      accessibilityLabel="Ana ekranda bildirim: Ceren sana bir kare gönderdi. Widget'taki kare Ceren'in gönderdiğiyle değişiyor."
    >
      <Enter active={active} from={{ y: 16, scale: 0.96 }} style={s.phone}>
        <LinearGradient colors={["#40557A", "#1C2436"]} style={StyleSheet.absoluteFill} />
        <View style={s.phoneInner}>
          <View style={s.widget}>
            <Image source={IMG.gymPixel} resizeMode="cover" style={StyleSheet.absoluteFill} />
            <Animated.View style={[StyleSheet.absoluteFill, incoming]}>
              <Image source={IMG.cafePixel} resizeMode="cover" style={s.fill} />
              <View style={s.widgetFrom}>
                <Heart size={11} weight="fill" color={frame.accentInk} />
                <Text style={s.widgetFromText}>Ceren’den</Text>
              </View>
            </Animated.View>
          </View>
          <Text style={s.widgetName}>{APP_NAME}</Text>
          <View style={s.icons}>
            {[0, 1, 2, 3].map((k) => (
              <View key={k} style={s.icon} />
            ))}
          </View>
        </View>
        <Enter active={active} delay={750} kind="timing" from={{ y: -30, scale: 0.96 }} style={s.banner}>
          <View style={[s.miniAvatar, { backgroundColor: "#F4A9B8" }]}>
            <Text style={s.faceText}>C</Text>
          </View>
          <View style={s.bannerText}>
            <Text style={s.bannerTitle}>Ceren</Text>
            <Text style={s.bannerSub}>Sana bir kare gönderdi</Text>
          </View>
        </Enter>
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

  wipeCard: {
    width: WIPE_W,
    height: WIPE_H,
    borderRadius: 26,
    overflow: "hidden",
    backgroundColor: frame.inset,
    borderWidth: 4,
    borderColor: frame.paperRaised,
    boxShadow: "0px 14px 30px rgba(0,0,0,0.5)",
  },
  wipeClip: { position: "absolute", top: 0, left: 0, width: WIPE_W, height: WIPE_H, overflow: "hidden" },
  wipeInner: { width: WIPE_W, height: WIPE_H },
  wipeBar: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: 3,
    backgroundColor: frame.accent,
  },
  wipeTag: { position: "absolute", top: 10, left: 10 },
  wipeCaption: { marginTop: 14 },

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

  together: { width: "100%", maxWidth: 330, gap: 12 },
  input: {
    height: 48,
    borderRadius: 24,
    paddingHorizontal: 16,
    justifyContent: "center",
    backgroundColor: frame.paperRaised,
  },
  inputRow: { flexDirection: "row", alignItems: "center" },
  inputText: { color: frame.ink, fontSize: 15, fontWeight: "500" },
  caret: { color: frame.accentDeep, fontWeight: "300" },
  tag: { backgroundColor: frame.accent, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  tagText: { color: frame.accentInk, fontSize: 15, fontWeight: "700" },
  miniRow: { flexDirection: "row", gap: 12 },
  mini: {
    flex: 1,
    height: 84,
    borderRadius: 20,
    padding: 11,
    justifyContent: "space-between",
    backgroundColor: frame.canvasRaised,
    borderWidth: 1,
    borderColor: frame.lineOnCanvas,
  },
  miniHead: { flexDirection: "row", alignItems: "center", gap: 7 },
  miniAvatar: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  miniName: { color: frame.onCanvasMuted, fontSize: 12, fontWeight: "600" },
  miniTask: { flexDirection: "row", alignItems: "center", gap: 8 },
  miniTaskText: { color: frame.onCanvas, fontSize: 14, fontWeight: "600" },
  joint: {
    height: 150,
    borderRadius: 22,
    overflow: "hidden",
    borderWidth: 4,
    borderColor: frame.paperRaised,
    backgroundColor: frame.inset,
  },
  jointTag: { position: "absolute", left: 10, bottom: 10 },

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
