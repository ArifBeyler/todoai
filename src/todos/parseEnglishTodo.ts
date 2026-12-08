import { resolveTodoIcon } from "@/src/utils/resolveTodoIcon";
import type { TodoDraft } from "./parseTodo";

const weekdayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const monthNames = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const weekday = new RegExp(`\\b(?:(every|next|this|on)\\s+)?(${weekdayNames.join("|")})(s?)\\b`, "i");
const monthDay = new RegExp(`\\b(?:on\\s+)?(${monthNames.join("|")})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, "i");
const dayParts: Record<string, number> = { morning: 8, noon: 12, afternoon: 13, evening: 19, tonight: 19, night: 22, midnight: 0 };
const numbers: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, fifteen: 15, thirty: 30 };

export function parseEnglishTodo(source: string, now: Date): TodoDraft | null {
  let title = source;
  function take(pattern: RegExp) {
    const match = pattern.exec(title);
    if (match) title = title.replace(pattern, " ");
    return match;
  }

  const urgent = !!take(/\b(?:urgent(?:ly)?|important|high priority)\b/i);
  const interval = take(/\bin\s+(\d+|a|an|one|two|three|four|five|ten|fifteen|thirty)\s+(minutes?|mins?|hours?|days?|weeks?)\b/i);
  const date = take(monthDay);
  const relative = take(/\b(?:the\s+)?(day after tomorrow|tomorrow|today|next week)\b/i)?.[1].toLowerCase();
  const day = take(weekday);
  const weekend = take(/\b(?:(this|every|on)\s+)?(weekends?)\b/i);
  const weekdays = take(/\b(?:(?:on|every)\s+)?weekdays?\b/i);
  const weekly = take(/\b(?:every week|weekly)\b/i);
  const daily = take(/\b(?:every day|each day|daily)\b/i);
  const part = take(/\b(?:(every|each|this|in the|at)\s+)?(morning|noon|afternoon|evening|tonight|night|midnight)\b/i);
  const clock = take(/\b(?:at\s+)?(\d{1,2})(?::([0-5]\d))?\s*([ap])\.?m\.?(?=\W|$)/i)
    ?? take(/\bat\s+(\d{1,2})(?::([0-5]\d))?\b/i)
    ?? take(/\b(\d{1,2}):([0-5]\d)\b/);
  const dayName = day?.[2].toLowerCase();
  const weekdayIndex = dayName ? weekdayNames.indexOf(dayName) : -1;
  const repeatsWeekend = weekend && (weekend[1]?.toLowerCase() === "every" || weekend[2].toLowerCase() === "weekends");
  const repeatsDay = part && /^(every|each)$/i.test(part[1] ?? "");
  let recurrence: TodoDraft["recurrence"] = "once";
  if (repeatsWeekend) recurrence = "weekend";
  else if (weekly || weekdays || day?.[1]?.toLowerCase() === "every" || day?.[3]) recurrence = "weekly";
  else if (daily || repeatsDay) recurrence = "daily";

  const at = new Date(now);
  let scheduled = !!(interval || date || relative || day || weekdays || weekend || part || clock);
  let relativeClock = false;
  if (interval) {
    const count = numbers[interval[1].toLowerCase()] ?? Number(interval[1]);
    const unit = interval[2].toLowerCase();
    if (unit.startsWith("min") || unit.startsWith("hour")) {
      relativeClock = true;
      at.setTime(now.getTime() + count * (unit.startsWith("hour") ? 3_600_000 : 60_000));
    } else at.setDate(at.getDate() + count * (unit.startsWith("week") ? 7 : 1));
  } else if (date) {
    const month = monthNames.indexOf(date[1].toLowerCase());
    const dayOfMonth = Number(date[2]);
    at.setFullYear(Number(date[3] ?? now.getFullYear()), month, dayOfMonth);
    if (at.getMonth() !== month || dayOfMonth < 1) scheduled = false;
    else if (!date[3] && at < now) at.setFullYear(at.getFullYear() + 1);
  } else if (relative) {
    const days: Record<string, number> = { today: 0, tomorrow: 1, "day after tomorrow": 2, "next week": 7 };
    at.setDate(at.getDate() + days[relative]);
  } else if (weekdayIndex >= 0) {
    const offset = (weekdayIndex - now.getDay() + 7) % 7;
    at.setDate(at.getDate() + (offset === 0 && day?.[1]?.toLowerCase() === "next" ? 7 : offset));
  } else if (weekdays && (now.getDay() === 0 || now.getDay() === 6)) {
    at.setDate(at.getDate() + (now.getDay() === 0 ? 1 : 2));
  } else if (weekend && now.getDay() !== 0 && now.getDay() !== 6) {
    at.setDate(at.getDate() + (6 - now.getDay()));
  }
  if (!relativeClock) {
    const partHour = part ? dayParts[part[2].toLowerCase()] : undefined;
    let hour = clock ? Number(clock[1]) : partHour ?? 9;
    if (clock?.[3]) {
      if (hour < 1 || hour > 12) scheduled = false;
      hour = hour % 12 + (clock[3].toLowerCase() === "p" ? 12 : 0);
    } else if (clock && partHour !== undefined && partHour >= 13 && hour < 12) hour += 12;
    if (hour > 23) scheduled = false;
    at.setHours(hour, clock ? Number(clock[2] ?? 0) : 0, 0, 0);
    if (at <= now && !date && !relative && !interval) {
      const increment = day ? 7 : weekend && at.getDay() === 0 ? 6 : weekdays && at.getDay() === 5 ? 3 : 1;
      at.setDate(at.getDate() + increment);
    }
  }
  title = title.replace(/\s+/g, " ").trim()
    .replace(/^(?:\s*(?:please\b|remind me to\b|remember to\b))+\s*/i, "")
    .replace(/\s+/g, " ").replace(/^[\s:.,!–—-]+|[\s:.,!–—-]+$/g, "");
  if (!title) return null;
  title = title.charAt(0).toUpperCase() + title.slice(1);
  return {
    title, kind: recurrence === "once" ? "task" : "habit", recurrence,
    category: resolveTodoIcon(title, "other").category, priority: urgent ? "high" : "medium",
    remindAt: scheduled && Number.isFinite(at.getTime()) ? at.toISOString() : null,
  };
}
