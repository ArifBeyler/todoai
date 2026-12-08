import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { useEffect } from "react";
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import Animated, {
  cancelAnimation, Easing, useAnimatedStyle, useReducedMotion,
  useSharedValue, withDelay, withTiming, type SharedValue,
} from "react-native-reanimated";
import { frame } from "@/src/ui/frame";

export const CARD_WIDTH = 74;
export const CARD_HEIGHT = 69;
const TILE = 16;
const PICTURE_WIDTH = 64;
const PICTURE_HEIGHT = 44;
const tiles = Array.from({ length: 12 }, (_, index) => index);

function PixelTile({ index, progress }: { index: number; progress: SharedValue<number> }) {
  useUiLanguage();
  const row = Math.floor(index / 4);
  const col = index % 4;
  // A short diagonal wipe runs from the top left to the bottom right.
  const start = (col + row) * 0.12;
  const style = useAnimatedStyle(() => {
    const t = Math.max(0, Math.min(1, (progress.value - start) / 0.34));
    return { opacity: 1 - t, transform: [{ scale: 1 - t }] };
  });
  return <Animated.View style={[s.tile, { top: row * TILE, left: col * TILE,
    backgroundColor: (row + col) % 3 === 0 ? frame.accent : frame.canvasRaised }, style]} />;
}

/** The area marker and the explicitly labelled preview share the same animation. */
type PixelMapCardProps = (
  | { image: string; source?: never }
  | { source: ImageSourcePropType; image?: never }
) & { count?: number; label?: string; selected?: boolean; delay?: number; animate?: boolean };

export function PixelMapCard({
  image, source, count, label, selected = false, delay = 0, animate = true,
}: PixelMapCardProps) {
  useUiLanguage();
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced || !animate ? 1 : 0);
  useEffect(() => {
    if (reduced || !animate) progress.value = 1;
    else progress.value = withDelay(delay, withTiming(1, { duration: 540, easing: Easing.linear }));
    return () => cancelAnimation(progress);
  }, [progress, reduced, delay, animate]);
  const entrance = useAnimatedStyle(() => {
    const t = Math.min(1, progress.value * 2);
    return { opacity: t, transform: [{ translateY: (1 - t) * 8 }, { scale: 0.88 + t * 0.12 }] };
  });
  return (
    <View style={s.bounds} pointerEvents="none" accessible={false}>
      <Animated.View style={[s.card, selected && s.selected, entrance]}>
        <View style={s.picture}>
          <Image accessible={false} source={source ?? { uri: image }} resizeMode="cover" style={s.image} />
          {!reduced && animate && tiles.map((index) => <PixelTile key={index} index={index} progress={progress} />)}
        </View>
        <View style={s.footer}>
          <View style={s.dot} />
          <Text numberOfLines={1} allowFontScaling={false} style={s.count}>{label ?? (count === undefined ? uiText("Örnek") : count + " " + uiText("kişi"))}</Text>
        </View>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  bounds: { width: CARD_WIDTH, height: CARD_HEIGHT, alignItems: "center", justifyContent: "flex-start" },
  card: { marginTop: 1, width: 70, backgroundColor: frame.paper, borderRadius: 11, padding: 3 },
  selected: { backgroundColor: frame.accent },
  picture: { height: PICTURE_HEIGHT, width: PICTURE_WIDTH, backgroundColor: frame.canvasRaised, borderRadius: 8, overflow: "hidden" },
  image: { width: PICTURE_WIDTH, height: PICTURE_HEIGHT },
  tile: { position: "absolute", width: TILE, height: TILE },
  footer: { height: 16, flexDirection: "row", alignItems: "center", paddingLeft: 5, gap: 5 },
  dot: { width: 5, height: 5, backgroundColor: frame.accentDeep },
  count: { flexShrink: 1, color: frame.ink, fontSize: 10, fontWeight: "800", lineHeight: 13 },
});
