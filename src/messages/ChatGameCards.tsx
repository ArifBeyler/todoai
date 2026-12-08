import { useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Animated from "react-native-reanimated";
import {
  ArrowUpRight,
  Check,
  Detective,
  GameController,
  IdentificationCard,
  Lightning,
  PaperPlaneTilt,
  Trophy,
  X,
} from "phosphor-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { sheetEnter } from "@/src/ui/dmMotion";
import { uiText } from "@/src/i18n/uiCopy";
import { frame, PillButton } from "@/src/ui/frame";
import { gameRooms, type RoomGame } from "@/src/games/roomInvite";
import type { ChatInvite } from "./gameInvites";

const games = {
  who: {
    icon: IdentificationCard,
    color: frame.accent,
    caption: "2 kişi · 6 tur",
  },
  truth: { icon: Lightning, color: "#FAC7AB", caption: "2 kişi · 6 tur" },
  cups: { icon: Trophy, color: frame.paper, caption: "2 kişi · 10 bardak" },
  odd: { icon: Detective, color: "#DBD6F2", caption: "3–6 kişi" },
} as const;

export function ChatGamePicker({
  name,
  busy,
  error,
  close,
  send,
}: {
  name: string;
  busy: boolean;
  error: string;
  close: () => void;
  send: (game: RoomGame) => void;
}) {
  const [game, setGame] = useState<RoomGame>("who");
  const insets = useSafeAreaInsets();
  const { height, width, fontScale } = useWindowDimensions();
  const wide = width >= 340 && fontScale < 1.5;
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!busy) close();
      }}
    >
      <View style={s.scrim}>
        <Pressable
          accessible={false}
          disabled={busy}
          onPress={close}
          style={StyleSheet.absoluteFill}
        />
        <Animated.View
          accessibilityViewIsModal
          entering={sheetEnter}
          style={[
            s.sheet,
            {
              maxHeight: height - insets.top - 12,
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          <View style={s.headingRow}>
            <View style={s.headingText}>
              <Text style={s.eyebrow}>{uiText("Mola")}</Text>
              <Text accessibilityRole="header" style={s.heading}>
                {uiText("Oyun daveti")}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={uiText("Kapat")}
              disabled={busy}
              onPress={close}
              style={s.close}
            >
              <X color={frame.onCanvas} size={20} />
            </Pressable>
          </View>
          <ScrollView bounces={false} contentContainerStyle={s.grid}>
            {(Object.keys(games) as RoomGame[]).map((key) => {
              const item = games[key],
                Icon = item.icon,
                selected = game === key;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected, disabled: busy }}
                  disabled={busy}
                  onPress={() => setGame(key)}
                  style={({ pressed }) => [
                    s.tile,
                    {
                      width: wide ? "48%" : "100%",
                      backgroundColor: selected
                        ? item.color
                        : frame.canvasRaised,
                      borderColor: selected ? item.color : frame.glassLine,
                      opacity: pressed ? 0.84 : 1,
                    },
                  ]}
                >
                  <View style={s.row}>
                    <Icon
                      color={selected ? frame.ink : item.color}
                      size={26}
                      weight="duotone"
                    />
                    {selected && (
                      <Check size={18} color={frame.ink} weight="bold" />
                    )}
                  </View>
                  <Text
                    style={[
                      s.tileTitle,
                      { color: selected ? frame.ink : frame.onCanvas },
                    ]}
                  >
                    {uiText(gameRooms[key].title)}
                  </Text>
                  <Text
                    style={{
                      color: selected ? frame.inkSoft : frame.onCanvasMuted,
                    }}
                  >
                    {uiText(item.caption)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {!!error && (
            <Text accessibilityRole="alert" style={s.fail}>
              {error}
            </Text>
          )}
          <PillButton
            label={uiText("{{v1}} için davet gönder", [name])}
            tone="light"
            style={{ backgroundColor: frame.accent }}
            icon={PaperPlaneTilt}
            loading={busy}
            onPress={() => send(game)}
          />
        </Animated.View>
      </View>
    </Modal>
  );
}

export function ChatGameTicket({
  invite,
  mine,
  time,
  onOpen,
}: {
  invite: ChatInvite;
  mine: boolean;
  time: string;
  onOpen: () => void;
}) {
  const item = games[invite.game],
    Icon = item.icon;
  const enabled = invite.state === "member" || invite.state === "open";
  const label =
    invite.state === "ended"
      ? "Oyun sona erdi"
      : invite.state === "full"
        ? "Oda dolu"
        : invite.state === "member"
          ? "Odaya dön"
          : "Oyuna katıl";
  return (
    <View style={[s.ticket, { alignSelf: mine ? "flex-end" : "flex-start" }]}>
      <View style={[s.ticketFace, { backgroundColor: item.color }]}>
        <View pointerEvents="none" style={s.slash} />
        <View style={s.row}>
          <View style={s.seal}>
            <Icon weight="duotone" size={25} color={item.color} />
          </View>
          <Text style={s.stamp}>{uiText(item.caption)}</Text>
        </View>
        <Text style={s.ticketTitle}>
          {uiText(gameRooms[invite.game].title)}
        </Text>
      </View>
      <View style={s.stub}>
        <View style={s.footer}>
          <GameController size={17} color={frame.onCanvasMuted} />
          <Text style={s.time}>{time}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !enabled }}
          disabled={!enabled}
          onPress={onOpen}
          style={({ pressed }) => [s.cta, { opacity: pressed ? 0.72 : 1 }]}
        >
          <Text style={[s.ctaText, !enabled && { color: frame.onCanvasMuted }]}>
            {uiText(label)}
          </Text>
          {enabled && <ArrowUpRight size={19} color={frame.accent} />}
        </Pressable>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  scrim: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(8,10,14,0.62)",
  },
  sheet: {
    backgroundColor: frame.canvas,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    padding: 20,
    gap: 16,
    borderWidth: 1,
    borderColor: frame.lineOnCanvas,
  },
  headingRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  headingText: { flex: 1 },
  eyebrow: { fontSize: 13, fontWeight: "800", color: frame.accent },
  heading: {
    fontSize: 29,
    fontWeight: "800",
    color: frame.onCanvas,
    letterSpacing: -1,
  },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.canvasRaised,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
  },
  tile: {
    borderRadius: 20,
    padding: 14,
    gap: 7,
    borderWidth: 1,
    justifyContent: "space-between",
  },
  tileTitle: { fontSize: 18, fontWeight: "800", letterSpacing: -0.5 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  fail: { color: "#F4B5A9", fontSize: 15 },
  ticket: {
    width: "84%",
    maxWidth: 340,
    borderRadius: 22,
    backgroundColor: frame.canvasRaised,
    shadowColor: frame.ink,
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 7,
    elevation: 3,
  },
  ticketFace: {
    padding: 17,
    gap: 15,
    overflow: "hidden",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
  },
  slash: {
    position: "absolute",
    width: 24,
    height: 300,
    right: 40,
    top: -70,
    transform: [{ rotate: "35deg" }],
    backgroundColor: "rgba(0,0,0,0.06)",
  },
  seal: { padding: 8, borderRadius: 13, backgroundColor: frame.ink },
  stamp: {
    fontSize: 13,
    fontWeight: "700",
    color: frame.inkSoft,
    flexShrink: 1,
  },
  ticketTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: frame.ink,
    letterSpacing: -1,
  },
  stub: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    flexWrap: "wrap",
  },
  footer: { flexDirection: "row", alignItems: "center", gap: 6 },
  time: { color: frame.onCanvasMuted, fontSize: 12 },
  cta: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 5,
  },
  ctaText: { color: frame.accent, fontWeight: "700", fontSize: 15 },
});
