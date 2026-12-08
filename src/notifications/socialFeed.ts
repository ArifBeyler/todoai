import type { QueryClient } from "@tanstack/react-query";
import { rpcAs } from "@/src/discovery/nearby";
import { readPage, type ThreadPreview } from "@/src/messages/direct";
import { supabase } from "@/src/services/supabase";
import { useAccount } from "@/src/social/account";
import { toFriend } from "@/src/social/friends";
import type { AppNotification } from "./notifications";

type RequestCard = { requester_id: string; addressee_id: string; display_name: string; avatar: unknown };

export async function readSocialFeed(owner: string, client: QueryClient): Promise<AppNotification[]> {
  const [threads, cards, requests] = await Promise.all([
    rpcAs<ThreadPreview[]>(owner, "list_message_threads"),
    rpcAs<RequestCard[]>(owner, "pending_request_cards"),
    supabase.from("friendships").select("id, requester_id, created_at").eq("addressee_id", owner).eq("status", "pending"),
  ]);
  if (requests.error) throw requests.error;
  if (!threads || !cards || useAccount.getState().userId !== owner) throw new Error("account_changed");

  const rows: AppNotification[] = [];
  const incoming = new Map(cards.filter(c => c.addressee_id === owner).map(c => [c.requester_id, c]));
  for (const request of requests.data) {
    const card = incoming.get(request.requester_id);
    if (!card) continue;
    const person = toFriend({ id: card.requester_id, display_name: card.display_name, avatar: card.avatar, handle: null });
    rows.push({ id: `request-${request.id}-${request.created_at}`, kind: "friend_request", at: request.created_at, person });
  }

  // A reply from the viewer must not replace the incoming messages in their feed.
  const active = threads.filter(t => t.last_id);
  for (let start = 0; start < active.length; start += 4) {
    await Promise.all(active.slice(start, start + 4).map(async t => {
      const messages = await client.fetchQuery({
        queryKey: ["direct-messages", owner, "notification-page", t.other_id, t.last_id],
        queryFn: () => readPage(owner, t.other_id, null),
        staleTime: Infinity, gcTime: 30_000,
      });
      const person = toFriend({ id: t.other_id, display_name: t.display_name, avatar: t.avatar, handle: null });
      for (const msg of messages) {
        if (msg.sender_id === t.other_id)
          rows.push({ id: "message-" + msg.id, kind: "message", at: msg.created_at, text: msg.body, person });
      }
    }));
  }
  if (useAccount.getState().userId !== owner) throw new Error("account_changed");
  return rows;
}
