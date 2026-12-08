import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// One task invitation. The sender is the hero: a large pixel avatar and name on
// the top row, with compact accept / ignore icon controls on the right. Below,
// the event detail pairs the locked shared frame with title, time/place and the
// lock explanation. Purely presentational; the caller owns the invite data.
import { Check, Clock, MapPin, X } from "phosphor-react-native";
import { useMemo } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { frame } from "@/src/ui/frame";
import { PressScale } from "@/src/ui/motion";
import { LockedFrameTile } from "./LockedFrameTile";
import { pixelPortrait, type TaskInvite } from "./taskInvites";

const LOCK_NOTE = "İkiniz de bitirince ortak kareniz açılır.";

type Props = {
  invite: TaskInvite;
  onAccept: () => void;
  onDecline: () => void;
};

export function TaskInviteCard({ invite, onAccept, onDecline }: Props) {
  useUiLanguage();
  const { from, title, when, place, note } = invite;
  const portrait = useMemo(() => pixelPortrait(from.avatar), [from.avatar]);
  const summary = [title, when, place, note, uiText(LOCK_NOTE)].filter(Boolean).join(". ");

  return (
    <View style={s.card}>
      <View style={s.top}>
        <View
          accessible
          accessibilityRole="header"
          accessibilityLabel={uiText("{{v1}} seni bir göreve davet ediyor", [from.name])}
          style={s.sender}
        >
          <Image source={{ uri: portrait }} accessible={false} style={s.avatar} />
          <Text style={s.name} numberOfLines={2} maxFontSizeMultiplier={1.6}>
            {from.name}
          </Text>
        </View>
        <View style={s.controls}>
          <PressScale
            accessibilityLabel={uiText("{{v1}} davetini yok say: {{v2}}", [from.name, title])}
            onPress={onDecline}
            style={[s.control, s.ignore]}
            hitSlop={0}
            scale={0.92}
          >
            <X size={20} weight="bold" color={frame.muted} />
          </PressScale>
          <PressScale
            accessibilityLabel={uiText("{{v1}} davetini kabul et: {{v2}}", [from.name, title])}
            onPress={onAccept}
            style={[s.control, s.accept]}
            hitSlop={0}
            scale={0.92}
            feedback="light"
          >
            <Check size={22} weight="bold" color={frame.accent} />
          </PressScale>
        </View>
      </View>

      <View accessible accessibilityLabel={summary} style={s.event}>
        <View style={s.tile}>
          <LockedFrameTile count={0} />
        </View>
        <View style={s.eventText}>
          <Text style={s.title} numberOfLines={3}>{title}</Text>
          <View style={s.metaRow}>
            <View style={s.metaItem}>
              <Clock size={14} color={frame.muted} />
              <Text style={s.metaText}>{when}</Text>
            </View>
            {place ? (
              <View style={s.metaItem}>
                <MapPin size={14} color={frame.muted} />
                <Text style={s.metaText} numberOfLines={2}>{place}</Text>
              </View>
            ) : null}
          </View>
          <Text style={s.lockNote}>{uiText(LOCK_NOTE)}</Text>
        </View>
      </View>
    </View>
  );
}

// Tile fits the 32×36 pixel lock, 10px gap and ~12px footprints with padding.
const TILE_W = 68;
const TILE_H = 80;
const CONTROL = 44;

const s = StyleSheet.create({
  card: {
    borderRadius: frame.radiusInner + 4,
    backgroundColor: frame.paper,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 14,
    gap: 14,
  },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  sender: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, minWidth: 0 },
  avatar: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: frame.inset,
    borderWidth: 2, borderColor: frame.paperRaised,
  },
  name: { flex: 1, color: frame.ink, fontSize: 22, fontWeight: "700", letterSpacing: -0.5 },
  controls: { flexDirection: "row", gap: 8 },
  control: {
    width: CONTROL, height: CONTROL, borderRadius: CONTROL / 2,
    alignItems: "center", justifyContent: "center",
  },
  ignore: { backgroundColor: frame.insetSoft },
  accept: { backgroundColor: frame.ink },
  event: {
    flexDirection: "row", alignItems: "flex-start", gap: 12,
    padding: 10, borderRadius: frame.radiusInner - 6, backgroundColor: frame.paperRaised,
  },
  tile: {
    width: TILE_W, height: TILE_H, borderRadius: 12, overflow: "hidden",
    backgroundColor: frame.canvasRaised,
  },
  eventText: { flex: 1, gap: 4, minWidth: 0 },
  title: { color: frame.ink, fontSize: 17, fontWeight: "700", letterSpacing: -0.3 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", columnGap: 10, rowGap: 2 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 },
  metaText: { color: frame.muted, fontSize: 13.5, fontWeight: "500", flexShrink: 1 },
  lockNote: { color: frame.inkSoft, fontSize: 12.5, fontWeight: "500", marginTop: 2 },
});
