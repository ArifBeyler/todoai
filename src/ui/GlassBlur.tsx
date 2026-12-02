// Frosted backdrop for the glass controls. Falls back to an extra dark layer
// (so content behind stays readable without blur) when the expo-blur native module is not in
// the binary, e.g. an iOS build made before `pod install` picked it up, and on
// Android where blur is costly.
import { requireOptionalNativeModule } from "expo";
import type { ComponentType } from "react";
import { Platform, StyleSheet, View } from "react-native";

type BlurProps = { intensity?: number; tint?: "dark" | "light" | "default" };

const BlurView: ComponentType<BlurProps & { style?: object; pointerEvents?: "none" }> | null =
  Platform.OS === "web" ||
  (Platform.OS === "ios" && requireOptionalNativeModule("ExpoBlur") != null)
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      require("expo-blur").BlurView
    : null;

export function GlassBlur({ intensity = 30, tint = "dark" }: BlurProps) {
  if (!BlurView) {
    return <View pointerEvents="none" style={[StyleSheet.absoluteFill, fallback]} />;
  }
  return (
    <BlurView
      intensity={intensity}
      tint={tint}
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
    />
  );
}

const fallback = { backgroundColor: "rgba(22,24,28,0.74)" };
