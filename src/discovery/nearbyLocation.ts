// Where "Yakındakiler" gets its area from. It never reads the device on its
// own: the area is either the one the user already saved with the shared
// onboarding helper (src/location/nearby.ts: device cell or a manually picked
// city), or a single coarse read via the shared locateCoarse(), and only from
// an explicit tap. No coordinate is stored, logged, cached or returned here;
// callers only ever see an AreaCell (two grid indices).
import {
  locateCoarse,
  ownsArea,
  useNearbyStore,
  type NearArea,
} from "@/src/location/nearby";
import { useAccount } from "@/src/social/account";
import { cellOf, type AreaCell } from "./nearbyArea";

export type AreaRead =
  | { ok: true; cell: AreaCell }
  | {
      ok: false;
      /**
       * denied: the user said no (canAskAgain=false → only Settings helps).
       * off: Location Services are off. unavailable: no fix in time.
       * unsupported: this build/platform can't ask, or a silent read was requested.
       */
      reason: "denied" | "off" | "unavailable" | "unsupported";
      canAskAgain?: boolean;
    };

/** The ~5 km nearby grid cell of a saved area (its cell / city centre). */
export function cellOfArea(area: Pick<NearArea, "latitude" | "longitude">): AreaCell | null {
  return cellOf(area.latitude, area.longitude);
}

/**
 * The area this exact account already saved (device cell or manual city), as
 * a nearby cell. Reads stored state only; never touches location.
 */
export function savedAreaCell(userId: string | null): AreaCell | null {
  const { area, owner } = useNearbyStore.getState();
  if (!area || !ownsArea(owner, userId)) return null;
  return cellOfArea(area);
}

/** Non-prompting check, only used after a denial to pick the right copy. */
async function canAskAgain(): Promise<boolean | undefined> {
  try {
    const Location = await import("expo-location");
    return (await Location.getForegroundPermissionsAsync()).canAskAgain;
  } catch {
    return undefined;
  }
}

/**
 * Explicit-tap only. Uses the area saved for `userId` if there is one;
 * otherwise asks once via locateCoarse() and saves the result for that same
 * account (only if it is still the signed-in one).
 */
export async function resolveAreaForTap(userId: string | null): Promise<AreaRead> {
  const saved = savedAreaCell(userId);
  if (saved) return { ok: true, cell: saved };

  const res = await locateCoarse();
  if (!res.ok) {
    if (res.reason === "denied") return { ok: false, reason: "denied", canAskAgain: await canAskAgain() };
    return { ok: false, reason: res.reason === "off" ? "off" : "unavailable" };
  }
  const cell = cellOfArea(res.area);
  if (!cell) return { ok: false, reason: "unavailable" };
  // Keep it for next time, but never under an account that took over meanwhile.
  if (useAccount.getState().userId === userId) useNearbyStore.getState().setArea(res.area);
  return { ok: true, cell };
}

/**
 * Kept for existing callers. Only `prompt: true` (an explicit tap) does
 * anything; there is no silent location read any more.
 */
export async function readApproximateArea({ prompt }: { prompt: boolean }): Promise<AreaRead> {
  if (!prompt) return { ok: false, reason: "unsupported" };
  return resolveAreaForTap(useAccount.getState().userId);
}
