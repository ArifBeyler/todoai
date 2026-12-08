import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowsClockwise,
  ArrowUpRight,
  CaretRight,
  Lightning,
  Trophy,
  IdentificationCard,
  Detective,
  Shuffle,
  LockSimple,
} from "phosphor-react-native";
import { rpcAs, RpcError } from "@/src/discovery/nearby";
import { uiText } from "@/src/i18n/uiCopy";
import { appLocale } from "@/src/i18n/config";
import { frame } from "@/src/ui/frame";
import { haptic } from "@/src/ui/motion";
import { gameRooms, type RoomGame } from "./roomInvite";
import { ReturnToGameChat } from "./ReturnToGameChat";

const icons = {
  who: IdentificationCard,
  cups: Trophy,
  truth: Lightning,
  odd: Detective,
};
const allGames: RoomGame[] = ["who", "cups", "truth", "odd"];
type Offer = {
  state: "idle" | "pending" | "ready" | "declined" | "expired";
  offer: string | null;
  target: RoomGame | null;
  nextCode: string | null;
  total: number;
  count: number;
  mine: boolean;
  proposerSeat: number | null;
};
type Props = {
  game: RoomGame;
  owner: string;
  code: string;
  names: (string | null)[];
  active: boolean;
  onSameGame: (code: string) => void;
};
export function RematchCard({
  game,
  owner,
  code,
  names,
  active,
  onSameGame,
}: Props) {
  const { peer } = useLocalSearchParams<{ peer?: string }>();
  const client = useQueryClient();
  const key = ["mola-rematch", owner, game, code] as const;
  const [choosing, setChoosing] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false),
    mounted = useRef(true),
    followOffer = useRef<string | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const request = (op: string, offer?: string | null, target?: RoomGame) =>
    rpcAs<Offer>(owner, "mola_rematch", {
      p_game: game,
      p_code: code,
      p_op: op,
      p_offer: offer ?? null,
      p_target: target ?? null,
      p_locale: appLocale() === "en-US" ? "en" : "tr",
    });
  const q = useQuery({
    queryKey: key,
    queryFn: () => request("read"),
    enabled: active,
    retry: 1,
    refetchInterval: (q) =>
      !active || q.state.data?.state === "ready"
        ? false
        : q.state.data?.state === "pending"
          ? 2000
          : 5000,
  });
  const proposal = q.data;
  const pending = proposal?.state === "pending",
    ready = proposal?.state === "ready";
  const target = proposal?.target ?? game;
  const Icon = icons[pending || ready ? target : game];
  async function respond(
    op: "propose" | "decline" | "accept",
    choice?: RoomGame,
  ) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    haptic("select");
    try {
      await client.cancelQueries({ queryKey: key, exact: true });
      const next = await request(op, proposal?.offer, choice);
      if (!next) throw Error();
      client.setQueryData(key, next);
      if (mounted.current) setChoosing(false);
    } catch (e) {
      if (mounted.current)
        setError(
          uiText(
            e instanceof RpcError && e.reason === "already_in_room"
              ? "Bir oyuncunun bu oyunda açık bir odası var."
              : e instanceof RpcError && e.reason === "room_rate_limit"
                ? "Çok fazla oda denemesi yaptın. Bir dakika sonra tekrar dene."
                : "Bağlantı kurulamadı. Tekrar dene.",
          ),
        );
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const enter = useCallback(async () => {
    if (!proposal?.target || !proposal.nextCode || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const nextGame = proposal.target,
        next = proposal.nextCode,
        config = gameRooms[nextGame];
      const room = await rpcAs<{ code: string; phase: string }>(
        owner,
        config.rpc,
        { p_op: "read", p_code: next },
      );
      if (!mounted.current) return;
      if (!room || room.code !== next || room.phase === "closed")
        throw new RpcError("offline", "room_unavailable");
      await AsyncStorage.setItem(config.storage + owner, next);
      if (!mounted.current) return;
      client.setQueryData([config.cache, owner, next], room);
      if (nextGame === game) onSameGame(next);
      else {
        if (
          (await AsyncStorage.getItem(gameRooms[game].storage + owner)) === code
        )
          await AsyncStorage.removeItem(gameRooms[game].storage + owner);
        if (mounted.current)
          router.replace({
            pathname: "/games/" + nextGame,
            params: typeof peer === "string" ? { peer } : {},
          } as Href);
      }
    } catch (e) {
      if (mounted.current)
        setError(
          uiText(
            e instanceof RpcError && e.reason === "room_unavailable"
              ? "Oda bulunamadı veya dolu."
              : "Bağlantı kurulamadı. Tekrar dene.",
          ),
        );
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [proposal, owner, client, code, game, onSameGame, peer]);
  useEffect(() => {
    if (!active || !proposal) return;
    if (proposal.state === "pending" && proposal.mine)
      followOffer.current = proposal.offer;
    if (
      proposal.state === "ready" &&
      followOffer.current === proposal.offer &&
      !busy
    ) {
      followOffer.current = null;
      void enter();
    }
  }, [proposal, active, busy, enter]);
  const primary = ready
    ? "Yeni oyuna geç"
    : pending
      ? proposal?.mine
        ? "Yanıt bekleniyor"
        : "Kabul et"
      : "Rövanş iste";
  const blocked = busy || !proposal || Boolean(pending && proposal.mine);
  const otherGames = allGames.filter((g) => g !== game);
  return (
    <View style={styles.stack}>
      <View style={styles.ticket}>
        <View style={styles.top}>
          <View style={styles.symbol}>
            <Icon color={frame.accent} size={24} weight="duotone" />
          </View>
          <Text style={styles.caption}>
            {uiText(gameRooms[pending || ready ? target : game].title)}
          </Text>
          <ArrowsClockwise color={frame.inkSoft} size={22} />
        </View>
        <Text accessibilityRole="header" style={styles.heading}>
          {uiText(
            ready
              ? "Yeni tur hazır"
              : pending
                ? "Rövanş teklifi"
                : "Bir tur daha?",
          )}
        </Text>
        {pending && (
          <Text accessibilityLiveRegion="polite" style={styles.copy}>
            {uiText("{{v1}} teklif etti · {{v2}}/{{v3}} hazır", [
              names[(proposal?.proposerSeat ?? 1) - 1] ?? uiText("Oyuncu"),
              proposal?.count,
              proposal?.total,
            ])}
          </Text>
        )}
        {proposal?.state === "declined" && (
          <Text style={styles.copy}>{uiText("Önceki teklif kapandı.")}</Text>
        )}
        {proposal?.state === "expired" && (
          <Text style={styles.copy}>{uiText("Teklifin süresi doldu.")}</Text>
        )}
        <View style={styles.perforation} />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: blocked }}
          disabled={blocked}
          style={({ pressed }) => [
            styles.primary,
            pressed && styles.pressed,
            blocked && styles.dim,
          ]}
          onPress={() => {
            if (ready) void enter();
            else if (pending) {
              followOffer.current = proposal?.offer ?? null;
              void respond("accept");
            } else void respond("propose", game);
          }}
        >
          <Text style={styles.buttonText}>{uiText(primary)}</Text>
          <ArrowUpRight size={22} color={frame.accentInk} />
        </Pressable>
        {pending && (
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            style={styles.link}
            onPress={() => void respond("decline")}
          >
            <Text style={styles.linkText}>
              {uiText(proposal?.mine ? "Tekliften vazgeç" : "Şimdi değil")}
            </Text>
          </Pressable>
        )}
        {!pending && !ready && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{
              expanded: choosing,
              disabled: !proposal || busy,
            }}
            disabled={!proposal || busy}
            style={styles.link}
            onPress={() => setChoosing((v) => !v)}
          >
            <Shuffle size={19} color={frame.ink} />
            <Text style={styles.linkText}>{uiText("Başka oyun seç")}</Text>
          </Pressable>
        )}
        {!pending &&
          !ready &&
          choosing &&
          otherGames.map((g) => {
            const compatible = (g === "odd") === (proposal?.total ?? 2) >= 3;
            const capacity = uiText(g === "odd" ? "3–6 kişi" : "2 kişi");
            const NextIcon = icons[g];
            return (
              <Pressable
                accessibilityRole="button"
                key={g}
                accessibilityLabel={
                  uiText(gameRooms[g].title) + " · " + capacity
                }
                accessibilityState={{ disabled: busy || !compatible }}
                disabled={busy || !compatible}
                style={({ pressed }) => [
                  styles.option,
                  !compatible && styles.unavailable,
                  pressed && styles.pressed,
                ]}
                onPress={() => void respond("propose", g)}
              >
                <NextIcon size={23} color={frame.ink} />
                <View style={styles.grow}>
                  <Text style={styles.linkText}>
                    {uiText(gameRooms[g].title)}
                  </Text>
                  <Text style={styles.capacity}>{capacity}</Text>
                </View>
                {compatible ? (
                  <CaretRight color={frame.ink} size={18} />
                ) : (
                  <LockSimple color={frame.inkSoft} size={17} />
                )}
              </Pressable>
            );
          })}
        {!!error && (
          <Text accessibilityRole="alert" style={styles.copy}>
            {error}
          </Text>
        )}
        {q.isError && !proposal && (
          <Pressable
            accessibilityRole="button"
            onPress={() => void q.refetch()}
            style={styles.link}
          >
            <Text style={styles.linkText}>{uiText("Tekrar bağlan")}</Text>
          </Pressable>
        )}
      </View>
      <ReturnToGameChat />
    </View>
  );
}
const styles = StyleSheet.create({
  stack: { gap: 12 },
  ticket: {
    backgroundColor: frame.paper,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: frame.inset,
    padding: 20,
    gap: 10,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  symbol: {
    backgroundColor: frame.ink,
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "-5deg" }],
  },
  caption: { color: frame.inkSoft, fontSize: 15, fontWeight: "700", flex: 1 },
  heading: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: "900",
    color: frame.ink,
  },
  copy: { color: frame.inkSoft, fontSize: 16, lineHeight: 22 },
  perforation: {
    marginVertical: 4,
    borderColor: frame.faint,
    borderStyle: "dashed",
    borderTopWidth: 1,
  },
  primary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: frame.accent,
    paddingHorizontal: 18,
    paddingVertical: 12,
    minHeight: 50,
    borderRadius: 16,
    gap: 8,
  },
  buttonText: {
    color: frame.accentInk,
    fontWeight: "800",
    fontSize: 17,
    flexShrink: 1,
  },
  dim: { opacity: 0.75 },
  pressed: { opacity: 0.8 },
  link: {
    minHeight: 44,
    paddingHorizontal: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  linkText: { color: frame.ink, fontWeight: "700", fontSize: 16 },
  option: {
    backgroundColor: frame.paperRaised,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 48,
    borderRadius: 14,
  },
  unavailable: { backgroundColor: frame.insetSoft },
  capacity: { fontSize: 13, color: frame.inkSoft },
  grow: { flex: 1 },
});
