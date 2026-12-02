// Feed-only details for the fictional Kadıköy pilot people in
// src/discovery/frames.ts (age, interests, pixel portrait). No real people.
import { defaultAvatar, renderScene, type Avatar } from "@/src/pixel/scene";

export type SamplePerson = {
  id: string;
  name: string;
  age: number;
  interests: string[];
  avatar: Avatar;
};

export const samplePeople: Record<string, SamplePerson> = {
  deniz: {
    id: "deniz",
    name: "Deniz",
    age: 26,
    interests: ["Köpekler", "Sahil yürüyüşü", "Filtre kahve"],
    avatar: { hair: 0x59463d, skin: 0xd9a687, shirt: 0x655da1 },
  },
  ece: {
    id: "ece",
    name: "Ece",
    age: 24,
    interests: ["Romanlar", "Plaklar", "Demli çay"],
    avatar: { hair: 0x55372e, skin: 0xc99573, shirt: 0x5f9e91 },
  },
  mert: {
    id: "mert",
    name: "Mert",
    age: 29,
    interests: ["Sokak kedileri", "Bisiklet", "Parklar"],
    avatar: { hair: 0x302b2b, skin: 0xd2a185, shirt: 0xbb775d },
  },
};

export const samplePersonIds = Object.keys(samplePeople);

// renderScene encodes a PNG; draw each portrait once per avatar.
const portraitCache = new Map<string, string>();

/** Small pixel portrait (the "day" scene) for avatars and answer rows. */
export function portraitFor(avatar: Avatar | null | undefined): string {
  const a = avatar ?? defaultAvatar;
  const key = JSON.stringify(a);
  let uri = portraitCache.get(key);
  if (!uri) {
    uri = renderScene("day", a);
    portraitCache.set(key, uri);
  }
  return uri;
}
