// Builds the Keşfet feed: own posts first, sample people (shuffled by seed),
// and a question card after every two photo cards.
import type { SharedFrame } from "@/src/discovery/frames";
import { dayKey, preferencePrompts, promptForDay, type Prompt } from "./questions";

export type FeedFilter = "all" | "nearby" | "questions";

export type FeedItem =
  | { type: "frame"; key: string; frame: SharedFrame; distanceKm: number }
  | { type: "question"; key: string; prompt: Prompt; slot: number };

// Same pilot origin the map uses for own posts (no device location is read).
const ORIGIN = { latitude: 40.9905, longitude: 29.0262 };
export const NEARBY_KM = 1;

export function distanceKm(f: { latitude: number; longitude: number }): number {
  const rad = Math.PI / 180;
  const dLat = (f.latitude - ORIGIN.latitude) * rad;
  const dLon = (f.longitude - ORIGIN.longitude) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(ORIGIN.latitude * rad) * Math.cos(f.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** "1,2 km" / "250 m" in Turkish number format. */
export function formatDistance(km: number, language = "tr"): string {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return `${km.toLocaleString(language === "tr" ? "tr-TR" : "en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
}

function seeded(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: T[], seed: number): T[] {
  if (seed === 0) return list;
  const out = [...list];
  const rand = seeded(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const question = (slot: number, date: Date): FeedItem => {
  const prompt = promptForDay(slot, date);
  return { type: "question", key: `q-${prompt.id}`, prompt, slot };
};

export function buildFeed(
  frames: SharedFrame[],
  filter: FeedFilter,
  seed: number,
  date = new Date(),
): FeedItem[] {
  const dateSeed = Number(dayKey(date).replace(/-/g, ""));
  const starter = preferencePrompts[dateSeed % preferencePrompts.length];
  const starterCard: FeedItem = { type: "question", key: `q-${starter.id}`, prompt: starter, slot: 0 };
  if (filter === "questions") {
    const daily = [0, 1, 2].map(slot => question(slot, date));
    const dailyKeys = new Set([starterCard.key, ...daily.map(item => item.key)]);
    const choices = preferencePrompts.filter(prompt => !dailyKeys.has(`q-${prompt.id}`));
    return [starterCard, ...daily.filter(item => item.key !== starterCard.key), ...choices.map((prompt, index): FeedItem => ({
      type: "question", key: `q-${prompt.id}`, prompt, slot: index + 3,
    }))];
  }

  const own = frames.filter((f) => f.own);
  const others = shuffle(
    frames.filter((f) => !f.own),
    seed,
  );
  let photos: FeedItem[] = [...own, ...others].map((f) => ({
    type: "frame",
    key: `f-${f.id}`,
    frame: f,
    distanceKm: distanceKm(f),
  }));
  if (filter === "nearby") {
    photos = photos.filter((p) => p.type === "frame" && p.distanceKm <= NEARBY_KM);
    return photos;
  }

  const items: FeedItem[] = [];
  let slot = 0;
  photos.forEach((p, i) => {
    items.push(p);
    if (i % 2 === 1 && slot < 3) items.push(question(slot++, date));
  });
  if (slot === 0 || (slot < 3 && photos.length % 2 === 1)) items.push(question(slot++, date));
  return [starterCard, ...items.filter(item => item.key !== starterCard.key)];
}
