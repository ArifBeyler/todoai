import { uiText, appLocale } from "@/src/i18n/uiCopy";
// Task invitations ("Ceren seni bir göreve davet ediyor") and accepted shared
// tasks for the Görevler screen.
//
// Two sources, never mixed:
// - Live (default): the signed-in account's persisted shared tasks from
//   sharedTasks.ts (React Query + RPC). Every change is confirmed by the server
//   before the UI reports success; the peer's side is read-only.
// - Preview (EXPO_PUBLIC_TASK_INVITE_PREVIEW=1 only): sample invites held in
//   this hook's memory. Nothing is written to the server, useTodoStore or
//   AsyncStorage, and the live query is switched off.
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { defaultAvatar, renderPortrait, renderScene, sceneFor, type Avatar } from "@/src/pixel/scene";
import {
  renderSharedFrame,
  respondSharedTask,
  SHARED_TASK_ERROR_TEXT,
  SHARED_TASKS_KEY,
  setSharedTaskDone,
  sharedTaskError,
  sharedTasksKey,
  useSharedTaskList,
  type SharedTaskRow,
} from "./sharedTasks";

export type InvitePerson = { id: string; name: string; avatar: Avatar };

export type TaskInvite = {
  id: string;
  /** The other person: the sender of an incoming invite. */
  from: InvitePerson;
  title: string;
  /** Category key from todoIcons (drives the row icon once accepted). */
  category: string;
  /** Human time for the invite card, already formatted: "Bugün · 19.00 · 45 dk". */
  when: string;
  /** Date and time only: "Bugün · 19.00". */
  dateLabel?: string;
  /** "45 dk", "1 sa 30 dk". */
  durationLabel?: string;
  place?: string;
  note?: string;
};

/** An accepted shared task; lives next to your own tasks on both phones. */
export type SharedTask = {
  id: string;
  /** `invite.from` is always the other person, whichever side sent it. */
  invite: TaskInvite;
  role: "sender" | "recipient";
  /** The signed-in user's own side. */
  isCompleted: boolean;
  completedAt?: string;
  acceptedAt: string;
  peerDone: boolean;
  /** Joint frame, only once both finished (server spec, drawn locally). */
  frameUri?: string;
};

/** An invite you sent that has not been accepted (yet). */
export type SentInvite = {
  id: string;
  to: InvitePerson;
  title: string;
  when: string;
  place?: string;
  status: "pending" | "declined";
};

/** Explicit opt-in for the 14 Pro preview build and web QA. Off everywhere else. */
export const taskInvitePreviewEnabled = process.env.EXPO_PUBLIC_TASK_INVITE_PREVIEW === "1";

const portraitCache = new Map<string, string>();
/** A pixel portrait rendered the same way as the header avatar (cached per look). */
export function pixelPortrait(avatar: Avatar) {
  const key = JSON.stringify(avatar);
  let uri = portraitCache.get(key);
  if (!uri) {
    uri = renderPortrait(avatar);
    portraitCache.set(key, uri);
  }
  return uri;
}

// ── Formatting ────────────────────────────────────────────────────────────
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "Bugün · 19.00", "Yarın · 09.30", "Cumartesi · 14.00", "12 Ara · 14.00" (device time zone). */
export function formatStart(iso: string | null, now = new Date()): string {
  if (!iso) return uiText("Zaman belirtilmedi");
  const d = new Date(iso);
  const days = Math.round((dayStart(d) - dayStart(now)) / 86_400_000);
  const day = days === 0 ? uiText("Bugün") : days === 1 ? uiText("Yarın") : days === -1 ? uiText("Dün")
    : days > 1 && days < 7 ? d.toLocaleDateString(appLocale(), { weekday: "long" })
    : d.toLocaleDateString(appLocale(), { day: "numeric", month: "short", year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined });
  return `${day} · ${d.toLocaleTimeString(appLocale(), { hour: "2-digit", minute: "2-digit" })}`;
}

export function formatDuration(minutes: number | null): string | undefined {
  if (!minutes) return undefined;
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h === 0 ? uiText("{{v1}} dk", [m]) : m === 0 ? uiText("{{v1}} sa", [h]) : uiText("{{v1}} sa {{v2}} dk", [h, m]);
}

const personOf = (row: SharedTaskRow): InvitePerson => ({
  id: row.peerId,
  name: row.peerName,
  avatar: row.peerAvatar ?? defaultAvatar,
});

function inviteOf(row: SharedTaskRow, now: Date): TaskInvite {
  const dateLabel = formatStart(row.startsAt, now);
  const durationLabel = formatDuration(row.durationMinutes);
  return {
    id: row.id,
    from: personOf(row),
    title: row.title,
    category: "social",
    when: [dateLabel, durationLabel].filter(Boolean).join(" · "),
    dateLabel,
    durationLabel,
    place: row.place ?? undefined,
  };
}

const newestFirst = (a?: string | null, b?: string | null) => (b ?? "").localeCompare(a ?? "");
const DECLINED_VISIBLE_MS = 7 * 86_400_000;

// ── Preview ───────────────────────────────────────────────────────────────
const PREVIEW_INVITES: TaskInvite[] = [
  {
    id: "preview-ceren-walk",
    from: { id: "ceren", name: "Ceren", avatar: { hair: 0x3b2a26, skin: 0xe2b394, shirt: 0xd9707f } },
    get title() { return uiText("Birlikte yürüyüş"); },
    category: "sports",
    get when() { return uiText("Bugün · 19.00 · 45 dk"); },
    get dateLabel() { return uiText("Bugün · 19.00"); },
    durationLabel: "45 dk",
    get place() { return uiText("Moda sahili"); },
    get note() { return uiText("Gün batımına yetişelim, kahveler benden."); },
  },
  {
    id: "preview-deniz-coffee",
    from: { id: "deniz", name: "Deniz", avatar: { hair: 0x59463d, skin: 0xd9a687, shirt: 0x655da1 } },
    get title() { return uiText("Sabah kahvesi"); },
    category: "social",
    get when() { return uiText("Yarın · 09.30 · 30 dk"); },
    get dateLabel() { return uiText("Yarın · 09.30"); },
    durationLabel: "30 dk",
    place: "Yeldeğirmeni",
    get note() { return uiText("İşe başlamadan yarım saat."); },
  },
  {
    id: "preview-ece-books",
    from: { id: "ece", name: "Ece", avatar: { hair: 0x9a5b32, skin: 0xf0c7a6, shirt: 0x4f8f7a } },
    get title() { return uiText("Kitapçı turu"); },
    category: "education",
    get when() { return uiText("Cumartesi · 14.00 · 1 sa 30 dk"); },
    get dateLabel() { return uiText("Cumartesi · 14.00"); },
    durationLabel: "1 sa 30 dk",
    get place() { return uiText("Kadıköy çarşı"); },
    get note() { return uiText("Herkes birbirine bir kitap seçsin."); },
  },
];

/** In-memory sample flow; resets when the screen unmounts. Inert unless `on`. */
function usePreviewInvites(self: Avatar, on: boolean) {
  const [pending, setPending] = useState<TaskInvite[]>(() => (on ? PREVIEW_INVITES : []));
  const [shared, setShared] = useState<SharedTask[]>([]);
  const frameCache = useRef(new Map<string, string>());

  const accept = useCallback((id: string) => {
    const invite = pending.find(i => i.id === id);
    if (!on || !invite) return false;
    setPending(list => list.filter(i => i.id !== id));
    setShared(rows => [
      { id: `shared-${invite.id}`, invite, role: "recipient", isCompleted: false, peerDone: false, acceptedAt: new Date().toISOString() },
      ...rows.filter(r => r.invite.id !== id),
    ]);
    return true;
  }, [on, pending]);

  const decline = useCallback((id: string) => {
    if (!on) return false;
    setPending(list => list.filter(i => i.id !== id));
    return true;
  }, [on]);

  // Keep the drawn frame for undo/recheck and avoid redrawing on a repeated event.
  // Same canonical order as live frames: sender (the inviter) first.
  const complete = useCallback((id: string, side: "self" | "peer") => {
    if (!on) return false;
    setShared(rows => rows.map(task => {
      if (task.id !== id || (side === "peer" && task.peerDone)) return task;
      const isCompleted = side === "self" ? !task.isCompleted : task.isCompleted;
      const peerDone = side === "peer" || task.peerDone;
      let frameUri = task.frameUri;
      if (peerDone && isCompleted && !frameUri) {
        frameUri = frameCache.current.get(id);
        if (!frameUri) {
          frameUri = renderScene(sceneFor(task.invite.title), task.invite.from.avatar, self);
          frameCache.current.set(id, frameUri);
        }
      }
      return { ...task, isCompleted, peerDone, frameUri,
        completedAt: isCompleted ? task.completedAt ?? new Date().toISOString() : undefined };
    }));
    return true;
  }, [on, self]);

  const replay = useCallback(() => {
    if (!on) return;
    setShared([]);
    setPending(PREVIEW_INVITES);
  }, [on]);

  return { pending, shared, accept, decline, complete, replay };
}

// ── Public hook ───────────────────────────────────────────────────────────
export type TaskInviteState = {
  /** True only for the opt-in preview; the UI labels it "Önizleme". */
  preview: boolean;
  /** Incoming invites waiting for your answer. */
  pending: TaskInvite[];
  /** Invites you sent that are waiting or were not accepted. */
  sent: SentInvite[];
  /** Accepted shared tasks (both sides). */
  shared: SharedTask[];
  /** First load in flight. */
  loading: boolean;
  /** Load failure text (nothing or only older rows shown), or null. */
  loadError: string | null;
  /** Ids with a write in flight; their controls should not fire again. */
  busy: ReadonlySet<string>;
  /** Last failed write, in user words; null after a later success or dismiss. */
  error: string | null;
  clearError: () => void;
  /** Preview only: every invite has been accepted or declined. */
  canReplay: boolean;
  /** Resolve true only once the change is saved (server-confirmed when live). */
  accept: (id: string) => Promise<boolean>;
  decline: (id: string) => Promise<boolean>;
  /** Your own side only: done ↔ open. */
  toggleShared: (id: string) => Promise<boolean>;
  /** Preview only; a no-op for real tasks (the peer's side is theirs). */
  finishPeerPreview: (id: string) => void;
  replay: () => void;
  refresh: () => void;
};

const NO_BUSY: ReadonlySet<string> = new Set();

export function useTaskInvites(self: Avatar): TaskInviteState {
  const preview = taskInvitePreviewEnabled;
  const demo = usePreviewInvites(self, preview);
  const live = useSharedTaskList(!preview);
  const client = useQueryClient();
  const [busy, setBusy] = useState<ReadonlySet<string>>(NO_BUSY);
  const busyRef = useRef(new Set<string>());
  const [error, setError] = useState<string | null>(null);
  const { owner, rows, refresh: refetch } = live;

  // A new account starts without the previous account's error or busy marks.
  useEffect(() => {
    busyRef.current = new Set();
    setBusy(NO_BUSY);
    setError(null);
  }, [owner]);

  // Recomputed per calendar day so "Bugün" / "Yarın" never go stale overnight.
  const today = new Date().toDateString();
  const lists = useMemo(() => {
    const now = new Date();
    const pending: TaskInvite[] = [];
    const sent: SentInvite[] = [];
    const shared: SharedTask[] = [];
    for (const row of [...rows].sort((a, b) => newestFirst(a.createdAt, b.createdAt))) {
      if (row.status === "accepted") {
        shared.push({
          id: row.id,
          invite: inviteOf(row, now),
          role: row.role,
          isCompleted: !!row.myDoneAt,
          completedAt: row.myDoneAt ?? undefined,
          acceptedAt: row.acceptedAt ?? row.createdAt,
          peerDone: !!row.peerDoneAt,
          frameUri: row.frame ? renderSharedFrame(row.frame) : undefined,
        });
      } else if (row.role === "recipient") {
        if (row.status === "pending") pending.push(inviteOf(row, now));
      } else if (row.status === "pending" || now.getTime() - Date.parse(row.createdAt) < DECLINED_VISIBLE_MS) {
        const invite = inviteOf(row, now);
        sent.push({
          id: row.id, to: invite.from, title: row.title, when: invite.when, place: invite.place,
          status: row.status === "pending" ? "pending" : "declined",
        });
      }
    }
    shared.sort((a, b) => newestFirst(a.acceptedAt, b.acceptedAt));
    return { pending, sent, shared };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `today` refreshes relative dates
  }, [rows, today]);

  /** One server write per id at a time; success only after the RPC returned. */
  const run = useCallback(async (
    id: string,
    write: (owner: string) => Promise<void>,
    patch: (row: SharedTaskRow) => SharedTaskRow,
  ) => {
    if (!owner || busyRef.current.has(id)) return false;
    busyRef.current.add(id);
    setBusy(new Set(busyRef.current));
    try {
      await write(owner);
      // Confirmed: reflect it right away, then reload the server's truth.
      client.setQueryData<SharedTaskRow[]>(sharedTasksKey(owner), list => list?.map(r => (r.id === id ? patch(r) : r)));
      setError(null);
      return true;
    } catch (e) {
      setError(SHARED_TASK_ERROR_TEXT[sharedTaskError(e)]);
      return false;
    } finally {
      busyRef.current.delete(id);
      setBusy(new Set(busyRef.current));
      void client.invalidateQueries({ queryKey: [SHARED_TASKS_KEY] });
    }
  }, [owner, client]);

  const liveRespond = useCallback((id: string, yes: boolean) => run(
    id,
    o => respondSharedTask(o, id, yes),
    r => ({ ...r, status: yes ? "accepted" : "declined", acceptedAt: yes ? new Date().toISOString() : r.acceptedAt }),
  ), [run]);

  const liveToggle = useCallback((id: string) => {
    const row = rows.find(r => r.id === id);
    if (!row || row.status !== "accepted") return Promise.resolve(false);
    const done = !row.myDoneAt;
    return run(
      id,
      o => setSharedTaskDone(o, id, done),
      r => ({ ...r, myDoneAt: done ? new Date().toISOString() : null }),
    );
  }, [rows, run]);

  const { accept: demoAccept, decline: demoDecline, complete: demoComplete, replay } = demo;
  const accept = useCallback(async (id: string) => (preview ? demoAccept(id) : liveRespond(id, true)), [preview, demoAccept, liveRespond]);
  const decline = useCallback(async (id: string) => (preview ? demoDecline(id) : liveRespond(id, false)), [preview, demoDecline, liveRespond]);
  const toggleShared = useCallback(async (id: string) => (preview ? demoComplete(id, "self") : liveToggle(id)), [preview, demoComplete, liveToggle]);
  const finishPeerPreview = useCallback((id: string) => { if (preview) demoComplete(id, "peer"); }, [preview, demoComplete]);
  const clearError = useCallback(() => setError(null), []);
  const refresh = useCallback(() => { void refetch(); }, [refetch]);

  const loadError = live.failed
    ? uiText("Ortak görevler yüklenemedi. Dokun, yeniden dene.")
    : live.stale ? uiText("Ortak görevler güncellenemedi. Dokun, yeniden dene.") : null;

  return useMemo<TaskInviteState>(() => ({
    preview,
    pending: preview ? demo.pending : lists.pending,
    sent: preview ? [] : lists.sent,
    shared: preview ? demo.shared : lists.shared,
    loading: !preview && live.loading,
    loadError: preview ? null : loadError,
    busy: preview ? NO_BUSY : busy,
    error: preview ? null : error,
    clearError,
    canReplay: preview && demo.pending.length === 0,
    accept,
    decline,
    toggleShared,
    finishPeerPreview,
    replay,
    refresh,
  }), [preview, demo.pending, demo.shared, lists, live.loading, loadError, busy, error,
    clearError, accept, decline, toggleShared, finishPeerPreview, replay, refresh]);
}
