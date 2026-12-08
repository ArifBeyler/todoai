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
import { appLocale, uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { frame, FrameScreen, PillButton } from "@/src/ui/frame";
import { RpcError, rpcAs } from "@/src/discovery/nearby";
import { useAccount, useIsRealAccount } from "@/src/social/account";

type Room = {
  code: string;
  phase: "waiting" | "clue" | "vote" | "result" | "closed";
  seat: number;
  names: string[];
  word: string | null;
  clues: Record<string, string>;
  voted: boolean;
  votesCast: number;
  remaining: number | null;
  oddSeat: number | null;
  oddWord: string | null;
  commonWord: string | null;
  caught: boolean | null;
};
export default function OddWord() {
  useUiLanguage();
  const owner = useAccount((s) => s.userId),
    real = useIsRealAccount();
  return !real || !owner ? (
    <FrameScreen title={uiText("Farklı Kelime")} back>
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
    storage = gameRooms.odd.storage + owner;
  const [code, setCode] = useState(""),
    [entry, setEntry] = useState(""),
    [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false),
    [note, setNote] = useState("");
  const [active, setActive] = useState(AppState.currentState === "active");
  const lock = useRef(false);
  const [clue, setClue] = useState("");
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
  const queryKey = [gameRooms.odd.cache, owner, code];
  const query = useQuery({
    queryKey,
    enabled: !!code && focused && active,
    queryFn: () =>
      rpcAs<Room>(owner, gameRooms.odd.rpc, { p_op: "read", p_code: code }),
    refetchInterval: (q) =>
      focused &&
      active &&
      !["closed", "result"].includes(q.state.data?.phase ?? "")
        ? 1500
        : false,
    retry: 1,
  });
  const room = query.data;
  const timed = room?.phase === "clue" || room?.phase === "vote";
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
    setClue("");
    setEntry("");
    setNote("");
  }
  async function act(op: string, vote?: number) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNote("");
    try {
      await client.cancelQueries({ queryKey, exact: true });
      const r = await rpcAs<Room>(owner, gameRooms.odd.rpc, {
        p_op: op,
        p_code: op === "join" ? entry.trim().toUpperCase() : code,
        p_text:
          op === "clue" ? clue : op === "start" ? appLocale().slice(0, 2) : "",
        p_vote: vote ?? null,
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
      client.setQueryData([gameRooms.odd.cache, owner, r.code], r);
    } catch (e) {
      const why = e instanceof RpcError ? e.reason : "";
      setNote(
        uiText(
          why === "forbidden_word"
            ? "Kelimen ipucunda geçemez."
            : why === "invalid_text"
              ? "1–100 karakterlik bir ipucu yaz."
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
    <FrameScreen title={uiText("Farklı Kelime")} back>
      <View style={s.wrap}>
        {!loaded ? (
          <Text style={s.light}>{uiText("Yükleniyor…")}</Text>
        ) : !code ? (
          <RoomEntrance
            game="odd"
            entry={entry}
            onEntry={setEntry}
            onCreate={() => void act("create")}
            onJoin={() => void act("join")}
            busy={busy}
          >
            <Text style={s.body}>
              {uiText(
                "3–6 kişi kodla katılır. Herkes kelimesini söylemeden bir ipucu verir. Sonra kimin farklı kelimeyi aldığını oylayın.",
              )}
            </Text>
            <Text style={s.body}>
              {uiText(
                "İpucu için 60, oy için 30 saniyen var. Süre dolunca oyun verilen cevaplarla ilerler.",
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
            {timed && (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <Text style={s.light}>
                  {uiText(
                    room.phase === "clue" ? "İpucu süresi" : "Oylama süresi",
                  )}
                </Text>
                <RollingClock seconds={seconds} />
              </View>
            )}
            {room.phase === "waiting" && (
              <WaitingRoom
                game="odd"
                code={code}
                names={room.names}
                count={room.names.length}
                host={room.seat === 1}
                ready={room.names.length >= 3}
                busy={busy}
                onStart={() => void act("start")}
              />
            )}
            {(room.phase === "clue" || room.phase === "vote") && (
              <>
                <View style={[s.card, { backgroundColor: frame.accent }]}>
                  <Text style={s.label}>{uiText("Senin kelimen")}</Text>
                  <Text style={s.title}>{room.word}</Text>
                </View>
                <View style={s.card}>
                  <Text style={s.label}>
                    {uiText("İpuçları")} · {Object.keys(room.clues).length} /{" "}
                    {room.names.length}
                  </Text>
                  {room.names.map(
                    (name, i) =>
                      room.clues[i + 1] && (
                        <Text key={i} style={s.body}>
                          {name} · {room.clues[i + 1]}
                        </Text>
                      ),
                  )}
                  {room.phase === "clue" && !room.clues[room.seat] && (
                    <>
                      <TextInput
                        style={s.input}
                        placeholder={uiText("Bir ipucu yaz…")}
                        maxLength={100}
                        value={clue}
                        onChangeText={setClue}
                      />
                      {button(
                        "İpucu gönder",
                        "clue",
                        !clue.trim() || seconds === 0 || query.isError,
                      )}
                    </>
                  )}
                  {room.phase === "clue" && room.clues[room.seat] && (
                    <Text style={s.body}>
                      {uiText("Diğer ipuçları bekleniyor.")}
                    </Text>
                  )}
                </View>
              </>
            )}
            {room.phase === "vote" && (
              <View style={s.card}>
                <Text style={s.label}>
                  {uiText("Sence kim?")} · {room.votesCast} /{" "}
                  {room.names.length}
                </Text>
                {room.voted ? (
                  <Text style={s.body}>
                    {uiText("Oyun kaydedildi. Diğer oyuncular bekleniyor.")}
                  </Text>
                ) : (
                  room.names.map(
                    (name, i) =>
                      i + 1 !== room.seat && (
                        <PillButton
                          key={i}
                          label={name}
                          disabled={busy || seconds === 0 || query.isError}
                          onPress={() => void act("vote", i + 1)}
                        />
                      ),
                  )
                )}
              </View>
            )}
            {room.phase === "result" && (
              <View style={s.card}>
                <Text style={s.title}>
                  {uiText(
                    room.votesCast === 0
                      ? "Oy kullanılmadı."
                      : room.caught
                        ? "Grup bildi!"
                        : "Farklı kelimeyi alan kazandı!",
                  )}
                </Text>
                <Text style={s.body}>
                  {room.names[(room.oddSeat ?? 1) - 1]} · {room.oddWord}
                </Text>
                <Text style={s.body}>
                  {uiText("Grubun kelimesi")} · {room.commonWord}
                </Text>
              </View>
            )}
            {room.phase === "closed" && (
              <Text style={s.light}>{uiText("Oda kapandı.")}</Text>
            )}
            {room.phase === "result" && (
              <RematchCard
                key={code}
                game="odd"
                owner={owner}
                code={code}
                names={room.names}
                active={focused && active}
                onSameGame={setCode}
              />
            )}
            {room.phase === "closed" && <ReturnToGameChat />}
            {["closed", "result"].includes(room.phase) ? (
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
