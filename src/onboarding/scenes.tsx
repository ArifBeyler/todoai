// The three intro scenes (docs/ONBOARDING-PLANI.md §2): card fan, glass stack,
// 1-2-3 timeline. Each builds itself in ≤1.5 s when `active` turns on, using
// transform/opacity only. Pictures are the app's own pixel scenes, passed in
// pre-rendered so the first frame never shows an empty card.
import { Check, ChatCircleDots, MapPin, Sparkle } from "phosphor-react-native";
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { frame } from "@/src/ui/frame";
import { Enter, useTimeline } from "./Enter";

export type ScenePictures = {
  me: ImageSourcePropType;
  walk: ImageSourcePropType;
  read: ImageSourcePropType;
  bed: ImageSourcePropType;
  feed: ImageSourcePropType;
};

export const STAGE_H = 300;

function Chip({ icon: I, label, lime }: { icon?: typeof MapPin; label: string; lime?: boolean }) {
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

/* ─────────── 1 · Fan: your frame in the middle, two scenes open behind ─────────── */

const FAN_W = 170;
const FAN_H = 224;

export function FanScene({ active, pics }: { active: boolean; pics: ScenePictures }) {
  return (
    <View
      style={s.stage}
      accessible
      accessibilityLabel="Ortada senin piksel karen, iki yanında yürüyüş ve kitap sahneleri"
    >
      {/* Side cards open from behind the center card (0.14–0.40 s). */}
      <Enter
        active={active}
        delay={140}
        from={{ scale: 0.78, opacity: 0 }}
        to={{ x: -92, scale: 0.86, rotateY: 24 }}
        style={s.fanCard}
      >
        <Photo source={pics.walk} style={s.fanPhoto} />
      </Enter>
      <Enter
        active={active}
        delay={140}
        from={{ scale: 0.78, opacity: 0 }}
        to={{ x: 92, scale: 0.86, rotateY: -24 }}
        style={s.fanCard}
      >
        <Photo source={pics.read} style={s.fanPhoto} />
      </Enter>
      {/* Center card grows in first (0–0.16 s) and then floats ±3 px. */}
      <Enter active={active} from={{ scale: 0.86, opacity: 0 }} float={3} style={s.fanCard}>
        <Photo source={pics.me} style={[s.fanPhoto, s.fanFront]} />
      </Enter>
      <Enter
        active={active}
        delay={520}
        kind="timing"
        from={{ y: 8, scale: 0.96 }}
        style={[s.abs, { top: 22, left: "50%", marginLeft: -FAN_W / 2 - 18 }]}
      >
        <Chip icon={MapPin} label="Kadıköy" />
      </Enter>
      <Enter
        active={active}
        delay={880}
        kind="timing"
        from={{ y: 8, scale: 0.96 }}
        style={[s.abs, { bottom: 18, left: "50%", marginLeft: -24 }]}
      >
        <Chip icon={Sparkle} label="Senin için çizildi" lime />
      </Enter>
    </View>
  );
}

/* ─────────── 2 · Stack: tick a task, the frame deck shuffles ─────────── */

const DECK_W = 196;
const DECK_H = 140;

function TickBox({ active }: { active: boolean }) {
  const t = useTimeline(active, 520, 260);
  const fill = useAnimatedStyle(() => ({
    opacity: t.value,
    transform: [{ scale: 0.4 + 0.6 * t.value }],
  }));
  return (
    <View style={s.tickBox}>
      <Animated.View style={[StyleSheet.absoluteFill, s.tickFill, fill]}>
        <Check size={13} weight="bold" color={frame.accentInk} />
      </Animated.View>
    </View>
  );
}

export function StackScene({ active, pics }: { active: boolean; pics: ScenePictures }) {
  const deck: { src: ImageSourcePropType; rot: number; x: number }[] = [
    { src: pics.bed, rot: -6, x: -10 },
    { src: pics.feed, rot: 4, x: 10 },
    { src: pics.walk, rot: -2, x: 0 },
  ];
  return (
    <View
      style={s.stage}
      accessible
      accessibilityLabel="Köpeğimi gezdir görevi işaretleniyor, kare destesinin üstüne yürüyüş sahnesi geliyor"
    >
      <Enter
        active={active}
        kind="timing"
        from={{ scale: 0.97 }}
        style={s.panel}
      >
        <View style={s.panelInner}>
          <Enter active={active} delay={200} kind="timing" from={{ y: 8 }} style={s.task}>
            <TickBox active={active} />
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

/* ─────────── 3 · Timeline: write → drawn → shared ─────────── */

const ROW_Y = [16, 112, 208];
const ROW_H = 84;

function Line({ active }: { active: boolean }) {
  const t = useTimeline(active, 0, 700);
  const grow = useAnimatedStyle(() => ({ transform: [{ scaleY: t.value }] }));
  return (
    <View style={s.lineTrack}>
      <Animated.View style={[s.lineFill, grow]} />
    </View>
  );
}

function Node({ n, active, delay }: { n: number; active: boolean; delay: number }) {
  return (
    <Enter
      active={active}
      delay={delay}
      from={{ scale: 0.5 }}
      style={[s.node, { top: ROW_Y[n - 1] + ROW_H / 2 - 13 }]}
    >
      <Text style={s.nodeText}>{n}</Text>
    </Enter>
  );
}

export function TimelineScene({ active, pics }: { active: boolean; pics: ScenePictures }) {
  return (
    <View
      style={s.stage}
      accessible
      accessibilityLabel="Bir: yapacağını yaz. İki: karen çizilir. Üç: widget'ta gör ve Keşfet'te paylaş."
    >
      <Line active={active} />
      <Node n={1} active={active} delay={80} />
      <Node n={2} active={active} delay={380} />
      <Node n={3} active={active} delay={680} />

      {/* 1 · left: you write it */}
      <Enter
        active={active}
        delay={250}
        from={{ x: -24, rotate: -2 }}
        style={[s.tlCard, s.tlLeft, { top: ROW_Y[0] }]}
      >
        <View style={s.tlHead}>
          <ChatCircleDots size={13} weight="fill" color={frame.onCanvasMuted} />
          <Text style={s.tlLabel}>Sen yaz</Text>
        </View>
        <View style={s.bubble}>
          <Text style={s.bubbleText}>Yarın 10’da koşu</Text>
        </View>
        <Text style={s.tlOk}>Göreve eklendi</Text>
      </Enter>

      {/* 2 · right: the frame is drawn */}
      <Enter
        active={active}
        delay={600}
        from={{ x: 24, rotate: 2 }}
        to={{ rotate: 1.5 }}
        style={[s.tlCard, s.tlRight, s.tlPhotoCard, { top: ROW_Y[1] }]}
      >
        <Photo source={pics.walk} style={s.tlPhoto} />
        <View style={s.tlBadge}>
          <Sparkle size={10} weight="fill" color={frame.accentInk} />
          <Text style={s.tlBadgeText}>Senin için çizildi</Text>
        </View>
      </Enter>

      {/* 3 · left: widget + Keşfet */}
      <Enter
        active={active}
        delay={950}
        from={{ x: -24, rotate: -2 }}
        style={[s.tlCard, s.tlLeft, s.tlRow, { top: ROW_Y[2] }]}
      >
        <Photo source={pics.me} style={s.widget} />
        <View style={s.tlCol}>
          <Text style={s.tlLabel}>Widget</Text>
          <View style={s.tlPin}>
            <MapPin size={12} weight="fill" color={frame.accent} />
            <Text style={s.tlPinText}>Keşfet</Text>
          </View>
        </View>
      </Enter>
    </View>
  );
}

const s = StyleSheet.create({
  stage: { height: STAGE_H, width: "100%", alignItems: "center", justifyContent: "center" },
  abs: { position: "absolute" },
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

  fanCard: { position: "absolute", width: FAN_W, height: FAN_H },
  fanPhoto: {
    width: FAN_W,
    height: FAN_H,
    borderRadius: 22,
    borderWidth: 4,
    borderColor: frame.paper,
    boxShadow: "0px 14px 30px rgba(0,0,0,0.5)",
  },
  fanFront: { borderColor: frame.paperRaised },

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
  tickBox: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.35)",
    overflow: "hidden",
  },
  tickFill: { backgroundColor: frame.accent, alignItems: "center", justifyContent: "center" },
  deck: { height: DECK_H + 16, alignItems: "center", justifyContent: "center" },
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

  lineTrack: {
    position: "absolute",
    top: ROW_Y[0] + ROW_H / 2,
    bottom: STAGE_H - (ROW_Y[2] + ROW_H / 2),
    left: "50%",
    width: 2,
    marginLeft: -1,
    backgroundColor: "rgba(255,255,255,0.08)",
    overflow: "hidden",
  },
  lineFill: { flex: 1, backgroundColor: "rgba(198,243,107,0.7)", transformOrigin: "top" },
  node: {
    position: "absolute",
    left: "50%",
    marginLeft: -13,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: frame.canvasRaised,
    borderWidth: 1.5,
    borderColor: frame.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  nodeText: { color: frame.onCanvas, fontSize: 12, fontWeight: "700" },
  tlCard: {
    position: "absolute",
    width: "44%",
    maxWidth: 160,
    height: ROW_H,
    borderRadius: 18,
    padding: 9,
    backgroundColor: frame.canvasRaised,
    borderWidth: 1,
    borderColor: frame.lineOnCanvas,
    justifyContent: "space-between",
  },
  tlLeft: { right: "55%" },
  tlRight: { left: "55%" },
  tlHead: { flexDirection: "row", alignItems: "center", gap: 5 },
  tlLabel: { color: frame.onCanvasMuted, fontSize: 11.5, fontWeight: "600" },
  bubble: {
    alignSelf: "flex-start",
    backgroundColor: frame.paperRaised,
    borderRadius: 12,
    borderBottomLeftRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  bubbleText: { color: frame.ink, fontSize: 12, fontWeight: "600" },
  tlOk: { color: frame.accent, fontSize: 11, fontWeight: "600" },
  tlPhotoCard: { padding: 4, backgroundColor: frame.paperRaised, borderColor: frame.paperRaised },
  tlPhoto: { flex: 1, borderRadius: 14 },
  tlBadge: {
    position: "absolute",
    left: 9,
    bottom: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 7,
    height: 20,
    borderRadius: 10,
    backgroundColor: frame.accent,
  },
  tlBadgeText: { color: frame.accentInk, fontSize: 10, fontWeight: "700" },
  tlRow: { flexDirection: "row", alignItems: "center", gap: 9, justifyContent: "flex-start" },
  widget: { width: 54, height: 54, borderRadius: 14 },
  tlCol: { gap: 8 },
  tlPin: { flexDirection: "row", alignItems: "center", gap: 4 },
  tlPinText: { color: frame.onCanvas, fontSize: 12.5, fontWeight: "600" },
});
