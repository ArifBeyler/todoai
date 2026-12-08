import { RematchCard } from "@/src/games/RematchCard";
import { ReturnToGameChat } from "@/src/games/ReturnToGameChat";
import { confirmRoomExit } from "@/src/games/confirmRoomExit";
import { RoomRecovery } from "@/src/games/RoomRecovery";
import { gameRooms } from "@/src/games/roomInvite";
import { RoomEntrance, WaitingRoom } from "@/src/games/RoomLobby";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useIsFocused } from "@react-navigation/native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { frame, FrameScreen, PillButton } from "@/src/ui/frame";
import { RpcError, rpcAs } from "@/src/discovery/nearby";
import { useAccount, useIsRealAccount } from "@/src/social/account";

import { PongTable } from "@/src/games/PongTable";

type Room = {
  code: string;
  phase: "waiting" | "ready" | "playing" | "finished" | "closed";
  shot: number;
  shooter: number;
  turnShot: number;
  lastPlayer: number | null;
  player: number;
  cleared: number[];
  lastThrow: [number, number, number] | null;
  scores: number[];
  lastHit: boolean | null;
  names: (string | null)[];
};
export default function Cups() {
  useUiLanguage();
  const owner = useAccount((s) => s.userId),
    real = useIsRealAccount();
  return !real || !owner ? (
    <FrameScreen title={uiText("Bardak Atışı")} back>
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
    storage = gameRooms.cups.storage + owner;
  const [code, setCode] = useState(""),
    [entry, setEntry] = useState(""),
    [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false),
    [note, setNote] = useState("");
  const [active, setActive] = useState(AppState.currentState === "active");
  const lock = useRef(false);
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
  const queryKey = [gameRooms.cups.cache, owner, code];
  const query = useQuery({
    queryKey,
    enabled: !!code && focused && active,
    queryFn: () =>
      rpcAs<Room>(owner, gameRooms.cups.rpc, { p_op: "read", p_code: code }),
    refetchInterval: (q) =>
      focused &&
      active &&
      !["closed", "finished"].includes(q.state.data?.phase ?? "")
        ? 1500
        : false,
    retry: 1,
  });
  const room = query.data;
  const missing =
    query.error instanceof RpcError &&
    query.error.reason === "room_unavailable";
  async function reset() {
    await AsyncStorage.removeItem(storage);
    client.removeQueries({ queryKey, exact: true });
    setCode("");
    setEntry("");
    setNote("");
  }
  async function act(op: string, x?: number, y?: number) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNote("");
    try {
      await client.cancelQueries({ queryKey, exact: true });
      const r = await rpcAs<Room>(owner, gameRooms.cups.rpc, {
        p_op: op,
        p_code: op === "join" ? entry.trim().toUpperCase() : code,
        p_shot: room?.shot ?? 0,
        p_x: x ?? null,
        p_y: y ?? null,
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
      client.setQueryData([gameRooms.cups.cache, owner, r.code], r);
    } catch (e) {
      const why = e instanceof RpcError ? e.reason : "";
      setNote(
        uiText(
          why === "room_unavailable"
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
  return (
    <FrameScreen
      title={uiText("Bardak Atışı")}
      back
      scroll={room?.phase !== "playing"}
    >
      <View style={s.wrap}>
        {!loaded ? (
          <Text style={s.light}>{uiText("Yükleniyor…")}</Text>
        ) : !code ? (
          <RoomEntrance
            game="cups"
            entry={entry}
            onEntry={setEntry}
            onCreate={() => void act("create")}
            onJoin={() => void act("join")}
            busy={busy}
          >
            <Text style={s.body}>
              {uiText("10 bardağı ilk temizleyen kazanır")}
            </Text>
            <Text style={s.body}>
              {uiText(
                "Her sırada iki atış yap. İkisini de sokarsan ilk ıskana kadar devam et.",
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
            {["waiting", "ready"].includes(room.phase) && (
              <WaitingRoom
                game="cups"
                code={code}
                names={room.names}
                count={room.phase === "ready" ? 2 : 1}
                host={room.player === 1}
                ready={room.phase === "ready"}
                busy={busy}
                onStart={() => void act("start")}
              />
            )}
            {(room.phase === "playing" || room.phase === "finished") && (
              <Text style={s.light}>
                {room.names[0]} {room.scores[0]}　·　{room.names[1]}{" "}
                {room.scores[1]}
              </Text>
            )}
            {room.phase === "playing" && (
              <View style={s.card}>
                <Text style={s.label}>
                  {room.names[room.shooter - 1]} ·{" "}
                  {room.turnShot > 2
                    ? uiText("Seri atış")
                    : uiText("Atış {{v1}} / 2", [room.turnShot])}
                </Text>
                <PongTable
                  key={room.shot}
                  mine={room.player === room.shooter}
                  replay={
                    room.lastPlayer !== room.player ? room.lastThrow : null
                  }
                  cleared={room.cleared[room.shooter - 1]}
                  busy={busy}
                  active={focused && active}
                  submit={(x, y) => void act("throw", x, y)}
                />
              </View>
            )}
            {room.lastHit !== null && room.phase !== "closed" && (
              <Text style={s.light}>
                {uiText(
                  room.lastHit ? "Son atış isabetli!" : "Son atış kaçtı.",
                )}
              </Text>
            )}
            {room.phase === "finished" && (
              <Text style={s.light}>
                {room.scores[0] === room.scores[1]
                  ? uiText("Berabere!")
                  : uiText("Kazanan: {{v1}}", [
                      room.names[room.scores[0] > room.scores[1] ? 0 : 1] ||
                        uiText("Oyuncu"),
                    ])}
              </Text>
            )}
            {room.phase === "closed" && (
              <Text style={s.light}>{uiText("Oda kapandı.")}</Text>
            )}
            {room.phase === "finished" && (
              <RematchCard
                key={code}
                game="cups"
                owner={owner}
                code={code}
                names={room.names}
                active={focused && active}
                onSameGame={setCode}
              />
            )}
            {room.phase === "closed" && <ReturnToGameChat />}
            {["closed", "finished"].includes(room.phase) ? (
              <PillButton
                label={uiText("Oda seçimine dön")}
                onPress={() => void reset()}
              />
            ) : (
              <PillButton
                label={uiText("Odadan ayrıl")}
                disabled={busy}
                onPress={() => confirmRoomExit(() => void act("leave"))}
              />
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
});
