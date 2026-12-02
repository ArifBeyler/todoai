// Opening animation: on a dark field of faint dots, the app name lights up
// letter by letter in lime dots, holds a beat, then the whole thing lifts away
// and the app shows through. The native launch screen is the same plain dark
// color, so the hand-over is seamless. The letters come from APP_NAME's
// current value ("dayko"); unknown letters are simply skipped.
import { useEffect } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { APP_NAME } from "@/src/brand";
import { frame } from "@/src/ui/frame";

/** 4×9 dot glyphs: rows 0–1 ascender, 2–6 x-height, 7–8 descender. */
const GLYPHS: Record<string, string[]> = {
  a: ["....", "....", ".##.", "...#", ".###", "#..#", ".###", "....", "...."],
  d: ["...#", "...#", ".###", "#..#", "#..#", "#..#", ".###", "....", "...."],
  f: ["..##", ".#..", "###.", ".#..", ".#..", ".#..", ".#..", "....", "...."],
  k: ["#...", "#...", "#..#", "#.#.", "##..", "#.#.", "#..#", "....", "...."],
  m: ["....", "....", "##.#", "#.##", "#.##", "#..#", "#..#", "....", "...."],
  o: ["....", "....", ".##.", "#..#", "#..#", "#..#", ".##.", "....", "...."],
  r: ["....", "....", "#.##", "##..", "#...", "#...", "#...", "....", "...."],
  e: ["....", "....", ".##.", "#..#", "####", "#...", ".###", "....", "...."],
  y: ["....", "....", "#..#", "#..#", "#..#", "#..#", ".###", "...#", "###."],
};
const ROWS = 9;
const W = 4;

const DURATION = 2100;
const REDUCED = 700;
/** Timeline marks (0..1). */
const LIGHT_FROM = 0.1;
const LIGHT_SPAN = 0.38;
const LEAVE_AT = 0.74;

type Cell = { r: number; c: number; on: boolean };

function layout(word: string): { cols: number; cells: Cell[] } {
  const letters = [...word.toLowerCase()].filter((ch) => GLYPHS[ch]);
  const cols = letters.length * (W + 1) - 1;
  const cells: Cell[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < cols; c++) {
      const li = Math.floor(c / (W + 1));
      const lc = c % (W + 1);
      const on = lc < W && GLYPHS[letters[li]][r][lc] === "#";
      cells.push({ r, c, on });
    }
  }
  return { cols, cells };
}

const WORD = layout(APP_NAME);

const clamp = (v: number) => {
  "worklet";
  return Math.min(1, Math.max(0, v));
};

function Dot({ t, cell, cols, size, calm }: {
  t: SharedValue<number>;
  cell: Cell;
  cols: number;
  size: number;
  calm: boolean;
}) {
  // A stable little shuffle so the sweep feels hand-lit, not mechanical.
  const jitter = (((cell.r * 7 + cell.c * 13) % 11) / 11) * 0.05;
  const litAt = LIGHT_FROM + (cell.c / Math.max(1, cols - 1)) * LIGHT_SPAN + jitter;
  const style = useAnimatedStyle(() => {
    const v = t.value;
    const backdrop = 0.09 * clamp(v / 0.08);
    if (!cell.on) return { opacity: backdrop };
    if (calm) return { opacity: 1, backgroundColor: frame.accent };
    const l = clamp((v - litAt) / 0.06);
    const pop = 0.55 + 0.45 * l + 0.35 * Math.sin(Math.PI * l);
    return {
      opacity: Math.max(backdrop, l),
      backgroundColor: l > 0.4 ? frame.accent : "#FFFFFF",
      transform: [{ scale: pop }],
    };
  });
  return (
    <Animated.View
      style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: "#FFFFFF" }, style]}
    />
  );
}

/** Plays once on launch, then calls onDone. */
export function DotSplash({ onDone }: { onDone: () => void }) {
  const calm = useReducedMotion();
  const { width } = useWindowDimensions();
  const t = useSharedValue(calm ? 0.6 : 0);
  const duration = calm ? REDUCED : DURATION;

  useEffect(() => {
    t.value = withTiming(1, { duration, easing: Easing.linear });
    const done = setTimeout(onDone, duration + 30);
    return () => clearTimeout(done);
    // Plays once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dots + gaps (gap = 0.45 dot) fill about 76% of the screen width.
  const dot = Math.min(12, (width * 0.76) / (WORD.cols * 1.45 - 0.45));
  const gap = dot * 0.45;

  const leave = useAnimatedStyle(() => {
    const out = clamp((t.value - LEAVE_AT) / (1 - LEAVE_AT));
    const e = out * out;
    return { opacity: 1 - e };
  });
  const word = useAnimatedStyle(() => {
    const out = clamp((t.value - LEAVE_AT) / (1 - LEAVE_AT));
    return { transform: [{ scale: 1 + out * out * 0.12 }] };
  });

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, s.screen, leave]}
      pointerEvents="none"
      accessibilityElementsHidden
    >
      <Animated.View style={[{ gap }, word]}>
        {Array.from({ length: ROWS }, (_, r) => (
          <View key={r} style={[s.row, { gap }]}>
            {WORD.cells
              .filter((cell) => cell.r === r)
              .map((cell) => (
                <Dot key={cell.c} t={t} cell={cell} cols={WORD.cols} size={dot} calm={calm} />
              ))}
          </View>
        ))}
      </Animated.View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  screen: { backgroundColor: frame.canvas, alignItems: "center", justifyContent: "center", zIndex: 100 },
  row: { flexDirection: "row" },
});
