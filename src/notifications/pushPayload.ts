import { isPeer } from "@/src/messages/direct";

export type DmPush = { type: "direct_message"; other_id: string; recipient_id: string; message_id: string };

export type CrushPush = { type: "crush_suggestions"; recipient_id: string };

/** request: someone asked to connect; accepted: your request was accepted
 *  (other_id is the new friend); event_plan: someone joined your event. */
export type SocialPush =
  | { type: "social"; kind: "request"; recipient_id: string }
  | { type: "social"; kind: "accepted"; recipient_id: string; other_id: string }
  | { type: "social"; kind: "event_plan"; recipient_id: string; subject: string };

export type RemotePush = DmPush | CrushPush | SocialPush;

function social(d: Record<string, unknown>): SocialPush | null {
  if (!isPeer(d.recipient_id)) return null;
  if (d.kind === "request") return { type: "social", kind: "request", recipient_id: d.recipient_id };
  if (d.kind === "accepted" && isPeer(d.other_id) && d.other_id !== d.recipient_id)
    return { type: "social", kind: "accepted", recipient_id: d.recipient_id, other_id: d.other_id };
  if (d.kind === "event_plan" && isPeer(d.subject))
    return { type: "social", kind: "event_plan", recipient_id: d.recipient_id, subject: d.subject };
  return null;
}

export function remotePayload(request: { content: { data?: unknown }; trigger?: unknown }): RemotePush | null {
  const trigger = request.trigger as { type?: string; payload?: unknown } | null;
  if (trigger?.type !== "push") return null;
  for (const value of [trigger.payload, request.content.data]) {
    if (!value || typeof value !== "object") continue;
    const d = value as Record<string, unknown>;
    if (d.type === "social") {
      const s = social(d);
      if (s) return s;
      continue;
    }
    if (d.type === "crush_suggestions" && isPeer(d.recipient_id))
      return { type: "crush_suggestions", recipient_id: d.recipient_id };
    if (d.type === "direct_message" && isPeer(d.other_id) && isPeer(d.recipient_id) && isPeer(d.message_id) &&
        d.other_id !== d.recipient_id) return d as DmPush;
  }
  return null;
}
