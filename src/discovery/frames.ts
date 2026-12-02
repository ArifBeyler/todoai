import { useMemo } from "react";
import { useSettingsStore } from "@/src/state/useSettingsStore";
import { renderScene, type Avatar, type Scene } from "@/src/pixel/scene";
import { useExplorePosts } from "@/src/stories/useStoryStore";
import { backendEnabled } from "@/src/services/supabase";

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
    activity,
    latitude,
    longitude,
    image: renderScene(scene, avatar),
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
export type FrameMapProps = {
  compact?: boolean;
  selectedId?: string;
  onSelect?: (id: string) => void;
};

// Pilot: own posts sit around Kadıköy center (no device location is used),
// fanned out a little so several posts don't stack on one pin.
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
        area: "Merkez",
        activity: p.caption,
        latitude: OWN_ORIGIN.latitude + Math.sin(i * 1.9) * 0.0016 * Math.min(i, 1 + i / 3),
        longitude: OWN_ORIGIN.longitude + Math.cos(i * 1.9) * 0.0022 * Math.min(i, 1 + i / 3),
        image: p.image,
        own: true,
        motion: p.motion,
      })),
      ...samplePeople,
    ];
  }, [all, discoverable]);
}
