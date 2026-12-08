import { uiText } from "@/src/i18n/uiCopy";
// A calendar date has no time zone. Use the UTC day, as on the server.
export function ageOnDate(iso: string | null, today = new Date()): number | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const date = new Date(iso + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return null;
  if (date.getUTCFullYear() < 1900 || iso > today.toISOString().slice(0, 10)) return null;
  const birthdayPassed = today.toISOString().slice(5, 10) >= iso.slice(5);
  return today.getUTCFullYear() - date.getUTCFullYear() - (birthdayPassed ? 0 : 1);
}

export function displayAge(iso: string | null): string | null {
  const age = ageOnDate(iso);
  return age === null ? null : uiText("{{v1}} yaşında", [age]);
}
