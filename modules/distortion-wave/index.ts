import { requireNativeModule, requireNativeView } from "expo";
import { Platform, type ViewProps } from "react-native";

export type DistortionWaveProps = ViewProps & {
  /** What the wave starts from (uri or data uri). */
  before?: string;
  /** What the wave reveals (uri or data uri). */
  after?: string;
  /** Flip to true to send the wave; it waits for both images. */
  revealed: boolean;
  gentle?: boolean;
  cornerRadius?: number;
  onFinish?: () => void;
  onError?: () => void;
};

function load() {
  if (Platform.OS !== "ios") return null;
  try {
    const mod = requireNativeModule<{ isSupported: boolean }>("DistortionWave");
    if (!mod.isSupported) return null;
    return requireNativeView<DistortionWaveProps>("DistortionWave");
  } catch {
    return null;
  }
}

/** Null where the wave can't run (not iOS 17+, or the module isn't in this build). */
export const DistortionWaveView = load();
