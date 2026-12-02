// Frosted backdrop for the glass controls. Falls back to nothing (the caller's
// tinted background still shows) when the expo-blur native module is not in
// the binary, e.g. an iOS build made before `pod install` picked it up, and on
// Android where blur is costly.
import { requireOptionalNativeModule } from "expo";
import type { ComponentType } from "react";
import { Platform, StyleSheet } from "react-native";

type BlurProps = { intensity?: number; tint?: "dark" | "light" | "default" };

const BlurView: ComponentType<BlurProps & { style?: object; pointerEvents?: "none" }> | null =
  Platform.OS === "web" ||
  (Platform.OS === "ios" && requireOptionalNativeModule("ExpoBlur") != null)
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      require("expo-blur").BlurView
    : null;

export function GlassBlur({ intensity = 30, tint = "dark" }: BlurProps) {
  if (!BlurView) return null;
  return (
    <BlurView
      intensity={intensity}
      tint={tint}
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
    />
  );
}
