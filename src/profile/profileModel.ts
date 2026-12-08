import { uiText } from "@/src/i18n/uiCopy";
// Profile helpers shared by the profile tab and the "Profili düzenle" screen:
// handle derivation, age, the preset interest list and form validation.
import type { Href } from "expo-router";
import { PROFILE_LIMITS } from "@state/useSessionStore";

export const INTEREST_OPTIONS = [
  "Yürüyüş",
  "Kahve",
  "Kitap",
  "Kedi",
  "Köpek",
  "Fotoğraf",
  "Müzik",
  "Yoga",
  "Koşu",
  "Sinema",
  "Yemek",
  "Seyahat",
  "Oyun",
  "Resim",
  "Bahçe",
  "Bisiklet",
  "Deniz",
  "Konser",
] as const;

const presetInterestLabels: Record<string, string> = {
  Yürüyüş: "Walking", Kahve: "Coffee", Kitap: "Books", Kedi: "Cats", Köpek: "Dogs",
  Fotoğraf: "Photography", Müzik: "Music", Yoga: "Yoga", Koşu: "Running", Sinema: "Film",
  Yemek: "Food", Seyahat: "Travel", Oyun: "Games", Resim: "Painting", Bahçe: "Gardening",
  Bisiklet: "Cycling", Deniz: "The sea", Konser: "Concerts",
};

export function interestLabel(value: string, language: string): string {
  return language === "en" ? presetInterestLabels[value] ?? value : value;
}

export const HANDLE_MIN = 3;
export const HANDLE_MAX = 20;
export const NAME_MAX = 40;
export const CITY_MAX = 40;

/** Turkish-aware slug: "Arif Hikmet" -> "arifhikmet". */
export function slugify(name: string) {
  return name
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9_]+/g, "")
    .slice(0, HANDLE_MAX);
}

/** The stored handle, or one derived from the name. No leading "@". */
export function handleFor(handle: string, name: string) {
  const own = handle.trim();
  if (own) return own;
  const slug = slugify(name);
  return slug.length >= HANDLE_MIN ? slug : "misafir";
}

/** Optional private details an existing account may still be missing. */
export type MissingDetail = "birthDate" | "country";

export function missingProfileDetails(p: {
  birthDate: string | null;
  countryCode: string | null;
}): MissingDetail[] {
  const out: MissingDetail[] = [];
  if (!p.birthDate) out.push("birthDate");
  if (!p.countryCode) out.push("country");
  return out;
}

/**
 * The onboarding steps reused outside the first-run tour. `from: "profile"`
 * makes them save and router.back() instead of continuing the tour; profile
 * edit, account connection and invite return all use the same params.
 */
export function profileDetailHref(detail: MissingDetail): Href {
  const pathname = detail === "birthDate" ? "/(onboarding)/age" : "/(onboarding)/country";
  return { pathname, params: { from: "profile" } } as unknown as Href;
}

export type ProfileDraft = {
  name: string;
  handle: string;
  bio: string;
  city: string;
  interests: string[];
};

export type ProfileErrors = Partial<Record<keyof ProfileDraft, string>>;

export function validateProfile(d: ProfileDraft): ProfileErrors {
  const e: ProfileErrors = {};
  const name = d.name.trim();
  if (!name) e.name = uiText("Adını yaz.");
  else if (name.length > NAME_MAX) e.name = uiText("Ad en fazla {{v1}} karakter olabilir.", [NAME_MAX]);

  if (d.handle.length < HANDLE_MIN || d.handle.length > HANDLE_MAX)
    e.handle = uiText("Kullanıcı adı {{v1}}–{{v2}} karakter olmalı.", [HANDLE_MIN, HANDLE_MAX]);
  else if (!/^[a-z0-9_]+$/.test(d.handle))
    e.handle = uiText("Yalnızca küçük harf (a–z), rakam ve _ kullanabilirsin.");

  if (d.bio.length > PROFILE_LIMITS.bio)
    e.bio = uiText("Biyografi en fazla {{v1}} karakter olabilir.", [PROFILE_LIMITS.bio]);

  if (d.city.trim().length > CITY_MAX) e.city = uiText("Şehir en fazla {{v1}} karakter olabilir.", [CITY_MAX]);

  if (d.interests.length > PROFILE_LIMITS.interests)
    e.interests = uiText("En fazla {{v1}} ilgi alanı seçebilirsin.", [PROFILE_LIMITS.interests]);
  return e;
}

/** Consecutive days (ending today or yesterday) with at least one completed todo. */
export function streakFrom(dates: (string | undefined)[]): number {
  const days = new Set(
    dates.filter(Boolean).map((d) => new Date(d as string).toDateString()),
  );
  if (!days.size) return 0;
  const cursor = new Date();
  if (!days.has(cursor.toDateString())) cursor.setDate(cursor.getDate() - 1);
  let n = 0;
  while (days.has(cursor.toDateString())) {
    n += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}
