import { router } from "expo-router";
import { Check, Checks, Heart, MapPin, UserPlus } from "phosphor-react-native";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { previewText, timeLabel, useInbox } from "@/src/messages/conversations";
import {
  CanvasChip,
  frame,
  FrameScreen,
  Paper,
  TAB_SCROLL_PADDING,
} from "@/src/ui/frame";

export default function MessagesScreen() {
  const data = useInbox();
  const unread = data.filter((c) => c.unread).length;

  return (
    <FrameScreen
      title="Mesajlar"
      bottomPadding={TAB_SCROLL_PADDING}
      right={
        <CanvasChip
          label="Harita"
          icon={MapPin}
          onPress={() => router.navigate("/(tabs)/map")}
        />
      }
    >
      {/* People strip, same rhythm as the frame strip on home */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.strip}
      >
        {data.map((c) => (
          <Pressable
            key={c.person.id}
            accessibilityRole="button"
            accessibilityLabel={c.person.name + " ile sohbeti aç"}
            onPress={() => router.push(`/messages/${c.person.id}`)}
          >
            <View style={s.person}>
              <View style={[s.ring, c.unread && s.ringOn, c.person.partner && s.ringPartner]}>
                <Image source={c.person.image} style={s.personImage} />
              </View>
              {c.person.partner ? (
                <View style={s.heart}>
                  <Heart size={10} weight="fill" color={frame.accentInk} />
                </View>
              ) : null}
              <Text style={s.personName}>{c.person.name}</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>

      <Paper
        title="Sohbetler"
        trailing={
          <Text style={s.badge}>{unread ? `${unread} yeni` : ""}</Text>
        }
      >
        {!data.length ? (
          <View style={s.noteRow}>
            <View style={s.noteIcon}>
              <UserPlus size={18} color={frame.ink} />
            </View>
            <Text style={s.note}>
              Henüz sohbetin yok. Arkadaşlarınla mesajlaşma yakında geliyor.{" "}
              <Text style={s.retry} onPress={() => router.push("/invite")} accessibilityRole="link">
                Arkadaşını davet et
              </Text>
            </Text>
          </View>
        ) : (
          <View style={s.list}>
            {data.map((c, i) => {
              const last = c.last;
              return (
                <Pressable
                  key={c.person.id}
                  accessibilityRole="button"
                  accessibilityLabel={
                    c.person.name +
                    (c.unread ? ", okunmamış mesaj" : "") +
                    ": " +
                    previewText(last)
                  }
                  onPress={() => router.push(`/messages/${c.person.id}`)}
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
                </Pressable>
              );
            })}
          </View>
        )}
      </Paper>

    </FrameScreen>
  );
}

const s = StyleSheet.create({
  strip: { gap: 14, paddingHorizontal: 14, paddingBottom: 14 },
  person: { alignItems: "center", gap: 6, width: 66 },
  ring: {
    padding: 3,
    borderRadius: 34,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.18)",
  },
  ringOn: { borderColor: "#F2C14E" },
  ringPartner: { borderColor: frame.accent },
  heart: {
    position: "absolute",
    top: 44,
    right: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: frame.accent,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: frame.canvas,
  },
  previewRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  personImage: { width: 56, height: 56, borderRadius: 28, backgroundColor: "#202329" },
  personName: { color: frame.onCanvasMuted, fontSize: 12, fontWeight: "600" },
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
