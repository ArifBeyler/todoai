// Free text → todo drafts ("her sabah 8'de koşu, yarın akşam annemi ara").
//
// `parseTodos` asks the `parse-todo` edge function (Claude) when Supabase is
// configured and falls back to `parseTodosLocally`, a bilingual rule-based
// parser, when it is not or when the call fails. Both return the same shape,
// so the chat screen never cares which one answered.
import { appLocale } from "@/src/i18n/config";
import { parseEnglishTodo } from "./parseEnglishTodo";
import { aiFunctionsEnabled, ensureSession, supabase } from "@services/supabase";
import { resolveTodoIcon } from "@/src/utils/resolveTodoIcon";

export type TodoDraft = {
  title: string;
  kind: "task" | "habit";
  recurrence: "once" | "daily" | "weekly" | "weekend";
  category: string;
  priority: "low" | "medium" | "high";
  /** ISO time for the reminder, or null when the sentence names no time. */
  remindAt: string | null;
};

export type ParseResult = { drafts: TodoDraft[]; source: "ai" | "local" };

const CATEGORIES = ["sports", "work", "education", "health", "other"];
const RECURRENCES = ["once", "daily", "weekly", "weekend"] as const;
const PRIORITIES = ["low", "medium", "high"] as const;

export const aiParsingEnabled = aiFunctionsEnabled;

export async function parseTodos(text: string, now = new Date()): Promise<ParseResult> {
  const locale = appLocale();
  if (aiParsingEnabled) {
    try {
      const drafts = await parseWithAi(text, now, locale);
      if (drafts.length) return { drafts, source: "ai" };
    } catch {
      // Fall through to the on-device parser: adding a task must never fail.
    }
  }
  return { drafts: parseTodosLocally(text, now, locale), source: "local" };
}

async function parseWithAi(text: string, now: Date, locale: string): Promise<TodoDraft[]> {
  await ensureSession();
  const { data, error } = await supabase.functions.invoke("parse-todo", {
    body: {
      text,
      locale,
      now: now.toISOString(),
      timezoneOffsetMinutes: -now.getTimezoneOffset(),
    },
  });
  if (error || !Array.isArray(data?.tasks)) throw new Error("parse_failed");
  return (data.tasks as unknown[]).map(sanitize).filter((d): d is TodoDraft => d !== null);
}

function sanitize(raw: unknown): TodoDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const title = typeof r.title === "string" ? r.title.trim().slice(0, 120) : "";
  if (!title) return null;
  const recurrence = RECURRENCES.find((v) => v === r.recurrence) ?? "once";
  const remindAt =
    typeof r.remindAt === "string" && !Number.isNaN(Date.parse(r.remindAt)) ? r.remindAt : null;
  return {
    title,
    kind: recurrence === "once" ? "task" : "habit",
    recurrence,
    category: CATEGORIES.includes(r.category as string)
      ? (r.category as string)
      : resolveTodoIcon(title, "other").category,
    priority: PRIORITIES.find((v) => v === r.priority) ?? "medium",
    remindAt,
  };
}

// ---------------------------------------------------------------------------
// On-device fallback (Turkish rules)

// JS `\b` treats ç ğ ı ö ş ü as non-word characters, so `\bsalı\b` never
// matches. Every pattern below is written with `\b` and compiled through `rx`,
// which swaps it for explicit Turkish letter boundaries.
const L = "a-zçğıöşüâîû0-9";
const rx = (src: string, flags = "") =>
  new RegExp(src.replace(/\\b/g, `(?:(?<![${L}])|(?![${L}]))`), flags);

const lower = (s: string) => s.replace(/İ/g, "i").replace(/I/g, "ı").toLowerCase();

const WEEKDAYS = ["pazar", "pazartesi", "salı", "çarşamba", "perşembe", "cuma", "cumartesi"];
const DAY = "(?:pazartesi|salı|çarşamba|perşembe|cuma|cumartesi|pazar)";
const SUFFIX = "(?:['’]?(?:te|ta|de|da|e|a|ye|ya))?";

const PART_OF_DAY: [RegExp, number][] = [
  [rx(String.raw`\bsabah(?:ları|leyin)?\b`), 8],
  [rx(String.raw`\böğle(?:n|den sonra)?\b`), 13],
  [rx(String.raw`\bakşam(?:ları|üstü)?\b`), 19],
  [rx(String.raw`\bgece(?:leri)?\b`), 22],
];

/** Phrases removed from the title once they have been read. */
const NOISE = [
  String.raw`\bher\s*gün\b|\bgünlük\b|\bher\s+(?:sabah|akşam|gece|öğlen)\b`,
  String.raw`\bhafta\s*içi(?:\s+her\s+gün)?\b|\bhafta\s*sonu\b|\bhaftasonları\b|\bhaftalık\b|\bher\s+hafta\b`,
  String.raw`\bher\s+${DAY}\b`,
  String.raw`\b(?:bugün|yarın|öbür\s+gün|ertesi\s+gün)\b`,
  String.raw`\b${DAY}(?:\s+günü)?\b`,
  String.raw`\bsaat\s*\d{1,2}(?:[:.]\d{2})?${SUFFIX}\b`,
  String.raw`\b\d{1,2}[:.]\d{2}${SUFFIX}\b`,
  String.raw`\b\d{1,2}['’](?:te|ta|de|da|e|a|ye|ya)\b`,
  // Typed without the apostrophe: "7de", "10da".
  String.raw`\b\d{1,2}(?:te|ta|de|da)\b`,
  String.raw`\b(?:sabah(?:ları|leyin)?|öğle(?:n|den sonra)?|akşam(?:ları|üstü)?|gece(?:leri)?)\b`,
  String.raw`\b(?:acil|önemli)\b`,
  String.raw`\b(?:bana|lütfen|hatırlat(?:ır mısın)?|ekle|görevi?)\b`,
].map((src) => rx(src, "g"));

export function parseTodosLocally(text: string, now = new Date(), locale: string = appLocale()): TodoDraft[] {
  if (locale.startsWith("en")) {
    // Keep the comma in a calendar date such as "December 5, 2026".
    return text.split(/\n|;|,(?!\s*\d{4}\b)|\s+(?:and then|then|also)\s+/i)
      .map(part => parseEnglishTodo(part.trim(), now))
      .filter((draft): draft is TodoDraft => draft !== null);
  }
  return text
    .split(/\n|;|,|\s+sonra\s+|\s+ayrıca\s+/i)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => parseOne(part, now))
    .filter((d): d is TodoDraft => d !== null);
}

function parseOne(source: string, now: Date): TodoDraft | null {
  const t = lower(source);

  let recurrence: TodoDraft["recurrence"] = "once";
  if (rx(String.raw`hafta\s*sonu|haftasonları`).test(t)) recurrence = "weekend";
  else if (rx(String.raw`hafta\s*içi|haftalık|her\s+hafta|her\s+${DAY}`).test(t)) recurrence = "weekly";
  else if (rx(String.raw`her\s*gün|\bgünlük\b|her\s+(?:sabah|akşam|gece|öğlen)|\b(?:sabahları|akşamları|geceleri)\b`).test(t))
    recurrence = "daily";

  const remindAt = readTime(t, now);

  let title = t;
  for (const re of NOISE) title = title.replace(re, " ");
  title = title
    // "spor yapmayı" → "spor yap", "su içmeyi" → "su iç"
    .replace(rx(String.raw`(\S+?)m[ae]y[ıi]\b`, "g"), "$1")
    .replace(/\s+/g, " ")
    .replace(/^[\s:.,!\-–—]+|[\s:.,!\-–—]+$/g, "");
  if (!title) return null;
  title = title.charAt(0).toLocaleUpperCase("tr-TR") + title.slice(1);

  return {
    title,
    kind: recurrence === "once" ? "task" : "habit",
    recurrence,
    category: resolveTodoIcon(title, "other").category,
    priority: rx(String.raw`\b(?:acil|önemli)\b`).test(t) ? "high" : "medium",
    remindAt,
  };
}

function readTime(t: string, now: Date): string | null {
  let hour: number | null = null;
  let minute = 0;

  const clock =
    t.match(/(\d{1,2})[:.](\d{2})/) ??
    t.match(/saat\s*(\d{1,2})/) ??
    t.match(/(\d{1,2})['’](?:te|ta|de|da|e|a|ye|ya)/) ??
    t.match(/(?:^|\s)(\d{1,2})(?:te|ta|de|da)(?=\s|$)/);
  if (clock) {
    hour = Number(clock[1]);
    minute = clock[2] ? Number(clock[2]) : 0;
  }
  const part = PART_OF_DAY.find(([re]) => re.test(t));
  if (hour === null && part) hour = part[1];
  // "akşam 8" means 20:00, "gece 11" means 23:00.
  if (hour !== null && part && part[1] >= 13 && hour < 12) hour += 12;
  // A bare "saat 3" with no part of day is far more likely afternoon.
  if (hour !== null && !part && hour >= 1 && hour <= 6) hour += 12;

  let dayOffset: number | null = null;
  if (rx(String.raw`\byarın\b`).test(t)) dayOffset = 1;
  else if (rx(String.raw`\b(?:öbür|ertesi)\s+gün\b`).test(t)) dayOffset = 2;
  else if (rx(String.raw`\bbugün\b`).test(t)) dayOffset = 0;
  else {
    const day = WEEKDAYS.findIndex((d) => rx(String.raw`\b${d}\b`).test(t));
    if (day >= 0) dayOffset = (day - now.getDay() + 7) % 7 || 7;
  }

  if (hour === null && dayOffset === null) return null;
  if (hour === null || hour > 23 || minute > 59) {
    hour = 9;
    minute = 0;
  }
  const at = new Date(now);
  at.setHours(hour, minute, 0, 0);
  if (dayOffset !== null) at.setDate(now.getDate() + dayOffset);
  // "8'de koşu" written at 10:00 means the next 08:00.
  else if (at <= now) at.setDate(at.getDate() + 1);
  return at.toISOString();
}
