import { requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";

/** Must match `StaticConfiguration(kind:)` in targets/dayframe-widget/DayFrameWidget.swift. */
export const WIDGET_KIND = "DayFrameWidget";

type WidgetCenter = {
  reloadTimelines(kind: string): void;
  currentWidgetPushToken?: () => Promise<string | null>;
};

const center = Platform.OS === "ios" ? requireOptionalNativeModule<WidgetCenter>("DayFrameWidgetCenter") : null;

/**
 * Redraws the DayFrame widget now. A no-op where the module isn't in the build
 * (web, older dev clients); the widget then still refreshes when the app goes
 * to the background (DayFrameSceneDelegate) or on its 30 min timeline.
 */
export function reloadWidgetTimelines() {
  try {
    center?.reloadTimelines(WIDGET_KIND);
  } catch {
    // Never let a widget refresh break the write that preceded it.
  }
}

export async function currentWidgetPushToken() {
  return (await center?.currentWidgetPushToken?.()) ?? null;
}
