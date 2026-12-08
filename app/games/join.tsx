import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import { FrameScreen, PillButton, frame } from "@/src/ui/frame";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { rpcAs, RpcError } from "@/src/discovery/nearby";
import { gameRooms, isRoomCode, type RoomGame } from "@/src/games/roomInvite";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";

import { isPeer } from "@/src/messages/direct";

export default function JoinGame() {
  useUiLanguage();
  const params = useLocalSearchParams<{
    game?: string;
    code?: string;
    peer?: string;
  }>();
  const peer = isPeer(params.peer) ? params.peer : undefined;
  const game =
    typeof params.game === "string" &&
    Object.prototype.hasOwnProperty.call(gameRooms, params.game)
      ? (params.game as RoomGame)
      : null;
  const code = typeof params.code === "string" ? params.code.toUpperCase() : "";
  const valid = !!game && isRoomCode(code);
  const owner = useAccount((s) => s.userId),
    real = useIsRealAccount(),
    focused = useIsFocused(),
    client = useQueryClient();
  const [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!valid || !game || !owner || !real || !focused) return;
    let live = true;
    setError("");
    const config = gameRooms[game];
    async function join() {
      try {
        const room = await rpcAs<{ code: string; phase: string }>(
          owner!,
          config.rpc,
          {
            p_op: "join",
            p_code: code,
            ...(game === "truth" ? { p_text: "deck32" } : {}),
          },
        );
        if (!live) return;
        if (!room || room.code !== code || room.phase === "closed")
          throw new RpcError("offline", "room_unavailable");
        await AsyncStorage.setItem(config.storage + owner, code);
        if (!live) return;
        client.setQueryData([config.cache, owner, code], room);
        router.replace({
          pathname: "/games/" + game,
          params: peer ? { peer } : {},
        } as Href);
      } catch (e) {
        if (live)
          setError(
            e instanceof RpcError && e.reason === "already_in_room"
              ? "Önce açık odandan ayrıl."
              : e instanceof RpcError && e.reason === "room_unavailable"
                ? "Oda bulunamadı veya dolu."
                : e instanceof RpcError && e.reason === "room_rate_limit"
                  ? "Çok fazla oda denemesi yaptın. Bir dakika sonra tekrar dene."
                  : e instanceof RpcError && e.reason === "age_restricted"
                    ? "Bu oyun 18 yaş ve üzeri hesaplara açık."
                    : "Bağlantı kurulamadı. Tekrar dene.",
          );
      }
    }
    void join();
    return () => {
      live = false;
    };
  }, [game, code, valid, owner, real, focused, client, retry, peer]);
  return (
    <FrameScreen title={uiText(game ? gameRooms[game].title : "Oyunlar")} back>
      <View style={{ margin: 16, gap: 16 }}>
        {!valid ? (
          <Text style={{ color: frame.onCanvas }}>
            {uiText("Geçersiz oda daveti.")}
          </Text>
        ) : !real || !owner ? (
          <PillButton
            label={uiText("Hesabını bağla")}
            onPress={() => router.push("/account")}
          />
        ) : (
          <>
            <Text style={{ color: frame.onCanvas }}>
              {uiText(error || "Oda açılıyor…")}
            </Text>
            {!!error && (
              <PillButton
                label={uiText("Tekrar dene")}
                onPress={() => setRetry((v) => v + 1)}
              />
            )}
          </>
        )}
        {game && error === "Önce açık odandan ayrıl." && (
          <PillButton
            label={uiText("Odama dön")}
            onPress={() => router.push(("/games/" + game) as Href)}
          />
        )}
      </View>
    </FrameScreen>
  );
}
