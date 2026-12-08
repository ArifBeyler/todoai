import { RematchCard } from "@/src/games/RematchCard";
import { ReturnToGameChat } from "@/src/games/ReturnToGameChat";
import { confirmRoomExit } from "@/src/games/confirmRoomExit";
import { RoomRecovery } from "@/src/games/RoomRecovery";
import { RollingClock } from "@/src/ui/RollingClock";
import { useSecondsLeft } from "@/src/games/useSecondsLeft";
import { gameRooms } from "@/src/games/roomInvite";
import { RoomEntrance, WaitingRoom } from "@/src/games/RoomLobby";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useIsFocused } from "@react-navigation/native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AppState, StyleSheet, Text, TextInput, View } from "react-native";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { frame, FrameScreen, PillButton } from "@/src/ui/frame";
import { RpcError, rpcAs } from "@/src/discovery/nearby";
import { useAccount, useIsRealAccount } from "@/src/social/account";

import { truthCards } from "@/src/games/truthCards";
import { DiagonalChoice } from "@/src/ui/DiagonalChoice";
import { ChatCircle, Lightning } from "phosphor-react-native";
type Kind = keyof typeof truthCards;
type Card = { kind: Kind | null; card: number | null };
type Turn = Card & {
  turn: number;
  status: "answer" | "pass" | "timeout";
  text: string | null;
};
type Room = Card & {
  code: string;
  phase: "waiting" | "ready" | "choose" | "respond" | "finished" | "closed";
  seat: number;
  turn: number;
  names: string[];
  history: Turn[];
  remaining: number | null;
};
function prompt(card: Card) {
  return card.kind && card.card
    ? uiText(truthCards[card.kind][card.card - 1])
    : "";
}
export default function TruthGame() {
  useUiLanguage();
  const owner = useAccount((s) => s.userId),
    real = useIsRealAccount();
  return !real || !owner ? (
    <FrameScreen title={uiText("Doğruluk mu Cesaret mi?")} back>
      <PillButton
        label={uiText("Hesabını bağla")}
        onPress={() => router.push("/account")}
      />
    </FrameScreen>
  ) : (
    <Game key={owner} owner={owner} />
  );
}
function Game({ owner }: { owner: string }) {
  const client = useQueryClient(),
    focused = useIsFocused(),
    storage = gameRooms.truth.storage + owner;
  const [code, setCode] = useState(""),
    [entry, setEntry] = useState(""),
    [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false),
    [note, setNote] = useState("");
  const [active, setActive] = useState(AppState.currentState === "active");
  const lock = useRef(false);
  const [reply, setReply] = useState("");
  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(storage)
      .then((v) => {
        if (mounted) setCode(v || "");
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoaded(true);
      });
    return () => {
      mounted = false;
    };
  }, [storage]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (v) =>
      setActive(v === "active"),
    );
    return () => sub.remove();
  }, []);
  const queryKey = [gameRooms.truth.cache, owner, code];
  const query = useQuery({
    queryKey,
    enabled: !!code && focused && active,
    queryFn: () =>
      rpcAs<Room>(owner, gameRooms.truth.rpc, { p_op: "read", p_code: code }),
    refetchInterval: (q) =>
      focused &&
      active &&
      !["closed", "finished"].includes(q.state.data?.phase ?? "")
        ? 1500
        : false,
    retry: 1,
  });
  const room = query.data;
  const timed = room?.phase === "choose" || room?.phase === "respond";
  const mine = !!room && room.seat === 1 + ((room.turn - 1) % 2);
  useEffect(() => setReply(""), [room?.turn, code]);
  const seconds = useSecondsLeft(
    timed && room.remaining != null
      ? query.dataUpdatedAt + room.remaining * 1000
      : 0,
    focused && active,
  );
  const missing =
    query.error instanceof RpcError &&
    query.error.reason === "room_unavailable";
  async function reset() {
    await AsyncStorage.removeItem(storage);
    client.removeQueries({ queryKey, exact: true });
    setCode("");
    setReply("");
    setEntry("");
    setNote("");
  }
  async function act(op: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNote("");
    try {
      await client.cancelQueries({ queryKey, exact: true });
      const r = await rpcAs<Room>(owner, gameRooms.truth.rpc, {
        p_op: op,
        p_code: op === "join" ? entry.trim().toUpperCase() : code,
        p_text:
          op === "answer"
            ? reply.trim()
            : ["create", "join"].includes(op)
              ? "deck32"
              : "",
        p_turn: room?.turn ?? 0,
      });
      if (!r?.code) throw Error();
      if (op === "leave") {
        await reset();
        return;
      }
      if (code !== r.code) {
        await AsyncStorage.setItem(storage, r.code);
        setCode(r.code);
      }
      client.setQueryData([gameRooms.truth.cache, owner, r.code], r);
    } catch (e) {
      const why = e instanceof RpcError ? e.reason : "";
      setNote(
        uiText(
          why === "invalid_text"
            ? "1–240 karakterlik bir yanıt yaz."
            : why === "room_unavailable"
              ? "Oda bulunamadı veya dolu."
              : why === "room_rate_limit"
                ? "Çok fazla oda denemesi yaptın. Bir dakika sonra tekrar dene."
                : why === "already_in_room"
                  ? "Önce açık odandan ayrıl."
                  : why === "age_restricted"
                    ? "Bu oyun 18 yaş ve üzeri hesaplara açık."
                    : "Bağlantı kurulamadı. Tekrar dene.",
        ),
      );
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  const button = (label: string, op: string, disabled = false) => (
    <PillButton
      label={uiText(label)}
      onPress={() =>
        op === "leave" ? confirmRoomExit(() => void act("leave")) : void act(op)
      }
      disabled={busy || disabled}
    />
  );
  return (
    <FrameScreen title={uiText("Doğruluk mu Cesaret mi?")} back>
      <View style={s.wrap}>
        {!loaded ? (
          <Text style={s.light}>{uiText("Yükleniyor…")}</Text>
        ) : !code ? (
          <RoomEntrance
            game="truth"
            entry={entry}
            onEntry={setEntry}
            onCreate={() => void act("create")}
            onJoin={() => void act("join")}
            busy={busy}
          >
            <Text style={s.body}>
              {uiText(
                "Altı tur boyunca sırayla bir kart seçin. Yanıtınız ikinize görünür. Her tur 90 saniye sürer, istediğiniz kartı pas geçebilirsiniz.",
              )}
            </Text>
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
            {query.isError && !missing && (
              <Text style={s.light}>
                {uiText("Bağlantı bekleniyor. Odan saklanıyor.")}
              </Text>
            )}
            {(room.phase === "waiting" || room.phase === "ready") && (
              <WaitingRoom
                game="truth"
                code={code}
                names={room.names}
                count={room.phase === "ready" ? 2 : 1}
                host={room.seat === 1}
                ready={room.phase === "ready"}
                busy={busy}
                onStart={() => void act("start")}
              />
            )}
            {timed && (
              <>
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <Text style={s.light}>
                    {uiText("Tur {{v1}} / 6", [room.turn])}
                  </Text>
                  <RollingClock seconds={seconds} />
                </View>
                <Text style={s.light}>
                  {mine
                    ? uiText("Sıra sende")
                    : uiText("Sıra {{v1}} adlı oyuncuda", [
                        room.names[(room.turn - 1) % 2],
                      ])}
                </Text>
                {room.phase === "choose" && mine && (
                  <View style={{ height: 335 }}>
                    <DiagonalChoice
                      disabled={busy}
                      first={{
                        label: uiText("Doğruluk"),
                        icon: ChatCircle,
                        onPress: () => void act("truth"),
                      }}
                      second={{
                        label: uiText("Cesaret"),
                        icon: Lightning,
                        onPress: () => void act("dare"),
                      }}
                    />
                  </View>
                )}
                {room.phase === "choose" && !mine && (
                  <Text style={s.light}>
                    {uiText("Arkadaşın kartını seçiyor…")}
                  </Text>
                )}
                {room.phase === "respond" && (
                  <View
                    style={[
                      s.card,
                      {
                        backgroundColor:
                          room.kind === "truth" ? frame.accent : "#FAC7AB",
                      },
                    ]}
                  >
                    <Text style={s.label}>
                      {uiText(room.kind === "truth" ? "Doğruluk" : "Cesaret")}
                    </Text>
                    <Text style={s.title}>{prompt(room)}</Text>
                    {mine && (
                      <>
                        <TextInput
                          accessibilityLabel={uiText("Yanıtın")}
                          placeholder={uiText("Yanıtın")}
                          placeholderTextColor={frame.inkSoft}
                          value={reply}
                          onChangeText={setReply}
                          maxLength={240}
                          style={s.input}
                        />
                        {button("Yanıtı paylaş", "answer", !reply.trim())}
                      </>
                    )}
                  </View>
                )}
                {mine && button("Pas geç", "pass")}
              </>
            )}
            {room.phase === "finished" && (
              <View style={s.card}>
                <Text style={s.title}>{uiText("Altı tur tamamlandı!")}</Text>
              </View>
            )}
            {room.phase === "finished" && (
              <RematchCard
                key={code}
                game="truth"
                owner={owner}
                code={code}
                names={room.names}
                active={focused && active}
                onSameGame={setCode}
              />
            )}
            {room.phase === "closed" && <ReturnToGameChat />}
            {room.history
              .slice()
              .reverse()
              .map((h) => (
                <View key={h.turn} style={s.card}>
                  <Text style={s.label}>
                    {room.names[(h.turn - 1) % 2]} ·{" "}
                    {uiText("Tur {{v1}} / 6", [h.turn])}
                  </Text>
                  {!!h.card && <Text style={s.body}>{prompt(h)}</Text>}
                  <Text style={s.body}>
                    {h.status === "answer"
                      ? h.text
                      : uiText(
                          h.status === "pass" ? "Pas geçti" : "Süre doldu",
                        )}
                  </Text>
                </View>
              ))}
            {room.phase === "closed" && (
              <Text style={s.light}>{uiText("Oda kapandı.")}</Text>
            )}
            {["closed", "finished"].includes(room.phase) ? (
              <PillButton
                label={uiText("Oda seçimine dön")}
                onPress={() => void reset()}
              />
            ) : (
              button("Odadan ayrıl", "leave")
            )}
          </>
        )}
        {!!note && (
          <Text accessibilityRole="alert" style={s.light}>
            {note}
          </Text>
        )}
      </View>
    </FrameScreen>
  );
}
const s = StyleSheet.create({
  wrap: { paddingHorizontal: 16, gap: 14 },
  card: {
    backgroundColor: frame.paper,
    borderRadius: 26,
    padding: 20,
    gap: 14,
  },
  title: { color: frame.ink, fontSize: 28, fontWeight: "800" },
  label: { color: frame.inkSoft, fontWeight: "700" },
  body: { color: frame.ink, fontSize: 16 },
  light: { color: frame.onCanvas, fontSize: 16, fontWeight: "600" },
  input: {
    minHeight: 48,
    borderRadius: 15,
    backgroundColor: frame.paperRaised,
    paddingHorizontal: 14,
    color: frame.ink,
  },
});
