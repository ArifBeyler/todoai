import { uiText } from "@/src/i18n/uiCopy";
// Real shared tasks ("birlikte görev"): persisted on the server and read and
// written only through the RPCs below, always as the signed-in account (rpcAs).
//
//   send_shared_task(p_request_id uuid, p_peer uuid, p_title text,
//                    p_starts_at timestamptz, p_duration integer, p_place text) → uuid
//   list_shared_tasks() → rows (parsed by parseRow)
//   respond_shared_task(p_id uuid, p_accept boolean) → void
//   set_shared_task_done(p_id uuid, p_done boolean) → void
//
// Every query key starts with SHARED_TASKS_KEY and the owner id, so other
// screens (the create form) invalidate with ["shared-tasks"] and one account
// never sees another's cache. No optimistic success: the UI only changes after
// the server confirmed a write. The joint frame is drawn locally from the
// server's immutable frame_spec (no image service involved), sender first and
// recipient second, so both phones draw the identical picture.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { RpcError, rpcAs } from "@/src/discovery/nearby";
import { useActiveApp } from "@/src/messages/unread";
import { renderScene, sceneFor, type Avatar } from "@/src/pixel/scene";
import { useAccount, useIsRealAccount } from "@/src/social/account";

export const SHARED_TASKS_KEY = "shared-tasks";
export const sharedTasksKey = (owner: string | null) => [SHARED_TASKS_KEY, owner ?? "none"] as const;

const POLL_MS = 15_000;

export type SharedTaskStatus = "pending" | "accepted" | "declined";

export type FrameSpec = { sender: Avatar; recipient: Avatar; title: string };

/** One row of list_shared_tasks, validated, seen from the signed-in account. */
export type SharedTaskRow = {
  id: string;
  senderId: string;
  recipientId: string;
  /** Which side the signed-in account is on. */
  role: "sender" | "recipient";
  peerId: string;
  peerName: string;
  peerAvatar: Avatar | null;
  title: string;
  startsAt: string | null;
  durationMinutes: number | null;
  place: string | null;
  status: SharedTaskStatus;
  createdAt: string;
  acceptedAt: string | null;
  myDoneAt: string | null;
  peerDoneAt: string | null;
  frame: FrameSpec | null;
};

// ── Parsing (the wire is untrusted) ───────────────────────────────────────
const STATUSES: readonly SharedTaskStatus[] = ["pending", "accepted", "declined"];
const str = (v: unknown) => (typeof v === "string" && v.length > 0 ? v : null);
const isColor = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 0xffffff;

export function parseAvatar(v: unknown): Avatar | null {
  if (!v || typeof v !== "object") return null;
  const a = v as Record<string, unknown>;
  if (!isColor(a.hair) || !isColor(a.skin) || !isColor(a.shirt)) return null;
  const out: Avatar = { hair: a.hair as number, skin: a.skin as number, shirt: a.shirt as number };
  if (Array.isArray(a.face) && a.face.every(n => typeof n === "number" && Number.isFinite(n))) out.face = a.face as number[];
  return out;
}

export function parseFrame(v: unknown): FrameSpec | null {
  if (!v || typeof v !== "object") return null;
  const f = v as Record<string, unknown>;
  const sender = parseAvatar(f.sender);
  const recipient = parseAvatar(f.recipient);
  return sender && recipient && typeof f.title === "string" ? { sender, recipient, title: f.title } : null;
}

function parseRow(raw: unknown, me: string): SharedTaskRow | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id), senderId = str(r.sender_id), recipientId = str(r.recipient_id);
  const title = typeof r.title === "string" ? r.title.trim() : "";
  const status = STATUSES.find(s => s === r.status);
  if (!id || !senderId || !recipientId || !title || !status) return null;
  // Rows that are not ours are never shown, whatever the server returned.
  if (senderId !== me && recipientId !== me) return null;
  const role = senderId === me ? "sender" : "recipient";
  const duration = typeof r.duration_minutes === "number" && Number.isFinite(r.duration_minutes) && r.duration_minutes > 0
    ? Math.round(r.duration_minutes) : null;
  const startsAt = str(r.starts_at);
  return {
    id, senderId, recipientId, role,
    peerId: role === "sender" ? recipientId : senderId,
    peerName: (typeof r.peer_name === "string" && r.peer_name.trim()) || uiText("Arkadaşın"),
    peerAvatar: parseAvatar(r.peer_avatar),
    title,
    startsAt: startsAt && !Number.isNaN(Date.parse(startsAt)) ? startsAt : null,
    durationMinutes: duration,
    place: (typeof r.place === "string" && r.place.trim()) || null,
    status,
    createdAt: str(r.created_at) ?? "",
    acceptedAt: str(r.accepted_at),
    myDoneAt: str(role === "sender" ? r.sender_done_at : r.recipient_done_at),
    peerDoneAt: str(role === "sender" ? r.recipient_done_at : r.sender_done_at),
    frame: parseFrame(r.frame_spec),
  };
}

// ── Joint frame (offline, deterministic) ──────────────────────────────────
const frameCache = new Map<string, string>();

/** Same spec → same pixels on both phones: sender is the main figure, recipient the companion. */
export function renderSharedFrame(spec: FrameSpec): string {
  const key = JSON.stringify([spec.sender, spec.recipient, spec.title]);
  let uri = frameCache.get(key);
  if (!uri) {
    uri = renderScene(sceneFor(spec.title), spec.sender, spec.recipient);
    frameCache.set(key, uri);
  }
  return uri;
}

// ── RPCs ──────────────────────────────────────────────────────────────────
export type SharedTaskError = "account_changed" | "session_expired" | "offline" | "not_allowed" | "invalid";

export const SHARED_TASK_ERROR_TEXT: Record<SharedTaskError, string> = {
  get account_changed() { return uiText("Hesap değişti. Liste yeni hesaba göre yenilendi."); },
  get session_expired() { return uiText("Oturumun sona erdi. Yeniden giriş yapıp tekrar dene."); },
  get offline() { return uiText("Sunucuya ulaşılamadı. Değişiklik kaydedilmedi, yeniden dene."); },
  get not_allowed() { return uiText("Bu görev için bu işlem artık yapılamıyor. Liste yenilendi."); },
  get invalid() { return uiText("Görev bilgileri geçersiz. Kontrol edip yeniden dene."); },
};

export function sharedTaskError(e: unknown): SharedTaskError {
  if (!(e instanceof RpcError)) return "offline";
  if (e.kind !== "offline") return e.kind;
  const reason = e.reason ?? "";
  if (/not_allowed|not_found|not_pending|not_accepted|not_friends|forbidden|permission/i.test(reason)) return "not_allowed";
  if (/invalid|check constraint|violates/i.test(reason)) return "invalid";
  return "offline";
}

export async function fetchSharedTasks(owner: string): Promise<SharedTaskRow[]> {
  const rows = await rpcAs<unknown>(owner, "list_shared_tasks");
  if (rows !== null && !Array.isArray(rows)) throw new RpcError("offline", "invalid_rows");
  return (rows ?? []).map(r => parseRow(r, owner)).filter((r): r is SharedTaskRow => !!r);
}

export type SendSharedTaskInput = {
  /** Client-generated uuid; resending the same id must not create a second task. */
  requestId: string;
  peerId: string;
  title: string;
  /** ISO timestamp. */
  startsAt: string;
  durationMinutes: number;
  place: string | null;
};

/** For the create form. Returns the new task id; invalidate ["shared-tasks"] afterwards. */
export async function sendSharedTask(owner: string, input: SendSharedTaskInput): Promise<string> {
  const id = await rpcAs<unknown>(owner, "send_shared_task", {
    p_request_id: input.requestId,
    p_peer: input.peerId,
    p_title: input.title,
    p_starts_at: input.startsAt,
    p_duration: input.durationMinutes,
    p_place: input.place,
  });
  if (typeof id !== "string" || !id) throw new RpcError("offline", "invalid_id");
  return id;
}

export async function respondSharedTask(owner: string, id: string, accept: boolean): Promise<void> {
  await rpcAs<null>(owner, "respond_shared_task", { p_id: id, p_accept: accept });
}

export async function setSharedTaskDone(owner: string, id: string, done: boolean): Promise<void> {
  await rpcAs<null>(owner, "set_shared_task_done", { p_id: id, p_done: done });
}

// ── Hook ──────────────────────────────────────────────────────────────────
/**
 * The signed-in account's shared tasks. Off (no query, empty list) when
 * `enabled` is false, without a backend, or for an anonymous account.
 * Refetches on screen focus, on app foreground, and every 15 s while the
 * screen is focused and the app is active.
 */
export function useSharedTaskList(enabled: boolean) {
  const owner = useAccount(a => a.userId);
  const real = useIsRealAccount();
  const active = useActiveApp();
  const client = useQueryClient();
  const [focused, setFocused] = useState(false);
  const on = enabled && real && !!owner;

  // Drop any other account's cached rows as soon as the account changes.
  useEffect(() => {
    client.removeQueries({ queryKey: [SHARED_TASKS_KEY], predicate: q => q.queryKey[1] !== (owner ?? "none") });
  }, [client, owner]);

  const query = useQuery({
    queryKey: sharedTasksKey(owner),
    queryFn: () => fetchSharedTasks(owner!),
    enabled: on,
    staleTime: 3_000,
    retry: 1,
    refetchInterval: on && active && focused ? POLL_MS : false,
  });

  const { refetch } = query;
  useFocusEffect(useCallback(() => {
    setFocused(true);
    if (on) void refetch({ cancelRefetch: false });
    return () => setFocused(false);
  }, [on, refetch]));

  return {
    owner: on ? owner : null,
    rows: on ? (query.data ?? []) : [],
    loading: on && query.isPending,
    /** Nothing could be loaded. */
    failed: on && query.isError && !query.data,
    /** A refresh failed; older rows are still shown. */
    stale: on && query.isError && !!query.data,
    refresh: refetch,
  };
}
