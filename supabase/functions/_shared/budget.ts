// Server-side daily budget for paid AI calls (see
// migrations/20261213_ai_daily_budget.sql). Call AFTER the JWT is verified and
// input is validated, BEFORE the provider request. The user id must come from
// the verified JWT; nothing from the request body (tier, premium, counts) is
// trusted. Until store entitlements are verified server-side, the limit is a
// single hard ceiling per account, the Pro daily cap in src/premium/plan.ts.
//
// Fails closed: if the budget cannot be checked, the provider is not called.
// Logs only the feature and error code, never the user, photo or text.
import { adminClient } from "./supabase.ts";
import { json } from "./http.ts";

export type BudgetFeature = "stylize_photo" | "parse_todo";

const DEFAULT_DAILY_LIMIT: Record<BudgetFeature, number> = {
  stylize_photo: 3, // LIMITS.pro.photoConversionsPerDay
  parse_todo: 20, // LIMITS.pro.aiParsesPerDay
};

const LIMIT_ENV: Record<BudgetFeature, string> = {
  stylize_photo: "DAILY_LIMIT_STYLIZE_PHOTO",
  parse_todo: "DAILY_LIMIT_PARSE_TODO",
};

const MAX_DAILY_LIMIT = 10_000;

/** Configured daily limit (non-negative integer env var), else the default. 0 disables the feature. */
export function dailyLimit(feature: BudgetFeature): number {
  const raw = Deno.env.get(LIMIT_ENV[feature])?.trim();
  if (!raw) return DEFAULT_DAILY_LIMIT[feature];
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) {
    console.warn("budget_limit_invalid", feature);
    return DEFAULT_DAILY_LIMIT[feature];
  }
  return Math.min(n, MAX_DAILY_LIMIT);
}

/**
 * Atomically spends one request from today's (UTC) budget.
 * Returns null when allowed, otherwise the Response to send (429 or 503).
 */
export async function consumeDailyBudget(
  userId: string,
  feature: BudgetFeature,
): Promise<Response | null> {
  const { data, error } = await adminClient.rpc("consume_daily_ai_budget", {
    p_user_id: userId,
    p_feature: feature,
    p_limit: dailyLimit(feature),
  });
  if (error || typeof data?.allowed !== "boolean") {
    console.error("budget_check_failed", feature, error?.code ?? "bad_response");
    return json({ error: "budget_unavailable" }, 503);
  }
  if (!data.allowed) {
    return json(
      { error: "daily_limit_reached", limit: data.limit, resetsAt: data.resets_at },
      429,
    );
  }
  return null;
}
