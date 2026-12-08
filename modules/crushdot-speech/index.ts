// JS interface for the local CrushdotSpeech module (iOS only, on-device Turkish or English dictation).
// On other platforms, or when the native module is missing from the build, `speech` is
// null so callers never touch the microphone or speech APIs.
import { requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";

export type SpeechLocale = "tr-TR" | "en-US";
export type SpeechPermission = "granted" | "denied" | "restricted" | "undetermined";

export type SpeechPermissions = {
  speech: SpeechPermission;
  microphone: SpeechPermission;
};

export type SpeechStartResult =
  | { sessionId: number; error?: undefined }
  | { error: "unsupported" | "permission" | "unavailable" | "audio"; sessionId?: undefined };

export type SpeechResultEvent = { sessionId: number; text: string; isFinal: boolean };

/**
 * Why a session ended. `final`/`stopped` are normal; `interrupted` (call, Siri, route
 * change), `background`, `noSpeech`, `error`, `cancelled`, `replaced` are the rest.
 */
export type SpeechEndReason =
  | "final"
  | "stopped"
  | "interrupted"
  | "background"
  | "noSpeech"
  | "error"
  | "cancelled"
  | "replaced";

export type SpeechEndEvent = { sessionId: number; reason: SpeechEndReason };

type Subscription = { remove(): void };

export type CrushdotSpeech = {
  // Builds before the locale-aware module retain the Turkish-only entry points.
  isSupportedForLocale?(locale: SpeechLocale): boolean;
  requestPermissionsForLocale?(sessionId: number, locale: SpeechLocale): Promise<SpeechPermissions>;
  startForLocale?(sessionId: number, locale: SpeechLocale): Promise<SpeechStartResult>;
  isSupported(): boolean;
  permissionStatus(): SpeechPermissions;
  requestPermissions(sessionId: number): Promise<SpeechPermissions>;
  start(sessionId: number): Promise<SpeechStartResult>;
  /** No-op unless `sessionId` is the running session. */
  stop(sessionId: number): Promise<void>;
  /** No-op unless `sessionId` is the running session. */
  cancel(sessionId: number): Promise<void>;
  addListener(event: "onResult", listener: (event: SpeechResultEvent) => void): Subscription;
  addListener(event: "onEnd", listener: (event: SpeechEndEvent) => void): Subscription;
};

export const speech: CrushdotSpeech | null =
  Platform.OS === "ios" ? requireOptionalNativeModule<CrushdotSpeech>("CrushdotSpeech") : null;
