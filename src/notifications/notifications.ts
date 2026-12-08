import { uiText } from "@/src/i18n/uiCopy";
import { useIsFocused } from "@react-navigation/native";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { useActiveApp } from "@/src/messages/unread";
import { readEventPlanNotices } from "./eventPlans";
import { readSocialFeed } from "./socialFeed";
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
  | "frame_ready"
  | "event_plan";

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  at: string;
  person?: Pick<SharedFrame, "id" | "name" | "image">;
  /** Own task the notification is about (likes, comments, new frames). */
  task?: { id: string; title: string };
  text?: string;
  eventPlan?: { id: string; title: string; startsAt: string; hosting: boolean; name: string };
};

type Stored = {
  readIds: string[];
  answers: Record<string, "accepted" | "declined">;
};

const KEY = "dayframe:pilot:notifications";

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

async function readStored(key: string): Promise<Stored> {
  const raw = await AsyncStorage.getItem(key);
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
      text: uiText("Moda sahili bu saatte çok güzel, köpeğim de bayıldı."),
    },
    {
      id: "comment-ece",
      kind: "comment",
      at: SEED_TIMES.eceComment,
      person: person("ece"),
      task: latest,
      text: uiText("Bu sahne çok tatlı olmuş 😍"),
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
  const owner = useAccount(s => s.userId);
  const real = useIsRealAccount();
  const live = real && !!owner;
  const focused = useIsFocused();
  const active = useActiveApp();
  const key = showSamples ? KEY : "crushdot:notifications:" + (owner ?? "guest");
  const queryKey = ["notification-state", key];
  const stored = useQuery({ queryKey, queryFn: () => readStored(key) });
  const social = useQuery({
    queryKey: ["direct-messages", owner, "notification-feed"],
    enabled: live && focused && active, queryFn: () => readSocialFeed(owner!, client),
    refetchInterval: focused && active ? 10_000 : false, gcTime: 0, retry: false,
  });
  const eventsOn = live && process.env.EXPO_PUBLIC_LIVE_EVENTS === "1";
  const events = useQuery({
    queryKey: ["event-plan-notices", owner],
    enabled: eventsOn && focused && active,
    queryFn: () => readEventPlanNotices(owner!),
    refetchInterval: focused && active ? 10_000 : false, gcTime: 0, retry: false,
  });
  const data = stored.data ?? { readIds: [], answers: {} };
  const items = [...build(todos), ...(live && !social.isError ? social.data ?? [] : []), ...(eventsOn && !events.isError ? events.data ?? [] : [])]
    .filter(n => data.answers[n.id] !== "declined")
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const unread = stored.data ? items.filter((n) => !data.readIds.includes(n.id)) : [];

  const save = useMutation({
    scope: { id: key },
    mutationFn: async (update: (s: Stored) => Stored) => {
      const next = update(await readStored(key));
      await AsyncStorage.setItem(key, JSON.stringify(next));
      return next;
    },
    onSuccess: (next) => client.setQueryData(queryKey, next),
  });

  return {
    items, live,
    unreadIds: new Set(unread.map((n) => n.id)),
    unreadCount: unread.length,
    answers: data.answers,
    loading: stored.isPending || (live && social.isPending) || (eventsOn && events.isPending),
    eventNoticesFailed: eventsOn && events.isError,
    failed: stored.isError || (live && social.isError),
    refresh: () => Promise.all([
      stored.refetch({ cancelRefetch: false }),
      eventsOn && focused && active ? events.refetch({ cancelRefetch: false }) : undefined,
      live && focused && active ? social.refetch({ cancelRefetch: false }) : undefined,
    ]),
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
  if (mins < 1) return uiText("şimdi");
  if (mins < 60) return uiText("{{v1}} dk", [mins]);
  const hours = Math.round(mins / 60);
  if (hours < 24) return uiText("{{v1}} sa", [hours]);
  const days = Math.round(hours / 24);
  return days === 1 ? uiText("Dün") : uiText("{{v1}} g", [days]);
}
