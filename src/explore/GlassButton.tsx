// Round frosted-glass button for photo cards and the Keşfet header.
// Visual styles live on PressScale's inner view (iOS NativeWind gotcha).
import { GlassBlur } from "@/src/ui/GlassBlur";
import type { Icon } from "phosphor-react-native";
import type { ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { frame } from "@/src/ui/frame";
import { PressScale } from "@/src/ui/motion";

export function GlassButton({
  icon: I,
  label,
  onPress,
  active,
  size = 52,
  weight,
  accessibilityState,
  children,
}: {
  icon?: Icon;
  label: string;
  onPress: () => void;
  /** Lime fill: primary or toggled-on state. */
  active?: boolean;
  size?: number;
  weight?: "regular" | "bold" | "fill";
  accessibilityState?: { selected?: boolean; checked?: boolean };
  /** Replaces the icon (e.g. an animated icon). */
  children?: ReactNode;
}) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityState={accessibilityState}
      scale={0.9}
      hitSlop={6}
      style={[
        s.button,
        { width: size, height: size, borderRadius: size / 2 },
        active ? s.active : s.glass,
      ]}
    >
      {!active && Platform.OS !== "android" ? (
        <GlassBlur intensity={28} />
      ) : null}
      {!active ? <View style={[StyleSheet.absoluteFill, s.tint]} /> : null}
      {/* Wrapped so it stacks above the absolute blur layers on web. */}
      <View pointerEvents="none">
        {children ??
          (I ? (
            <I
              size={Math.round(size * 0.42)}
              weight={weight ?? (active ? "fill" : "regular")}
              color={active ? frame.accentInk : "white"}
            />
          ) : null)}
      </View>
    </PressScale>
  );
}

const s = StyleSheet.create({
  button: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
  },
  glass: { borderColor: frame.glassLine },
  tint: { backgroundColor: frame.glassButton },
  active: { backgroundColor: frame.accent, borderColor: frame.accent },
});
