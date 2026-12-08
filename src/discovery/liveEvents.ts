import { uiText, appLocale } from "@/src/i18n/uiCopy";
// Live events pilot (opt-in: EXPO_PUBLIC_LIVE_EVENTS=1).
// Server: supabase/migrations/20261217_events.sql (create_event, list_events,
// join_event, withdraw_event, cancel_event, report_event).
//
// Exclusive with the approved sample events: when the flag is on, Keşfet ›
// Etkinlikler shows ONLY server events (this module); when it is off, it shows
// ONLY the samples in sampleEvents.ts and nothing here runs. The two never mix,
// and their selection ids use different prefixes so a stale `focus` param from
// one can never open the other.
//
// Area: list_events returns area rows only for the caller's own published,
// fresh nearby_presence cell (Yakındakiler visibility). This pane never
// publishes an area and never calls nearby_people (that records daily
// reveals). It lists with the cell the account already has: the cached
// Yakındakiler snapshot's cell, else the locally saved area cell. If that
// isn't the published cell the server quietly returns only the caller's own
// and joined events, and the sheet explains how to see the area.
//
// Privacy: hosts are pixel portraits from three colours (no photo or URL is
// read). Markers sit at the area-cell centre, never at a venue. Attendees are
// a count. Events never open a new chat: "Mesaj" appears only when the server
// returns organizer_friend_id, i.e. an existing, eligible direct chat.
//
// Every call goes through rpcAs with the account captured at tap / in the
// query key, and fails closed on a session switch.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { useCallback, useMemo, useRef } from "react";
import { useNearArea } from "@/src/location/nearby";
import { isPeer } from "@/src/messages/direct";
import { renderScene } from "@/src/pixel/scene";
import { backendEnabled } from "@/src/services/supabase";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { DISCOVERY_ACTIVITIES, type DiscoveryActivity } from "./activities";
import { invalidateEventPlans } from "./eventPlans";
import { rpcAs, RpcError, toAvatar, useNearby } from "./nearby";
import { cellCenter, cellKey, isCell, regionAround, sameCell, type AreaCell } from "./nearbyArea";
import { cellOfArea } from "./nearbyLocation";
import { KADIKOY_EVENTS_REGION, type EventViewport } from "./sampleEvents";

export const liveEventsEnabled = process.env.EXPO_PUBLIC_LIVE_EVENTS === "1";

// ── Server contract (20261217_events.sql) ─────────────────────────────────
const RPC = {
  list: "list_events", // (p_lat_cell int, p_lon_cell int) → rows
  create: "create_event", // (p_request_id, p_title, p_activity, p_starts_at, p_lat_cell, p_lon_cell, p_place_label) → uuid
  attend: "join_event", // (p_id) → 'joined'
  withdraw: "withdraw_event", // (p_id) → 'withdrawn'
  cancel: "cancel_event", // (p_id) → 'cancelled'
  report: "report_event", // (p_id, p_reason) → 'reported'
} as const;
const GATE_ERRORS = ["not_signed_in", "not_real_account", "age_restricted"] as const;

// ── Types ─────────────────────────────────────────────────────────────────
export type LiveEventState =
  | "unsupported" // flag on but no backend in this build
  | "not_signed_in"
  | "not_real_account"
  | "age_restricted"
  | "restricted" // real account the server won't serve (e.g. banned)
  | "ok";

/**
 * visible: the cached Yakındakiler snapshot confirms this cell is published.
 * hidden: it confirms the account is not visible → only own/joined events.
 * unknown: a saved cell is used but visibility wasn't read in this session.
 * none: no area at all → only own/joined events.
 */
export type AreaStatus = "visible" | "hidden" | "unknown" | "none";

export type LiveEvent = {
  id: string;
  /** Selection id for the map and controls (never collides with samples). */
  selection: string;
  title: string;
  activity: DiscoveryActivity;
  startsAt: Date;
  /** Started events stay listed up to 2 h, but can't be joined any more. */
  started: boolean;
  /** Organizer's public meeting point, if given. */
  place: string | null;
  area: AreaCell;
  /** Pixel portrait only. */
  host: { name: string; image: string };
  attendees: number;
  mine: boolean;
  attending: boolean;
  /** Only when the viewer already has an eligible direct chat with the host. */
  chatPeer: string | null;
};

export type LiveEventArea = {
  id: string;
  cell: AreaCell;
  count: number;
  image: string;
  label: string;
  eventIds: readonly string[];
};

export type LiveEventMap = { region: EventViewport; areas: readonly LiveEventArea[] };

type Snapshot = { state: LiveEventState; events: LiveEvent[] };

export const LIVE_EVENT = "live-event:";
export const LIVE_AREA = "live-area:";
const areaSelection = (c: AreaCell) => LIVE_AREA + cellKey(c);

export const EVENT_CHAT_RULE =
  "Etkinlikler yeni sohbet başlatmaz. Ev sahibiyle zaten bir sohbetin varsa mesajını oradan yazabilirsin.";

// ── Parsing (the wire is untrusted) ───────────────────────────────────────
const ACTIVITY_IDS = DISCOVERY_ACTIVITIES.map((a) => a.id) as readonly string[];
const MAX_EVENTS = 100;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function parseEvent(raw: unknown, now: number): LiveEvent | null {
  const e = (raw ?? {}) as Record<string, unknown>;
  const area = { lat: e.cell_lat, lon: e.cell_lon };
  if (!isPeer(e.id) || !isCell(area)) return null;
  if (typeof e.activity !== "string" || !ACTIVITY_IDS.includes(e.activity)) return null;
  const startsAt = typeof e.starts_at === "string" ? new Date(e.starts_at) : null;
  if (!startsAt || Number.isNaN(startsAt.getTime())) return null;
  const title = text(e.title, 80);
  if (!title) return null;
  const mine = e.is_mine === true;
  const count = typeof e.attendee_count === "number" && Number.isInteger(e.attendee_count) ? e.attendee_count : 0;
  return {
    id: e.id,
    selection: LIVE_EVENT + e.id,
    title,
    activity: e.activity as DiscoveryActivity,
    startsAt,
    started: startsAt.getTime() <= now,
    place: text(e.place_label, 60) || null,
    area,
    // Name and three colours only; never a photo.
    host: {
      name: text(e.organizer_name, 40) || uiText("Crushdot kullanıcısı"),
      image: renderScene("day", toAvatar(e.organizer_avatar, e.id)),
    },
    attendees: Math.max(0, count),
    mine,
    attending: !mine && e.joined === true,
    chatPeer: !mine && isPeer(e.organizer_friend_id) ? e.organizer_friend_id : null,
  };
}

function parseList(data: unknown): LiveEvent[] {
  if (!Array.isArray(data)) throw new RpcError("offline", "invalid_response");
  const now = Date.now();
  const seen = new Set<string>();
  const events: LiveEvent[] = [];
  for (const raw of data.slice(0, MAX_EVENTS)) {
    const e = parseEvent(raw, now);
    if (!e || seen.has(e.id)) continue;
    seen.add(e.id);
    events.push(e);
  }
  return events.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

/** One marker per area (cell centre), never per event or venue. */
export function groupLiveEvents(events: readonly LiveEvent[]): LiveEventArea[] {
  const map = new Map<string, LiveEventArea>();
  for (const e of events) {
    const k = cellKey(e.area);
    const prev = map.get(k);
    const ids = [...(prev?.eventIds ?? []), e.selection];
    map.set(k, {
      id: areaSelection(e.area), cell: e.area, count: ids.length,
      image: prev?.image ?? e.host.image, label: uiText("{{v1}} etkinlik", [ids.length]), eventIds: ids,
    });
  }
  return [...map.values()];
}

// ── Draft (create form) ───────────────────────────────────────────────────
export type EventDraft = {
  title: string;
  place: string;
  activity: DiscoveryActivity | null;
  startsAt: Date | null;
};
export type ValidDraft = { title: string; place: string | null; activity: DiscoveryActivity; startsAt: Date };

export const EVENT_LIMITS = { title: 80, place: 60, minLeadMinutes: 15, maxDaysAhead: 60 } as const;

// "No: 12", "Kat 3", "Daire 5", "Apt. 7", "12/4": door addresses, not meeting points.
const STREET_ADDRESS = /\b(no|kat|daire|apt|blok)\b\.?\s*:?\s*\d|\d+\s*\/\s*\d+/i;
const collapse = (s: string) => s.replace(/\s+/g, " ").trim();

/** Returns a problem to show, or the draft as the server will store it. */
export function validateDraft(d: EventDraft, now = new Date()): { problem: string } | { draft: ValidDraft } {
  const title = collapse(d.title);
  const place = collapse(d.place);
  if (!title) return { problem: uiText("Etkinliğe bir başlık ver.") };
  if (title.length > EVENT_LIMITS.title) return { problem: uiText("Başlık en fazla {{v1}} karakter olabilir.", [EVENT_LIMITS.title]) };
  if (!d.activity) return { problem: uiText("Etkinlik türünü seç.") };
  if (place.length > EVENT_LIMITS.place) return { problem: uiText("Buluşma yeri en fazla {{v1}} karakter olabilir.", [EVENT_LIMITS.place]) };
  if (STREET_ADDRESS.test(place)) return { problem: uiText("Kapı veya daire adresi yazma. Bilinen bir nokta yeterli.") };
  if (!d.startsAt) return { problem: uiText("Gün ve saat seç.") };
  const lead = d.startsAt.getTime() - now.getTime();
  if (lead < EVENT_LIMITS.minLeadMinutes * 60_000) return { problem: uiText("Etkinlik en az 15 dakika sonra başlamalı.") };
  if (lead > EVENT_LIMITS.maxDaysAhead * 86_400_000) return { problem: uiText("En fazla 60 gün sonrası için etkinlik açabilirsin.") };
  return { draft: { title, place: place || null, activity: d.activity, startsAt: d.startsAt } };
}

// ── Errors ────────────────────────────────────────────────────────────────
const reasonOf = (e: unknown) => (e instanceof RpcError ? (e.reason ?? e.kind) : "");
/** Retry only transport failures, never a server decision. */
const retryable = (e: unknown) => e instanceof RpcError && e.kind === "offline" && !e.reason;

export function eventError(e: unknown): string {
  switch (reasonOf(e)) {
    case "account_changed":
    case "session_expired":
    case "not_signed_in": return uiText("Hesabın değişti veya oturumun sona erdi. Yeniden giriş yapıp tekrar dene.");
    case "not_real_account": return uiText("Etkinlikler için bağlı ve aktif bir hesap gerekiyor.");
    case "age_restricted": return uiText("Etkinlikler 18 yaş üstü hesaplara açık.");
    case "unavailable": return uiText("Bu etkinlik artık geçerli değil. Listeyi yeniledik.");
    case "own_event": return uiText("Kendi etkinliğinde bu işlemi yapamazsın.");
    case "not_allowed": return uiText("Bu etkinliği yalnızca düzenleyen kişi iptal edebilir.");
    case "invalid_event": return uiText("Bilgileri kontrol et. Başlangıç gelecekte ve en fazla 60 gün sonra olmalı.");
    case "invalid_request_id": return uiText("Bilgiler değişti. Etkinliği yeniden gönder.");
    case "invalid_area": return uiText("Bölgen geçersiz. Yakındakiler’den bölgeni yeniden seç.");
    case "invalid_reason": return uiText("Bir şikâyet nedeni seç.");
    case "rate_limited": return uiText("Bugün çok fazla deneme yapıldı. Daha sonra yeniden dene.");
    default: return uiText("Sunucuya ulaşılamadı. Bağlantını kontrol edip yeniden dene.");
  }
}

// ── Query ─────────────────────────────────────────────────────────────────
const ROOT = "live-events";
export const liveEventsKey = (owner: string | null, cell: AreaCell | null) =>
  [ROOT, owner ?? "none", cell ? cellKey(cell) : "own"] as const;
const REFRESH_MS = 60_000;

export function useLiveEvents(active: boolean) {
  const owner = useAccount((a) => a.userId);
  const ready = useAccount((a) => a.ready);
  const real = useIsRealAccount();
  // Passive: reads the Yakındakiler snapshot only if it is already cached.
  // Never fetches nearby_people (which records reveals) or publishes an area.
  const { snapshot } = useNearby(false);
  const saved = useNearArea();
  const savedCell = useMemo(() => (saved ? cellOfArea(saved) : null), [saved]);
  const known = snapshot?.state === "ok" ? snapshot.me : null;
  const cell = known ?? (snapshot?.state === "not_visible" ? null : savedCell);
  const areaStatus: AreaStatus = known ? "visible"
    : snapshot?.state === "not_visible" ? "hidden"
    : savedCell ? "unknown" : "none";
  const cellId = cell ? cellKey(cell) : null;
  const enabled = active && liveEventsEnabled && backendEnabled && ready && !!owner && real;

  const query = useQuery({
    queryKey: [...liveEventsKey(owner, cell), areaStatus],
    // owner and cell are the ones in this query's key.
    queryFn: async (): Promise<Snapshot> => {
      try {
        const rows = await rpcAs<unknown>(owner as string, RPC.list, {
          p_lat_cell: cell?.lat ?? null, p_lon_cell: cell?.lon ?? null,
        });
        return { state: "ok", events: parseList(rows ?? []) };
      } catch (e) {
        // A caller gate is an answer, not an outage.
        const reason = reasonOf(e);
        if ((GATE_ERRORS as readonly string[]).includes(reason)) {
          const state = reason === "not_real_account" && real ? "restricted" : (reason as LiveEventState);
          return { state, events: [] };
        }
        throw e;
      }
    },
    enabled,
    staleTime: 30_000,
    refetchInterval: enabled ? REFRESH_MS : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    retry: (n, e) => retryable(e) && n < 2,
  });

  const state: LiveEventState | undefined = !backendEnabled
    ? "unsupported"
    : !ready
      ? undefined
      : !owner
        ? "not_signed_in"
        : !real
          ? "not_real_account"
          : query.data?.state;
  const events = useMemo(() => (state === "ok" ? query.data?.events ?? [] : []), [state, query.data]);
  const areas = useMemo(() => groupLiveEvents(events), [events]);
  // Memoised on the cell id so the map isn't remounted by a new object.
  const region = useMemo(
    () => (cell ? regionAround(cell) : KADIKOY_EVENTS_REGION),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cellId],
  );
  const map = useMemo<LiveEventMap>(() => ({ region, areas }), [region, areas]);

  const { refetch, isFetching } = query;
  const refresh = useCallback(() => {
    if (enabled && !isFetching) void refetch();
  }, [enabled, isFetching, refetch]);

  const has = useCallback(
    (id: string) => events.some((e) => e.selection === id) || areas.some((a) => a.id === id),
    [events, areas],
  );

  return {
    state,
    cell,
    areaStatus,
    /** The saved area's own label when it is the cell in use; never a coordinate. */
    areaLabel: saved?.label?.trim() && sameCell(savedCell, cell) ? saved.label.trim() : uiText("Yaklaşık bölgen"),
    events,
    areas,
    map,
    /** True once the list has a definite answer (for clearing a stale focus). */
    settled: state !== undefined && (state !== "ok" || query.isSuccess),
    loading: enabled && query.isPending,
    fetching: enabled && query.isFetching,
    error: enabled && query.isError ? eventError(query.error) : null,
    refresh,
    has,
  };
}
export type LiveEvents = ReturnType<typeof useLiveEvents>;

// ── Mutations ─────────────────────────────────────────────────────────────
export type EventAction = "attend" | "withdraw" | "cancel" | "report";
export const EVENT_REPORT_REASONS = [
  { id: "harassment", get label() { return uiText("Taciz veya rahatsız edici davranış"); } },
  { id: "fake", get label() { return uiText("Sahte veya yanıltıcı etkinlik"); } },
  { id: "unsafe", get label() { return uiText("Güvenli değil"); } },
  { id: "underage", get label() { return uiText("18 yaşından küçük biri"); } },
  { id: "other", get label() { return uiText("Diğer"); } },
] as const;
export type EventReportReason = (typeof EVENT_REPORT_REASONS)[number]["id"];

function patch(e: LiveEvent, action: EventAction): LiveEvent | null {
  switch (action) {
    case "report": // hidden from the reporter; the organizer is now blocked
    case "cancel": // cancelled events disappear for everyone
      return null;
    case "withdraw": return e.attending ? { ...e, attending: false, attendees: Math.max(0, e.attendees - 1) } : e;
    case "attend": return e.attending ? e : { ...e, attending: true, attendees: e.attendees + 1 };
  }
}

export function useLiveEventAction(event: LiveEvent) {
  const owner = useAccount((a) => a.userId);
  const client = useQueryClient();
  const lock = useRef(false);
  const mutation = useMutation({
    mutationFn: async ({ who, action, reason }: { who: string | null; action: EventAction; reason?: EventReportReason }) => {
      if (!who || who !== useAccount.getState().userId) throw new RpcError("account_changed");
      if (action === "report") {
        if (!reason) throw new RpcError("offline", "invalid_reason");
        return rpcAs<unknown>(who, RPC.report, { p_id: event.id, p_reason: reason });
      }
      return rpcAs<unknown>(who, RPC[action], { p_id: event.id });
    },
    onSuccess(_result, { who, action }) {
      if (!who || who !== useAccount.getState().userId) return;
      // Only the confirmed account's cache, only after the server said yes.
      client.setQueriesData<Snapshot>({ queryKey: [ROOT, who] }, (old) => old && {
        ...old,
        events: old.events.flatMap((e) => {
          if (e.id !== event.id) return [e];
          const next = patch(e, action);
          return next ? [next] : [];
        }),
      });
      void client.invalidateQueries({ queryKey: [ROOT, who] });
      // Joining creates a private plan; withdraw/cancel/report end it.
      invalidateEventPlans(client, who);
      if (action === "report") {
        // The report also blocks the organizer and ends any friendship.
        for (const key of [["direct-messages", who], ["friends", who], ["friend-requests", who],
          ["nearby-request-states", who], ["nearby", who]])
          void client.invalidateQueries({ queryKey: key });
      }
    },
    onError(e, { who }) {
      // The event may have gone (cancelled, blocked, started): re-read.
      if (who && reasonOf(e) === "unavailable") {
        void client.invalidateQueries({ queryKey: [ROOT, who] });
        invalidateEventPlans(client, who);
      }
    },
  });
  const run = async (action: EventAction, reason?: EventReportReason) => {
    if (lock.current) return false;
    lock.current = true;
    try {
      await mutation.mutateAsync({ who: useAccount.getState().userId, action, reason });
      return true;
    } catch {
      return false; // shown via `error`
    } finally {
      lock.current = false;
    }
  };
  return {
    run,
    busy: mutation.isPending ? mutation.variables?.action ?? null : null,
    error: mutation.isError && mutation.variables?.who === owner ? eventError(mutation.error) : null,
    reset: mutation.reset,
  };
}

/**
 * Create in the given area. The request id is kept per payload: a retry of
 * the same draft after a lost response returns the original event instead of
 * a second one; a changed draft gets a fresh id (no invalid_request_id).
 */
export function useCreateLiveEvent(cell: AreaCell | null) {
  const owner = useAccount((a) => a.userId);
  const client = useQueryClient();
  const attempt = useRef<{ id: string; payload: string } | null>(null);
  const mutation = useMutation({
    mutationFn: async ({ who, draft, at }: { who: string | null; draft: ValidDraft; at: AreaCell | null }) => {
      if (!who || who !== useAccount.getState().userId) throw new RpcError("account_changed");
      if (!at) throw new RpcError("offline", "invalid_area");
      const args = {
        p_title: draft.title, p_activity: draft.activity, p_starts_at: draft.startsAt.toISOString(),
        p_lat_cell: at.lat, p_lon_cell: at.lon, p_place_label: draft.place,
      };
      const payload = JSON.stringify(args);
      let current = attempt.current;
      if (!current || current.payload !== payload) {
        current = { id: Crypto.randomUUID(), payload };
        attempt.current = current;
      }
      const id = await rpcAs<unknown>(who, RPC.create, { p_request_id: current.id, ...args });
      return isPeer(id) ? LIVE_EVENT + id : null;
    },
    onSuccess(_selection, { who }) {
      attempt.current = null;
      if (who) void client.invalidateQueries({ queryKey: [ROOT, who] });
    },
  });
  return {
    /** Resolves to the new selection id (or null), or undefined on failure. */
    create: (draft: ValidDraft) =>
      mutation.mutateAsync({ who: useAccount.getState().userId, draft, at: cell }).catch(() => undefined),
    busy: mutation.isPending,
    error: mutation.isError && mutation.variables?.who === owner ? eventError(mutation.error) : null,
  };
}

/** Where the map should centre for a selection (area centre; never a venue). */
export function liveFocusPoint(areas: readonly LiveEventArea[], selected?: string) {
  if (!selected) return undefined;
  const a = areas.find((x) => x.id === selected || x.eventIds.includes(selected));
  return a ? { id: a.id, ...cellCenter(a.cell) } : undefined;
}

export function formatEventTime(d: Date) {
  try {
    return d.toLocaleString(appLocale(), { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  } catch {
    return d.toISOString().slice(0, 16).replace("T", " ");
  }
}
