// Photo → pixel animation. The user's own photo breaks into coarse blocks that
// get finer while the conversion runs, then a wipe uncovers the finished pixel
// art. The photo only feeds a tiny on-device mosaic (at most 30 blocks wide)
// kept in memory; nothing here is stored or uploaded (product rule: convert.ts).
// On iOS 17+ the reveal is a distortion wave (modules/distortion-wave); elsewhere,
// and under Reduce Motion, it is the row wipe.
// Without a photo (todo scenes) it falls back to PixelReveal's tile shimmer.
import { toByteArray } from "base64-js";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { decode } from "fast-png";
import { memo, useEffect, useRef, useState } from "react";
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { DistortionWaveView } from "@/modules/distortion-wave";
import { DotLoader } from "./DotLoader";
import { PixelReveal } from "./PixelReveal";

/** Blocks across, coarse to fine. */
const LEVELS = [6, 11, 18, 30];
const HOLD_MS = 480;
const STEP_MS = 260;
const STEPPING_MS = (LEVELS.length - 1) * (HOLD_MS + STEP_MS);
const REVEAL_MS = 950;
/** Rows the reveal wipe blends over. */
const SOFT = 3;

type Layer = { cols: number; rows: number; colors: string[]; png: string };

const cache = new Map<string, Promise<Layer[]>>();

async function layer(
  uri: string,
  crop: { originX: number; originY: number; width: number; height: number },
  cols: number,
  rows: number,
): Promise<Layer> {
  const ctx = ImageManipulator.manipulate(uri);
  ctx.crop(crop).resize({ width: cols, height: rows });
  const image = await ctx.renderAsync();
  const { base64 } = await image.saveAsync({ format: SaveFormat.PNG, base64: true });
  if (!base64) throw new Error("mosaic_failed");
  const png = decode(toByteArray(base64));
  const colors: string[] = [];
  for (let i = 0; i < png.width * png.height; i++) {
    const o = i * png.channels;
    colors.push(`rgb(${png.data[o]},${png.data[o + 1]},${png.data[o + 2]})`);
  }
  return { cols: png.width, rows: png.height, colors, png: `data:image/png;base64,${base64}` };
}

/** The photo, center-cropped to the frame, at each block size. */
function mosaic(uri: string, aspect: number): Promise<Layer[]> {
  const key = `${uri}|${aspect.toFixed(3)}`;
  let job = cache.get(key);
  if (!job) {
    job = (async () => {
      const source = await ImageManipulator.manipulate(uri).renderAsync();
      const W = source.width;
      const H = source.height;
      let w = W;
      let h = Math.round(W / aspect);
      if (h > H) {
        h = H;
        w = Math.round(H * aspect);
      }
      const crop = { originX: Math.round((W - w) / 2), originY: Math.round((H - h) / 2), width: w, height: h };
      return Promise.all(
        LEVELS.map((cols) => layer(uri, crop, cols, Math.max(1, Math.round(cols / aspect)))),
      );
    })();
    if (cache.size > 4) cache.delete(cache.keys().next().value!);
    cache.set(key, job);
    job.catch(() => cache.delete(key));
  }
  return job;
}

const Row = memo(function Row({
  colors,
  index,
  rows,
  reveal,
  wipe,
}: {
  colors: string[];
  index: number;
  rows: number;
  reveal: SharedValue<number>;
  wipe: boolean;
}) {
  const style = useAnimatedStyle(() => {
    if (!wipe) return { opacity: 1 };
    const edge = reveal.value * (rows + SOFT);
    return { opacity: Math.min(1, Math.max(0, (index + SOFT - edge) / SOFT)) };
  });
  return (
    <Animated.View style={[s.row, style]}>
      {colors.map((c, i) => (
        <View key={i} style={[s.cell, { backgroundColor: c }]} />
      ))}
    </Animated.View>
  );
});

const MosaicLayer = memo(function MosaicLayer({
  layer: m,
  index,
  top,
  step,
  reveal,
}: {
  layer: Layer;
  index: number;
  top: boolean;
  step: SharedValue<number>;
  reveal: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const shown = index === 0 ? 1 : Math.min(1, Math.max(0, step.value - index + 1));
    // Once the wipe starts only the finest layer stays, so it uncovers the art.
    const under = top || reveal.value === 0 ? 1 : 0;
    return { opacity: shown * under };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      {Array.from({ length: m.rows }, (_, r) => (
        <Row
          key={r}
          index={r}
          rows={m.rows}
          colors={m.colors.slice(r * m.cols, (r + 1) * m.cols)}
          reveal={reveal}
          wipe={top}
        />
      ))}
    </Animated.View>
  );
});

type Props = {
  /** The picked photo (local uri). Without it the tile shimmer is shown. */
  source?: string;
  /** Finished pixel art; the wipe plays once it arrives. */
  image?: string;
  label: string;
  /** width / height of the frame */
  aspectRatio?: number;
  style?: StyleProp<ViewStyle>;
  /** Called after the wipe has uncovered the art. */
  onRevealed?: () => void;
};

export function PhotoPixelate(props: Props) {
  if (!props.source) {
    return <PixelReveal image={props.image} label={props.label} aspectRatio={props.aspectRatio} />;
  }
  return <Pixelating {...props} source={props.source} />;
}

function Pixelating({
  source,
  image,
  label,
  aspectRatio = 1.37,
  style,
  onRevealed,
}: Props & { source: string }) {
  const reduce = useReducedMotion();
  const [layers, setLayers] = useState<Layer[]>();
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState(false);
  /** The wave is running (set once the art is here and the blocks are at full detail). */
  const [waving, setWaving] = useState(false);
  const [waveFailed, setWaveFailed] = useState(false);
  const wave = DistortionWaveView && !reduce && !waveFailed ? DistortionWaveView : null;
  const step = useSharedValue(0);
  const reveal = useSharedValue(0);
  const scan = useSharedValue(0);
  const startedAt = useRef(0);
  const revealedRef = useRef(onRevealed);
  const doneRef = useRef(false);
  revealedRef.current = onRevealed;

  useEffect(() => {
    let alive = true;
    setLayers(undefined);
    setFailed(false);
    setDone(false);
    doneRef.current = false;
    setWaving(false);
    mosaic(source, aspectRatio).then(
      (m) => alive && setLayers(m),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [source, aspectRatio]);

  // Coarse → fine, then a scan line sweeps while we wait for the result.
  useEffect(() => {
    if (!layers) return;
    startedAt.current = Date.now();
    reveal.value = 0;
    if (reduce) {
      step.value = LEVELS.length - 1;
      return;
    }
    step.value = 0;
    step.value = withSequence(
      ...LEVELS.slice(1).map((_, i) =>
        withDelay(HOLD_MS, withTiming(i + 1, { duration: STEP_MS, easing: Easing.out(Easing.quad) })),
      ),
    );
    scan.value = 0;
    scan.value = withDelay(
      STEPPING_MS,
      withRepeat(withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.quad) }), -1, false),
    );
    return () => cancelAnimation(scan);
  }, [layers, reduce, step, scan, reveal]);

  // Uncover the art once it is here and the blocks have reached full detail.
  useEffect(() => {
    if (!image || !layers) return;
    if (wave) {
      const wait = Math.max(0, STEPPING_MS - (Date.now() - startedAt.current));
      const start = setTimeout(() => setWaving(true), wait);
      // If the wave never reports back, don't leave the flow hanging.
      const guard = setTimeout(finishWave, wait + 7000);
      return () => {
        clearTimeout(start);
        clearTimeout(guard);
      };
    }
    const duration = reduce ? 250 : REVEAL_MS;
    const wait = reduce ? 0 : Math.max(0, STEPPING_MS - (Date.now() - startedAt.current));
    reveal.value = withDelay(wait, withTiming(1, { duration, easing: Easing.inOut(Easing.cubic) }));
    const t = setTimeout(() => {
      setDone(true);
      revealedRef.current?.();
    }, wait + duration + 60);
    return () => clearTimeout(t);
    // finishWave only reads refs and setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [image, layers, reduce, reveal, wave]);

  function finishWave() {
    if (doneRef.current) return;
    doneRef.current = true;
    setDone(true);
    revealedRef.current?.();
  }

  // If the mosaic can't be made, still finish the flow.
  useEffect(() => {
    if (failed && image) revealedRef.current?.();
  }, [failed, image]);

  const scanStyle = useAnimatedStyle(() => {
    const wiping = reveal.value > 0;
    const pos = wiping ? reveal.value : scan.value;
    return {
      top: `${pos * 100}%`,
      opacity: wiping ? 1 - reveal.value * reveal.value : scan.value > 0 ? 1 : 0,
    };
  });

  if (failed) {
    return <PixelReveal image={image} label={label} aspectRatio={aspectRatio} />;
  }

  return (
    <View
      style={[s.frame, { aspectRatio }, style]}
      accessible
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
    >
      {image ? (
        <Image source={{ uri: image }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : null}
      {layers && !done
        ? layers.map((m, i) => (
            <MosaicLayer
              key={i}
              layer={m}
              index={i}
              top={i === layers.length - 1}
              step={step}
              reveal={reveal}
            />
          ))
        : null}
      {wave && waving && !done && layers && image ? (
        <WaveOverlay
          Wave={wave}
          before={layers[layers.length - 1].png}
          after={image}
          onFinish={finishWave}
          onError={() => {
            setWaving(false);
            setWaveFailed(true);
          }}
        />
      ) : null}
      {layers && !done && !reduce && !waving ? (
        <Animated.View style={[s.scan, scanStyle]} pointerEvents="none" />
      ) : null}
      {!image ? (
        <Animated.View entering={FadeIn.delay(250)} exiting={FadeOut} style={s.pill}>
          <DotLoader size={11} />
          <Text style={s.pillText}>{label}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

function WaveOverlay({
  Wave,
  before,
  after,
  onFinish,
  onError,
}: {
  Wave: NonNullable<typeof DistortionWaveView>;
  before: string;
  after: string;
  onFinish: () => void;
  onError: () => void;
}) {
  return (
    <Wave
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      before={before}
      after={after}
      revealed
      cornerRadius={28}
      onFinish={onFinish}
      onError={onError}
    />
  );
}

const s = StyleSheet.create({
  frame: {
    width: "100%",
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: "#1B1D21",
  },
  row: { flex: 1, flexDirection: "row" },
  // A hair of overlap hides seams between blocks.
  cell: { flex: 1, marginRight: -0.5, marginBottom: -0.5 },
  scan: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 3,
    marginTop: -1.5,
    backgroundColor: "rgba(255,255,255,0.85)",
    shadowColor: "#FFFFFF",
    shadowOpacity: 0.9,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
  pill: {
    position: "absolute",
    left: 10,
    bottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.55)",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pillText: { color: "white", fontSize: 11.5, fontWeight: "700" },
});
