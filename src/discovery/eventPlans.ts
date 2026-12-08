import { uiText, appLocale } from "@/src/i18n/uiCopy";
// Planlarım: private plans between an event's host and one guest.
// Server contract (SQL owned elsewhere; this file never writes SQL):
//   list_event_plans() → { plan_id, event_id, title, activity, starts_at,
//     organizer_id, guest_id, organizer_name, guest_name, my_confirmed,
//     other_confirmed, completed_at }[]
//   confirm_event_plan(p_plan_id uuid) → void
//
// Privacy: a plan exists only for a host–guest pair after the guest joined,
// and the server returns only the caller's own pairs. Nothing here is read by
// or mixed into the public Keşfet lists: the cache root is separate from
// live-events, and discovery never depends on it. Counterparts are pixel
// portraits derived from their id (no photo, no avatar URL).
//
// Every call goes through rpcAs with the account in the query key / captured
// at tap, so a switched session fails closed and never sees another account's
// plans.
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { isPeer } from "@/src/messages/direct";
import { renderScene } from "@/src/pixel/scene";
import { backendEnabled } from "@/src/services/supabase";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { DISCOVERY_ACTIVITIES, type DiscoveryActivity } from "./activities";
import { rpcAs, RpcError, toAvatar } from "./nearby";

// Same flag as liveEvents.ts, read here so the two modules don't import each
// other (liveEvents imports invalidateEventPlans from this file).
const liveEventsEnabled = process.env.EXPO_PUBLIC_LIVE_EVENTS === "1";

const RPC = { list: "list_event_plans", confirm: "confirm_event_plan" } as const;
const GATE_ERRORS = ["not_signed_in", "not_real_account", "age_restricted"] as const;

// ── Types ─────────────────────────────────────────────────────────────────
export type EventPlan = {
  planId: string;
  eventId: string;
  title: string;
  activity: DiscoveryActivity | null;
  /** ISO string. */
  startsAt: string;
  organizerId: string;
  guestId: string;
  organizerName: string;
  guestName: string;
  myConfirmed: boolean;
  otherConfirmed: boolean;
  /** ISO string once both sides confirmed "Birlikte yaptık". */
  completedAt: string | null;
};

export type EventPlanState =
  | "unsupported" // no backend / live events off in this build
  | "not_signed_in"
  | "not_real_account"
  | "age_restricted"
  | "restricted"
  | "ok";

/** Where a plan stands for the viewer. */
export type PlanStatus =
  | "completed" // both confirmed
  | "upcoming" // not started yet
  | "confirm" // started; viewer hasn't confirmed
  | "waiting"; // viewer confirmed; the other side hasn't

type Snapshot = { state: EventPlanState; plans: EventPlan[] };

// ── Parsing (the wire is untrusted) ───────────────────────────────────────
const ACTIVITY_IDS = DISCOVERY_ACTIVITIES.map((a) => a.id) as readonly string[];
const FALLBACK_NAME = "Crushdot kullanıcısı";

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
function iso(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function parsePlan(raw: unknown): EventPlan | null {
  const p = (raw ?? {}) as Record<string, unknown>;
  if (!isPeer(p.plan_id) || !isPeer(p.event_id) || !isPeer(p.organizer_id) || !isPeer(p.guest_id)) return null;
  if (p.organizer_id === p.guest_id) return null;
  const startsAt = iso(p.starts_at);
  const title = text(p.title, 80);
  if (!startsAt || !title) return null;
  return {
    planId: p.plan_id,
    eventId: p.event_id,
    title,
    activity: typeof p.activity === "string" && ACTIVITY_IDS.includes(p.activity) ? (p.activity as DiscoveryActivity) : null,
    startsAt,
    organizerId: p.organizer_id,
    guestId: p.guest_id,
    organizerName: text(p.organizer_name, 40) || uiText(FALLBACK_NAME),
    guestName: text(p.guest_name, 40) || uiText(FALLBACK_NAME),
    myConfirmed: p.my_confirmed === true,
    otherConfirmed: p.other_confirmed === true,
    completedAt: iso(p.completed_at),
  };
}

export function parsePlans(data: unknown): EventPlan[] {
  if (!Array.isArray(data)) throw new RpcError("offline", "invalid_response");
  const seen = new Set<string>();
  const plans: EventPlan[] = [];
  for (const raw of data) {
    const p = parsePlan(raw);
    if (!p || seen.has(p.planId)) continue;
    seen.add(p.planId);
    plans.push(p);
  }
  return plans;
}

// ── Derived views (pure; reusable by the journal) ─────────────────────────
const time = (s: string) => new Date(s).getTime();

export function planStatus(p: EventPlan, now = Date.now()): PlanStatus {
  if (p.completedAt) return "completed";
  if (time(p.startsAt) > now) return "upcoming";
  return p.myConfirmed ? "waiting" : "confirm";
}

/** The other person in the pair, from the viewer's side. */
export function planCounterpart(p: EventPlan, me: string | null) {
  const hosting = me === p.organizerId;
  return {
    id: hosting ? p.guestId : p.organizerId,
    name: hosting ? p.guestName : p.organizerName,
    /** The counterpart's role in the event. */
    role: hosting ? ("guest" as const) : ("host" as const),
    /** True when the viewer is the host. */
    hosting,
  };
}

const portraits = new Map<string, string>();
/** Pixel portrait for a user id (colours derived from the id; never a photo). */
export function planPortrait(userId: string): string {
  let img = portraits.get(userId);
  if (!img) {
    img = renderScene("day", toAvatar(null, userId));
    if (portraits.size > 300) portraits.clear();
    portraits.set(userId, img);
  }
  return img;
}

/** Pending: not completed, soonest first. Past: completed, newest first. */
export function splitPlans(plans: readonly EventPlan[]) {
  const pending = plans.filter((p) => !p.completedAt).sort((a, b) => time(a.startsAt) - time(b.startsAt));
  const past = plans
    .filter((p) => p.completedAt)
    .sort((a, b) => time(b.completedAt as string) - time(a.completedAt as string));
  return { pending, past };
}

// ── Errors ────────────────────────────────────────────────────────────────
const reasonOf = (e: unknown) => (e instanceof RpcError ? (e.reason ?? e.kind) : "");
const retryable = (e: unknown) => e instanceof RpcError && e.kind === "offline" && !e.reason;

export function planError(e: unknown): string {
  switch (reasonOf(e)) {
    case "account_changed":
    case "session_expired":
    case "not_signed_in": return uiText("Hesabın değişti veya oturumun sona erdi. Yeniden giriş yapıp tekrar dene.");
    case "not_real_account": return uiText("Planlar için bağlı ve aktif bir hesap gerekiyor.");
    case "age_restricted": return uiText("Etkinlikler 18 yaş üstü hesaplara açık.");
    case "not_started": return uiText("Etkinlik başladıktan sonra onaylayabilirsin.");
    case "unavailable":
    case "not_found":
    case "not_allowed": return uiText("Bu plan artık geçerli değil. Listeyi yeniledik.");
    case "rate_limited": return uiText("Çok fazla deneme yapıldı. Daha sonra yeniden dene.");
    default: return uiText("Sunucuya ulaşılamadı. Bağlantını kontrol edip yeniden dene.");
  }
}

// ── Cache ─────────────────────────────────────────────────────────────────
const ROOT = "event-plans";
export const eventPlansKey = (owner: string | null) => [ROOT, owner ?? "none"] as const;

/** Call after any event mutation (join/withdraw/cancel/report) by `who`. */
export function invalidateEventPlans(client: QueryClient, who: string | null) {
  if (!who) return;
  void client.invalidateQueries({ queryKey: eventPlansKey(who) });
  void client.invalidateQueries({ queryKey: ["event-plan-notices", who] });
}

const REFRESH_MS = 60_000;

// ── Query ─────────────────────────────────────────────────────────────────
export function useEventPlans(active: boolean) {
  const client = useQueryClient();
  const owner = useAccount((a) => a.userId);
  const ready = useAccount((a) => a.ready);
  const real = useIsRealAccount();
  const supported = liveEventsEnabled && backendEnabled;
  const enabled = active && supported && ready && !!owner && real;

  // A switched account never keeps another account's private plans around.
  useEffect(() => {
    client.removeQueries({ queryKey: [ROOT], predicate: (q) => q.queryKey[1] !== (owner ?? "none") });
  }, [client, owner]);

  const query = useQuery({
    queryKey: eventPlansKey(owner),
    // owner is the one in this query's key.
    queryFn: async (): Promise<Snapshot> => {
      try {
        const rows = await rpcAs<unknown>(owner as string, RPC.list);
        return { state: "ok", plans: parsePlans(rows ?? []) };
      } catch (e) {
        // A caller gate is an answer, not an outage.
        const reason = reasonOf(e);
        if ((GATE_ERRORS as readonly string[]).includes(reason)) {
          const state = reason === "not_real_account" && real ? "restricted" : (reason as EventPlanState);
          return { state, plans: [] };
        }
        throw e;
      }
    },
    enabled,
    staleTime: 15_000,
    refetchInterval: enabled ? REFRESH_MS : false,
    refetchIntervalInBackground: false,
    // App back in the foreground (focusManager is wired in SocialSync).
    refetchOnWindowFocus: true,
    retry: (n, e) => retryable(e) && n < 2,
  });

  const state: EventPlanState | undefined = !supported
    ? "unsupported"
    : !ready
      ? undefined
      : !owner
        ? "not_signed_in"
        : !real
          ? "not_real_account"
          : query.data?.state;
  const plans = useMemo(() => (state === "ok" ? query.data?.plans ?? [] : []), [state, query.data]);
  const { pending, past } = useMemo(() => splitPlans(plans), [plans]);

  const { refetch, isFetching } = query;
  const refresh = useCallback(() => {
    if (enabled && !isFetching) void refetch();
  }, [enabled, isFetching, refetch]);

  return {
    state,
    /** The account these plans belong to (pass to planCounterpart). */
    me: owner,
    plans,
    pending,
    past,
    /** True once the list has a definite answer. */
    settled: state !== undefined && (state !== "ok" || query.isSuccess),
    loading: enabled && query.isPending,
    fetching: enabled && query.isFetching,
    error: enabled && query.isError ? planError(query.error) : null,
    /** Latest fetch failed for a reason other than the network (fail closed). */
    denied: enabled && query.isError && !retryable(query.error),
    refresh,
  };
}
export type EventPlans = ReturnType<typeof useEventPlans>;

// ── Mutation: "Birlikte yaptık" ───────────────────────────────────────────
export function useConfirmEventPlan() {
  const owner = useAccount((a) => a.userId);
  const client = useQueryClient();
  const lock = useRef(false);
  const mutation = useMutation({
    mutationFn: async ({ who, planId }: { who: string | null; planId: string }) => {
      if (!who || who !== useAccount.getState().userId) throw new RpcError("account_changed");
      await rpcAs<unknown>(who, RPC.confirm, { p_plan_id: planId });
    },
    onSuccess(_r, { who, planId }) {
      if (!who || who !== useAccount.getState().userId) return;
      // Only the confirmed account's cache, only after the server said yes.
      client.setQueryData<Snapshot>(eventPlansKey(who), (old) => old && {
        ...old,
        plans: old.plans.map((p) => p.planId !== planId ? p : {
          ...p,
          myConfirmed: true,
        }),
      });
      invalidateEventPlans(client, who);
    },
    onError(_e, { who }) {
      // The plan may have gone (withdrawn, cancelled, blocked): re-read.
      invalidateEventPlans(client, who);
    },
  });
  const confirm = async (planId: string) => {
    if (lock.current) return false;
    lock.current = true;
    try {
      await mutation.mutateAsync({ who: useAccount.getState().userId, planId });
      return true;
    } catch {
      return false; // shown via `error`
    } finally {
      lock.current = false;
    }
  };
  const failed = mutation.isError && mutation.variables?.who === owner;
  return {
    confirm,
    busyId: mutation.isPending ? mutation.variables?.planId ?? null : null,
    error: failed ? planError(mutation.error) : null,
    /** The plan the error belongs to. */
    errorId: failed ? mutation.variables?.planId ?? null : null,
    reset: mutation.reset,
  };
}

export function formatPlanTime(isoString: string) {
  try {
    return new Date(isoString).toLocaleString(appLocale(), {
      weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit",
    });
  } catch {
    return isoString.slice(0, 16).replace("T", " ");
  }
}
