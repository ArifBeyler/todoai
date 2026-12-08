import { uiText } from "@/src/i18n/uiCopy";
// A map card uses a per-viewer daily token. An established relationship uses
// its counterpart's id, so the request can still be answered after midnight.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { nearbyKey, rpcAs, RpcError, type NearbySnapshot } from "@/src/discovery/nearby";
import { useAccount, useIsRealAccount } from "./account";
import { friendsKey, toFriend, type RealFriend } from "./friends";

/** crush: id is the card key of a Crush suggestion; only block and report apply. */
export type Target = { kind: "map" | "relationship" | "crush"; id: string };
export type Reason = "harassment" | "fake" | "underage" | "other";
export type IntroAction = "request" | "accept" | "decline" | "cancel" | "block" | "report";
type RequestState = "incoming" | "outgoing" | "accepted";
type States = Record<string, RequestState>;
export type Pending = RealFriend & { incoming: boolean };
const pendingKey = (owner: string | null) => ["friend-requests", owner] as const;
const statesKey = (owner: string | null) => ["nearby-request-states", owner] as const;

export function useMapRequests() {
  const owner = useAccount((s) => s.userId);
  const real = useIsRealAccount();
  return useQuery({
    queryKey: statesKey(owner), enabled: real && !!owner, staleTime: 15_000,
    queryFn: async () => (await rpcAs<States>(owner!, "nearby_request_states")) ?? {},
  });
}

export function useFriendRequests() {
  const owner = useAccount((s) => s.userId);
  const real = useIsRealAccount();
  return useQuery({
    queryKey: pendingKey(owner), enabled: real && !!owner, staleTime: 10_000,
    queryFn: async (): Promise<Pending[]> => {
      type Card = { requester_id: string; addressee_id: string; display_name: string; avatar: unknown };
      const cards = await rpcAs<Card[]>(owner!, "pending_request_cards");
      if (useAccount.getState().userId !== owner) throw new RpcError("account_changed");
      return (cards ?? []).map((c) => {
        const incoming = c.addressee_id === owner;
        const friend = toFriend({
          id: incoming ? c.requester_id : c.addressee_id, display_name: c.display_name, avatar: c.avatar, handle: null,
        });
        return { ...friend, incoming };
      });
    },
  });
}

export function introError(e: unknown): string {
  const reason = e instanceof RpcError ? (e.reason ?? e.kind) : "";
  switch (reason) {
    case "unavailable":
    case "invalid_target": return uiText("Bu karta artık erişilemiyor. Haritayı yenileyebilirsin.");
    case "requests_closed":
    case "declined_recently": return uiText("Bu kişiye şu anda yeni istek gönderilemiyor.");
    case "no_pending_request":
    case "not_friends": return uiText("Bu istek artık beklemiyor. Listeyi yenile.");
    case "age_restricted":
    case "underage": return uiText("Tanışma istekleri yetişkin hesaplarına açık.");
    case "rate_limited": return uiText("Bir süre bekleyip yeniden dene.");
    case "account_changed":
    case "session_expired":
    case "not_real_account": return uiText("Hesabın değişti veya oturumun sona erdi. Yeniden giriş yap.");
    default: return uiText("İşlem tamamlanamadı. Bağlantını kontrol edip tekrar dene.");
  }
}

type Change = { action: IntroAction; reason?: Reason };
export function useIntroAction(target: Target, onDone?: (action: IntroAction) => void) {
  const owner = useAccount((s) => s.userId);
  const client = useQueryClient();
  const lock = useRef(false);
  const mutation = useMutation({
    mutationFn: async ({ action, reason }: Change) => {
      if (!owner || owner !== useAccount.getState().userId) throw new RpcError("account_changed");
      if (action === "request") return rpcAs<string>(owner, "nearby_request", { person_key: target.id });
      if (action === "accept" || action === "decline")
        return rpcAs<string>(owner, "respond_friend_request", { requester: target.id, accept: action === "accept" });
      if (action === "cancel") return rpcAs(owner, "unfriend", { other: target.id });
      if (target.kind === "crush")
        return rpcAs(owner, "crush_card_safety", { p_card_key: target.id, p_reason: action === "report" ? reason : null });
      const scope = target.kind === "map" ? "nearby" : "relationship";
      const args = target.kind === "map" ? { person_key: target.id } : { other: target.id };
      return rpcAs(owner, scope + "_" + action, action === "report" ? { ...args, reason } : args);
    },
    onSuccess(result, { action }) {
      if (!owner || owner !== useAccount.getState().userId) return;
      const mapKey = nearbyKey(owner);
      if (action === "request") {
        client.setQueryData<States>(statesKey(owner), (old) => ({
          ...old, [target.id]: result === "accepted" ? "accepted" : "outgoing",
        }));
      } else {
        if (target.kind === "relationship") {
          client.setQueryData<Pending[]>(pendingKey(owner), (old) => old?.filter((p) => p.id !== target.id));
        }
        if (action === "block" || action === "report") {
          client.removeQueries({ queryKey: ["direct-messages", owner] });
          if (target.kind === "crush") {
            client.setQueryData<{ card_key?: string }[]>(["crush-list", owner], (old) => old?.filter((c) => c.card_key !== target.id));
          }
          void client.invalidateQueries({ queryKey: ["blocks", owner] });
          if (target.kind === "relationship") {
            client.setQueryData<RealFriend[]>(friendsKey(owner), (old) => old?.filter((p) => p.id !== target.id));
          }
          client.setQueryData<NearbySnapshot>(mapKey, (old) => old && ({
            ...old, people: target.kind === "map" ? old.people.filter((p) => p.key !== target.id) : [],
          }));
        }
      }
      onDone?.(action);
      for (const queryKey of [mapKey, pendingKey(owner), friendsKey(owner), statesKey(owner), ["direct-messages", owner]])
        void client.invalidateQueries({ queryKey });
    },
  });
  const run = async (action: IntroAction, reason?: Reason) => {
    if (lock.current) return;
    lock.current = true;
    try { await mutation.mutateAsync({ action, reason }); }
    catch { /* The mounted action shows the error and keeps its retry controls. */ }
    finally { lock.current = false; }
  };
  return { run, busy: mutation.isPending, error: mutation.isError ? introError(mutation.error) : null, reset: mutation.reset };
}
