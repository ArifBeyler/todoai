import { RematchCard } from "@/src/games/RematchCard";
import { ReturnToGameChat } from "@/src/games/ReturnToGameChat";
import { confirmRoomExit } from "@/src/games/confirmRoomExit";
import { RoomRecovery } from "@/src/games/RoomRecovery";
import { useSecondsLeft } from "@/src/games/useSecondsLeft";
import { gameRooms } from "@/src/games/roomInvite";
import { RollingClock } from "@/src/ui/RollingClock";
import { RoomEntrance, WaitingRoom } from "@/src/games/RoomLobby";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  AppState,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  useWindowDimensions,
  Image,
  Keyboard,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { frame, FrameScreen, PillButton } from "@/src/ui/frame";
import { RpcError, rpcAs } from "@/src/discovery/nearby";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { portraitFor } from "@/src/explore/people";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import type { Avatar } from "@/src/pixel/scene";

type Room = {
  code: string;
  phase: "waiting" | "ready" | "playing" | "result" | "finished" | "closed";
  turn: number;
  player: number;
  guesser: number;
  names: (string | null)[];
  avatar: Avatar | null;
  scores: number[];
  points: number;
  clues: string[];
  remaining: number;
  answer: string | null;
  forbidden: string[] | null;
  reply: string | null;
};
function Rules() {
  return (
    <>
      <Text style={s.body}>
        {uiText("6 tur oynanır. Her tur 60 saniye sürer ve roller değişir.")}
      </Text>
      <Text style={s.body}>
        {uiText(
          "Anlatıcı karakterin adını ve yasak kelimeleri kullanmadan en fazla 6 farklı ipucu verir. İpuçları arasında 3 saniye bekler.",
        )}
      </Text>
      <Text style={s.body}>
        {uiText(
          "Tahmin edenin 10 hakkı vardır. Tahminler arasında 2 saniye bekler. Doğru cevap 100 puan ve kalan her saniye için 5 puan getirir. İpucu veren de 100 puan alır.",
        )}
      </Text>
      <Text style={s.body}>
        {uiText(
          "Kodu yalnızca birlikte oynamak istediğin kişiyle paylaş. Katılan ismi kontrol edip oyunu başlat. Biriniz ayrılırsa oda kapanır.",
        )}
      </Text>
    </>
  );
}
function message(e: unknown) {
  const why = e instanceof RpcError ? e.reason : "";
  if (why === "room_rate_limit")
    return uiText(
      "Çok fazla oda denemesi yaptın. Bir dakika sonra tekrar dene.",
    );
  if (why === "already_in_room") return uiText("Önce açık odandan ayrıl.");
  if (why === "duplicate_clue")
    return uiText("Bu ipucunu zaten gönderdin. Başka bir ipucu yaz.");
  if (why === "wait_clue") return uiText("İki ipucu arasında 3 saniye bekle.");
  if (why === "wait_guess")
    return uiText("İki tahmin arasında 2 saniye bekle.");
  if (why === "guess_limit")
    return uiText("Bu turdaki 10 tahmin hakkını kullandın.");
  if (why === "invalid_text") return uiText("1–140 karakterlik tek satır yaz.");
  if (why === "room_unavailable") return uiText("Oda bulunamadı veya dolu.");
  if (why === "age_restricted")
    return uiText("Bu oyun 18 yaş ve üzeri hesaplara açık.");
  if (why === "forbidden_word")
    return uiText("İpucunda karakterin adı veya yasak kelime var.");
  if (why === "clue_limit") return uiText("Bu turdaki ipucu sınırına ulaştın.");
  return uiText("Bağlantı kurulamadı. Tekrar dene.");
}
export default function Who() {
  useUiLanguage();
  const owner = useAccount((s) => s.userId);
  const real = useIsRealAccount();
  return real && owner ? (
    <Game key={owner} owner={owner} />
  ) : (
    <FrameScreen title={uiText("Ben Kimim?")} back>
      <PillButton
        label={uiText("Hesabını bağla")}
        onPress={() => router.push("/account")}
      />
    </FrameScreen>
  );
}
function Game({ owner }: { owner: string }) {
  useUiLanguage();
  const client = useQueryClient(),
    focused = useIsFocused();
  const key = gameRooms.who.storage + owner;
  const [code, setCode] = useState(""),
    [entry, setEntry] = useState(""),
    [draft, setDraft] = useState(""),
    [note, setNote] = useState("");
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [active, setActive] = useState(AppState.currentState === "active");
  const locked = useRef(false);
  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(key)
      .then((v) => {
        if (live) setCode(v ?? "");
      })
      .catch(() => {})
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [key]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (v) =>
      setActive(v === "active"),
    );
    return () => sub.remove();
  }, []);
  const qkey = [gameRooms.who.cache, owner, code];
  const query = useQuery({
    queryKey: qkey,
    enabled: !!code && focused && active,
    queryFn: () =>
      rpcAs<Room>(owner, gameRooms.who.rpc, { p_op: "read", p_code: code }),
    refetchInterval: (q) =>
      focused &&
      active &&
      !["finished", "closed"].includes(q.state.data?.phase ?? "")
        ? 1500
        : false,
    retry: 1,
  });
  const room = query.data;
  const missing =
    query.error instanceof RpcError &&
    query.error.reason === "room_unavailable";
  useEffect(() => {
    setDraft("");
    setNote("");
  }, [room?.turn, room?.phase]);
  async function reset() {
    await AsyncStorage.removeItem(key);
    client.removeQueries({ queryKey: qkey, exact: true });
    setCode("");
    setEntry("");
    setNote("");
  }
  async function act(op: string) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setNote("");
    try {
      await client.cancelQueries({ queryKey: qkey, exact: true });
      const r = await rpcAs<Room>(owner, gameRooms.who.rpc, {
        p_op: op,
        p_code: op === "join" ? entry.trim().toUpperCase() : code,
        p_turn: room?.turn ?? 0,
        p_text: draft,
      });
      if (!r) throw Error("empty");
      if (op === "leave") {
        await reset();
        return;
      }
      if (code !== r.code) {
        await AsyncStorage.setItem(key, r.code);
        setCode(r.code);
      }
      client.setQueryData([gameRooms.who.cache, owner, r.code], r);
      if (op === "guess" || op === "clue") {
        setDraft("");
        Keyboard.dismiss();
        if (r.reply === "miss") setNote(uiText("Henüz değil. Tekrar dene."));
      }
    } catch (e) {
      setNote(message(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  const button = (label: string, op: string, disabled = false) => (
    <PillButton
      label={uiText(label)}
      disabled={busy || disabled}
      onPress={() => void act(op)}
      tone="light"
      style={s.cta}
    />
  );
  const name = (i: number) => room?.names[i - 1] || uiText("Oyuncu");
  const guessing = room?.player === room?.guesser;
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const cluesScroll = useRef<ScrollView>(null);
  const deadline =
    room?.phase === "playing" ? query.dataUpdatedAt + room.remaining * 1000 : 0;
  const remaining = Math.min(60, useSecondsLeft(deadline, focused && active));
  if (!missing && room?.phase === "playing") {
    const giver = name(3 - room.guesser);
    const action = guessing ? "guess" : "clue";
    const disabled = busy || !draft.trim() || remaining === 0;
    return (
      <KeyboardAvoidingView
        style={[
          s.stage,
          {
            paddingTop: insets.top + 8,
            paddingBottom: Math.max(8, insets.bottom),
          },
        ]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <StatusBar style="light" />
        <View style={s.roundHeader}>
          <Text accessibilityRole="header" style={s.title}>
            {uiText("Ben Kimim?")}
          </Text>
          <RollingClock key={room.turn} seconds={remaining} />
        </View>
        <View style={s.track}>
          <View style={[s.fill, { width: `${(remaining / 60) * 100}%` }]} />
        </View>
        <View style={s.meta}>
          <Text style={s.turn}>
            {room.turn} / 6 {uiText("tur")}
          </Text>
          <Text style={s.role}>
            {name(room.player)} ·{" "}
            {uiText(guessing ? "Tahmin ediyorsun" : "Anlatıyorsun")}
          </Text>
        </View>
        <ScrollView
          key={room.turn}
          ref={cluesScroll}
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 14 }}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => {
            if (room.clues.length)
              cluesScroll.current?.scrollToEnd({ animated: false });
          }}
        >
          <View
            style={[
              s.face,
              { minHeight: Math.min(324, height * 0.38) },
              guessing && s.green,
            ]}
          >
            <View pointerEvents="none" style={[s.arc, s.arcTop]} />
            <View pointerEvents="none" style={[s.arc, s.arcBottom]} />
            <View style={[s.portrait, guessing && s.largePortrait]}>
              <Image
                source={{ uri: portraitFor(room.avatar) }}
                style={s.avatar}
              />
            </View>
            <Text style={s.owner}>
              {guessing
                ? uiText("Senin karakterin")
                : uiText("{{v1}} için karakter", [name(room.guesser)])}
            </Text>
            <Text testID="who-character" style={s.character}>
              {room.answer ?? uiText("Ben kimim?")}
            </Text>
            {!!room.forbidden?.length && (
              <>
                <Text style={s.forbidden}>{uiText("Yasak kelimeler")}</Text>
                <View style={s.chips}>
                  {room.forbidden.map((word) => (
                    <Text key={word} style={s.chip}>
                      {word}
                    </Text>
                  ))}
                </View>
              </>
            )}
          </View>
          <Text style={s.cluesTitle}>{uiText("İpuçları")}</Text>
          {room.clues.map((c, i) => (
            <View key={i} style={s.bubble}>
              <Text style={s.author}>{giver}</Text>
              <Text style={s.hint}>{c}</Text>
            </View>
          ))}
        </ScrollView>
        {!!(note || query.isError) && (
          <Text accessibilityRole="alert" style={s.error}>
            {note || message(query.error)}
          </Text>
        )}
        <View style={s.composer}>
          <TextInput
            accessibilityLabel={uiText(guessing ? "Tahminin" : "İpucun")}
            placeholder={uiText(guessing ? "Tahminini yaz…" : "Bir ipucu yaz…")}
            placeholderTextColor="#676B63"
            maxLength={140}
            value={draft}
            onChangeText={setDraft}
            style={s.field}
            returnKeyType="send"
            onSubmitEditing={() => {
              if (!disabled) void act(action);
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={uiText(
              guessing ? "Tahmini gönder" : "İpucu gönder",
            )}
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={() => void act(action)}
            style={s.send}
          >
            <Text style={s.sendLabel}>{uiText("Gönder")}</Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => confirmRoomExit(() => void act("leave"))}
          style={s.exit}
        >
          <Text style={s.exitLabel}>{uiText("Odadan ayrıl")}</Text>
        </Pressable>
      </KeyboardAvoidingView>
    );
  }
  return (
    <FrameScreen title={uiText("Ben Kimim?")} back>
      <View style={s.wrap}>
        {loading ? (
          <Text style={s.light}>{uiText("Yükleniyor…")}</Text>
        ) : !code ? (
          <RoomEntrance
            game="who"
            entry={entry}
            onEntry={setEntry}
            onCreate={() => void act("create")}
            onJoin={() => void act("join")}
            busy={busy}
          >
            <Rules />
          </RoomEntrance>
        ) : !room || missing ? (
          <RoomRecovery
            missing={missing}
            failed={query.isError}
            retry={() => void query.refetch()}
            reset={() => void reset()}
          />
        ) : (
          <>
            {(room.phase === "waiting" || room.phase === "ready") && (
              <WaitingRoom
                game="who"
                code={code}
                names={room.names}
                count={room.phase === "ready" ? 2 : 1}
                host={room.player === 1}
                ready={room.phase === "ready"}
                busy={busy}
                onStart={() => void act("start")}
              />
            )}
            {room.turn > 0 && room.phase !== "closed" && (
              <Text style={s.light}>
                {uiText("Tur")} {room.turn} / 6　·　{name(1)} {room.scores[0]}
                　/　{name(2)} {room.scores[1]}
              </Text>
            )}
            {room.phase === "result" && (
              <View style={s.paper}>
                <Text style={s.label}>
                  {uiText(room.points ? "Doğru tahmin" : "Süre doldu")}
                </Text>
                <Text style={s.big}>{room.answer}</Text>
                <Text style={s.body}>
                  {name(room.guesser)}　+{room.points}
                </Text>
                {button(
                  room.turn === 6 ? "Sonuçları gör" : "Sonraki tur",
                  "next",
                )}
              </View>
            )}
            {room.phase === "finished" && (
              <Text style={s.light}>
                {room.scores[0] === room.scores[1]
                  ? uiText("Berabere!")
                  : uiText("Kazanan: {{v1}}", [
                      name(room.scores[0] > room.scores[1] ? 1 : 2),
                    ])}
              </Text>
            )}
            {room.phase === "closed" && (
              <Text style={s.light}>{uiText("Oda kapandı.")}</Text>
            )}
            {room.phase === "finished" && (
              <RematchCard
                key={code}
                game="who"
                owner={owner}
                code={code}
                names={room.names}
                active={focused && active}
                onSameGame={setCode}
              />
            )}
            {room.phase === "closed" && <ReturnToGameChat />}
            {["finished", "closed"].includes(room.phase) ? (
              <PillButton
                tone="light"
                label={uiText("Oda seçimine dön")}
                onPress={() => void reset()}
              />
            ) : (
              <PillButton
                tone="dark"
                label={uiText("Odadan ayrıl")}
                disabled={busy}
                onPress={() => confirmRoomExit(() => void act("leave"))}
              />
            )}
          </>
        )}
        {!!(note || (query.isError && room)) && (
          <Text accessibilityRole="alert" style={s.error}>
            {note || message(query.error)}
          </Text>
        )}
      </View>
    </FrameScreen>
  );
}
const s = StyleSheet.create({
  wrap: { marginHorizontal: 16, gap: 12 },
  paper: {
    backgroundColor: frame.paper,
    borderRadius: 26,
    padding: 20,
    gap: 12,
  },
  green: { backgroundColor: frame.accent },
  big: { color: frame.ink, fontSize: 30, fontWeight: "800", letterSpacing: -1 },
  label: { color: frame.inkSoft, fontWeight: "700", fontSize: 14 },
  body: { color: frame.ink, fontSize: 16 },
  light: { color: frame.onCanvas, fontSize: 16, fontWeight: "600" },
  input: {
    minHeight: 48,
    borderRadius: 16,
    paddingHorizontal: 14,
    backgroundColor: frame.paperRaised,
    color: frame.ink,
    fontSize: 17,
  },
  cta: { backgroundColor: frame.accent },
  stage: { flex: 1, backgroundColor: "#101211", paddingHorizontal: 19 },
  roundHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  title: {
    color: frame.onCanvas,
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: -1.6,
    flexShrink: 1,
  },
  track: {
    height: 3,
    borderRadius: 3,
    backgroundColor: "#383E32",
    overflow: "hidden",
    marginTop: 15,
  },
  fill: { height: 3, backgroundColor: frame.accent },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 15,
  },
  turn: { color: "#CBD0C4", fontSize: 13 },
  role: {
    color: frame.onCanvas,
    fontSize: 13,
    fontWeight: "700",
    flexShrink: 1,
    textAlign: "right",
  },
  face: {
    backgroundColor: "#EFECE5",
    borderRadius: 26,
    padding: 22,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  arc: {
    position: "absolute",
    width: 350,
    height: 350,
    borderRadius: 175,
    borderWidth: 1,
    borderColor: "rgba(64,75,42,0.14)",
  },
  arcTop: { top: -218, left: -177 },
  arcBottom: { bottom: -218, right: -176 },
  portrait: {
    width: 84,
    height: 84,
    borderRadius: 24,
    borderWidth: 4,
    borderColor: "#F9F8F2",
    backgroundColor: "#F9F8F2",
    transform: [{ rotate: "-3deg" }],
    shadowColor: "#172010",
    shadowOffset: { width: 0, height: 5 },
    shadowRadius: 6,
    shadowOpacity: 0.22,
  },
  largePortrait: { width: 115, height: 115, borderRadius: 32 },
  avatar: { height: "100%", width: "100%", borderRadius: 20 },
  owner: {
    fontSize: 14,
    fontWeight: "700",
    color: frame.ink,
    marginTop: 8,
    textAlign: "center",
  },
  character: {
    color: frame.ink,
    fontWeight: "800",
    fontSize: 38,
    letterSpacing: -1.8,
    textAlign: "center",
    marginTop: 8,
  },
  forbidden: {
    fontSize: 12,
    fontWeight: "700",
    color: "#793E2C",
    marginTop: 13,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    justifyContent: "center",
    marginTop: 8,
  },
  chip: {
    borderWidth: 1,
    borderColor: "#D5B59F",
    borderRadius: 20,
    paddingVertical: 5,
    paddingHorizontal: 10,
    color: "#713A28",
    fontSize: 13,
  },
  cluesTitle: {
    color: frame.onCanvas,
    fontSize: 21,
    fontWeight: "800",
    letterSpacing: -0.7,
    marginTop: 16,
    marginBottom: 10,
  },
  bubble: {
    backgroundColor: "#242723",
    borderRadius: 17,
    borderTopLeftRadius: 5,
    padding: 14,
    marginBottom: 6,
    gap: 4,
  },
  author: { color: "#C8DAAA", fontWeight: "700", fontSize: 12 },
  hint: { color: frame.onCanvas, fontSize: 16 },
  composer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#F7F6F0",
    borderRadius: 20,
    padding: 5,
    marginTop: 6,
  },
  field: {
    color: frame.ink,
    flex: 1,
    paddingHorizontal: 10,
    minHeight: 44,
    fontSize: 16,
  },
  send: {
    backgroundColor: frame.accent,
    borderRadius: 16,
    paddingHorizontal: 16,
    minHeight: 44,
    justifyContent: "center",
  },
  sendLabel: { color: frame.accentInk, fontSize: 16, fontWeight: "800" },
  exit: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  exitLabel: { color: "#CCD0C5", fontWeight: "600", fontSize: 13 },
  error: { color: "#FFB6A9", fontSize: 15 },
});
