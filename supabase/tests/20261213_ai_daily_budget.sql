-- Checks for 20261213_ai_daily_budget.sql (daily AI request budgets).
--
-- Same rules as the other files here: ONE transaction ending in ROLLBACK,
-- throwaway test UUIDs, no personal data. Run as a whole in the Supabase SQL
-- Editor (or psql as postgres) on a local/branch database. Any failed check
-- aborts with "FAIL …"; success ends with the notice
-- "ALL AI BUDGET CHECKS PASSED" before the rollback.
--
-- Accounts: …01 main tester, …02 second account (independence).

begin;

insert into auth.users (id, aud, role, is_anonymous) values
  ('b2b2b2b2-0000-4000-8000-000000000001', 'authenticated', 'authenticated', true),
  ('b2b2b2b2-0000-4000-8000-000000000002', 'authenticated', 'authenticated', false);

-- ── 1. Clients cannot touch the budget (anon + authenticated) ─────────────
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    execute format('set local role %I', r);
    perform set_config('request.jwt.claims', jsonb_build_object(
      'sub', 'b2b2b2b2-0000-4000-8000-000000000001', 'role', r)::text, true);
    begin
      perform public.consume_daily_ai_budget('b2b2b2b2-0000-4000-8000-000000000001', 'parse_todo', 10000);
      raise exception 'FAIL % can execute consume_daily_ai_budget', r;
    exception when insufficient_privilege then null; end;
    begin
      perform 1 from public.ai_daily_usage;
      raise exception 'FAIL % can read ai_daily_usage', r;
    exception when insufficient_privilege then null; end;
    begin
      insert into public.ai_daily_usage (user_id, feature, usage_day, request_count)
        values ('b2b2b2b2-0000-4000-8000-000000000001', 'parse_todo', current_date, 0);
      raise exception 'FAIL % can write ai_daily_usage', r;
    exception when insufficient_privilege then null; end;
    reset role;
  end loop;
end $$;

-- ── 2. Service role: limit enforced, per feature, per account ─────────────
set local role service_role;
do $$
declare
  u1 constant uuid := 'b2b2b2b2-0000-4000-8000-000000000001';
  u2 constant uuid := 'b2b2b2b2-0000-4000-8000-000000000002';
  r jsonb;
  i int;
begin
  for i in 1..3 loop
    r := public.consume_daily_ai_budget(u1, 'stylize_photo', 3);
    if (r ->> 'allowed')::boolean is not true or (r ->> 'used')::int <> i then
      raise exception 'FAIL call % within limit: %', i, r;
    end if;
  end loop;

  r := public.consume_daily_ai_budget(u1, 'stylize_photo', 3);
  if (r ->> 'allowed')::boolean or (r ->> 'used')::int <> 3 then
    raise exception 'FAIL 4th call over limit: %', r;
  end if;
  -- Denials do not increment the counter.
  r := public.consume_daily_ai_budget(u1, 'stylize_photo', 3);
  if (select request_count from public.ai_daily_usage
       where user_id = u1 and feature = 'stylize_photo') <> 3 then
    raise exception 'FAIL denied call changed the counter';
  end if;
  -- Reset time is the next UTC midnight.
  if (r ->> 'resets_at')::timestamptz
     <> (((now() at time zone 'utc')::date + 1)::timestamp at time zone 'utc') then
    raise exception 'FAIL resets_at not next UTC midnight: %', r;
  end if;

  -- Other feature and other account have their own budgets.
  r := public.consume_daily_ai_budget(u1, 'parse_todo', 20);
  if (r ->> 'allowed')::boolean is not true or (r ->> 'used')::int <> 1 then
    raise exception 'FAIL parse_todo not independent: %', r;
  end if;
  r := public.consume_daily_ai_budget(u2, 'stylize_photo', 3);
  if (r ->> 'allowed')::boolean is not true or (r ->> 'used')::int <> 1 then
    raise exception 'FAIL second account not independent: %', r;
  end if;

  -- Lowering the configured limit mid-day takes effect immediately.
  r := public.consume_daily_ai_budget(u1, 'parse_todo', 1);
  if (r ->> 'allowed')::boolean then raise exception 'FAIL lowered limit ignored: %', r; end if;

  -- Limit 0 disables the feature and writes nothing for a new account/feature.
  r := public.consume_daily_ai_budget(u2, 'parse_todo', 0);
  if (r ->> 'allowed')::boolean or (r ->> 'used')::int <> 0 then
    raise exception 'FAIL limit 0 allowed: %', r;
  end if;
  if exists (select 1 from public.ai_daily_usage where user_id = u2 and feature = 'parse_todo') then
    raise exception 'FAIL limit 0 created a row';
  end if;

  -- Negative / null limits are treated as 0; huge limits are clamped.
  r := public.consume_daily_ai_budget(u2, 'parse_todo', -5);
  if (r ->> 'allowed')::boolean then raise exception 'FAIL negative limit allowed'; end if;
  r := public.consume_daily_ai_budget(u2, 'parse_todo', null);
  if (r ->> 'allowed')::boolean then raise exception 'FAIL null limit allowed'; end if;
  r := public.consume_daily_ai_budget(u2, 'parse_todo', 2147483647);
  if (r ->> 'limit')::int <> 10000 then raise exception 'FAIL limit not clamped: %', r; end if;

  -- Unknown feature / missing user are rejected.
  begin perform public.consume_daily_ai_budget(u1, 'animate_frame', 5);
    raise exception 'FAIL unknown feature accepted';
  exception when raise_exception then
    if sqlerrm <> 'budget_unknown_feature' then raise; end if;
  end;
  begin perform public.consume_daily_ai_budget(null, 'parse_todo', 5);
    raise exception 'FAIL null user accepted';
  exception when raise_exception then
    if sqlerrm <> 'budget_user_required' then raise; end if;
  end;
end $$;
reset role;

-- ── 3. UTC day rollover resets in place (still one row) ───────────────────
-- Simulate yesterday's exhausted budget (as postgres; the clock is fixed
-- inside a transaction).
update public.ai_daily_usage
   set usage_day = (now() at time zone 'utc')::date - 1, request_count = 3
 where user_id = 'b2b2b2b2-0000-4000-8000-000000000001' and feature = 'stylize_photo';

set local role service_role;
do $$
declare
  u1 constant uuid := 'b2b2b2b2-0000-4000-8000-000000000001';
  r jsonb := public.consume_daily_ai_budget(u1, 'stylize_photo', 3);
begin
  if (r ->> 'allowed')::boolean is not true or (r ->> 'used')::int <> 1 then
    raise exception 'FAIL new UTC day did not reset: %', r;
  end if;
  if (select usage_day from public.ai_daily_usage where user_id = u1 and feature = 'stylize_photo')
     <> (now() at time zone 'utc')::date then
    raise exception 'FAIL usage_day not moved to today';
  end if;
  -- Denied report from a stale row says 0 used today.
  update public.ai_daily_usage set usage_day = usage_day - 1
   where user_id = u1 and feature = 'parse_todo';
  r := public.consume_daily_ai_budget(u1, 'parse_todo', 0);
  if (r ->> 'used')::int <> 0 then raise exception 'FAIL stale row counted as today: %', r; end if;
end $$;
reset role;

-- ── 4. Bounded: exactly one row per account × feature ─────────────────────
do $$
begin
  if exists (select 1 from public.ai_daily_usage group by user_id, feature having count(*) > 1) then
    raise exception 'FAIL more than one row per account/feature';
  end if;
  if (select count(*) from public.ai_daily_usage
       where user_id in ('b2b2b2b2-0000-4000-8000-000000000001',
                         'b2b2b2b2-0000-4000-8000-000000000002')) <> 4 then
    raise exception 'FAIL unexpected row count';
  end if;
  -- Deleting the account removes its counters.
  delete from auth.users where id = 'b2b2b2b2-0000-4000-8000-000000000002';
  if exists (select 1 from public.ai_daily_usage
              where user_id = 'b2b2b2b2-0000-4000-8000-000000000002') then
    raise exception 'FAIL counters survive account deletion';
  end if;
end $$;

do $$ begin raise notice 'ALL AI BUDGET CHECKS PASSED'; end $$;
rollback;
