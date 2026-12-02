// Pilot data for "Birlikte" (single phone, like the Keşfet pilot). Fictional
// friends, the tag parser and the bundled frames the pilot uses. Real friends
// come from the server once friendships move there (docs/BIRLIKTE-PLANI.md §3).
import type { ImageSourcePropType } from "react-native";

export type Friend = { id: string; name: string; color: string; partner?: boolean };

export const PILOT_FRIENDS: Friend[] = [
  { id: "ceren", name: "Ceren", color: "#F4A9B8", partner: true },
  { id: "deniz", name: "Deniz", color: "#F0B98D" },
  { id: "ece", name: "Ece", color: "#9CC3F5" },
];

export const friendById = (id: string) => PILOT_FRIENDS.find((f) => f.id === id);

const fold = (t: string) =>
  t
    .toLocaleLowerCase("tr")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ı/g, "i");

/**
 * The friend a task is tagged with, if any: "@Ceren …", "Ceren ile …",
 * "Ceren'le …", "Cerenle …". Turkish case and accents are ignored.
 */
export function findMention(title: string, friends: Friend[] = PILOT_FRIENDS): Friend | undefined {
  const t = fold(title);
  return friends.find((f) => {
    const n = fold(f.name);
    return new RegExp(`(^|[\\s(])(@${n}\\b|${n}\\s+ile\\b|${n}['’]?y?l[ae]\\b)`).test(t);
  });
}

/* eslint-disable @typescript-eslint/no-require-imports */
const ASSETS = {
  couple: require("../../assets/images/onboarding/couple-pixel.png"),
  cafe: require("../../assets/images/onboarding/cafe-pixel.png"),
} as const;
/* eslint-enable @typescript-eslint/no-require-imports */

export type DropAsset = keyof typeof ASSETS;
export const dropImage = (a: DropAsset): ImageSourcePropType => ASSETS[a];
/** The joint frame shown when both of you finish a shared task (pilot: one bundled frame). */
export const JOINT_FRAME: DropAsset = "couple";

/** Seconds until the tagged friend "finishes" their side in the pilot. */
export const PILOT_FRIEND_DELAY_MS = 8000;
/** Seconds after a joint frame until the partner "sends" you a frame. */
export const PILOT_DROP_DELAY_MS = 6000;
