import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Sender UI for widget gifts: pick one of the textless pilot pictures and send
// it to one peer's widget. Used inline in Planlarım (completed plan) and as a
// sheet from a friend's chat. Eligibility and consent are decided server-side;
// this only shows the answer.
import { CheckCircle, Gift, X } from "phosphor-react-native";
import { useState } from "react";
import { Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { frame, IconButton, PillButton, Row } from "@/src/ui/frame";
import { haptic } from "@/src/ui/motion";
import {
  GIFT_PRESETS, useSendWidgetGift, useWidgetGiftOptIn, type GiftPreset, type GiftTarget,
} from "./widgetGifts";

export function WidgetGiftPanel({ target, peerName }: { target: GiftTarget; peerName: string }) {
  useUiLanguage();
  const [preset, setPreset] = useState<GiftPreset>(GIFT_PRESETS[0].key);
  const [sent, setSent] = useState<GiftPreset | null>(null);
  const gift = useSendWidgetGift();

  const send = async () => {
    if (await gift.send(target, preset)) {
      haptic("success");
      setSent(preset);
    }
  };

  return (
    <View style={s.panel}>
      <View style={s.head}>
        <Gift size={17} color={frame.ink} weight="bold" />
        <Text accessibilityRole="header" style={s.title}>{uiText("Widget hediyesi")}</Text>
      </View>
      <Text style={s.caption}>{uiText("Bir kare seç,") + " "}{peerName}{" " + uiText("ana ekranındaki widget’ta görsün.")}</Text>
      <View style={s.presets} accessibilityRole="radiogroup">
        {GIFT_PRESETS.map((p) => {
          const on = p.key === preset;
          return (
            <Pressable key={p.key} accessibilityRole="radio" accessibilityState={{ selected: on }}
              accessibilityLabel={p.label}
              onPress={() => { haptic("select"); setPreset(p.key); setSent(null); gift.reset(); }}
              style={[s.preset, on && s.presetOn]}>
              <View style={s.image}><Image source={p.source} style={s.presetImage} resizeMode="cover" accessible={false} /></View>
              <Text style={[s.label, on && s.labelOn]} numberOfLines={1}>{p.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {gift.error && <Text accessibilityRole="alert" style={s.error}>{gift.error}</Text>}
      {sent === preset ? (
        <View style={s.done} accessibilityLiveRegion="polite">
          <CheckCircle size={17} color={frame.success} weight="fill" />
          <Text style={s.doneText}>{uiText("Kare gönderildi.")}</Text>
        </View>
      ) : (
        <PillButton label={uiText("Widget’a gönder")} icon={Gift} loading={gift.sending} onPress={send} />
      )}
      <Text style={s.note}>{uiText("Yalnızca widget hediyelerini açan kişilere ulaşır. Ayarlar › Gizlilik’ten yönetilir.")}</Text>
    </View>
  );
}

/** The panel in a native page sheet (friend chat). */
export function WidgetGiftSheet({ visible, onClose, target, peerName }: {
  visible: boolean; onClose: () => void; target: GiftTarget; peerName: string;
}) {
  useUiLanguage();
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : undefined}>
      <View style={s.sheet}>
        <View style={s.sheetBar}>
          <Text style={s.sheetTitle}>{peerName}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={uiText("Kapat")} onPress={onClose} style={s.close}>
            <X size={19} weight="bold" color={frame.ink} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={s.sheetBody}>
          <WidgetGiftPanel target={target} peerName={peerName} />
        </ScrollView>
      </View>
    </Modal>
  );
}

/**
 * Recipient consent row (Ayarlar › Gizlilik). Server-side and off by default;
 * hidden for guests and builds without a backend.
 */
export function WidgetGiftSetting({ last }: { last?: boolean }) {
  useUiLanguage();
  const optIn = useWidgetGiftOptIn();
  if (!optIn.available) return null;
  return (
    <Row
      icon={Gift}
      label={uiText("Widget hediyeleri")}
      detail={optIn.error ?? uiText("Arkadaşların ve birlikte etkinlik yaptığın kişiler widget’ına kare gönderebilir")}
      trailing={
        <Switch
          accessibilityLabel={uiText("Widget hediyeleri")}
          value={optIn.value}
          disabled={optIn.loading || optIn.saving}
          onValueChange={(v) => { haptic("select"); optIn.set(v); }}
          trackColor={{ true: frame.accentDeep, false: TRACK_OFF }}
          thumbColor={optIn.value ? frame.accent : "#FFFFFF"}
          ios_backgroundColor={TRACK_OFF}
          {...({ activeThumbColor: frame.accent } as object)}
        />
      }
      last={last}
    />
  );
}
const TRACK_OFF = "#D3D2CF";

/** Header button that opens the sheet. */
export function WidgetGiftButton({ target, peerName }: { target: GiftTarget; peerName: string }) {
  useUiLanguage();
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton icon={Gift} label={uiText("Widget hediyesi gönder")} onPress={() => setOpen(true)} />
      <WidgetGiftSheet visible={open} onClose={() => setOpen(false)} target={target} peerName={peerName} />
    </>
  );
}

const s = StyleSheet.create({
  panel: { gap: 10 },
  head: { flexDirection: "row", alignItems: "center", gap: 6 },
  title: { color: frame.ink, fontSize: 16, fontWeight: "800" },
  caption: { color: frame.muted, fontSize: 13, lineHeight: 17 },
  presets: { flexDirection: "row", gap: 10 },
  preset: {
    flex: 1, minWidth: 0, borderRadius: 16, padding: 5, gap: 5, borderWidth: 2, borderColor: "transparent",
    backgroundColor: frame.paperRaised,
  },
  presetOn: { borderColor: frame.ink },
  pressed: { opacity: 0.7 },
  presetImage: { width: "100%", height: "100%" },
  image: { height: 112, overflow: "hidden", borderRadius: 12, backgroundColor: frame.canvasRaised },
  label: { color: frame.muted, fontSize: 13, fontWeight: "600", textAlign: "center", paddingBottom: 3 },
  labelOn: { color: frame.ink, fontWeight: "800" },
  error: { color: frame.danger, fontSize: 13 },
  done: {
    flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 12,
    borderRadius: 14, backgroundColor: frame.successSoft,
  },
  doneText: { flex: 1, color: frame.ink, fontSize: 13, lineHeight: 17, fontWeight: "600" },
  note: { color: frame.faint, fontSize: 12, lineHeight: 16 },
  sheet: { flex: 1, backgroundColor: frame.paper },
  sheetBar: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4,
  },
  sheetTitle: { color: frame.ink, fontSize: 17, fontWeight: "800" },
  close: {
    width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center",
    backgroundColor: frame.insetSoft,
  },
  sheetBody: { padding: 16, paddingBottom: 40 },
});
