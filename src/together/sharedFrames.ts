import { uiText } from "@/src/i18n/uiCopy";
// Frozen shared-task frames ("ortak kare") for the journal and the iOS widget.
//
// Source of truth is the signed-in account's own rows from list_shared_tasks
// (same React Query key as the Görevler screen, so one fetch serves both).
// A frame exists only once the server froze frame_spec, which also freezes
// both completion times, so every derived value is identical on both phones:
//
//   id          "shared:<task uuid>"                       (canonical, one per task)
//   finishedAt  max(sender_done_at, recipient_done_at)     (the moment it froze)
//   image       renderSharedFrame(frame_spec)              (sender first, recipient second)
//
// Never shown: preview/sample data, anonymous or signed-out sessions, or rows
// of any other account. The last server list is kept per owner on the device
// (AsyncStorage, spec + title + peer name only, tagged with the owner) so the
// same account still sees its frames offline; a successful fetch replaces it.
// Any account change (sign-out, switch) deletes the previous owner's copy.
//
// Failure policy: only a network failure ("offline") falls back to the device
// copy. Account and permission failures (account_changed, session_expired,
// not_allowed, invalid) fail closed: no frames, even if older rows are cached.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useActiveApp } from "@/src/messages/unread";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import {
  fetchSharedTasks,
  parseFrame,
  renderSharedFrame,
  SHARED_TASKS_KEY,
  sharedTaskError,
  sharedTasksKey,
  type FrameSpec,
  type SharedTaskRow,
} from "./sharedTasks";
import { taskInvitePreviewEnabled } from "./taskInvites";

export type SharedFrame = {
  /** Canonical frame id: "shared:<taskId>". */
  id: string;
  taskId: string;
  title: string;
  peerName: string;
  /** ISO time both sides were done (the frame froze then). */
  finishedAt: string;
  spec: FrameSpec;
  /** Data URI drawn locally from `spec`. */
  image: string;
};

type Stored = Omit<SharedFrame, "image">;

const POLL_MS = 60_000;
const KEEP = 30;
const storeKey = (owner: string) => "dayframe:shared-frames:v2:" + owner;
// v1 was an untagged array; never read, only deleted.
const legacyKey = (owner: string) => "dayframe:shared-frames:v1:" + owner;

export const sharedFrameId = (taskId: string) => `shared:${taskId}`;

const later = (a: string, b: string) => (Date.parse(a) >= Date.parse(b) ? a : b);

const sortFrames = <T extends Stored>(list: T[]) =>
  list.sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt) || a.id.localeCompare(b.id));

/** Frozen frames from validated rows, newest first, one per task. */
export function framesOf(rows: SharedTaskRow[]): Stored[] {
  const byId = new Map<string, Stored>();
  for (const r of rows) {
    if (r.status !== "accepted" || !r.frame || !r.myDoneAt || !r.peerDoneAt) continue;
    if (Number.isNaN(Date.parse(r.myDoneAt)) || Number.isNaN(Date.parse(r.peerDoneAt))) continue;
    const id = sharedFrameId(r.id);
    if (byId.has(id)) continue;
    byId.set(id, {
      id,
      taskId: r.id,
      title: r.frame.title || r.title,
      peerName: r.peerName,
      finishedAt: new Date(later(r.myDoneAt, r.peerDoneAt)).toISOString(),
      spec: r.frame,
    });
  }
  return sortFrames([...byId.values()]).slice(0, KEEP);
}

/** Device copy of `owner`; anything not tagged with exactly that owner is ignored. */
function parseStored(raw: string | null, owner: string): Stored[] {
  if (!raw) return [];
  try {
    const doc: unknown = JSON.parse(raw);
    if (!doc || typeof doc !== "object" || Array.isArray(doc)) return [];
    const { owner: tagged, frames: list } = doc as { owner?: unknown; frames?: unknown };
    if (tagged !== owner || !Array.isArray(list)) return [];
    const out = new Map<string, Stored>();
    for (const v of list) {
      if (!v || typeof v !== "object") continue;
      const f = v as Record<string, unknown>;
      const spec = parseFrame(f.spec);
      if (!spec || typeof f.taskId !== "string" || !f.taskId) continue;
      if (typeof f.finishedAt !== "string" || Number.isNaN(Date.parse(f.finishedAt))) continue;
      const id = sharedFrameId(f.taskId);
      out.set(id, {
        id,
        taskId: f.taskId,
        title: typeof f.title === "string" && f.title ? f.title : spec.title,
        peerName: typeof f.peerName === "string" && f.peerName ? f.peerName : uiText("Arkadaşın"),
        finishedAt: f.finishedAt,
        spec,
      });
    }
    return sortFrames([...out.values()]).slice(0, KEEP);
  } catch {
    return [];
  }
}

// ── Device copy: one serialized queue, guarded per owner ───────────────────
// Every read, write and delete runs in order, so a delete can never be
// overtaken by an older write. `epoch` grows each time an owner is forgotten;
// a write queued before that (or finishing after it) never leaves data behind.
let storeQueue: Promise<unknown> = Promise.resolve();
const epoch = new Map<string, number>();
const epochOf = (owner: string) => epoch.get(owner) ?? 0;
// Last value written per owner, so the journal and the widget (both mounted)
// don't write the same list twice.
const written = new Map<string, string>();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = storeQueue.then(task, task);
  storeQueue = run.catch(() => undefined);
  return run;
}

const isCurrent = (owner: string, gen: number) =>
  epochOf(owner) === gen && useAccount.getState().userId === owner;

function saveFrames(owner: string, frames: Stored[]) {
  const json = JSON.stringify({ owner, frames });
  if (written.get(owner) === json) return;
  written.set(owner, json);
  const gen = epochOf(owner);
  void enqueue(async () => {
    if (!isCurrent(owner, gen)) return;
    await AsyncStorage.setItem(storeKey(owner), json);
    // Forgotten or signed out while writing: take it back out.
    if (!isCurrent(owner, gen)) await AsyncStorage.removeItem(storeKey(owner));
  }).catch(() => {
    if (written.get(owner) === json) written.delete(owner);
  });
}

function loadFrames(owner: string): Promise<Stored[]> {
  const gen = epochOf(owner);
  return enqueue(async () => {
    if (!isCurrent(owner, gen)) return [];
    const frames = parseStored(await AsyncStorage.getItem(storeKey(owner)), owner);
    return isCurrent(owner, gen) ? frames : [];
  }).catch(() => [] as Stored[]);
}

/**
 * Deletes the device copy of an account's frames. Runs automatically on every
 * account change (below); sign-out also awaits it. Any write for `owner` that
 * is still queued or in flight is voided.
 */
export function forgetSharedFrames(owner: string | null): Promise<void> {
  if (!owner) return Promise.resolve();
  epoch.set(owner, epochOf(owner) + 1);
  written.delete(owner);
  return enqueue(() => AsyncStorage.multiRemove([storeKey(owner), legacyKey(owner)])).catch(() => undefined);
}

// Sign-out, switching to another account (email link, Apple/Google "exists"),
// or any other change of userId: the previous owner's frames leave the device.
useAccount.subscribe((next, prev) => {
  if (prev.userId && prev.userId !== next.userId) void forgetSharedFrames(prev.userId);
});

const NONE: Stored[] = [];
const withImage = (f: Stored): SharedFrame => ({ ...f, image: renderSharedFrame(f.spec) });

/**
 * The signed-in real account's frozen shared frames, newest first (up to 30).
 * `settled` is false until it is known what to show (account restored and,
 * for a real account, the device copy or the server list read), so the widget
 * never briefly drops a frame on launch. `owner` is the account the frames
 * belong to (null when none can be shown).
 */
export function useSharedFrames(): { frames: SharedFrame[]; settled: boolean; owner: string | null } {
  const accountReady = useAccount((a) => a.ready);
  const owner = useAccount((a) => a.userId);
  const real = useIsRealAccount();
  const active = useActiveApp();
  const on = !taskInvitePreviewEnabled && real && !!owner;
  const client = useQueryClient();

  // Never keep another account's rows in memory once the account changes.
  useEffect(() => {
    client.removeQueries({ queryKey: [SHARED_TASKS_KEY], predicate: (q) => q.queryKey[1] !== (owner ?? "none") });
  }, [client, owner]);

  const query = useQuery({
    queryKey: sharedTasksKey(owner),
    queryFn: () => fetchSharedTasks(owner!),
    enabled: on,
    staleTime: 3_000,
    retry: 1,
    refetchInterval: on && active ? POLL_MS : false,
  });

  // Back in the foreground: the peer may have finished meanwhile.
  const { refetch } = query;
  useEffect(() => {
    if (on && active) void refetch({ cancelRefetch: false });
  }, [on, active, refetch]);

  // Device copy for this owner only.
  const [stored, setStored] = useState<{ owner: string; frames: Stored[] } | null>(null);
  useEffect(() => {
    if (!on || !owner) return;
    let alive = true;
    void loadFrames(owner).then((frames) => {
      if (alive) setStored({ owner, frames });
    });
    return () => {
      alive = false;
    };
  }, [on, owner]);

  // Latest fetch failed for a reason other than the network: show nothing,
  // not the cached rows nor the device copy.
  const denied = on && query.isError && sharedTaskError(query.error) !== "offline";

  const fresh = useMemo(
    () => (on && !denied && query.data ? framesOf(query.data) : null),
    [on, denied, query.data],
  );

  // Server truth replaces the device copy (a frame gone from the server, e.g.
  // after an unfriend, leaves the device too).
  useEffect(() => {
    if (fresh && owner) saveFrames(owner, fresh);
  }, [fresh, owner]);

  const ownStored = on && !denied && stored?.owner === owner ? stored.frames : null;
  const base = denied ? NONE : (fresh ?? ownStored);
  const frames = useMemo(() => (on && base ? base.map(withImage) : []), [on, base]);
  const settled = accountReady && (!on || !!base);
  return { frames, settled, owner: on && frames.length ? owner : null };
}
