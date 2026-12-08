import { uiText } from "@/src/i18n/uiCopy";
// "Haritada hikâye" (24 saat): one pixel frame per account on the Keşfet map.
// Every rule (who may post, who sees whom, blocks, 18+, the area) is enforced
// by the RPCs in supabase/migrations/20261220_map_stories.sql. A story is
// drawn at the owner's opted-in ~5 km area; no coordinate leaves the server,
// and others only appear if "Yakındakiler" already revealed them today.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { backendEnabled } from "@/src/services/supabase";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { cellCenter, CELL_DEG, cellKey, isCell, type AreaCell } from "./nearbyArea";
import { NEARBY_PERSON, RpcError, rpcAs } from "./nearby";

/** Selection ids on the map: "story:me" (own) or "story:<reveal token>". */
export const MAP_STORY = "story:";
export const OWN_MAP_STORY = `${MAP_STORY}me`;
export const MAP_STORY_TTL_MS = 24 * 60 * 60 * 1000;
/** Must match post_map_story(): PNG data URI, ≤ 512 px a side. */
export const MAP_STORY_MAX_CHARS = 200_000;
const PNG_PREFIX = "data:image/png;base64,";

export type MapStory = {
  id: string;
  /** Reveal token of the owner (same as their nearby card); null for own. */
  key: string | null;
  own: boolean;
  name: string;
  image: string;
  caption: string;
  createdAt: string;
  area: AreaCell;
  latitude: number;
  longitude: number;
};

export const mapStoriesKey = (userId: string | null) => ["map-stories", userId ?? "none"] as const;

export const isMapStoryImage = (v: unknown): v is string =>
  typeof v === "string" && v.startsWith(PNG_PREFIX) && v.length <= MAP_STORY_MAX_CHARS &&
  /^[A-Za-z0-9+/]+={0,2}$/.test(v.slice(PNG_PREFIX.length));

function parse(data: unknown): MapStory[] {
  const d = (data ?? {}) as Record<string, unknown>;
  if (d.state !== "ok" || !Array.isArray(d.stories)) return [];
  const out: MapStory[] = [];
  const perCell = new Map<string, number>();
  for (const raw of d.stories.slice(0, 12)) {
    const s = (raw ?? {}) as Record<string, unknown>;
    const own = s.own === true;
    const area = s.area;
    if (!isCell(area) || !isMapStoryImage(s.image) || typeof s.created_at !== "string") continue;
    if (!own && typeof s.key !== "string") continue;
    const created = Date.parse(s.created_at);
    if (!Number.isFinite(created) || Date.now() - created >= MAP_STORY_TTL_MS) continue;
    // Fixed slots inside the area (never the person's point), fanned by order.
    const k = cellKey(area);
    const i = perCell.get(k) ?? 0;
    perCell.set(k, i + 1);
    const c = cellCenter(area);
    const name = typeof s.name === "string" ? s.name.trim().slice(0, 40) : "";
    const caption = typeof s.caption === "string" ? s.caption.trim().slice(0, 80) : "";
    out.push({
      id: own ? OWN_MAP_STORY : MAP_STORY + (s.key as string),
      key: own ? null : (s.key as string),
      own,
      name: own ? uiText("Sen") : name || uiText("Crushdot kullanıcısı"),
      image: s.image,
      caption: caption || uiText("Haritada hikâye"),
      createdAt: new Date(created).toISOString(),
      area: { lat: area.lat, lon: area.lon },
      latitude: c.latitude + CELL_DEG * 0.28,
      longitude: c.longitude + CELL_DEG * 0.2 * ((i % 5) - 2),
    });
  }
  return out;
}

/** Stories visible to the signed-in account (own first). Never samples. */
export function useMapStories(active = true) {
  const userId = useAccount((a) => a.userId);
  const ready = useAccount((a) => a.ready);
  const real = useIsRealAccount();
  const enabled = active && backendEnabled && ready && !!userId && real;
  const query = useQuery({
    queryKey: mapStoriesKey(userId),
    // userId is the one in this query's key: never another account's token.
    queryFn: async () => parse(await rpcAs<unknown>(userId as string, "map_stories")),
    enabled,
    staleTime: 0,
    refetchInterval: enabled ? 60_000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    retry: (count, e) => e instanceof RpcError && e.kind === "offline" && count < 2,
  });
  return {
    stories: enabled && !query.isError ? (query.data ?? []) : [],
    /** False only while the first answer for this account is still pending. */
    settled: !enabled || !query.isPending,
  };
}

/** The nearby card of a story's owner (same daily token). */
export const storyPersonSelection = (s: MapStory) => (s.key ? NEARBY_PERSON + s.key : undefined);

export type MapStoryError =
  | "not_signed_in"
  | "not_real_account"
  | "age_unknown"
  | "underage"
  | "not_visible"
  | "invalid_story"
  | "rate_limited"
  | "account_changed"
  | "session_expired"
  | "offline"
  | "unsupported";

export const MAP_STORY_ERROR_TEXT: Record<MapStoryError, string> = {
  get not_signed_in() { return uiText("Haritada hikâye için giriş yapmalısın."); },
  get not_real_account() { return uiText("Haritada hikâye için doğrulanmış bir hesap gerekir."); },
  get age_unknown() { return uiText("Haritada hikâye için doğum tarihini eklemelisin."); },
  get underage() { return uiText("Haritada hikâye 18 yaş ve üzeri içindir."); },
  get not_visible() { return uiText("Önce Keşfet › Yakındakiler’de görünür ol. Hikâyen yalnızca yaklaşık bölgende görünür."); },
  get invalid_story() { return uiText("Bu kare haritada paylaşılamıyor. Başka bir kare dene."); },
  get rate_limited() { return uiText("Bugün çok sık paylaştın. Yarın yeniden dene."); },
  get account_changed() { return uiText("Hesap değişti; paylaşılmadı. Bu hesapta yeniden dene."); },
  get session_expired() { return uiText("Oturumun yenilenemedi. Yeniden giriş yapıp tekrar dene."); },
  get offline() { return uiText("Sunucuya ulaşılamadı. Bağlantını kontrol edip yeniden dene."); },
  get unsupported() { return uiText("Bu sürümde haritada hikâye paylaşılamıyor."); },
};

const SERVER_ERRORS: MapStoryError[] = [
  "not_signed_in", "not_real_account", "age_unknown", "underage",
  "not_visible", "invalid_story", "rate_limited",
];

function mapStoryError(e: unknown): MapStoryError {
  if (!(e instanceof RpcError)) return "offline";
  if (e.kind !== "offline") return e.kind;
  return SERVER_ERRORS.find((r) => r === e.reason) ?? "offline";
}

export const newRequestId = () =>
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });

/**
 * Publishes as exactly `owner` (captured at the tap). Resolves to null on
 * success. Reusing `requestId` makes a retry idempotent on the server.
 */
/** Takes the caller's own story off the map now. Resolves to false on failure. */
export function useDeleteMapStory() {
  const client = useQueryClient();
  return useCallback(
    async (owner: string | null): Promise<boolean> => {
      if (!backendEnabled || !owner) return false;
      try {
        await rpcAs(owner, "delete_map_story");
      } catch {
        return false;
      }
      await client.invalidateQueries({ queryKey: mapStoriesKey(owner) });
      return true;
    },
    [client],
  );
}

export function usePublishMapStory() {
  const client = useQueryClient();
  return useCallback(
    async (
      owner: string | null,
      image: string,
      caption: string,
      requestId: string,
    ): Promise<MapStoryError | null> => {
      if (!backendEnabled) return "unsupported";
      if (!owner) return "not_signed_in";
      if (!isMapStoryImage(image)) return "invalid_story";
      try {
        await rpcAs(owner, "post_map_story", {
          p_request_id: requestId,
          p_image: image,
          p_caption: caption,
        });
      } catch (e) {
        return mapStoryError(e);
      }
      await client.invalidateQueries({ queryKey: mapStoriesKey(owner) });
      return null;
    },
    [client],
  );
}
