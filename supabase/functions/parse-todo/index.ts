// Free text → todo drafts with Claude ("her sabah 8'de koşu, yarın annemi ara").
//
// The app sends the sentence plus the device clock and UTC offset so relative
// times ("yarın akşam") resolve in the user's own timezone. The response is
// constrained to TASKS_SCHEMA with structured outputs; the app re-validates it
// (src/todos/parseTodo.ts) and falls back to its on-device parser on any error.
// Nothing is stored. Signed-in users only (anonymous sessions included).
//
// Secret: ANTHROPIC_API_KEY.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import Anthropic from "npm:@anthropic-ai/sdk";
import { getUserFromRequest } from "../_shared/auth.ts";
import {
  badRequest,
  corsHeaders,
  json,
  methodNotAllowed,
  serverError,
} from "../_shared/http.ts";

const MAX_TEXT = 1000;

const TASKS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["tasks"],
  properties: {
    tasks: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "recurrence", "category", "priority", "remindAt"],
        properties: {
          title: { type: "string" },
          recurrence: { type: "string", enum: ["once", "daily", "weekly", "weekend"] },
          category: { type: "string", enum: ["sports", "work", "education", "health", "other"] },
          priority: { type: "string", enum: ["low", "medium", "high"] },
          remindAt: { type: ["string", "null"] },
        },
      },
    },
  },
};

const SYSTEM = `You turn what a DayFrame user types into todo items. Users write casual Turkish (sometimes English), often several tasks in one message.

For each task:
- title: short, natural Turkish in the user's own words, first letter capitalized, without the time, date, repetition or filler ("hatırlat", "bana", "lütfen"). Turn "spor yapmayı hatırlat" into "Spor yap". Keep useful details like amounts or names ("20 dk koşu", "Annemi ara").
- recurrence: "daily" for every day / every morning; "weekly" for weekdays, every week or a named weekday that repeats; "weekend" for weekends; otherwise "once".
- category: sports, work, education, health or other.
- priority: "high" only if the user signals urgency or importance; otherwise "medium".
- remindAt: the first time the reminder should fire, as an ISO 8601 timestamp with the user's UTC offset, or null if the user gave no day or time. Resolve relative words against the current local time given in the message. Parts of day: sabah 08:00, öğlen 13:00, akşam 19:00, gece 22:00; "akşam 8" is 20:00. A day without a time means 09:00 that day. A time that has already passed today means the next occurrence.

If the message contains no actionable task, return an empty tasks array. Never invent tasks the user did not ask for.`;

const client = new Anthropic(); // reads ANTHROPIC_API_KEY

serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return methodNotAllowed();

  const { user, response } = await getUserFromRequest(request);
  if (response || !user) return response;

  let body: { text?: unknown; now?: unknown; timezoneOffsetMinutes?: unknown };
  try {
    body = await request.json();
  } catch {
    return badRequest("invalid_json");
  }
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const offset = Number(body.timezoneOffsetMinutes);
  const now = typeof body.now === "string" ? new Date(body.now) : new Date();
  if (!text || text.length > MAX_TEXT) return badRequest("invalid_text");
  if (!Number.isFinite(offset) || Math.abs(offset) > 14 * 60) return badRequest("invalid_offset");
  if (Number.isNaN(now.getTime())) return badRequest("invalid_now");

  try {
    const message = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 2000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: {
        effort: "low",
        format: { type: "json_schema", schema: TASKS_SCHEMA },
      },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: `Current local time: ${localIso(now, offset)}\n\nUser message:\n${text}`,
        },
      ],
    });

    // The whole fallback chain declined: answer with no tasks, the app falls back.
    if (message.stop_reason === "refusal") return json({ tasks: [] });
    const block = message.content.find((b) => b.type === "text");
    if (!block || block.type !== "text") return serverError("parse_empty");
    const parsed = JSON.parse(block.text);
    return json({ tasks: Array.isArray(parsed?.tasks) ? parsed.tasks : [] });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return json({ error: "rate_limited" }, 429);
    if (error instanceof Anthropic.APIError) {
      console.error("anthropic_error", error.status, error.message);
      return serverError("parse_failed", { status: error.status });
    }
    console.error("parse_error", error);
    return serverError("parse_failed");
  }
});

/** "2026-12-02T10:00 (Wednesday) UTC+03:00" in the user's own timezone. */
function localIso(now: Date, offsetMinutes: number) {
  const local = new Date(now.getTime() + offsetMinutes * 60_000);
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  const weekday = local.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  return `${local.toISOString().slice(0, 16)} (${weekday}) UTC${sign}${hh}:${mm}`;
}
