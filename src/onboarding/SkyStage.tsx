// Compact light surfaces for the optional first-run steps (age, nearby,
// notifications, activities). The screen itself is the home `frame.canvas`
// (see OnboardingScreen); there is no wallpaper or illustrated backdrop.
// Content inside these surfaces uses dark ink; anything outside them uses
// frame.onCanvas / onCanvasMuted. Motion is the staggered entrance and the
// selection spring only (both follow Reduce Motion).
// Used by OnboardingScreen and src/onboarding/PermissionPreviews.
import { Check, type Icon } from "phosphor-react-native";
import { useEffect, type ReactNode } from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  interpolateColor,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { frame } from "@/src/ui/frame";
import { enterAt, PressScale, springs } from "@/src/ui/motion";

/** Palette for content INSIDE the light surfaces (≥ 4.5:1 on white). */
export const sky = {
  ink: frame.ink,
  body: "#36404B",
  muted: "#4F5A66",
  surface: "rgba(255,255,255,0.96)",
  surfaceSolid: "#FFFFFF",
  surfaceLine: "rgba(255,255,255,0.98)",
  outline: "rgba(21,23,26,0.10)",
  tint: "#EEF1F4",
  tintDeep: "#DDE2E8",
  track: "rgba(21,23,26,0.14)",
  shadow: "#000000",
} as const;

/* ─────────── surfaces ─────────── */

const noop = () => {};

/** Light rounded surface on the canvas. Rises in with the screen's stagger. */
export function SkyCard({
  children,
  index = 0,
  style,
}: {
  children: ReactNode;
  index?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Animated.View entering={enterAt(index, 120)} style={[s.card, style]}>
      {children}
    </Animated.View>
  );
}

/** Small pill above a heading on the canvas, e.g. "İsteğe bağlı". */
export function SkyTag({ label, icon: I }: { label: string; icon?: Icon }) {
  return (
    <View style={s.tag}>
      {I ? <I size={13} color={frame.onCanvas} weight="bold" /> : null}
      <Text style={s.tagText}>{label}</Text>
    </View>
  );
}

/**
 * Large light choice surface. `role="checkbox"` / `"radio"` shows a check
 * bubble; `"button"` shows `trailing` instead. Selection eases the outline to
 * ink and the icon bubble to lime; the check pops with a spring. The surface
 * stays solid white with ink text in every state (selected, disabled), so it
 * reads the same on the dark canvas and inside a SkyCard.
 */
export function ChoiceTile({
  icon: I,
  label,
  detail,
  selected = false,
  disabled,
  onPress,
  role = "checkbox",
  index = 0,
  trailing,
  accessibilityLabel,
  style,
}: {
  icon?: Icon;
  label: string;
  detail?: string;
  selected?: boolean;
  disabled?: boolean;
  onPress: () => void;
  role?: "checkbox" | "radio" | "button";
  index?: number;
  trailing?: ReactNode;
  accessibilityLabel?: string;
  /** Applied to the outer (layout) wrapper, e.g. flexBasis in a grid. */
  style?: StyleProp<ViewStyle>;
}) {
  const on = useSharedValue(selected ? 1 : 0);
  const pop = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    on.value = withTiming(selected ? 1 : 0, {
      duration: 200,
      reduceMotion: ReduceMotion.System,
    });
    pop.value = withSpring(selected ? 1 : 0, springs.snappy);
  }, [on, pop, selected]);

  const surface = useAnimatedStyle(() => ({
    borderColor: interpolateColor(on.value, [0, 1], [sky.outline, sky.ink]),
  }));
  const bubble = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.value, [0, 1], [sky.tint, frame.accent]),
  }));
  const check = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.value, [0, 1], ["rgba(255,255,255,0)", sky.ink]),
    borderColor: interpolateColor(on.value, [0, 1], ["rgba(21,23,26,0.22)", sky.ink]),
  }));
  const tick = useAnimatedStyle(() => ({
    opacity: pop.value,
    transform: [{ scale: 0.4 + 0.6 * pop.value }],
  }));

  const checkable = role !== "button";
  return (
    <Animated.View entering={enterAt(index, 160)} style={style}>
      {/* PressScale fades disabled content to 45%, which washes a white tile
          out on the dark canvas; the tile stays opaque and ignores presses. */}
      <PressScale
        onPress={disabled ? noop : onPress}
        scale={disabled ? 1 : 0.96}
        accessibilityRole={role}
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={checkable ? { checked: selected, selected, disabled: !!disabled } : { disabled: !!disabled }}
      >
        <Animated.View style={[s.tile, surface]}>
          {I ? (
            <Animated.View style={[s.tileIcon, bubble]}>
              <I size={22} color={selected ? frame.accentInk : sky.ink} weight={selected ? "fill" : "regular"} />
            </Animated.View>
          ) : null}
          <View style={s.tileText}>
            <Text style={s.tileLabel} numberOfLines={2}>
              {label}
            </Text>
            {detail ? <Text style={s.tileDetail}>{detail}</Text> : null}
          </View>
          {checkable ? (
            <Animated.View style={[s.check, check]}>
              <Animated.View style={tick}>
                <Check size={13} color="#FFFFFF" weight="bold" />
              </Animated.View>
            </Animated.View>
          ) : (
            (trailing ?? null)
          )}
        </Animated.View>
      </PressScale>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  card: {
    backgroundColor: sky.surface,
    marginHorizontal: 14,
    marginBottom: 10,
    borderRadius: 30,
    padding: 16,
    borderWidth: 1,
    borderColor: sky.surfaceLine,
    shadowColor: sky.shadow,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 22,
    shadowOpacity: 0.3,
    elevation: 3,
  },
  tag: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    height: 26,
    borderRadius: 13,
    backgroundColor: frame.canvasButton,
    borderWidth: 1,
    borderColor: frame.lineOnCanvas,
  },
  tagText: { fontSize: 12, fontWeight: "700", color: frame.onCanvas, letterSpacing: 0.2 },
  tile: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 2,
    backgroundColor: sky.surfaceSolid,
    shadowColor: sky.shadow,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    shadowOpacity: 0.2,
    elevation: 2,
  },
  tileIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  tileText: { flex: 1, gap: 2 },
  tileLabel: { fontSize: 16, fontWeight: "700", color: sky.ink, letterSpacing: -0.2 },
  tileDetail: { fontSize: 13, lineHeight: 18, color: sky.muted },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
});
