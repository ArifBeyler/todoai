-- Daily request budgets for the paid AI edge functions (stylize-photo → fal,
-- parse-todo → Anthropic). The edge function calls consume_daily_ai_budget
-- with the service-role key AFTER verifying the caller's JWT and BEFORE
-- dispatching to the provider. Each call counts one attempt; when the day's
-- budget is used up, the function answers 429 without calling the provider.
--
-- * One row per (account, feature), reused across days: the counter resets
--   in place on the first call of a new UTC day, so the table never grows
--   beyond accounts × features.
-- * Atomic: a single INSERT … ON CONFLICT DO UPDATE … WHERE takes the row lock,
--   so concurrent requests can never push the counter past the limit.
-- * The limit is passed in by the edge function (env-configurable there) and
--   clamped to 0…10000 here. The client never supplies it, and no client-side
--   entitlement (is_premium etc.) is read.
-- * Service-role only: no RLS policies, no grants to anon/authenticated.
-- * Stores no photo, prompt or text, only counters.

create table if not exists public.ai_daily_usage (
  user_id       uuid        not null references auth.users (id) on delete cascade,
  feature       text        not null check (feature in ('stylize_photo', 'parse_todo')),
  usage_day     date        not null,
  request_count integer     not null check (request_count between 0 and 10000),
  updated_at    timestamptz not null default now(),
  primary key (user_id, feature)
);

alter table public.ai_daily_usage enable row level security;
revoke all on table public.ai_daily_usage from public, anon, authenticated;
grant select, insert, update on table public.ai_daily_usage to service_role;

create or replace function public.consume_daily_ai_budget(
  p_user_id uuid,
  p_feature text,
  p_limit   integer
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  v_limit integer := least(greatest(coalesce(p_limit, 0), 0), 10000);
  v_used  integer;
  v_resets_at timestamptz := ((v_today + 1)::timestamp at time zone 'utc');
begin
  if p_user_id is null then
    raise exception 'budget_user_required';
  end if;
  if p_feature is null or p_feature not in ('stylize_photo', 'parse_todo') then
    raise exception 'budget_unknown_feature';
  end if;

  if v_limit > 0 then
    insert into public.ai_daily_usage as u (user_id, feature, usage_day, request_count)
    values (p_user_id, p_feature, v_today, 1)
    on conflict (user_id, feature) do update
      set usage_day     = excluded.usage_day,
          request_count = case when u.usage_day = excluded.usage_day
                               then u.request_count + 1 else 1 end,
          updated_at    = now()
      where u.usage_day <> excluded.usage_day or u.request_count < v_limit
    returning u.request_count into v_used;

    if found then
      return jsonb_build_object('allowed', true, 'used', v_used,
                                'limit', v_limit, 'resets_at', v_resets_at);
    end if;
  end if;

  -- Denied (budget used up, or limit 0): report today's count without writing.
  select case when u.usage_day = v_today then u.request_count else 0 end
    into v_used
    from public.ai_daily_usage u
   where u.user_id = p_user_id and u.feature = p_feature;

  return jsonb_build_object('allowed', false, 'used', coalesce(v_used, 0),
                            'limit', v_limit, 'resets_at', v_resets_at);
end;
$$;

revoke all on function public.consume_daily_ai_budget(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.consume_daily_ai_budget(uuid, text, integer) to service_role;
