import { uiText } from "@/src/i18n/uiCopy";
// "Yakındakiler": real nearby people, opt-in, area-only. Every rule (who is
// eligible, 5 unique people per UTC day, blocks, 18+) is enforced by the RPCs
// in supabase/migrations/20261207_nearby.sql; the app only renders what they
// return and never invents people.
//
// Location: never read silently. The area comes from what the user already
// saved with the shared helper (device cell or manually picked city), or one
// coarse read after the explicit "görün" tap. Opening the map only reads the
// server snapshot; it never publishes an area, so it can't undo an opt-out or
// imply tracking.
//
// Identity: every RPC is sent with the access token of the account the action
// started under (captured at tap / in the query key) and fails closed if the
// session switched in between.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { renderScene, type Avatar } from "@/src/pixel/scene";
import { backendEnabled, supabase } from "@/src/services/supabase";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { cellKey, isCell, type AreaCell } from "./nearbyArea";
import { resolveAreaForTap, type AreaRead } from "./nearbyLocation";

export const NEARBY_DAILY_LIMIT = 5;

/** How often the snapshot is re-read while the map stays open. */
const SNAPSHOT_INTERVAL_MS = 60 * 60 * 1000;

export type NearbyPerson = {
  /** Opaque per-day token from the server; not a user id. */
  key: string;
  name: string;
  age: number | null;
  /** Pixel portrait drawn on this phone from three colours. */
  image: string;
  area: AreaCell;
  friend: boolean;
};

export type NearbyState =
  | "unsupported" // no backend in this build (single-phone pilot)
  | "not_signed_in"
  | "not_real_account"
  | "age_unknown"
  | "underage"
  | "not_visible" // eligible but switched off (or area expired)
  | "ok";

export type NearbySnapshot = {
  state: NearbyState;
  me: AreaCell | null;
  used: number;
  limit: number;
  people: NearbyPerson[];
};

export type NearbyArea = { id: string; cell: AreaCell; people: NearbyPerson[] };

// ── Selection ids shared by the map and its controls ──────────────────────
export const NEARBY_PERSON = "nearby:";
export const NEARBY_AREA = "area:";
export const personSelection = (p: NearbyPerson) => NEARBY_PERSON + p.key;
export const areaSelection = (c: AreaCell) => NEARBY_AREA + cellKey(c);

// ── Account-scoped RPC ────────────────────────────────────────────────────
const REST_URL = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
const ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

type RpcFailure = "account_changed" | "session_expired" | "offline";

export class RpcError extends Error {
  constructor(readonly kind: RpcFailure, readonly reason?: string) {
    super(kind);
  }
}

const rpcKind = (e: unknown): RpcFailure => (e instanceof RpcError ? e.kind : "offline");

/**
 * Calls `fn` as exactly `userId`, with that account's own access token and
 * never whatever session happens to be current (same pattern as
 * setBirthYearAs in profileSync). Throws RpcError; never falls back.
 */
export async function rpcAs<T>(
  userId: string,
  fn: string,
  args: Record<string, unknown> = {},
): Promise<T | null> {
  if (useAccount.getState().userId !== userId) throw new RpcError("account_changed");
  let token: string;
  try {
    const { data } = await supabase.auth.getSession();
    const session = data.session;
    if (!session) throw new RpcError("session_expired");
    if (session.user.id !== userId) throw new RpcError("account_changed");
    token = session.access_token;
  } catch (e) {
    throw e instanceof RpcError ? e : new RpcError("session_expired");
  }
  let res: Response;
  try {
    res = await fetch(`${REST_URL}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
    });
  } catch {
    throw new RpcError("offline");
  }
  if (res.status === 401 || res.status === 403) throw new RpcError("session_expired");
  if (res.status >= 500 || res.status === 429 || res.status === 408) throw new RpcError("offline");
  if (!res.ok) {
    const fail = await res.json().catch(() => null);
    throw new RpcError("offline", typeof fail?.message === "string" ? fail.message : undefined);
  }
  const text = await res.text().catch(() => { throw new RpcError("offline"); });
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new RpcError("offline");
  }
}

// ── Parsing (the wire is untrusted) ───────────────────────────────────────
const FALLBACK_HAIR = [0x2f2a2a, 0x533941, 0x6b4a33, 0x8a6a4a, 0x3b3550];
const FALLBACK_SKIN = [0xf0c9a8, 0xdca483, 0xc99573, 0xa8735a, 0x7d5440];
const FALLBACK_SHIRT = [0x596ba7, 0x5f9e91, 0xbb775d, 0x655da1, 0x7a9a4f, 0xc2a34a];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Locally generated, stable per token: never a photo, never a URL. */
function fallbackAvatar(key: string): Avatar {
  const h = hash(key);
  return {
    hair: FALLBACK_HAIR[h % FALLBACK_HAIR.length],
    skin: FALLBACK_SKIN[(h >>> 8) % FALLBACK_SKIN.length],
    shirt: FALLBACK_SHIRT[(h >>> 16) % FALLBACK_SHIRT.length],
  };
}

const colour = (v: unknown) =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 0xffffff;

export function toAvatar(v: unknown, key: string): Avatar {
  const a = v as Record<string, unknown> | null;
  // Only the three colours are used, even if more ever arrives.
  if (a && typeof a === "object" && colour(a.hair) && colour(a.skin) && colour(a.shirt))
    return { hair: a.hair as number, skin: a.skin as number, shirt: a.shirt as number };
  return fallbackAvatar(key);
}

const SERVER_STATES: NearbyState[] = [
  "not_signed_in",
  "not_real_account",
  "age_unknown",
  "underage",
  "not_visible",
  "ok",
];

function parse(data: unknown): NearbySnapshot {
  const d = (data ?? {}) as Record<string, unknown>;
  const state = SERVER_STATES.includes(d.state as NearbyState)
    ? (d.state as NearbyState)
    : "not_visible";
  const limit = typeof d.limit === "number" ? d.limit : NEARBY_DAILY_LIMIT;
  const people: NearbyPerson[] = [];
  if (state === "ok" && Array.isArray(d.people)) {
    for (const raw of d.people.slice(0, limit)) {
      const p = (raw ?? {}) as Record<string, unknown>;
      if (typeof p.key !== "string" || !isCell(p.area)) continue;
      const name = typeof p.name === "string" ? p.name.trim().slice(0, 40) : "";
      people.push({
        key: p.key,
        age: typeof p.age === "number" && Number.isInteger(p.age) && p.age >= 18 ? p.age : null,
        name: name || uiText("Crushdot kullanıcısı"),
        image: renderScene("day", toAvatar(p.avatar, p.key)),
        area: { lat: p.area.lat, lon: p.area.lon },
        friend: p.friend === true,
      });
    }
  }
  return {
    state,
    me: state === "ok" && isCell(d.me) ? d.me : null,
    used: typeof d.used === "number" ? Math.min(d.used, limit) : 0,
    limit,
    people,
  };
}

/** People grouped by area: one marker per area, never per person. */
export function groupByArea(people: NearbyPerson[]): NearbyArea[] {
  const map = new Map<string, NearbyArea>();
  for (const p of people) {
    const k = cellKey(p.area);
    const g = map.get(k) ?? { id: areaSelection(p.area), cell: p.area, people: [] };
    g.people.push(p);
    map.set(k, g);
  }
  return [...map.values()];
}

// ── Query ─────────────────────────────────────────────────────────────────
export const nearbyKey = (userId: string | null) => ["nearby", userId ?? "none"] as const;

const local = (state: NearbyState): NearbySnapshot => ({
  state,
  me: null,
  used: 0,
  limit: NEARBY_DAILY_LIMIT,
  people: [],
});

/**
 * Server snapshot for the signed-in account: read when first needed, then
 * hourly while the map is open. A manual refresh is allowed, but the server
 * keeps the same UTC day's picks (nearby_reveals) under the same 5-person cap,
 * so refreshing never creates new quota and cards don't jump. Opt-outs and
 * blocks drop out on the next read. Reading never publishes an area.
 */
export function useNearby(active = true) {
  const userId = useAccount((a) => a.userId);
  const ready = useAccount((a) => a.ready);
  const real = useIsRealAccount();
  const enabled = active && backendEnabled && ready && !!userId && real;
  const query = useQuery({
    queryKey: nearbyKey(userId),
    // userId is the one in this query's key: never another account's token.
    queryFn: async () => parse(await rpcAs<unknown>(userId as string, "nearby_people")),
    enabled,
    staleTime: SNAPSHOT_INTERVAL_MS,
    refetchInterval: SNAPSHOT_INTERVAL_MS,
    refetchIntervalInBackground: false,
    refetchOnMount: true,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: (count, e) => rpcKind(e) === "offline" && count < 2,
  });
  const { refetch, isFetching } = query;
  /** Manual refresh: one in flight at a time; same day's picks come back. */
  const refresh = useCallback(() => {
    if (!enabled || isFetching) return Promise.resolve(undefined);
    return refetch();
  }, [enabled, isFetching, refetch]);
  const snapshot: NearbySnapshot | undefined = !backendEnabled
    ? local("unsupported")
    : !ready
      ? undefined
      : !userId
        ? local("not_signed_in")
        : !real
          ? local("not_real_account")
          : query.data;
  return {
    snapshot,
    loading: enabled && query.isPending,
    fetching: enabled && query.isFetching,
    failed: enabled && query.isError,
    refresh,
  };
}

// ── Visibility switch ─────────────────────────────────────────────────────
export type NearbyError =
  | Exclude<AreaRead, { ok: true }>["reason"]
  | "denied_settings"
  | "rate_limited"
  | "rejected"
  | "offline"
  | "account_changed"
  | "session_expired"
  | "leave_failed";

export const NEARBY_ERROR_TEXT: Record<NearbyError, string> = {
  get denied() { return uiText("Konum izni verilmedi. Sorun değil: Profil düzenle › Harita bölgesi’nden şehrini elle seçip yeniden deneyebilirsin."); },
  get denied_settings() { return uiText("Konum izni kapalı. Ayarlar’dan Crushdot için “Uygulamayı Kullanırken” iznini açabilir ya da Profil düzenle › Harita bölgesi’nden şehrini elle seçebilirsin."); },
  get off() { return uiText("Konum Servisleri kapalı. Açabilir ya da Profil düzenle › Harita bölgesi’nden şehrini elle seçebilirsin."); },
  get unavailable() { return uiText("Yaklaşık bölgen şu an bulunamadı. Biraz sonra yeniden dene ya da şehrini elle seç."); },
  get unsupported() { return uiText("Bu sürüm konum isteyemiyor. Profil düzenle › Harita bölgesi’nden şehrini elle seçebilirsin."); },
  get rate_limited() { return uiText("Bölgen bugün çok sık değişti. Yarın yeniden dene."); },
  get rejected() { return uiText("Şu an görünür olamazsın. Hesap durumunu kontrol et."); },
  get offline() { return uiText("Sunucuya ulaşılamadı. Bağlantını kontrol edip yeniden dene."); },
  get account_changed() { return uiText("Hesap değişti; işlem yapılmadı. Bu hesapta yeniden dene."); },
  get session_expired() { return uiText("Oturumun yenilenemedi. Yeniden giriş yapıp tekrar dene."); },
  get leave_failed() { return uiText("Görünürlüğün kapatılamadı; kapanana kadar yaklaşık bölgen görünebilir. Bağlantını kontrol edip yeniden dene."); },
};

async function publishAs(userId: string, cell: AreaCell): Promise<NearbyError | null> {
  let data: { ok?: boolean; error?: string } | null;
  try {
    data = await rpcAs(userId, "set_nearby_area", { lat_cell: cell.lat, lon_cell: cell.lon });
  } catch (e) {
    return rpcKind(e);
  }
  if (!data) return "offline";
  if (data.ok) return null;
  return data.error === "rate_limited" ? "rate_limited" : "rejected";
}

/**
 * The switch. `snapshot` is accepted for API compatibility but no longer
 * drives any background work: nothing is published unless the user taps.
 */
export function useNearbyVisibility(_snapshot?: NearbySnapshot | undefined) {
  const client = useQueryClient();
  const userId = useAccount((a) => a.userId);
  // Errors belong to the account that caused them; never shown to another.
  const [failure, setFailure] = useState<{ owner: string | null; error: NearbyError } | null>(null);
  const report = useCallback(
    (owner: string | null, error: NearbyError | null) =>
      setFailure(error ? { owner, error } : null),
    [],
  );

  const on = useMutation({
    // `owner` is captured at tap time; the area and the RPC both use it.
    mutationFn: async (owner: string | null): Promise<NearbyError | null> => {
      if (!owner) return "rejected";
      const read = await resolveAreaForTap(owner);
      if (!read.ok)
        return read.reason === "denied" && read.canAskAgain === false
          ? "denied_settings"
          : read.reason;
      return publishAs(owner, read.cell);
    },
    onMutate: () => setFailure(null),
    onSuccess: (e, owner) => {
      report(owner, e);
      if (owner) void client.invalidateQueries({ queryKey: nearbyKey(owner) });
    },
    onError: (_e, owner) => report(owner, "offline"),
  });

  const off = useMutation({
    mutationFn: async (owner: string | null) => {
      if (!owner) throw new RpcError("session_expired");
      await rpcAs<null>(owner, "leave_nearby");
    },
    onMutate: () => setFailure(null),
    onSuccess: (_v, owner) => {
      // Only after the server confirmed, and only in that account's cache.
      const key = nearbyKey(owner);
      client.setQueryData(key, (prev: NearbySnapshot | undefined) =>
        prev ? { ...prev, state: "not_visible" as const, me: null, people: [] } : prev,
      );
      void client.invalidateQueries({ queryKey: key });
    },
    // Fail safely: nothing local changes, the switch stays as the server has it.
    onError: (e, owner) => {
      const kind = rpcKind(e);
      report(owner, kind === "offline" ? "leave_failed" : kind);
    },
  });

  const busy = on.isPending || off.isPending;
  return {
    turnOn: () => {
      if (!busy) on.mutate(useAccount.getState().userId);
    },
    turnOff: () => {
      if (!busy) off.mutate(useAccount.getState().userId);
    },
    busy,
    error: failure && failure.owner === userId ? failure.error : null,
    clearError: () => setFailure(null),
  };
}
