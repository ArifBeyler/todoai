import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// "Birlikte" on Bugün: the partner's newest frame, shared tasks with both
// ticks, and the joint frame once both are done. With nothing shared yet it
// shows a one-line hint so the feature is discoverable.
import { router, type Href } from "expo-router";
import { Check, Heart, UserPlus, UsersThree } from "phosphor-react-native";
import { showSamples } from "@/src/discovery/frames";
import { useFriends } from "@/src/social/friends";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useTodoStore } from "@state/useTodoStore";
import { frame } from "@/src/ui/frame";
import { Appear } from "@/src/ui/motion";
import { dropImage, friendById, JOINT_FRAME, PILOT_FRIENDS } from "./pilot";
import { useTogetherStore } from "./useTogetherStore";

function Tick({ on, label, color }: { on: boolean; label: string; color: string }) {
  useUiLanguage();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${on ? uiText("tamamladı") : uiText("bekliyor")}`}
      style={[s.tick, { borderColor: on ? frame.accent : "rgba(255,255,255,0.25)" }]}
    >
      <View style={[s.tickFace, { backgroundColor: color }]}>
        <Text style={s.tickInitial}>{label[0]}</Text>
      </View>
      {on ? (
        <View style={s.tickBadge}>
          <Check size={8} weight="bold" color={frame.accentInk} />
        </View>
      ) : null}
    </View>
  );
}

function FriendsHint() {
  useUiLanguage();
  const { friends } = useFriends();
  const label = friends.length
    ? uiText("{{v1}} arkadaşın var. Arkadaşlarını gör", [friends.length])
    : uiText("Arkadaşını davet et, birlikte yapın");
  return (
    <View style={s.wrap}>
      <View style={s.head}>
        <Text style={s.title}>{uiText("Birlikte")}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push("/invite")}>
        {({ pressed }) => (
          <View style={[s.hint, pressed && { opacity: 0.75 }]}>
            {friends.length ? (
              <View style={s.faces}>
                {friends.slice(0, 3).map((f, i) => (
                  <Image key={f.id} source={{ uri: f.image }} style={[s.face, i > 0 && { marginLeft: -8 }]} />
                ))}
              </View>
            ) : (
              <UserPlus size={18} color={frame.onCanvas} />
            )}
            <Text style={s.hintText}>{label}</Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}

export function TogetherStrip() {
  useUiLanguage();
  const todos = useTodoStore((s) => s.todos);
  const links = useTogetherStore((s) => s.links);
  const drops = useTogetherStore((s) => s.drops);
  const seeDrop = useTogetherStore((s) => s.seeDrop);
  // With a backend the pilot's fictional partner and shared tasks stay hidden
  // (real partner and shared tasks arrive in slice 3); the strip invites instead.
  if (!showSamples) return <FriendsHint />;
  const partner = PILOT_FRIENDS.find((f) => f.partner);

  const shared = Object.entries(links)
    .map(([id, l]) => ({ todo: todos.find((t) => t.id === id), link: l }))
    .filter((x): x is { todo: NonNullable<typeof x.todo>; link: typeof x.link } => !!x.todo)
    .sort((a, b) => b.link.linkedAt.localeCompare(a.link.linkedAt))
    .slice(0, 3);
  const drop = drops.find((d) => !d.seenAt);
  const from = drop ? friendById(drop.fromId) : undefined;

  return (
    <View style={s.wrap}>
      <View style={s.head}>
        <Text style={s.title}>{uiText("Birlikte")}</Text>
        {partner ? (
          <View style={s.partner}>
            <Heart size={11} weight="fill" color={frame.accent} />
            <Text style={s.partnerText}>{partner.name}</Text>
          </View>
        ) : null}
      </View>

      {drop && from ? (
        <Appear>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={uiText("{{v1}} sana bir kare gönderdi. Gördüm olarak işaretle", [from.name])}
            onPress={() => seeDrop(drop.id)}
          >
            {({ pressed }) => (
              <View style={[s.drop, pressed && { opacity: 0.85 }]}>
                <Image source={dropImage(drop.asset)} style={s.dropImage} resizeMode="cover" />
                <View style={s.dropText}>
                  <Text style={s.dropTitle}>{from.name}{" " + uiText("sana bir kare gönderdi")}</Text>
                  <Text style={s.dropSub}>{uiText("Widget’ında görünüyor · dokun, gördüm")}</Text>
                </View>
              </View>
            )}
          </Pressable>
        </Appear>
      ) : null}

      {shared.length ? (
        shared.map(({ todo, link }, i) => {
          const f = friendById(link.friendId);
          if (!f) return null;
          return (
            <Appear key={todo.id} index={i}>
              <View style={s.row}>
                <View style={s.rowText}>
                  <Text numberOfLines={1} style={[s.rowTitle, link.jointAt && s.rowDone]}>
                    {todo.title}
                  </Text>
                  <Text style={s.rowSub}>
                    {link.jointAt
                      ? uiText("Ortak kareniz hazır")
                      : todo.isCompleted
                        ? uiText("{{v1}} bekleniyor", [f.name])
                        : link.friendDoneAt
                          ? uiText("{{v1}} tamamladı, sıra sende", [f.name])
                          : uiText("{{v1}} ile birlikte", [f.name])}
                  </Text>
                </View>
                <View style={s.ticks}>
                  <Tick on={todo.isCompleted} label={uiText("Sen")} color={frame.accent} />
                  <Tick on={!!link.friendDoneAt} label={f.name} color={f.color} />
                </View>
                {link.jointAt ? (
                  <Image
                    source={dropImage(JOINT_FRAME)}
                    style={s.joint}
                    accessibilityLabel={uiText("{{v1}} ile ortak kare", [f.name])}
                  />
                ) : null}
              </View>
            </Appear>
          );
        })
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={uiText("Birlikte görev ekle: görevine bir arkadaşının adını yaz")}
          onPress={() => router.push("/todo/create" as Href)}
        >
          {({ pressed }) => (
            <View style={[s.hint, pressed && { opacity: 0.75 }]}>
              <UsersThree size={18} color={frame.onCanvas} />
              <Text style={s.hintText}>{uiText("Görevine") + " "}<Text style={s.hintTag}>{uiText("Ceren ile")}</Text>{" " + uiText("yaz, birlikte yapın")}</Text>
            </View>
          )}
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 14, gap: 8 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { color: frame.onCanvas, fontSize: 17, fontWeight: "700", letterSpacing: -0.3 },
  partner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  partnerText: { color: frame.onCanvas, fontSize: 12, fontWeight: "600" },
  drop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 8,
    borderRadius: 20,
    backgroundColor: frame.canvasRaised,
    borderWidth: 1,
    borderColor: "rgba(198,243,107,0.35)",
  },
  dropImage: { width: 56, height: 72, borderRadius: 12 },
  dropText: { flex: 1, gap: 3 },
  dropTitle: { color: frame.onCanvas, fontSize: 14.5, fontWeight: "700" },
  dropSub: { color: frame.onCanvasMuted, fontSize: 12, fontWeight: "500" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 60,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: frame.canvasRaised,
    borderWidth: 1,
    borderColor: frame.lineOnCanvas,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { color: frame.onCanvas, fontSize: 14.5, fontWeight: "600" },
  rowDone: { color: frame.onCanvasMuted },
  rowSub: { color: frame.onCanvasMuted, fontSize: 12, fontWeight: "500" },
  ticks: { flexDirection: "row", gap: 4 },
  tick: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  tickFace: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  tickInitial: { color: frame.ink, fontSize: 10, fontWeight: "800" },
  tickBadge: {
    position: "absolute",
    right: -3,
    bottom: -3,
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: frame.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  joint: { width: 40, height: 52, borderRadius: 9 },
  hint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 50,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: frame.canvasRaised,
    borderWidth: 1,
    borderColor: frame.lineOnCanvas,
  },
  hintText: { flex: 1, color: frame.onCanvasMuted, fontSize: 13.5, fontWeight: "500" },
  hintTag: { color: frame.accent, fontWeight: "700" },
  faces: { flexDirection: "row" },
  face: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: frame.canvas },
});
