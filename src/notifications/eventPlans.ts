import { isPeer } from "@/src/messages/direct";
import { rpcAs, RpcError } from "@/src/discovery/nearby";
import type { AppNotification } from "./notifications";

export async function readEventPlanNotices(owner: string): Promise<AppNotification[]> {
  let data: unknown;
  try {
    data = await rpcAs(owner, "list_event_plan_notices");
  } catch (error) {
    if (error instanceof RpcError && ["age_restricted", "not_real_account"].includes(error.reason ?? "")) return [];
    throw error;
  }
  if (!Array.isArray(data)) throw new Error("invalid_event_plan_notices");
  return data.flatMap(row => {
    if (!row || !isPeer(row.plan_id) || typeof row.title !== "string" || typeof row.hosting !== "boolean" ||
      typeof row.other_name !== "string" || !Number.isFinite(Date.parse(row.starts_at)) ||
      !Number.isFinite(Date.parse(row.joined_at))) return [];
    return [{
      id: `event-plan-${row.plan_id}-${row.joined_at}`, kind: "event_plan", at: row.joined_at,
      eventPlan: { id: row.plan_id, title: row.title, startsAt: row.starts_at, hosting: row.hosting, name: row.other_name },
    }];
  });
}
