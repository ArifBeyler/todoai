// Pilot notifications: everything stays on this phone. Social items are seeded
// from the Kadıköy sample people; "frame ready" items come from your own
// completed tasks. Read state and friend-request answers live in AsyncStorage.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { kadikoyFrames, showSamples, type SharedFrame } from "@/src/discovery/frames";
import { useTodoStore, type TodoItemModel } from "@state/useTodoStore";

export type NotificationKind =
  | "friend_request"
  | "request_accepted"
  | "like"
  | "comment"
  | "message"
  | "frame_ready";

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  at: string;
  person?: SharedFrame;
  /** Own task the notification is about (likes, comments, new frames). */
  task?: { id: string; title: string };
  text?: string;
};

type Stored = {
  readIds: string[];
  answers: Record<string, "accepted" | "declined">;
};

const KEY = "dayframe:pilot:notifications";
const QUERY = ["pilot-notifications"];
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
const person = (id: string) => kadikoyFrames.find((f) => f.id === id);

// Built once per launch so times stay stable while the app is open.
const SEED_TIMES = {
  mertRequest: minutesAgo(8),
  denizLike: minutesAgo(25),
  denizMessage: minutesAgo(50),
  eceComment: minutesAgo(95),
  eceAccepted: minutesAgo(60 * 20),
  mertLike: minutesAgo(60 * 30),
};

async function readStored(): Promise<Stored> {
  const raw = await AsyncStorage.getItem(KEY);
  const parsed = raw ? (JSON.parse(raw) as Partial<Stored>) : {};
  return { readIds: parsed.readIds ?? [], answers: parsed.answers ?? {} };
}

function build(todos: TodoItemModel[]): AppNotification[] {
  const done = todos
    .filter((t) => t.isCompleted)
    .sort((a, b) =>
      (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt),
    );
  const latest = done[0] ? { id: done[0].id, title: done[0].title } : undefined;

  // Fictional social activity only in the single-phone pilot (no backend).
  const social: AppNotification[] = !showSamples ? [] : [
    { id: "req-mert", kind: "friend_request", at: SEED_TIMES.mertRequest, person: person("mert") },
    { id: "like-deniz", kind: "like", at: SEED_TIMES.denizLike, person: person("deniz"), task: latest },
    {
      id: "msg-deniz",
      kind: "message",
      at: SEED_TIMES.denizMessage,
      person: person("deniz"),
      text: "Moda sahili bu saatte çok güzel, köpeğim de bayıldı.",
    },
    {
      id: "comment-ece",
      kind: "comment",
      at: SEED_TIMES.eceComment,
      person: person("ece"),
      task: latest,
      text: "Bu sahne çok tatlı olmuş 😍",
    },
    { id: "acc-ece", kind: "request_accepted", at: SEED_TIMES.eceAccepted, person: person("ece") },
    { id: "like-mert", kind: "like", at: SEED_TIMES.mertLike, person: person("mert"), task: latest },
  ];
  const frames: AppNotification[] = done.slice(0, 5).map((t) => ({
    id: "frame-" + t.id,
    kind: "frame_ready",
    at: t.completedAt ?? t.createdAt,
    task: { id: t.id, title: t.title },
  }));
  return [...social, ...frames].sort((a, b) => b.at.localeCompare(a.at));
}

export function useNotifications() {
  const client = useQueryClient();
  const todos = useTodoStore((s) => s.todos);
  const stored = useQuery({ queryKey: QUERY, queryFn: readStored });
  const data = stored.data ?? { readIds: [], answers: {} };
  const items = build(todos).filter((n) => data.answers[n.id] !== "declined");
  const unread = stored.data ? items.filter((n) => !data.readIds.includes(n.id)) : [];

  const save = useMutation({
    mutationFn: async (update: (s: Stored) => Stored) => {
      const next = update(await readStored());
      await AsyncStorage.setItem(KEY, JSON.stringify(next));
      return next;
    },
    onSuccess: (next) => client.setQueryData(QUERY, next),
  });

  return {
    items,
    unreadIds: new Set(unread.map((n) => n.id)),
    unreadCount: unread.length,
    answers: data.answers,
    loading: stored.isPending,
    failed: stored.isError,
    retry: () => void stored.refetch(),
    markAllRead: () => {
      if (!unread.length) return;
      const ids = items.map((n) => n.id);
      save.mutate((s) => ({ ...s, readIds: Array.from(new Set([...s.readIds, ...ids])) }));
    },
    answer: (id: string, value: "accepted" | "declined") =>
      save.mutate((s) => ({ ...s, answers: { ...s.answers, [id]: value } })),
  };
}

export function agoLabel(iso: string) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (mins < 1) return "şimdi";
  if (mins < 60) return `${mins} dk`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} sa`;
  const days = Math.round(hours / 24);
  return days === 1 ? "Dün" : `${days} g`;
}
