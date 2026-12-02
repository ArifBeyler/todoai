// Profile helpers shared by the profile tab and the "Profili düzenle" screen:
// handle derivation, age, the preset interest list and form validation.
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

export const HANDLE_MIN = 3;
export const HANDLE_MAX = 20;
export const NAME_MAX = 40;
export const CITY_MAX = 40;
export const MIN_BIRTH_YEAR = 1940;
export const maxBirthYear = () => new Date().getFullYear() - 13;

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

export function ageFrom(birthYear: number | null): number | null {
  if (!birthYear) return null;
  const age = new Date().getFullYear() - birthYear;
  return age > 0 && age < 120 ? age : null;
}

export type ProfileDraft = {
  name: string;
  handle: string;
  bio: string;
  city: string;
  birthYear: string;
  interests: string[];
};

export type ProfileErrors = Partial<Record<keyof ProfileDraft, string>>;

export function validateProfile(d: ProfileDraft): ProfileErrors {
  const e: ProfileErrors = {};
  const name = d.name.trim();
  if (!name) e.name = "Adını yaz.";
  else if (name.length > NAME_MAX) e.name = `Ad en fazla ${NAME_MAX} karakter olabilir.`;

  if (d.handle.length < HANDLE_MIN || d.handle.length > HANDLE_MAX)
    e.handle = `Kullanıcı adı ${HANDLE_MIN}–${HANDLE_MAX} karakter olmalı.`;
  else if (!/^[a-z0-9_]+$/.test(d.handle))
    e.handle = "Yalnızca küçük harf (a–z), rakam ve _ kullanabilirsin.";

  if (d.bio.length > PROFILE_LIMITS.bio)
    e.bio = `Biyografi en fazla ${PROFILE_LIMITS.bio} karakter olabilir.`;

  if (d.city.trim().length > CITY_MAX) e.city = `Şehir en fazla ${CITY_MAX} karakter olabilir.`;

  if (d.birthYear) {
    const y = Number(d.birthYear);
    const max = maxBirthYear();
    if (!/^\d{4}$/.test(d.birthYear) || y < MIN_BIRTH_YEAR || y > max)
      e.birthYear = `${MIN_BIRTH_YEAR} ile ${max} arasında bir yıl yaz.`;
  }

  if (d.interests.length > PROFILE_LIMITS.interests)
    e.interests = `En fazla ${PROFILE_LIMITS.interests} ilgi alanı seçebilirsin.`;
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
