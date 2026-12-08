import { invitePreview } from "./gameInvites";
import { InboxPeople } from "./InboxPeople";
import { ThreadLink } from "./ThreadMotion";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { useUnread } from "./unread";
import { useIsFocused } from "@react-navigation/native";
import { Image, StyleSheet, Text, View } from "react-native";
import { MapPin } from "phosphor-react-native";
import { router } from "expo-router";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { toFriend } from "@/src/social/friends";
import { CanvasChip, FrameScreen, Paper, PillButton, TAB_SCROLL_PADDING, frame } from "@/src/ui/frame";
import { RequestInbox } from "@/src/social/RequestInbox";
import { timeLabel } from "./conversations";
import { dmError, useThreadList } from "./direct";

export function DirectInbox() {
  useUiLanguage();
  const focused = useIsFocused();
  const real = useIsRealAccount();
  const owner = useAccount((s) => s.userId);
  const ready = useAccount((s) => s.ready);
  if (!focused) return null;
  return (
    <FrameScreen title={uiText("Mesajlar")} bottomPadding={TAB_SCROLL_PADDING} right={
      <CanvasChip label={uiText("Harita")} icon={MapPin} onPress={() => router.navigate({ pathname: "/(tabs)/explore", params: { view: "map" } })} />
    }>
      {real && owner ? <Inbox key={owner} owner={owner} /> : <Paper title={uiText("Sohbetler")}>
        <Text style={s.note}>{ready ? uiText("Arkadaşlarınla mesajlaşmak için hesabını bağla.") : uiText("Hesabın yükleniyor…")}</Text>
        {ready ? <PillButton label={uiText("Hesabını bağla")} onPress={() => router.push("/account")} /> : null}
      </Paper>}
      <RequestInbox />
    </FrameScreen>
  );
}

function Inbox({ owner }: { owner: string }) {
  useUiLanguage();
  const list = useThreadList(owner);
  const { counts } = useUnread();
  const threads = list.isError ? [] : list.data ?? [];
  const people = threads.map(t => toFriend({ id:t.other_id, display_name:t.display_name, avatar:t.avatar, handle:null }));
  return (<>
    <InboxPeople people={people.map(p => ({ ...p, image:{uri:p.image} }))} />
    <Paper title={uiText("Sohbetler")} style={s.paper}>
      {list.isPending ? <Text style={s.note}>{uiText("Sohbetler yükleniyor…")}</Text> : null}
      {list.isError ? <>
        <Text style={s.note} accessibilityLiveRegion="polite">{dmError(list.error)}</Text>
        <PillButton label={uiText("Sohbetleri yenile")} tone="light" onPress={() => void list.refetch()} />
      </> : null}
      {threads.map((t, i) => {
        const p = people[i];
        return <ThreadLink peer={p.id} key={p.id} accessibilityRole="button" accessibilityLabel={p.name + (t.last_id ? " " + uiText("ile sohbeti aç") : " " + uiText("ile sohbet başlat"))}
          style={s.row}>
          <Image source={{ uri: p.image }} style={s.avatar} />
          <View style={s.content}>
            <Text style={s.title}>{p.name}</Text>
            <Text style={s.note} numberOfLines={1}>{t.last_sender_id === owner ? uiText("Sen ·") + " " : ""}{t.last_body ? invitePreview(t.last_body) : uiText("İlk mesajı yaz")}</Text>
          </View>
          {counts?.[p.id] ? <Text accessibilityLabel={uiText("{{v1}} okunmamış", [counts[p.id]])} style={s.badge}>{counts[p.id]}</Text> : null}
          {t.last_created_at ? <Text style={s.time}>{timeLabel(t.last_created_at)}</Text> : null}
        </ThreadLink>;
      })}
      {!list.isPending && !list.isError && !threads.length ? (
        <Text style={s.note}>{uiText("Henüz bir sohbetin yok. Arkadaş olduğunda buradan ilk mesajı gönderebilirsin.")}</Text>
      ) : null}

    </Paper></>
  );
}

const s = StyleSheet.create({
  badge: { backgroundColor: frame.accent, color: frame.accentInk, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 12, overflow: "hidden", fontWeight: "700" },
  paper: { marginBottom: 8 }, content: { flex: 1 }, note: { fontSize: 14, lineHeight: 20, color: frame.muted },
  time: { fontSize: 12, color: frame.muted }, title: { color: frame.ink, fontWeight: "700", fontSize: 16 },
  row: { flexDirection: "row", gap: 12, alignItems: "center", paddingHorizontal: 10, paddingVertical: 9,
    backgroundColor: frame.paperRaised, borderRadius: frame.radiusInner, marginBottom: 4 },
  avatar: { width: 44, height: 44, borderRadius: 14 },
});
