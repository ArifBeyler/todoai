import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// The same safety controls remain reachable on an incoming/outgoing request
// or accepted friend, even when the map token has expired.
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { PillButton, frame } from "@/src/ui/frame";
import { useIntroAction, type IntroAction, type Reason, type Target } from "./introductions";

const REASONS: Record<Reason, string> = {
  get harassment() { return uiText("Taciz veya tehdit"); }, get fake() { return uiText("Sahte profil"); }, get underage() { return uiText("18 yaşından küçük"); }, get other() { return uiText("Diğer"); },
};

type Props = {
  name: string;
  target: Target;
  primary?: { label: string; action: IntroAction };
  secondary?: { label: string; action: IntroAction };
  status?: string;
  onDone?: (action: IntroAction) => void;
  /** Start on the block/report menu (a sheet opened for safety only). */
  startOpen?: boolean;
  onClose?: () => void;
};

export function IntroControls({ name, target, primary, secondary, status, onDone, startOpen, onClose }: Props) {
  useUiLanguage();
  const [mode, setMode] = useState<"closed" | "menu" | "block" | "report">(startOpen ? "menu" : "closed");
  const [reason, setReason] = useState<Reason | undefined>();
  const controls = useIntroAction(target, (action) => {
    setMode("closed");
    onDone?.(action);
  });
  const change = (next: typeof mode) => { controls.reset(); setReason(undefined); setMode(next); };
  return (
    <View style={s.controls}>
      {mode === "closed" ? (
        <>
          {status ? <Text style={s.status} accessibilityLiveRegion="polite">{status}</Text> : null}
          {primary ? <PillButton label={primary.label} loading={controls.busy} onPress={() => void controls.run(primary.action)} /> : null}
          {secondary ? <PillButton tone="light" label={secondary.label} disabled={controls.busy} onPress={() => void controls.run(secondary.action)} /> : null}
          <Pressable accessibilityRole="button" accessibilityLabel={name + " " + uiText("için güvenlik seçenekleri")}
            disabled={controls.busy} style={s.link} onPress={() => change("menu")}>
            <Text style={s.linkText}>{uiText("Güvenlik seçenekleri")}</Text>
          </Pressable>
        </>
      ) : mode === "menu" ? (
        <>
          <PillButton label={uiText("Kişiyi engelle")} tone="light" onPress={() => change("block")} />
          <PillButton label={uiText("Kişiyi bildir")} tone="light" onPress={() => change("report")} />
        </>
      ) : (
        <>
          <Text style={s.title}>{mode === "block" ? uiText("{{v1}} engellensin mi?", [name]) : uiText("Bu kişiyi neden bildiriyorsun?")}</Text>
          <Text style={s.body}>{mode === "block" ?
            uiText("Birbirinizi haritada görmezsiniz. Aranızdaki istek veya arkadaşlık sona erer.") :
            uiText("Bildirimin incelenmek üzere iletilir. Bu kişi aynı zamanda engellenir.")}</Text>
          {mode === "report" ? <View style={s.reasons}>
            {(Object.keys(REASONS) as Reason[]).map((key) => (
              <Pressable key={key} accessibilityRole="radio" accessibilityState={{ checked: reason === key }}
                disabled={controls.busy} style={[s.reason, reason === key && s.selected]}
                onPress={() => setReason(key)}>
                <Text style={[s.reasonText, reason === key && s.selectedText]}>{REASONS[key]}</Text>
              </Pressable>
            ))}
          </View> : null}
          <PillButton tone="danger" label={mode === "block" ? uiText("Engellemeyi onayla") : uiText("Bildir ve engelle")}
            loading={controls.busy} disabled={mode === "report" && !reason}
            onPress={() => void controls.run(mode, reason)} />
        </>
      )}
      {mode !== "closed" ? <PillButton label={uiText("Vazgeç")} tone="light" disabled={controls.busy}
        onPress={() => { if (startOpen && mode === "menu") onClose?.(); else change(startOpen ? "menu" : "closed"); }} /> : null}
      {controls.error ? <Text accessibilityLiveRegion="polite" style={s.error}>{controls.error}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  controls: { gap: 6, paddingVertical: 4 },
  title: { color: frame.ink, fontSize: 16, fontWeight: "700" },
  body: { color: frame.muted, fontSize: 14, lineHeight: 19 },
  status: { color: frame.ink, fontSize: 15, fontWeight: "700", textAlign: "center" },
  link: { minHeight: 44, justifyContent: "center", alignItems: "center" },
  linkText: { color: frame.muted, fontSize: 14, fontWeight: "600" },
  reasons: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  reason: { minHeight: 44, justifyContent: "center", borderWidth: 1, borderColor: frame.line, paddingHorizontal: 12, borderRadius: 24 },
  selected: { backgroundColor: frame.ink },
  reasonText: { color: frame.ink, fontSize: 14, fontWeight: "600" },
  selectedText: { color: "white" },
  error: { color: frame.danger, fontSize: 14 },
});
