import { InboxPeople } from "@/src/messages/InboxPeople";
import { ThreadLink } from "@/src/messages/ThreadMotion";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { DirectInbox } from "@/src/messages/DirectInbox";
import { backendEnabled } from "@/src/services/supabase";
import { RequestInbox } from "@/src/social/RequestInbox";
import { router } from "expo-router";
import { Check, Checks, Heart, MapPin, UserPlus } from "phosphor-react-native";
import { Image, StyleSheet, Text, View } from "react-native";
import { previewText, timeLabel, useInbox } from "@/src/messages/conversations";
import {
  CanvasChip,
  frame,
  FrameScreen,
  Paper,
  TAB_SCROLL_PADDING,
} from "@/src/ui/frame";

export default function MessagesScreen() {
  useUiLanguage();
  return backendEnabled ? <DirectInbox /> : <PilotInbox />;
}

function PilotInbox() {
  useUiLanguage();
  const data = useInbox();
  const unread = data.filter((c) => c.unread).length;

  return (
    <FrameScreen
      title={uiText("Mesajlar")}
      bottomPadding={TAB_SCROLL_PADDING}
      right={
        <CanvasChip
          label={uiText("Harita")}
          icon={MapPin}
          onPress={() => router.navigate({ pathname: "/(tabs)/explore", params: { view: "map" } })}
        />
      }
    >
      <InboxPeople people={data.map(({ person }) => person)} />
      <RequestInbox />
      <Paper
        title={uiText("Sohbetler")}
        trailing={
          <Text style={s.badge}>{unread ? uiText("{{v1}} yeni", [unread]) : ""}</Text>
        }
      >
        {!data.length ? (
          <View style={s.noteRow}>
            <View style={s.noteIcon}>
              <UserPlus size={18} color={frame.ink} />
            </View>
            <Text style={s.note}>{uiText("Henüz sohbetin yok.")}{" "}
              <Text style={s.retry} onPress={() => router.push("/invite")} accessibilityRole="link">{uiText("Arkadaşını davet et")}</Text>
            </Text>
          </View>
        ) : (
          <View style={s.list}>
            {data.map((c, i) => {
              const last = c.last;
              return (
                <ThreadLink
                  peer={c.person.id}
                  key={c.person.id}
                  accessibilityRole="button"
                  accessibilityLabel={
                    c.person.name +
                    (c.unread ? uiText(", okunmamış mesaj") : "") +
                    ": " +
                    previewText(last)
                  }
                >
                  {({ pressed }) => (
                    <View
                      style={[
                        s.row,
                        i < data.length - 1 && s.rowLine,
                        pressed && { opacity: 0.6 },
                      ]}
                    >
                      <Image source={c.person.image} style={s.avatar} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={s.rowTop}>
                          <Text style={s.name}>{c.person.name}</Text>
                          {c.person.partner ? (
                            <Heart size={12} weight="fill" color="#E0607E" />
                          ) : null}
                          <Text numberOfLines={1} style={s.area}>· {c.person.sub}</Text>
                          <Text style={s.time}>{last ? timeLabel(last.at) : ""}</Text>
                        </View>
                        <View style={s.previewRow}>
                          {last?.from === "me" ? (
                            last.seenAt ? (
                              <Checks size={14} color="#3D8B5A" weight="bold" />
                            ) : (
                              <Check size={14} color={frame.faint} weight="bold" />
                            )
                          ) : null}
                          <Text
                            numberOfLines={1}
                            style={[s.preview, c.unread && s.previewOn]}
                          >
                            {previewText(last)}
                          </Text>
                        </View>
                      </View>
                      {c.unread ? <View style={s.dot} /> : null}
                    </View>
                  )}
                </ThreadLink>
              );
            })}
          </View>
        )}
      </Paper>

    </FrameScreen>
  );
}

const s = StyleSheet.create({
  previewRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  badge: { fontSize: 15, color: "#595B60", fontVariant: ["tabular-nums"] },
  list: {
    backgroundColor: frame.paperRaised,
    borderRadius: frame.radiusInner,
    borderWidth: 1,
    borderColor: frame.line,
    paddingHorizontal: 12,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  rowLine: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(0,0,0,0.12)",
  },
  rowTop: { flexDirection: "row", alignItems: "baseline", gap: 4 },
  avatar: { width: 50, height: 50, borderRadius: 16, backgroundColor: "#C2D2C5" },
  name: { fontSize: 16, fontWeight: "700", color: frame.ink },
  area: { fontSize: 13, color: frame.muted, flex: 1 },
  time: { fontSize: 12, color: frame.faint, fontVariant: ["tabular-nums"] },
  preview: { flex: 1, fontSize: 14, color: frame.muted },
  previewOn: { color: frame.ink, fontWeight: "600" },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: frame.ink },
  muted: { color: frame.muted, fontSize: 14 },
  retry: { color: frame.ink, fontWeight: "700", fontSize: 15 },
  noteRow: { flexDirection: "row", gap: 12, alignItems: "center" },
  noteIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: frame.insetSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  note: { flex: 1, fontSize: 14, lineHeight: 20, color: frame.inkSoft },
});
