import { renderScene, type Avatar, type Scene } from "@/src/pixel/scene";

export type SharedFrame = {
  id: string;
  name: string;
  area: string;
  activity: string;
  latitude: number;
  longitude: number;
  image: string;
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
