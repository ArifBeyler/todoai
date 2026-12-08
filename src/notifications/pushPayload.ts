import { isPeer } from "@/src/messages/direct";

export type DmPush = { type: "direct_message"; other_id: string; recipient_id: string; message_id: string };

export type CrushPush = { type: "crush_suggestions"; recipient_id: string };

export function remotePayload(request: { content: { data?: unknown }; trigger?: unknown }): DmPush | CrushPush | null {
  const trigger = request.trigger as { type?: string; payload?: unknown } | null;
  if (trigger?.type !== "push") return null;
  for (const value of [trigger.payload, request.content.data]) {
    if (!value || typeof value !== "object") continue;
    const d = value as Record<string, unknown>;
    if (d.type === "crush_suggestions" && isPeer(d.recipient_id))
      return { type: "crush_suggestions", recipient_id: d.recipient_id };
    if (d.type === "direct_message" && isPeer(d.other_id) && isPeer(d.recipient_id) && isPeer(d.message_id) &&
        d.other_id !== d.recipient_id) return d as DmPush;
  }
  return null;
}
