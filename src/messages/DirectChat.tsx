import { router, type Href } from "expo-router";
import { randomUUID } from "expo-crypto";
import { Plus, ShieldWarning } from "phosphor-react-native";
import { IntroControls } from "@/src/social/IntroControls";
import type { RoomGame } from "@/src/games/roomInvite";
import { ChatGamePicker, ChatGameTicket } from "./ChatGameCards";
import { gameInInviteBody, invitePreview, readInviteStates } from "./gameInvites";
import Animated from "react-native-reanimated";
import { messageEnter } from "@/src/ui/dmMotion";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { rpcAs, RpcError } from "@/src/discovery/nearby";
import { unreadKey, useActiveApp } from "./unread";
import { ChatBack } from "./ThreadMotion";
import { ZoomPhoto } from "./ZoomPhoto";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useIsFocused } from "@react-navigation/native";
import { useContext, useEffect, useRef, useState } from "react";
import { Image, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View, type ViewToken } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { useFriends } from "@/src/social/friends";
import { FrameScreen, Paper, PillButton, frame } from "@/src/ui/frame";
import { WidgetGiftButton } from "@/src/together/WidgetGiftPanel";
import { clock } from "./conversations";
import { dmError, inaccessible, isPeer, listKey, PAGE_SIZE, readPage, sendText, threadKey, type DirectMessage, type ThreadPreview } from "./direct";

type History = { rows: DirectMessage[]; more: boolean };
const empty: History = { rows: [], more: false };

// Read only the newest page on each tick. Keep already loaded history if the
// two pages overlap. A gap after a long pause starts fresh with a valid cursor.
function newHead(old: History, incoming: DirectMessage[]): History {
  const tail = incoming.at(-1)?.id;
  const overlap = tail ? old.rows.findIndex((r) => r.id === tail) : -1;
  if (incoming.length < PAGE_SIZE || overlap < 0) return { rows: incoming, more: incoming.length === PAGE_SIZE };
  return { rows: [...incoming, ...old.rows.slice(overlap + 1)], more: old.more };
}

// Block or report the person you are talking to, from the thread header.
// Either one ends the friendship, so the thread closes right after.
function ChatSafety({ peer, name }: { peer: string; name: string }) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const leave = () => {
    setOpen(false);
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/messages" as Href);
  };
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={name + " " + uiText("için güvenlik seçenekleri")}
        hitSlop={8} onPress={() => setOpen(true)} style={safety.button}>
        <ShieldWarning size={22} color={frame.onCanvas} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={safety.backdrop} accessibilityRole="button" accessibilityLabel={uiText("Kapat")} onPress={() => setOpen(false)} />
        <View style={[safety.card, { paddingBottom: Math.max(16, insets.bottom) }]}>
          <IntroControls name={name} target={{ kind: "relationship", id: peer }} startOpen
            onClose={() => setOpen(false)} onDone={leave} />
        </View>
      </Modal>
    </>
  );
}

const safety = StyleSheet.create({
  button: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)" },
  card: { backgroundColor: frame.paper, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16 },
});

export function DirectChat({ peer }: { peer: string }) {
  useUiLanguage();
  const back = useContext(ChatBack);
  const real = useIsRealAccount();
  const owner = useAccount((s) => s.userId);
  const ready = useAccount((s) => s.ready);
  return real && owner && isPeer(peer) && peer !== owner
    ? <Conversation key={owner + ":" + peer} owner={owner} peer={peer} />
    : <FrameScreen title={uiText("Sohbet")} back={back}><Paper>
      <Text style={s.note}>{!ready ? uiText("Hesabın yükleniyor…") : uiText("Bu sohbet bu hesapta açılamıyor.")}</Text>
    </Paper></FrameScreen>;
}

function Conversation({ owner, peer }: { owner: string; peer: string }) {
  useUiLanguage();
  const back = useContext(ChatBack);
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const client = useQueryClient();
  const key = threadKey(owner, peer);
  const { friends } = useFriends();
  const [history, setHistory] = useState<History>(empty);
  const [text, setText] = useState("");
  const input = useRef<TextInput>(null);
  const [busy, setBusy] = useState(false);
  const [olderBusy, setOlderBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [olderError, setOlderError] = useState<unknown>(null);
  const mounted = useRef(true);
  const sending = useRef(false);
  const [sentMessageId, setSentMessageId] = useState<string | null>(null);
  const previousPage = useRef<DirectMessage[] | undefined>(undefined);
  const [incomingIds, setIncomingIds] = useState<Set<string>>(() => new Set());
  const paging = useRef(false);
  const foreground = useActiveApp();
  const [visibleHead, setVisibleHead] = useState<string | null>(null);
  const confirmedRead = useRef<string | null>(null);
  const inRead = useRef(new Set<string>());
  const viewConfig = useRef({ viewAreaCoveragePercentThreshold: 20, minimumViewTime: 160 }).current;
  const visibility = useRef(({ viewableItems }: { viewableItems: ViewToken<DirectMessage>[] }) =>
    setVisibleHead(viewableItems.find((v) => v.isViewable && v.index === 0)?.item.id ?? null)).current;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const current = () => mounted.current && useAccount.getState().userId === owner;
  const head = useQuery({
    queryKey: key, queryFn: () => readPage(owner, peer), enabled: focused,
    retry: false, gcTime: 0, staleTime: 0, refetchInterval: focused ? 4_000 : false,
  });
  const denied = inaccessible(head.error) || inaccessible(error) || inaccessible(olderError);
  useEffect(() => {
    if (denied) {
      previousPage.current = undefined;
      setHistory(empty);
      setText("");
      client.setQueryData<ThreadPreview[]>(listKey(owner), (old) => old?.filter((t) => t.other_id !== peer));
    } else if (head.data) {
      const page = head.data;
      const previous = previousPage.current;
      if (previous !== page) {
        const boundary = previous?.length ? page.findIndex(row => row.id === previous[0].id) : page.length;
        const fresh = previous && boundary > 0 ? page.slice(0, boundary) : [];
        setIncomingIds(new Set(fresh.filter(row => row.sender_id !== owner).map(row => row.id)));
        previousPage.current = page;
      }
      setHistory(old => newHead(old, page));
    }
  }, [denied, head.data, owner, peer, client]);
  // A new successful permission check replaces any prior denial.
  useEffect(() => {
    if (head.dataUpdatedAt && !head.isError) {
      setError((old: unknown) => inaccessible(old) ? null : old);
      setOlderError((old: unknown) => inaccessible(old) ? null : old);
    }
  }, [head.dataUpdatedAt, head.isError]);
  const [picker,setPicker]=useState(false);
  const [inviteError,setInviteError]=useState("");
  const [inviteBusy,setInviteBusy]=useState(false);
  const inviteLock=useRef(false);
  const inviteAttempt=useRef<{game:RoomGame;nonce:string}|null>(null);
  const inviteIds=history.rows.filter(row=>gameInInviteBody(row.body)).map(row=>row.id);
  const states=useQuery({
    queryKey:["chat-game-invites",owner,peer,inviteIds],
    queryFn:()=>readInviteStates(owner,peer,inviteIds),
    enabled:focused&&foreground&&!denied&&inviteIds.length>0,
    refetchInterval:focused&&foreground&&!denied&&inviteIds.length>0?4000:false,
    retry:1,
  });
  async function invite(game:RoomGame) {
    if(inviteLock.current || denied || !head.data || head.isError) return;
    inviteLock.current=true;setInviteBusy(true);setInviteError("");
    if(inviteAttempt.current?.game!==game) inviteAttempt.current={game,nonce:randomUUID()};
    try{
      const mid=await rpcAs<string>(owner,"send_game_chat_invite",{other:peer,game_key:game,nonce:inviteAttempt.current.nonce});
      if(!isPeer(mid)) throw new Error("invalid_response");
      if(!current()) return;
      setPicker(false);inviteAttempt.current=null;setSentMessageId(mid);
      await client.cancelQueries({queryKey:key});
      await Promise.all([client.invalidateQueries({queryKey:key}),client.invalidateQueries({queryKey:listKey(owner)}),client.invalidateQueries({queryKey:["chat-game-invites",owner,peer]})]);
    } catch(e){
      if(current())setInviteError(e instanceof RpcError && e.reason==="already_in_room"?uiText("Önce açık odandan ayrıl."):e instanceof RpcError && e.reason==="room_rate_limit"?uiText("Çok fazla oda denemesi yaptın. Bir dakika sonra tekrar dene."):dmError(e));
    } finally{inviteLock.current=false;if(current())setInviteBusy(false)}
  }
  const latest = head.data?.[0]?.id;
  useEffect(() => {
    if (!latest || latest !== visibleHead || !focused || !foreground || head.isError || denied ||
        confirmedRead.current === latest || inRead.current.has(latest)) return;
    inRead.current.add(latest);
    void rpcAs(owner, "mark_direct_messages_read", { other: peer, through_id: latest }).then(() => {
      if (useAccount.getState().userId === owner) {
        confirmedRead.current = latest;
        void client.invalidateQueries({ queryKey: unreadKey(owner) });
      }
    }).catch(() => { /* Retry on the next successful head poll if still visible. */ })
      .finally(() => inRead.current.delete(latest));
  }, [latest, visibleHead, focused, foreground, head.isError, head.dataUpdatedAt, denied, owner, peer, client]);

  const friend = friends.find(p => p.id === peer);
  const name = denied ? uiText("Sohbet") : (friend?.name ?? uiText("Sohbet"));

  const older = async () => {
    const before = history.rows.at(-1)?.id;
    if (!before || paging.current) return;
    paging.current = true;
    setOlderBusy(true); setOlderError(null);
    try {
      const rows = await readPage(owner, peer, before);
      if (current()) setHistory((old) => old.rows.at(-1)?.id === before
        ? { rows: [...old.rows, ...rows], more: rows.length === PAGE_SIZE } : old);
    } catch (e) { if (current()) setOlderError(e); }
    finally { paging.current = false; if (current()) setOlderBusy(false); }
  };

  const submit = async () => {
    const body = text.trim();
    if (!body || [...body].length > 2000 || denied || head.isError || sending.current) return;
    sending.current = true;
    setBusy(true); setError(null);
    try {
      const sent = await sendText(owner, peer, body);
      if (!current()) return;
      setSentMessageId(sent.id);
      setText("");
      // Cancel any pre-send snapshot and get a page containing the committed
      // message, never a fabricated bubble or a read receipt.
      await client.cancelQueries({ queryKey: key });
      await Promise.all([client.invalidateQueries({ queryKey: key }), client.invalidateQueries({ queryKey: listKey(owner) })]);
    } catch (e) {
      if (current()) {
        setError(e);
        if (inaccessible(e)) void head.refetch();
      }
    } finally { sending.current = false; if (current()) setBusy(false); }
  };
  const chars = [...text.trim()].length;
  const ready = !!head.data && !head.isError && !denied;

  return (
    <FrameScreen title={name} back={back} scroll={false}
      right={ready && friend ? <View style={{ flexDirection:"row", alignItems:"center", gap:8 }}>
        <ZoomPhoto source={{uri:friend.image}} aspect={1} radius={18} label={name+" · "+uiText("Fotoğraf, büyütmek için dokun")}>
          <Image source={{uri:friend.image}} style={{width:36,height:36,borderRadius:18}} />
        </ZoomPhoto>
        <WidgetGiftButton target={{ friend: peer }} peerName={name} />
        <ChatSafety peer={peer} name={name} />
      </View> : null}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={[s.chat, { paddingBottom: Math.max(8, insets.bottom) }]}>
        {!ready ? <View style={s.center}>
          <Text style={s.note} accessibilityLiveRegion="polite">
            {head.isPending ? uiText("Sohbet yükleniyor…") : dmError(head.error ?? error ?? olderError)}
          </Text>
          {!head.isPending ? <PillButton label={uiText("Sohbeti yeniden yükle")} tone="light" onPress={() => void head.refetch()} /> : null}
        </View> : <>
          <FlatList inverted viewabilityConfig={viewConfig} onViewableItemsChanged={visibility} data={history.rows} keyExtractor={(m) => m.id}
            style={s.list} contentContainerStyle={s.listBody} keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={s.empty}>{uiText("İlk mesajı sen yaz.")}</Text>}
            ListFooterComponent={history.more ? <View>
              {olderError ? <Text style={s.error}>{dmError(olderError)}</Text> : null}
              <PillButton label={uiText("Önceki mesajları yükle")} loading={olderBusy} tone="light" onPress={() => void older()} />
            </View> : null}
            renderItem={({ item }) => {
              const mine = item.sender_id === owner;
              const ticket=states.data?.[item.id];
              if(ticket) return <ChatGameTicket invite={ticket} mine={mine} time={clock(item.created_at)} onOpen={()=>router.push(("/games/join?game="+ticket.game+"&code="+ticket.code+"&peer="+encodeURIComponent(peer)) as Href)} />;
              return <Animated.View entering={item.id === sentMessageId || incomingIds.has(item.id) ? messageEnter : undefined} style={[s.bubble, mine ? s.mine : s.theirs]}>
                <Text selectable style={[s.body, mine && s.mineText]}>{invitePreview(item.body)}</Text>
                <Text style={[s.time, mine && s.mineTime]}>{clock(item.created_at)}</Text>
              </Animated.View>;
            }}
          />
          {error ? <Text accessibilityLiveRegion="polite" style={s.error}>{dmError(error)}</Text> : null}
          {chars > 2000 ? <Text accessibilityLiveRegion="polite" style={s.error}>{uiText("Mesaj en fazla 2.000 karakter olabilir.")}</Text> : null}
          {head.data?.length === 0 && !busy && !text ? (
            <View style={s.suggestions}>
              {[uiText("İlk buluşma için neresi güzel olur?"), uiText("Bu hafta yapmak istediğin bir şey var mı?")].map((prompt) => (
                <Pressable key={prompt} accessibilityRole="button" accessibilityHint={uiText("Mesaj alanına ekler")}
                  style={s.suggestion} onPress={() => { setText(prompt); input.current?.focus(); }}>
                  <Text style={s.note}>{prompt}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {picker && <ChatGamePicker name={friend?.name || uiText("Arkadaşın")} busy={inviteBusy} error={inviteError} close={()=>setPicker(false)} send={game=>void invite(game)} />}
          <View style={s.composer}>
            <Pressable accessibilityRole="button" accessibilityLabel={uiText("Oyun daveti")} onPress={()=>{input.current?.blur();setInviteError("");setPicker(true)}} style={s.attach}>
              <Plus color={frame.accent} size={22} weight="bold"/>
            </Pressable>
            <TextInput ref={input} multiline editable={!busy} accessibilityLabel={uiText("Mesaj yaz")} placeholder={uiText("Mesaj yaz…")}
              placeholderTextColor={frame.muted} style={s.input} value={text} onChangeText={setText} />
            <PillButton label={uiText("Gönder")} disabled={!chars || chars > 2000} loading={busy} onPress={() => void submit()} />
          </View>
        </>}
      </KeyboardAvoidingView>
    </FrameScreen>
  );
}

const s = StyleSheet.create({
  chat: { flex: 1, backgroundColor: frame.paper, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingTop: 8 },
  center: { flex: 1, justifyContent: "center", padding: 16, gap: 10 },
  note: { color: frame.inkSoft, fontSize: 15 }, list: { flex: 1 }, listBody: { padding: 12, gap: 6 },
  empty: { color: frame.muted, textAlign: "center", paddingVertical: 22 },
  bubble: { maxWidth: "82%", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9, gap: 2 },
  mine: { alignSelf: "flex-end", backgroundColor: frame.ink, borderBottomRightRadius: 5 },
  theirs: { alignSelf: "flex-start", backgroundColor: frame.paperRaised, borderBottomLeftRadius: 5 },
  body: { fontSize: 16, lineHeight: 22, color: frame.ink }, mineText: { color: frame.onCanvas },
  time: { fontSize: 11, color: frame.muted, alignSelf: "flex-end" }, mineTime: { color: frame.onCanvasMuted },
  error: { paddingHorizontal: 14, color: frame.danger, fontSize: 14 },
  suggestions: { gap: 6, paddingHorizontal: 12, paddingBottom: 6 },
  suggestion: { alignSelf: "flex-start", borderRadius: 16, backgroundColor: frame.paperRaised, paddingHorizontal: 12, paddingVertical: 9 },
  attach: { width:44,height:48,alignItems:"center",justifyContent:"center",borderRadius:18,backgroundColor:frame.ink },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 10, paddingVertical: 6 },
  input: { flex: 1, color: frame.ink, backgroundColor: frame.paperRaised, fontSize: 16, borderRadius: 23,
    minHeight: 48, maxHeight: 120, paddingHorizontal: 15, paddingVertical: 12, textAlignVertical: "center" },
});
