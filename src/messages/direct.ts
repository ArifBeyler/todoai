import { uiText } from "@/src/i18n/uiCopy";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useIsFocused } from "@react-navigation/native";
import { useAccount } from "@/src/social/account";
import { rpcAs, RpcError } from "@/src/discovery/nearby";

export type DirectMessage = { id: string; sender_id: string; body: string; created_at: string };
export type ThreadPreview = {
  other_id: string; display_name: string; avatar: unknown; last_id: string | null;
  last_body: string | null; last_sender_id: string | null; last_created_at: string | null;
};
export const PAGE_SIZE = 40;
export const dmKey = (owner: string) => ["direct-messages", owner] as const;
export const threadKey = (owner: string, peer: string) => [...dmKey(owner), "thread", peer] as const;
export const listKey = (owner: string) => [...dmKey(owner), "inbox"] as const;
export const isPeer = (id: unknown): id is string =>
  typeof id === "string" && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(id);
export const openThread = (peer: string) => router.push({ pathname: "/messages/[id]", params: { id: peer } });

export function inaccessible(error: unknown) {
  return error instanceof RpcError && (
    error.kind === "account_changed" || error.kind === "session_expired" ||
    ["unavailable", "not_real_account", "not_signed_in"].includes(error.reason ?? "")
  );
}
export function dmError(error: unknown) {
  if (inaccessible(error)) return uiText("Bu sohbete artık erişilemiyor.");
  if (error instanceof RpcError && error.reason === "invalid_message") return uiText("1 ile 2.000 karakter arasında bir mesaj yaz.");
  return uiText("Sunucuya ulaşılamadı. Bağlantını kontrol edip yeniden dene.");
}

export async function readPage(owner: string, peer: string, before: string | null = null) {
  const rows = await rpcAs<DirectMessage[]>(owner, "read_direct_messages", {
    other: peer, before_id: before, page_size: PAGE_SIZE,
  });
  if (!Array.isArray(rows)) throw new Error("invalid_response");
  return rows;
}

export function useThreadList(owner: string) {
  const focused = useIsFocused();
  return useQuery({
    queryKey: listKey(owner),
    queryFn: async () => {
      const list = await rpcAs<ThreadPreview[]>(owner, "list_message_threads");
      if (!Array.isArray(list)) throw new Error("invalid_response");
      return list;
    },
    enabled: focused, gcTime: 0, refetchInterval: focused ? 10_000 : false, retry: false,
  });
}

// A lost response can follow a successful commit. Keep the UUID and a salted
// digest across retries/restarts, without putting the message body in storage.
type Attempt = { id: string; digest: string };
const sending = new Map<string, Promise<DirectMessage>>();
export async function sendText(owner: string, peer: string, text: string): Promise<DirectMessage> {
  const key = "crushdot:dm-attempt:" + owner + ":" + peer;
  if (sending.has(key)) throw new Error("sending");
  const send = async () => {
    const saved = await AsyncStorage.getItem(key);
    let previous: Attempt | null = null;
    try { previous = saved ? JSON.parse(saved) : null; } catch { /* No saved attempt. */ }
    const digestOf = (id: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, id + ":" + text);
    let id = previous?.id;
    if (!isPeer(id) || await digestOf(id) !== previous?.digest) {
      id = Crypto.randomUUID();
      await AsyncStorage.setItem(key, JSON.stringify({ id, digest: await digestOf(id) }));
    }
    const result = await rpcAs<DirectMessage>(owner, "send_direct_message", { other: peer, client_id: id, body: text });
    if (!result?.id) throw new Error("invalid_response");
    await AsyncStorage.removeItem(key);
    return result;
  };
  const job = send();
  sending.set(key, job);
  try { return await job; } finally { sending.delete(key); }
}

export async function openMapThread(owner: string, token: string) {
  const peer = await rpcAs<string>(owner, "nearby_chat_peer", { person_key: token });
  if (!isPeer(peer)) throw new RpcError("offline", "unavailable");
  if (useAccount.getState().userId === owner) openThread(peer);
}
