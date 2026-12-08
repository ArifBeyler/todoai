import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Animated pieces for the photo → pixel flow.
// - PixelReveal: a grid of tiles that shimmer while converting, then flip away
//   in a scattered order to uncover the finished pixel art.
// - StyleShowcase: before/after sample cards; a scan line sweeps across the
//   "photo" and leaves pixel art behind, cycling through sample people.
// Both respect the system Reduce Motion setting.
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useMemo, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  ReduceMotion,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { renderScene, type Avatar, type Scene } from "./scene";

const COLS = 7;
const ROWS = 5;
const TILE_COLORS = ["#2A2C31", "#33363C", "#3D4047", "#24262B"];

function Tile({ index, revealed }: { index: number; revealed: boolean }) {
  useUiLanguage();
  const reduce = useReducedMotion();
  const opacity = useSharedValue(1);
  const pulse = useSharedValue(0);
  // Deterministic scatter so the reveal looks random but is stable per tile.
  const order = (index * 17 + 7) % (COLS * ROWS);

  useEffect(() => {
    if (revealed) {
      cancelAnimation(pulse);
      opacity.value = reduce
        ? withTiming(0, { duration: 200 })
        : withDelay(
            order * 22,
            withTiming(0, { duration: 260, easing: Easing.out(Easing.quad) }),
          );
    } else {
      opacity.value = 1;
      if (!reduce)
        pulse.value = withDelay(
          order * 40,
          withRepeat(
            withSequence(
              withTiming(1, { duration: 520 }),
              withTiming(0, { duration: 520 }),
            ),
            -1,
          ),
        );
    }
  }, [revealed, reduce, order, opacity, pulse]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value * (0.72 + pulse.value * 0.28),
    transform: [{ scale: 1 - (1 - opacity.value) * 0.4 }],
  }));
  return (
    <Animated.View
      style={[
        s.tile,
        { backgroundColor: TILE_COLORS[order % TILE_COLORS.length] },
        style,
      ]}
    />
  );
}

export function PixelReveal({
  image,
  label,
  aspectRatio = 1.37,
}: {
  /** Finished pixel art; while undefined the tiles keep shimmering. */
  image?: string;
  label: string;
  aspectRatio?: number;
}) {
  useUiLanguage();
  return (
    <View
      style={[s.frame, { aspectRatio }]}
      accessible
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
    >
      {image ? (
        <Image
          source={{ uri: image }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      ) : null}
      <View style={s.grid} pointerEvents="none">
        {Array.from({ length: COLS * ROWS }, (_, i) => (
          <Tile key={i} index={i} revealed={!!image} />
        ))}
      </View>
    </View>
  );
}

export type Sample = {
  name: string;
  avatar: Avatar;
  scene: Scene;
  /** Soft backdrop behind the stand-in "photo" portrait. */
  tint: [string, string];
};

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

/**
 * Stand-in for a real portrait photo until sample photos are generated:
 * a soft studio backdrop with a simple head-and-shoulders silhouette.
 */
function PortraitStandIn({ sample }: { sample: Sample }) {
  useUiLanguage();
  const { hair, skin, shirt } = sample.avatar;
  return (
    <LinearGradient colors={sample.tint} style={StyleSheet.absoluteFill}>
      <View style={s.portrait}>
        <View style={[s.hairBack, { backgroundColor: hex(hair) }]} />
        <View style={[s.head, { backgroundColor: hex(skin) }]} />
        <View style={[s.fringe, { backgroundColor: hex(hair) }]} />
        <View style={[s.shoulders, { backgroundColor: hex(shirt) }]} />
      </View>
    </LinearGradient>
  );
}

const LEAD_MS = 500;
const SWEEP_MS = 1400;
const HOLD_MS = 2200;

export function StyleShowcase({ samples }: { samples: Sample[] }) {
  useUiLanguage();
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [width, setWidth] = useState(0);
  const sweep = useSharedValue(reduce ? 1 : 0);
  const sample = samples[index % samples.length];
  const art = useMemo(
    () => samples.map((x) => renderScene(x.scene, x.avatar)),
    [samples],
  );

  useEffect(() => {
    if (reduce) sweep.value = 1;
    else {
      sweep.value = 0;
      sweep.value = withDelay(
        LEAD_MS,
        withTiming(1, { duration: SWEEP_MS, easing: Easing.inOut(Easing.cubic) }),
      );
    }
    const t = setTimeout(
      () => setIndex((i) => (i + 1) % samples.length),
      LEAD_MS + SWEEP_MS + HOLD_MS,
    );
    return () => clearTimeout(t);
  }, [index, reduce, samples.length, sweep]);

  const reveal = useAnimatedStyle(() => ({ width: sweep.value * width }));
  const line = useAnimatedStyle(() => ({
    transform: [{ translateX: sweep.value * width - 1 }],
    opacity: sweep.value > 0.02 && sweep.value < 0.98 ? 1 : 0,
  }));

  return (
    <View>
      <View
        style={s.showcase}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityLabel={uiText("Örnek: {{v1}} adlı kişinin fotoğrafı piksel karaktere dönüşüyor", [sample.name])}
      >
        <Animated.View
          key={`p${index}`}
          entering={FadeIn.duration(300).reduceMotion(ReduceMotion.System)}
          style={StyleSheet.absoluteFill}
        >
          <PortraitStandIn sample={sample} />
        </Animated.View>
        <Animated.View style={[s.revealMask, reveal]}>
          <Image
            source={{ uri: art[index % art.length] }}
            style={[s.revealArt, { width }]}
            resizeMode="cover"
          />
        </Animated.View>
        <Animated.View style={[s.scan, line]} pointerEvents="none" />
        <View style={[s.tag, s.tagRight]}>
          <Text style={s.tagText}>{uiText("Fotoğraf")}</Text>
        </View>
        <View style={[s.tag, s.tagLeft]}>
          <Text style={s.tagText}>{uiText("Piksel")}</Text>
        </View>
      </View>
      <View
        style={s.dots}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {samples.map((x, i) => (
          <View
            key={x.name}
            style={[s.dot, i === index % samples.length && s.dotOn]}
          />
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  frame: {
    width: "100%",
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: "#1B1D21",
  },
  grid: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: "row",
    flexWrap: "wrap",
  },
  tile: { width: `${100 / COLS}%`, height: `${100 / ROWS}%` },
  showcase: {
    width: "100%",
    aspectRatio: 1.37,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: "#DBDBDA",
  },
  portrait: { flex: 1, alignItems: "center", justifyContent: "flex-end" },
  hairBack: {
    position: "absolute",
    bottom: "38%",
    width: "34%",
    aspectRatio: 0.9,
    borderRadius: 999,
  },
  head: {
    position: "absolute",
    bottom: "34%",
    width: "26%",
    aspectRatio: 0.82,
    borderRadius: 999,
  },
  fringe: {
    position: "absolute",
    bottom: "60%",
    width: "28%",
    aspectRatio: 2.4,
    borderTopLeftRadius: 999,
    borderTopRightRadius: 999,
  },
  shoulders: {
    width: "58%",
    height: "30%",
    borderTopLeftRadius: 80,
    borderTopRightRadius: 80,
  },
  revealMask: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    overflow: "hidden",
  },
  revealArt: { height: "100%" },
  scan: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: "#FAFAF9",
    boxShadow: "0px 0px 14px rgba(255,255,255,0.9)",
  },
  tag: {
    position: "absolute",
    bottom: 10,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: "rgba(13,15,19,0.72)",
  },
  tagLeft: { left: 10 },
  tagRight: { right: 10 },
  tagText: { color: "#FAFAFA", fontSize: 12, fontWeight: "600" },
  dots: { flexDirection: "row", justifyContent: "center", gap: 4, marginTop: 12 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: "#BDBBB9" },
  dotOn: { width: 16, backgroundColor: "#45474A" },
});
