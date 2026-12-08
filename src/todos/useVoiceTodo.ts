// State for the /todo/voice screen: on-device dictation through modules/crushdot-speech.
//
// The editable text is `base` (committed: earlier sessions and the user's own edits)
// plus `live` (the current session's partial result, which the recognizer re-sends in
// full each time). A final result moves `live` into `base` exactly once. If the user
// edits while recording, the session is detached first: the text they were looking at
// becomes `base`, and any late result from that session is ignored. That way nothing
// is lost and nothing is appended twice.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState } from "react-native";
import {
  speech,
  type SpeechEndReason,
  type SpeechLocale,
  type SpeechPermissions,
} from "@/modules/crushdot-speech";

export type VoicePhase = "idle" | "requesting" | "listening" | "stopping";
/** Reasons the microphone can't be used at all on this screen. */
export type VoiceBlock = "unsupported" | "denied" | "restricted";
/** One-off messages after a session ends early. */
export type VoiceNotice = "noSpeech" | "interrupted" | "background" | "unavailable" | "failed";

export const MAX_VOICE_TODO_LENGTH = 240;
let latestSessionId = 0;

export function joinTranscript(base: string, addition: string): string {
  const next = addition.trim();
  if (!next) return base;
  const head = base.replace(/\s+$/, "");
  return (head ? `${head} ${next}` : next).slice(0, MAX_VOICE_TODO_LENGTH);
}

function blockFrom(permissions: SpeechPermissions): VoiceBlock | null {
  if (permissions.speech === "restricted" || permissions.microphone === "restricted") return "restricted";
  if (permissions.speech === "denied" || permissions.microphone === "denied") return "denied";
  return null;
}

function noticeFrom(reason: SpeechEndReason): VoiceNotice | null {
  switch (reason) {
    case "noSpeech":
    case "interrupted":
    case "background":
      return reason;
    case "error":
      return "failed";
    default:
      return null;
  }
}

function readSupport(locale: SpeechLocale): boolean {
  try {
    if (speech?.isSupportedForLocale && speech.startForLocale && speech.requestPermissionsForLocale) {
      return speech.isSupportedForLocale(locale);
    }
    return locale === "tr-TR" && (speech?.isSupported() ?? false);
  } catch {
    return false;
  }
}

function readBlock(supported: boolean): VoiceBlock | null {
  if (!supported || !speech) return "unsupported";
  try {
    return blockFrom(speech.permissionStatus());
  } catch {
    return "unsupported";
  }
}

export function useVoiceTodo() {
  // Support and current permission are read without prompting; prompts only happen on start().
  const { i18n } = useTranslation();
  const locale: SpeechLocale = (i18n.resolvedLanguage ?? i18n.language).startsWith("en") ? "en-US" : "tr-TR";
  const supported = useMemo(() => readSupport(locale), [locale]);
  const previousLocale = useRef(locale);
  const [block, setBlock] = useState<VoiceBlock | null>(() => readBlock(supported));
  const [phase, setPhaseState] = useState<VoicePhase>("idle");
  const [notice, setNotice] = useState<VoiceNotice | null>(null);
  const [base, setBase] = useState("");
  const [live, setLiveState] = useState("");

  const phaseRef = useRef<VoicePhase>("idle");
  const liveRef = useRef("");
  /** Session whose events we accept; null when none. */
  const sessionRef = useRef<number | null>(null);
  /** Bumped by every start, detach and unmount; a pending start checks it after each await. */
  const tokenRef = useRef(0);
  const mountedRef = useRef(true);

  const setPhase = useCallback((next: VoicePhase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const setLive = useCallback((next: string) => {
    liveRef.current = next;
    setLiveState(next);
  }, []);

  const commitLive = useCallback(() => {
    const pending = liveRef.current;
    setLive("");
    if (pending) setBase((current) => joinTranscript(current, pending));
  }, [setLive]);

  useEffect(() => {
    mountedRef.current = true;
    if (previousLocale.current !== locale) {
      previousLocale.current = locale;
      commitLive();
      setPhase("idle");
      setBlock(readBlock(supported));
      setNotice(null);
    }
    const native = speech;
    if (!native || !supported) return;

    const results = native.addListener("onResult", (event) => {
      if (event.sessionId !== sessionRef.current) return;
      setLive(event.text);
      if (event.isFinal) commitLive();
    });
    const ends = native.addListener("onEnd", (event) => {
      if (event.sessionId !== sessionRef.current) return;
      sessionRef.current = null;
      commitLive();
      setPhase("idle");
      setNotice(noticeFrom(event.reason));
    });
    // The user may change access in Settings and come back.
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") setBlock(readBlock(true));
      if (state === "background" && phaseRef.current === "requesting") {
        tokenRef.current += 1;
        const id = sessionRef.current;
        sessionRef.current = null;
        if (id !== null) native.cancel(id).catch(() => {});
        setPhase("idle");
      }
    });

    return () => {
      mountedRef.current = false;
      tokenRef.current += 1;
      const id = sessionRef.current;
      sessionRef.current = null;
      if (id !== null) native.cancel(id).catch(() => {});
      results.remove();
      ends.remove();
      appState.remove();
    };
  }, [commitLive, locale, setLive, setPhase, supported]);

  /** Stops listening to the current session (or pending start) without losing visible text. */
  const detach = useCallback(() => {
    tokenRef.current += 1;
    const id = sessionRef.current;
    sessionRef.current = null;
    if (id !== null) speech?.cancel(id).catch(() => {});
    if (phaseRef.current !== "idle") setPhase("idle");
  }, [setPhase]);

  const start = useCallback(async () => {
    const native = speech;
    if (!native || !supported || phaseRef.current !== "idle") return;
    const token = ++latestSessionId;
    tokenRef.current = token;
    sessionRef.current = token;
    const stale = () => token !== tokenRef.current || !mountedRef.current;
    setNotice(null);
    setPhase("requesting");
    try {
      let permissions = native.permissionStatus();
      if (permissions.speech !== "granted" || permissions.microphone !== "granted") {
        permissions = native.requestPermissionsForLocale
          ? await native.requestPermissionsForLocale(token, locale) : await native.requestPermissions(token);
      }
      if (stale()) return;
      const blocked = blockFrom(permissions);
      setBlock(blocked);
      if (blocked || permissions.speech !== "granted" || permissions.microphone !== "granted") {
        setPhase("idle");
        return;
      }

      // Accept events for this id from the moment native starts, before start() resolves.
      sessionRef.current = token;
      const result = native.startForLocale ? await native.startForLocale(token, locale) : await native.start(token);
      if (stale()) {
        if (result.sessionId !== undefined) native.cancel(result.sessionId).catch(() => {});
        return;
      }
      if (result.error) {
        sessionRef.current = null;
        setPhase("idle");
        if (result.error === "unsupported") setBlock("unsupported");
        else if (result.error === "permission") setBlock(readBlock(true) ?? "denied");
        else setNotice(result.error === "unavailable" ? "unavailable" : "failed");
        return;
      }
      // The session may already have ended (e.g. instant error) before start() resolved.
      if (sessionRef.current === token) setPhase("listening");
    } catch {
      if (stale()) return;
      sessionRef.current = null;
      setPhase("idle");
      setNotice("failed");
    }
  }, [locale, setPhase, supported]);

  const stop = useCallback(() => {
    const id = sessionRef.current;
    if (id === null || phaseRef.current !== "listening") return;
    setPhase("stopping");
    speech?.stop(id).catch(() => {
      if (sessionRef.current !== id) return;
      sessionRef.current = null;
      commitLive();
      setPhase("idle");
    });
  }, [commitLive, setPhase]);

  /** User typing. While recording, keep exactly what they see and drop the session. */
  const setText = useCallback(
    (next: string) => {
      if (phaseRef.current !== "idle") detach();
      setLive("");
      setBase(next.slice(0, MAX_VOICE_TODO_LENGTH));
    },
    [detach, setLive],
  );

  /** Ends any session and returns the text currently on screen, for an explicit save. */
  const takeText = useCallback(() => {
    const visible = joinTranscript(base, liveRef.current);
    detach();
    setLive("");
    setBase(visible);
    return visible.trim();
  }, [base, detach, setLive]);

  return {
    supported,
    block,
    phase,
    notice,
    text: joinTranscript(base, live),
    setText,
    start,
    stop,
    detach,
    takeText,
    dismissNotice: () => setNotice(null),
  };
}
