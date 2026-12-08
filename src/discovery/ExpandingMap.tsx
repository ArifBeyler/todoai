import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { createContext, useEffect, useState } from "react";
import { MapPin } from "phosphor-react-native";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { FrameMap } from "./FrameMap";
import { MapControls } from "./MapControls";

export const HomeMapScroll = createContext<SharedValue<number> | null>(null);

export const PREVIEW_HEIGHT = 44;
export const PREVIEW_WIDTH = 98;
type Props = {
  expanded: boolean;
  close: () => void;
  top: number;
  height: number;
  scrollY: SharedValue<number>;
  /** Frame id to open on arrival (e.g. "Haritada gör" from Keşfet). */
  focus?: string;
};
export function ExpandingMap({ expanded, close, top, height, scrollY, focus }: Props) {
  useUiLanguage();
  const { width } = useWindowDimensions();
  const [selected, setSelected] = useState<string | undefined>(focus);
  useEffect(() => {
    if (focus) setSelected(focus);
  }, [focus]);
  const progress = useSharedValue(expanded ? 1 : 0);
  useEffect(() => {
    progress.value = withTiming(expanded ? 1 : 0, {
      duration: 320,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
    if (!expanded) setSelected(undefined);
  }, [expanded, progress]);
  const bounds = useAnimatedStyle(() => {
    const t = progress.value;
    return {
      top: (top - scrollY.value) * (1 - t),
      left: (width - PREVIEW_WIDTH - 14) * (1 - t),
      right: 14 * (1 - t),
      height: PREVIEW_HEIGHT + (height - PREVIEW_HEIGHT) * t,
      borderRadius: 22 * (1 - t),
    };
  });
  return (
    <Animated.View
      testID="dayframe-map-surface"
      pointerEvents={expanded ? "auto" : "none"}
      accessibilityElementsHidden={!expanded}
      importantForAccessibility={expanded ? "auto" : "no-hide-descendants"}
      style={[s.surface, bounds]}
    >
      <FrameMap
        compact={!expanded}
        selectedId={selected}
        onSelect={setSelected}
      />
      {expanded ? (
        <MapControls
          selected={selected}
          setSelected={setSelected}
          onClose={close}
        />
      ) : (
        <View style={s.caption}>
          <MapPin size={16} color="white" weight="bold" />
          <Text style={s.label}>{uiText("Harita")}</Text>
        </View>
      )}
    </Animated.View>
  );
}
const s = StyleSheet.create({
  surface: {
    position: "absolute",
    overflow: "hidden",
    backgroundColor: "#1E2023",
  },
  caption: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#292B2F",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  label: { color: "white", fontSize: 15, fontWeight: "600" },
});
