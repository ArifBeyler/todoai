import { uiText } from "@/src/i18n/uiCopy";
// Optional "nearby area": only a coarse ~10 km grid-cell center (or a picked
// city center) is ever kept, on this device only. The exact fix from
// expo-location is snapped to its cell inside `locateCoarse` and dropped right
// there: never stored, logged, reverse-geocoded or sent anywhere. Nothing here
// touches the database or profileSync.
//
// Account guard: the area is tagged with the account id it was set under and
// is visible only to exactly that id (strict equality: a null-owned area
// belongs only to the no-account state, never to a later account);
// signOutToGuest clears it.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { useAccount } from "@/src/social/account";

export type NearArea = {
  /** Shown label, e.g. "Ankara" or "İstanbul yakını". */
  label: string;
  /** Cell / city center, never the device's exact position. */
  latitude: number;
  longitude: number;
  source: "device" | "city";
};

type NearbyState = {
  area: NearArea | null;
  /** Account the area belongs to; null = set with no account (seen only then). */
  owner: string | null;
  setArea: (area: NearArea | null) => void;
  clear: () => void;
};

export const useNearbyStore = create<NearbyState>()(
  persist(
    (set) => ({
      area: null,
      owner: null,
      setArea: (area) => set({ area, owner: area ? useAccount.getState().userId : null }),
      clear: () => set({ area: null, owner: null }),
    }),
    {
      name: "dayframe-nearby",
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
      partialize: (s) => ({ area: s.area, owner: s.owner }),
    },
  ),
);

/** True if the stored area belongs to exactly this account id (null only to null). */
export const ownsArea = (owner: string | null, userId: string | null) => owner === userId;

/** The area for the signed-in account, or null (any other owner's is hidden). */
export function useNearArea(): NearArea | null {
  const userId = useAccount((a) => a.userId);
  return useNearbyStore((s) => (ownsArea(s.owner, userId) ? s.area : null));
}

// ---- coarse cell -----------------------------------------------------------

/** ~10 km in latitude degrees. */
const CELL_DEG = 0.09;
const round3 = (v: number) => Math.round(v * 1000) / 1000;
/** Wraps any longitude into [-180, 180). */
const wrapLon = (v: number) => ((((v + 180) % 360) + 360) % 360) - 180;

/**
 * Center of the ~10 km x 10 km grid cell that contains the point. Every point
 * in the cell maps to the same center, so the result carries no more than
 * ~10 km of precision.
 */
export function coarseCell(latitude: number, longitude: number) {
  const latIdx = Math.floor(latitude / CELL_DEG);
  const lat = Math.max(-89.9, Math.min(89.9, (latIdx + 0.5) * CELL_DEG));
  const lonStep = CELL_DEG / Math.max(Math.cos((lat * Math.PI) / 180), 0.1);
  const lonIdx = Math.floor(longitude / lonStep);
  // The cell center can fall past either antimeridian bound (e.g. -180.45 at
  // longitude -180); wrap both sides, then once more after rounding.
  const lon = wrapLon(round3(wrapLon((lonIdx + 0.5) * lonStep)));
  return { latitude: round3(lat), longitude: lon };
}

function km(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const r = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * r;
  const dLon = (b.longitude - a.longitude) * r;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitude * r) * Math.cos(b.latitude * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// ---- supported city centers (manual fallback) ------------------------------

export type City = { id: string; name: string; region: string; latitude: number; longitude: number };

export const CITIES: City[] = [
  { id: "ist-anadolu", name: "İstanbul · Anadolu Yakası", region: "Türkiye", latitude: 40.99, longitude: 29.029 },
  { id: "ist-avrupa", name: "İstanbul · Avrupa Yakası", region: "Türkiye", latitude: 41.037, longitude: 28.985 },
  { id: "ankara", name: "Ankara", region: "Türkiye", latitude: 39.9334, longitude: 32.8597 },
  { id: "izmir", name: "İzmir", region: "Türkiye", latitude: 38.4237, longitude: 27.1428 },
  { id: "bursa", name: "Bursa", region: "Türkiye", latitude: 40.1826, longitude: 29.0665 },
  { id: "antalya", name: "Antalya", region: "Türkiye", latitude: 36.8969, longitude: 30.7133 },
  { id: "adana", name: "Adana", region: "Türkiye", latitude: 37.0, longitude: 35.3213 },
  { id: "konya", name: "Konya", region: "Türkiye", latitude: 37.8746, longitude: 32.4932 },
  { id: "gaziantep", name: "Gaziantep", region: "Türkiye", latitude: 37.0662, longitude: 37.3833 },
  { id: "kayseri", name: "Kayseri", region: "Türkiye", latitude: 38.7205, longitude: 35.4826 },
  { id: "mersin", name: "Mersin", region: "Türkiye", latitude: 36.8121, longitude: 34.6415 },
  { id: "eskisehir", name: "Eskişehir", region: "Türkiye", latitude: 39.7767, longitude: 30.5206 },
  { id: "kocaeli", name: "Kocaeli", region: "Türkiye", latitude: 40.7654, longitude: 29.9408 },
  { id: "sakarya", name: "Sakarya", region: "Türkiye", latitude: 40.7569, longitude: 30.3781 },
  { id: "tekirdag", name: "Tekirdağ", region: "Türkiye", latitude: 40.9781, longitude: 27.5117 },
  { id: "edirne", name: "Edirne", region: "Türkiye", latitude: 41.6771, longitude: 26.5557 },
  { id: "canakkale", name: "Çanakkale", region: "Türkiye", latitude: 40.1553, longitude: 26.4142 },
  { id: "balikesir", name: "Balıkesir", region: "Türkiye", latitude: 39.6484, longitude: 27.8826 },
  { id: "manisa", name: "Manisa", region: "Türkiye", latitude: 38.6191, longitude: 27.4289 },
  { id: "aydin", name: "Aydın", region: "Türkiye", latitude: 37.856, longitude: 27.8416 },
  { id: "denizli", name: "Denizli", region: "Türkiye", latitude: 37.7765, longitude: 29.0864 },
  { id: "mugla", name: "Muğla", region: "Türkiye", latitude: 37.2153, longitude: 28.3636 },
  { id: "bodrum", name: "Bodrum", region: "Türkiye", latitude: 37.0344, longitude: 27.4305 },
  { id: "bolu", name: "Bolu", region: "Türkiye", latitude: 40.735, longitude: 31.6061 },
  { id: "samsun", name: "Samsun", region: "Türkiye", latitude: 41.2867, longitude: 36.33 },
  { id: "trabzon", name: "Trabzon", region: "Türkiye", latitude: 41.0027, longitude: 39.7168 },
  { id: "rize", name: "Rize", region: "Türkiye", latitude: 41.0201, longitude: 40.5234 },
  { id: "erzurum", name: "Erzurum", region: "Türkiye", latitude: 39.9043, longitude: 41.2679 },
  { id: "malatya", name: "Malatya", region: "Türkiye", latitude: 38.3552, longitude: 38.3095 },
  { id: "diyarbakir", name: "Diyarbakır", region: "Türkiye", latitude: 37.9144, longitude: 40.2306 },
  { id: "sanliurfa", name: "Şanlıurfa", region: "Türkiye", latitude: 37.1591, longitude: 38.7969 },
  { id: "hatay", name: "Hatay", region: "Türkiye", latitude: 36.2023, longitude: 36.1613 },
  { id: "kahramanmaras", name: "Kahramanmaraş", region: "Türkiye", latitude: 37.5753, longitude: 36.9228 },
  { id: "van", name: "Van", region: "Türkiye", latitude: 38.5012, longitude: 43.373 },
  { id: "lefkosa", name: "Lefkoşa", region: "Kıbrıs", latitude: 35.1856, longitude: 33.3823 },
  { id: "baku", name: "Bakü", region: "Azerbaycan", latitude: 40.4093, longitude: 49.8671 },
  { id: "berlin", name: "Berlin", region: "Almanya", latitude: 52.52, longitude: 13.405 },
  { id: "amsterdam", name: "Amsterdam", region: "Hollanda", latitude: 52.3676, longitude: 4.9041 },
  { id: "londra", name: "Londra", region: "Birleşik Krallık", latitude: 51.5074, longitude: -0.1278 },
  { id: "paris", name: "Paris", region: "Fransa", latitude: 48.8566, longitude: 2.3522 },
];

export const cityArea = (c: City): NearArea => ({
  label: c.name,
  latitude: c.latitude,
  longitude: c.longitude,
  source: "city",
});

/**
 * "Ankara yakını" when a supported city is within 40 km. A ~10 km cell can't
 * tell İstanbul's two sides apart, so either side gives a generic
 * "İstanbul yakını" (the side stays a manual city choice only).
 */
function labelFor(cell: { latitude: number; longitude: number }) {
  let best: City | null = null;
  let bestKm = 40;
  for (const c of CITIES) {
    const d = km(cell, c);
    if (d < bestKm) {
      best = c;
      bestKm = d;
    }
  }
  if (!best) return "Yaklaşık konumun";
  if (best.id.startsWith("ist-")) return "İstanbul yakını";
  return `${best.name} yakını`;
}

/** Convert app-authored stored area labels at display time; stored selections stay stable. */
export function displayArea(label: string): string {
  const suffix = " yakını";
  if (label.endsWith(suffix)) return uiText("{{v1}} yakını", [uiText(label.slice(0, -suffix.length))]);
  return uiText(label);
}

// ---- device location (on tap only) -----------------------------------------

export type LocateResult =
  | { ok: true; area: NearArea }
  | { ok: false; reason: "denied" | "off" | "failed" };

const TIMEOUT_MS = 15000;

/**
 * Asks for foreground permission (only call this from a tap), reads one
 * low-accuracy position and returns only its coarse cell center.
 */
export async function locateCoarse(): Promise<LocateResult> {
  try {
    // Loaded lazily so the native module is only touched after the tap.
    const Location = await import("expo-location");
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== "granted") return { ok: false, reason: "denied" };
    if (!(await Location.hasServicesEnabledAsync().catch(() => true))) {
      return { ok: false, reason: "off" };
    }
    const pos = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Lowest }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), TIMEOUT_MS)),
    ]);
    if (!pos) return { ok: false, reason: "failed" };
    // Snap immediately; the exact fix goes out of scope here.
    const cell = coarseCell(pos.coords.latitude, pos.coords.longitude);
    return { ok: true, area: { ...cell, label: labelFor(cell), source: "device" } };
  } catch {
    return { ok: false, reason: "failed" };
  }
}
