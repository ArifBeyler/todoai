import { uiText } from "@/src/i18n/uiCopy";
import { useMemo } from "react";
import { useSettingsStore } from "@/src/state/useSettingsStore";
import { renderScene, type Avatar, type Scene } from "@/src/pixel/scene";
import { useExplorePosts } from "@/src/stories/useStoryStore";
import { backendEnabled } from "@/src/services/supabase";
import { displayArea, useNearArea } from "@/src/location/nearby";
import type { EventViewport, SampleEvent } from "./sampleEvents";
import type { LiveEventMap } from "./liveEvents";

export type SharedFrame = {
  id: string;
  name: string;
  area: string;
  activity: string;
  latitude: number;
  longitude: number;
  image: string;
  /** The user's own Keşfet post (no friend request, no messages). */
  own?: boolean;
  /** Pro motion frame: plays as a short loop in the feed. */
  motion?: boolean;
  format?: "pixel" | "photo";
  openToMeeting?: boolean;
  /** Fictional pilot profile: never a real user, always labelled as such. */
  sample?: boolean;
};

function example(
  id: string,
  name: string,
  area: string,
  activity: string,
  latitude: number,
  longitude: number,
  scene: Scene,
  avatar: Avatar,
): SharedFrame {
  return {
    id,
    name,
    area,
    get activity() { return uiText(activity); },
    latitude,
    longitude,
    image: renderScene(scene, avatar),
    sample: true,
  };
}

// Neighborhood landmarks for fictional pilot posts. No device location is used.
export const kadikoyFrames = [
  example(
    "deniz",
    "Deniz",
    "Moda",
    "Köpeğimle sahilde yürüdüm.",
    40.9798,
    29.0249,
    "walk",
    { hair: 0x59463d, skin: 0xd9a687, shirt: 0x655da1 },
  ),
  example(
    "ece",
    "Ece",
    "Osmanağa",
    "Kitabımın son bölümünü bitirdim.",
    40.9889,
    29.028,
    "read",
    { hair: 0x55372e, skin: 0xc99573, shirt: 0x5f9e91 },
  ),
  example(
    "mert",
    "Mert",
    "Yoğurtçu Parkı",
    "Parktaki kedilere mama verdim.",
    40.9838,
    29.0378,
    "feed",
    { hair: 0x302b2b, skin: 0xd2a185, shirt: 0xbb775d },
  ),
];
/**
 * The fictional Kadıköy people appear only in the single-phone pilot. With a
 * backend configured, live surfaces show real friends (or an invite prompt).
 */
export const showSamples = !backendEnabled;
export const samplePeople: SharedFrame[] = showSamples ? kadikoyFrames : [];

export const mapRegion = {
  latitude: 40.985,
  longitude: 29.0307,
  latitudeDelta: 0.027,
  longitudeDelta: 0.025,
};
/**
 * Where the map opens: the user's coarse nearby area (cell or city center,
 * device-only, see src/location/nearby.ts) or the Kadıköy pilot region.
 * Only the camera moves; no marker is placed at this point.
 */
export function useMapCenter() {
  const area = useNearArea();
  return area
    ? { latitude: area.latitude, longitude: area.longitude, label: displayArea(area.label), nearby: true }
    : { latitude: mapRegion.latitude, longitude: mapRegion.longitude, label: "Kadıköy", nearby: false };
}

/** Marker title: fictional pilot people say so, own posts say they're yours. */
export const markerLabel = (f: SharedFrame) =>
  f.own
    ? uiText("Senin karen")
    : f.sample
      ? uiText("{{v1}} · örnek profil, gerçek kişi değil", [f.name])
      : uiText("{{v1}} adlı kişinin karesi", [f.name]);

export type FrameMapProps = {
  active?: boolean;
  compact?: boolean;
  eventPreview?: {
    initialRegion: EventViewport;
    events: readonly SampleEvent[];
    onMove: (viewport: EventViewport) => void;
  };
  /**
   * Live events pilot (EXPO_PUBLIC_LIVE_EVENTS=1). Never passed together with
   * eventPreview: the samples and live events are mutually exclusive. One
   * marker per approximate area, at the area centre.
   */
  liveEvents?: LiveEventMap;
  followSelection?: boolean;
  selectedId?: string;
  onSelect?: (id: string) => void;
};

// Pilot: own posts sit around a fixed Kadıköy point (no device location is
// used), fanned out a little so several posts don't stack on one pin. They are
// deliberately NOT moved to the user's nearby area: a post never reveals it.
const OWN_ORIGIN = { latitude: 40.9905, longitude: 29.0262 };

/** The user's own Keşfet posts (newest first), plus sample neighbors in the pilot. */
export function useDiscoverFrames(): SharedFrame[] {
  const all = useExplorePosts();
  // "Keşfette görün" off: keep my posts on this phone, off the map and feed.
  const discoverable = useSettingsStore((s) => s.discoverable);
  return useMemo(() => {
    const posts = discoverable ? all : [];
    return [
      ...posts.slice(0, 8).map((p, i) => ({
        id: `own-${p.id}`,
        name: "Sen",
        area: uiText("Konum eklenmedi"),
        activity: p.caption,
        latitude: OWN_ORIGIN.latitude + Math.sin(i * 1.9) * 0.0016 * Math.min(i, 1 + i / 3),
        longitude: OWN_ORIGIN.longitude + Math.cos(i * 1.9) * 0.0022 * Math.min(i, 1 + i / 3),
        image: p.image,
        own: true,
        motion: p.motion,
        format: p.format,
        openToMeeting: p.openToMeeting === true,
      })),
      ...samplePeople,
    ];
  }, [all, discoverable]);
}
