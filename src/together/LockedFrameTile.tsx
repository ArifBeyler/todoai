import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Locked shared frame: a dark tile with a locally drawn pixel lock and two pairs
// of pixel footprints. One pair lights per finished side (count 1 → first pair,
// count 2 → both). Footprints stagger in once on mount; the lock opens with a
// short animation only on an actual ready transition and starts settled when
// mounted already ready. Reduce Motion skips all movement. No assets, no loops.
import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { frame } from "@/src/ui/frame";

type Props = { count?: number; ready?: boolean };

const LOCK_PX = 4;
const FOOT_PX = 2;
const DIM = "#3A3C42";
const LOCKED = "#5E6067";

const SHACKLE = ["..####..", ".#....#.", ".#....#."];
const BODY = ["########", "########", "###..###", "###..###", "####.###", "########"];
const FOOT = ["##", "##", "..", "##"];

function Pixels({ rows, px, color }: { rows: string[]; px: number; color: string }) {
  useUiLanguage();
  return (
    <View style={{ width: rows[0].length * px, height: rows.length * px }}>
      {rows.flatMap((row, y) =>
        [...row].map((c, x) =>
          c === "#" ? (
            <View
              key={`${x}-${y}`}
              style={{ position: "absolute", left: x * px, top: y * px, width: px, height: px, backgroundColor: color }}
            />
          ) : null,
        ),
      )}
    </View>
  );
}

function Foot({ delay, lit, animate, lower }: { delay: number; lit: boolean; animate: boolean; lower: boolean }) {
  useUiLanguage();
  const shown = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (animate) shown.value = withDelay(delay, withTiming(1, { duration: 180, easing: Easing.out(Easing.quad) }));
    // Mount-only: the stagger plays once on first display.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: (1 - shown.value) * 3 }],
  }));
  return (
    <Animated.View style={[lower ? s.footLower : null, style]}>
      <Pixels rows={FOOT} px={FOOT_PX} color={lit ? frame.accent : DIM} />
    </Animated.View>
  );
}

export function LockedFrameTile({ count = 0, ready = false }: Props) {
  useUiLanguage();
  const reduced = useReducedMotion();
  const lit = ready ? 2 : Math.max(0, Math.min(2, Math.floor(count)));
  const open = useSharedValue(ready ? 1 : 0);
  const pop = useSharedValue(1);
  const wasReady = useRef(ready);
  const animateIn = useRef(!reduced).current;

  useEffect(() => {
    const prev = wasReady.current;
    wasReady.current = ready;
    if (ready === prev) return;
    if (!ready || reduced) {
      open.value = ready ? 1 : 0;
      return;
    }
    open.value = withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) });
    pop.value = withSequence(withTiming(1.08, { duration: 130 }), withTiming(1, { duration: 150 }));
  }, [ready, reduced, open, pop]);

  const lockStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const shackleStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -open.value * LOCK_PX }] }));
  const litStyle = useAnimatedStyle(() => ({ opacity: open.value }));

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={ready ? uiText("Ortak kare açıldı") : uiText("Ortak kare kilitli, {{v1}}/2 tamamlandı", [lit])}
      style={s.tile}
    >
      <Animated.View style={[s.lock, lockStyle]}>
        <Animated.View style={shackleStyle}>
          <Pixels rows={SHACKLE} px={LOCK_PX} color={LOCKED} />
          <Animated.View style={[StyleSheet.absoluteFill, litStyle]}>
            <Pixels rows={SHACKLE} px={LOCK_PX} color={frame.accent} />
          </Animated.View>
        </Animated.View>
        <View>
          <Pixels rows={BODY} px={LOCK_PX} color={LOCKED} />
          <Animated.View style={[StyleSheet.absoluteFill, litStyle]}>
            <Pixels rows={BODY} px={LOCK_PX} color={frame.accent} />
          </Animated.View>
        </View>
      </Animated.View>
      <View style={s.steps}>
        {[0, 1].map((pair) => (
          <View key={pair} style={s.pair}>
            <Foot delay={pair * 160} lit={lit > pair} animate={animateIn} lower />
            <Foot delay={pair * 160 + 80} lit={lit > pair} animate={animateIn} lower={false} />
          </View>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  tile: {
    flex: 1,
    alignSelf: "stretch",
    backgroundColor: frame.canvasRaised,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  lock: { alignItems: "center" },
  steps: { flexDirection: "row", gap: 10 },
  pair: { flexDirection: "row", alignItems: "flex-start", gap: FOOT_PX },
  footLower: { marginTop: FOOT_PX * 2 },
});
