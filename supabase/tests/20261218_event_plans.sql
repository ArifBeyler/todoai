-- Checks for 20261218_event_plans.sql (private Planlarım per organizer–guest
-- pair: list_event_plans / confirm_event_plan and the join, withdraw, cancel,
-- block, age, time and backfill lifecycle).
--
-- Same rules as the other files here: ONE transaction ending in ROLLBACK,
-- throwaway test UUIDs, no personal data. Run as a whole in the Supabase SQL
-- Editor (or psql as postgres) on a local/branch database with all migrations
-- applied. Any failed check aborts with "FAIL …"; success ends with the notice
-- "ALL EVENT PLAN CHECKS PASSED" before the rollback.
--
-- now() is fixed inside the transaction, so "started" events are inserted
-- directly with past start times (join_event only accepts future events;
-- those guests joined before the start). Truly concurrent joins/confirms
-- can't run in one transaction: their safety comes from the unique
-- (event_id, guest_id) upsert and the social_pair_lock → events → plan row
-- lock order; here the replays and the single completion are checked.
--
-- Accounts: 1 organizer; 2, 3 guests (both complete on the started event);
-- 4 outsider adult; 5 guest who withdraws and rejoins; 6 guest blocked by 1;
-- 7 minor; 8 guest whose memberships predate the plans (backfill);
-- 9 anonymous session.
-- Events (organizer 1): ev1 tomorrow (joined through join_event), ev2 started
-- 1 h ago, ev3 started 49 h ago (late confirmation), ev4/ev5 backfill only.

begin;

create temporary table fixture (n int primary key, uid uuid not null, anon boolean not null);
insert into fixture values
  (1, 'e9e9e9e9-0000-4000-8000-000000000001', false),
  (2, 'e9e9e9e9-0000-4000-8000-000000000002', false),
  (3, 'e9e9e9e9-0000-4000-8000-000000000003', false),
  (4, 'e9e9e9e9-0000-4000-8000-000000000004', false),
  (5, 'e9e9e9e9-0000-4000-8000-000000000005', false),
  (6, 'e9e9e9e9-0000-4000-8000-000000000006', false),
  (7, 'e9e9e9e9-0000-4000-8000-000000000007', false),
  (8, 'e9e9e9e9-0000-4000-8000-000000000008', false),
  (9, 'e9e9e9e9-0000-4000-8000-000000000009', true);
grant select on fixture to authenticated, anon;

insert into auth.users (id, aud, role, is_anonymous)
  select uid, 'authenticated', 'authenticated', anon from fixture;
insert into auth.identities (user_id, provider, provider_id, identity_data)
  select uid, 'apple', uid::text, '{}'::jsonb from fixture where not anon;
update public.profile_private set birth_year = 1990, birth_date = '1990-01-01'
  where user_id in (select uid from fixture where n <> 7);
do $$
declare d date := (public.nearby_today() - interval '10 years')::date;
begin
  update public.profile_private set birth_year = extract(year from d), birth_date = d
    where user_id = 'e9e9e9e9-0000-4000-8000-000000000007';
end $$;
update public.profiles p set display_name = 'Test ' || f.n
  from fixture f where p.id = f.uid;

create function pg_temp.uid(k int) returns uuid language sql stable as
  $$ select f.uid from fixture f where f.n = k $$;
create function pg_temp.ev(k int) returns uuid language sql immutable as
  $$ select ('e9e9e9e9-eeee-4000-8000-' || lpad(k::text, 12, '0'))::uuid $$;

-- Act as account k (JWT claims as PostgREST sets them).
create function pg_temp.act(k int) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', f.uid, 'role', 'authenticated', 'is_anonymous', f.anon)::text, true)
  from fixture f where f.n = k
$$;

-- Run stmt; it must fail with message (or SQLSTATE) err.
create function pg_temp.expect(stmt text, err text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    if sqlerrm = err or sqlstate = err then return; end if;
    raise exception 'FAIL expected % but got "%" from: %', err, sqlerrm, stmt;
  end;
  raise exception 'FAIL expected % but succeeded: %', err, stmt;
end $$;

-- Plan ids, captured once as postgres: 'e<event>g<guest>' → plan_id.
create temporary table plan_ids (k text primary key, id uuid not null);
grant select on plan_ids to authenticated, anon;
create function pg_temp.pid(key text) returns uuid language sql stable as
  $$ select p.id from plan_ids p where p.k = $1 $$;

-- Current caller's view.
create function pg_temp.sees(plan uuid) returns boolean language sql as
  $$ select exists (select 1 from public.list_event_plans() l where l.plan_id = plan) $$;
create function pg_temp.n_rows() returns int language sql as
  $$ select count(*)::int from public.list_event_plans() $$;
create function pg_temp.confirm(plan uuid) returns void language sql as
  $$ select public.confirm_event_plan(plan) $$;

-- ── 1. No direct client access; helpers are private ───────────────────────
do $$
declare who text; fn text;
begin
  foreach who in array array['anon', 'authenticated'] loop
    if has_table_privilege(who, 'public.event_plans', 'select, insert, update, delete, truncate') then
      raise exception 'FAIL % has a table privilege on event_plans', who;
    end if;
    foreach fn in array array['public.event_plans_guard()', 'public.event_plans_on_join()',
        'public.event_plans_on_leave()', 'public.event_plans_on_cancel()',
        'public.event_plans_backfill()'] loop
      if has_function_privilege(who, fn, 'execute') then
        raise exception 'FAIL % can execute %', who, fn;
      end if;
    end loop;
  end loop;
  if has_function_privilege('anon', 'public.list_event_plans()', 'execute')
     or has_function_privilege('anon', 'public.confirm_event_plan(uuid)', 'execute') then
    raise exception 'FAIL anon can execute the plan RPCs';
  end if;
  if not has_function_privilege('authenticated', 'public.list_event_plans()', 'execute')
     or not has_function_privilege('authenticated', 'public.confirm_event_plan(uuid)', 'execute') then
    raise exception 'FAIL authenticated cannot execute the plan RPCs';
  end if;

  foreach who in array array['anon', 'authenticated'] loop
    execute format('set local role %I', who);
    perform pg_temp.act(2);
    perform pg_temp.expect('select 1 from public.event_plans', '42501');
    perform pg_temp.expect('delete from public.event_plans', '42501');
    perform pg_temp.expect('update public.event_plans set completed_at = now()', '42501');
    perform pg_temp.expect(format(
      'insert into public.event_plans (event_id, organizer_id, guest_id) values (%L, %L, %L)',
      pg_temp.ev(1), pg_temp.uid(1), pg_temp.uid(2)), '42501');
    reset role;
  end loop;

  set local role anon;
  perform pg_temp.expect('select * from public.list_event_plans()', '42501');
  perform pg_temp.expect('select public.confirm_event_plan(gen_random_uuid())', '42501');
  reset role;
end $$;

-- ── 2. Caller gate: signed in, real account, adult ────────────────────────
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claims', '{"role":"authenticated"}', true);
  perform pg_temp.expect('select * from public.list_event_plans()', 'not_signed_in');
  perform pg_temp.expect('select public.confirm_event_plan(gen_random_uuid())', 'not_signed_in');
  perform pg_temp.act(9);  -- anonymous session
  perform pg_temp.expect('select * from public.list_event_plans()', 'not_real_account');
  perform pg_temp.expect('select public.confirm_event_plan(gen_random_uuid())', 'not_real_account');
  perform pg_temp.act(7);  -- minor
  perform pg_temp.expect('select * from public.list_event_plans()', 'age_restricted');
  perform pg_temp.expect('select public.confirm_event_plan(gen_random_uuid())', 'age_restricted');
end $$;
reset role;

-- Events of organizer 1. ev2/ev3 started already; their guests joined before.
insert into public.events (id, organizer_id, request_id, title, activity, starts_at, cell_lat, cell_lon)
  select pg_temp.ev(k), pg_temp.uid(1), gen_random_uuid(), t, a, now() + s, 819, 580
  from (values (1, 'Moda yürüyüşü', 'walk', interval '1 day'),
               (2, 'Süren kahve', 'coffee', interval '-1 hour'),
               (3, 'Eski konser', 'concert', interval '-49 hours')) as v(k, t, a, s);
insert into public.event_attendees (event_id, user_id)
  select pg_temp.ev(2), pg_temp.uid(k) from unnest(array[2, 3, 5, 6]) as k
  union all
  select pg_temp.ev(3), pg_temp.uid(3);

-- ── 3. Join through the real RPC: one plan per guest, repeats are no-ops ──
set local role authenticated;
do $$
declare k int;
begin
  foreach k in array array[2, 3, 5, 6] loop
    perform pg_temp.act(k);
    if public.join_event(pg_temp.ev(1)) <> 'joined' or public.join_event(pg_temp.ev(1)) <> 'joined' then
      raise exception 'FAIL join by % did not answer joined', k;
    end if;
  end loop;
  perform pg_temp.act(1);
  perform pg_temp.expect(format('select public.join_event(%L)', pg_temp.ev(1)), 'own_event');
end $$;
reset role;

-- A racing second insert of the same membership (the losing side of a
-- concurrent join) changes nothing.
insert into public.event_attendees (event_id, user_id)
  values (pg_temp.ev(1), pg_temp.uid(2)) on conflict do nothing;

do $$
begin
  if (select count(*) from public.event_plans where event_id = pg_temp.ev(1)) <> 4
     or (select count(distinct guest_id) from public.event_plans where event_id = pg_temp.ev(1)) <> 4
     or (select count(*) from public.event_plans where event_id = pg_temp.ev(2)) <> 4
     or (select count(*) from public.event_plans where event_id = pg_temp.ev(3)) <> 1 then
    raise exception 'FAIL expected exactly one plan per guest per event';
  end if;
  if exists (select 1 from public.event_plans
             where event_id in (pg_temp.ev(1), pg_temp.ev(2), pg_temp.ev(3))
               and (organizer_id <> pg_temp.uid(1) or guest_id = pg_temp.uid(1)
                    or status <> 'active' or completed_at is not null
                    or organizer_confirmed_at is not null or guest_confirmed_at is not null)) then
    raise exception 'FAIL new plans not clean and active';
  end if;
end $$;

insert into plan_ids (k, id)
  select 'e' || right(p.event_id::text, 1) || 'g' || f.n, p.id
  from public.event_plans p join fixture f on f.uid = p.guest_id
  where p.event_id in (pg_temp.ev(1), pg_temp.ev(2), pg_temp.ev(3));

-- ── 4. Listing: only the caller's own pairs ───────────────────────────────
set local role authenticated;
do $$
declare r record;
begin
  -- Organizer: one row per guest per event.
  perform pg_temp.act(1);
  if pg_temp.n_rows() <> 9
     or exists (select 1 from public.list_event_plans() l where l.organizer_id <> pg_temp.uid(1))
     or (select count(distinct l.plan_id) from public.list_event_plans() l) <> 9 then
    raise exception 'FAIL organizer view wrong';
  end if;
  select * into r from public.list_event_plans() l where l.plan_id = pg_temp.pid('e1g2');
  if r.event_id <> pg_temp.ev(1) or r.title <> 'Moda yürüyüşü' or r.activity <> 'walk'
     or r.starts_at <> now() + interval '1 day'
     or r.organizer_id <> pg_temp.uid(1) or r.guest_id <> r.plan_id
     or r.organizer_name <> 'Test 1' or r.guest_name <> 'Test 2'
     or r.my_confirmed or r.other_confirmed or r.completed_at is not null then
    raise exception 'FAIL plan row wrong: %', row_to_json(r);
  end if;

  -- Guest: only their own plans, never another guest's.
  perform pg_temp.act(2);
  if pg_temp.n_rows() <> 2
     or not pg_temp.sees(pg_temp.pid('e1g2')) or not pg_temp.sees(pg_temp.pid('e2g2'))
     or exists (select 1 from public.list_event_plans() l
                where l.guest_id <> pg_temp.uid(2) or l.organizer_id <> l.plan_id) then
    raise exception 'FAIL guest sees more than their own plans';
  end if;
  perform pg_temp.act(3);
  if pg_temp.n_rows() <> 3 or pg_temp.sees(pg_temp.pid('e1g2')) or not pg_temp.sees(pg_temp.pid('e3g3'))
     or exists (select 1 from public.list_event_plans() l where l.guest_id <> pg_temp.uid(3)) then
    raise exception 'FAIL second guest view wrong';
  end if;

  -- Outsider: nothing at all.
  perform pg_temp.act(4);
  if pg_temp.n_rows() <> 0 then raise exception 'FAIL outsider lists plans'; end if;
end $$;

-- ── 5. Confirm: access, start, single and double confirmation, replay ─────
do $$
declare r record; p record;
begin
  -- Outsider: every plan, unknown and null ids look the same.
  perform pg_temp.act(4);
  for p in select id from plan_ids loop
    perform pg_temp.expect(format('select pg_temp.confirm(%L)', p.id), 'unavailable');
  end loop;
  perform pg_temp.expect('select public.confirm_event_plan(gen_random_uuid())', 'unavailable');
  perform pg_temp.expect('select public.confirm_event_plan(null)', 'unavailable');
  -- Another guest of the same event can't confirm someone else's pair.
  perform pg_temp.act(3);
  perform pg_temp.expect(format('select pg_temp.confirm(%L)', pg_temp.pid('e2g2')), 'unavailable');

  -- Not before the start, for either side.
  perform pg_temp.act(2);
  perform pg_temp.expect(format('select pg_temp.confirm(%L)', pg_temp.pid('e1g2')), 'not_started');
  perform pg_temp.act(1);
  perform pg_temp.expect(format('select pg_temp.confirm(%L)', pg_temp.pid('e1g2')), 'not_started');

  -- Single confirmation (guest first), replayed.
  perform pg_temp.act(2);
  perform pg_temp.confirm(pg_temp.pid('e2g2'));
  perform pg_temp.confirm(pg_temp.pid('e2g2'));
  select * into r from public.list_event_plans() l where l.plan_id = pg_temp.pid('e2g2');
  if not r.my_confirmed or r.other_confirmed or r.completed_at is not null then
    raise exception 'FAIL guest single confirmation: %', row_to_json(r);
  end if;
  perform pg_temp.act(1);
  select * into r from public.list_event_plans() l where l.plan_id = pg_temp.pid('e2g2');
  if r.my_confirmed or not r.other_confirmed or r.completed_at is not null then
    raise exception 'FAIL organizer view of single confirmation: %', row_to_json(r);
  end if;
  -- Other pairs of the same event are untouched.
  select * into r from public.list_event_plans() l where l.plan_id = pg_temp.pid('e2g3');
  if r.my_confirmed or r.other_confirmed then raise exception 'FAIL confirmation leaked to another pair'; end if;

  -- Double confirmation completes; replays from both sides change nothing.
  perform pg_temp.confirm(pg_temp.pid('e2g2'));
  perform pg_temp.confirm(pg_temp.pid('e2g2'));
  perform pg_temp.act(2);
  perform pg_temp.confirm(pg_temp.pid('e2g2'));
  select * into r from public.list_event_plans() l where l.plan_id = pg_temp.pid('e2g2');
  if not r.my_confirmed or not r.other_confirmed or r.completed_at is distinct from now() then
    raise exception 'FAIL completed row (guest view): %', row_to_json(r);
  end if;
  perform pg_temp.act(1);
  select * into r from public.list_event_plans() l where l.plan_id = pg_temp.pid('e2g2');
  if not r.my_confirmed or not r.other_confirmed or r.completed_at is distinct from now() then
    raise exception 'FAIL completed row (organizer view): %', row_to_json(r);
  end if;

  -- Reverse order on another pair of the same event: organizer first.
  perform pg_temp.confirm(pg_temp.pid('e2g3'));
  select * into r from public.list_event_plans() l where l.plan_id = pg_temp.pid('e2g3');
  if not r.my_confirmed or r.other_confirmed or r.completed_at is not null then
    raise exception 'FAIL organizer single confirmation: %', row_to_json(r);
  end if;
  perform pg_temp.act(3);
  perform pg_temp.confirm(pg_temp.pid('e2g3'));
  perform pg_temp.confirm(pg_temp.pid('e2g3'));

  -- Late confirmation, two days after the start, is still accepted.
  perform pg_temp.act(1);
  perform pg_temp.confirm(pg_temp.pid('e3g3'));

  -- Guest 5 confirms alone (used for withdraw below).
  perform pg_temp.act(5);
  perform pg_temp.confirm(pg_temp.pid('e2g5'));
end $$;
reset role;

do $$
begin
  if (select count(*) from public.event_plans
        where event_id = pg_temp.ev(2) and completed_at is not null) <> 2
     or not exists (select 1 from public.event_plans where id = pg_temp.pid('e2g2')
        and completed_at = now() and organizer_confirmed_at = now() and guest_confirmed_at = now())
     or not exists (select 1 from public.event_plans where id = pg_temp.pid('e2g3')
        and completed_at = now())
     or not exists (select 1 from public.event_plans where id = pg_temp.pid('e2g5')
        and completed_at is null and guest_confirmed_at is not null and organizer_confirmed_at is null)
     or not exists (select 1 from public.event_plans where id = pg_temp.pid('e3g3')
        and completed_at is null and organizer_confirmed_at is not null and guest_confirmed_at is null) then
    raise exception 'FAIL completion state after confirmations';
  end if;
end $$;

-- ── 6. Withdraw / rejoin ──────────────────────────────────────────────────
set local role authenticated;
do $$
begin
  -- Withdrawing an open plan hides it from both sides and forgets confirmations.
  perform pg_temp.act(5);
  perform public.withdraw_event(pg_temp.ev(2));
  if pg_temp.sees(pg_temp.pid('e2g5')) then raise exception 'FAIL withdrawn plan listed to guest'; end if;
  perform pg_temp.expect(format('select pg_temp.confirm(%L)', pg_temp.pid('e2g5')), 'unavailable');
  -- A started event can't be newly joined.
  perform pg_temp.expect(format('select public.join_event(%L)', pg_temp.ev(2)), 'unavailable');
  perform pg_temp.act(1);
  if pg_temp.sees(pg_temp.pid('e2g5')) then raise exception 'FAIL withdrawn plan listed to organizer'; end if;
  perform pg_temp.expect(format('select pg_temp.confirm(%L)', pg_temp.pid('e2g5')), 'unavailable');

  -- Future event: withdraw and rejoin through the RPCs keep the same plan id.
  perform pg_temp.act(5);
  perform public.withdraw_event(pg_temp.ev(1));
  if pg_temp.sees(pg_temp.pid('e1g5')) then raise exception 'FAIL withdrawn future plan listed'; end if;
  perform public.join_event(pg_temp.ev(1));
  if not pg_temp.sees(pg_temp.pid('e1g5'))
     or (select count(*) from public.list_event_plans() l where l.event_id = pg_temp.ev(1)) <> 1 then
    raise exception 'FAIL rejoin did not restore the same plan';
  end if;

  -- Withdrawing after completion keeps the archived plan for both.
  perform pg_temp.act(2);
  perform public.withdraw_event(pg_temp.ev(2));
  if not exists (select 1 from public.list_event_plans() l
                 where l.plan_id = pg_temp.pid('e2g2') and l.completed_at = now()) then
    raise exception 'FAIL completed plan lost on withdraw (guest)';
  end if;
  perform pg_temp.act(1);
  if not pg_temp.sees(pg_temp.pid('e2g2')) then raise exception 'FAIL completed plan lost on withdraw (organizer)'; end if;
end $$;
reset role;

do $$
begin
  if not exists (select 1 from public.event_plans where id = pg_temp.pid('e2g5') and status = 'withdrawn'
                   and closed_at is not null and guest_confirmed_at is null and organizer_confirmed_at is null)
     or not exists (select 1 from public.event_plans where id = pg_temp.pid('e2g2') and status = 'active'
                   and completed_at = now())
     or (select count(*) from public.event_plans where event_id = pg_temp.ev(1)) <> 4 then
    raise exception 'FAIL withdraw state';
  end if;
end $$;

-- Guest 5 had joined ev2 before its start through another device: the
-- membership comes back, the plan reopens with the same id and no confirmation.
insert into public.event_attendees (event_id, user_id) values (pg_temp.ev(2), pg_temp.uid(5));
set local role authenticated;
do $$
declare r record;
begin
  perform pg_temp.act(5);
  select * into r from public.list_event_plans() l where l.event_id = pg_temp.ev(2);
  if r.plan_id is distinct from pg_temp.pid('e2g5') or r.my_confirmed or r.other_confirmed
     or r.completed_at is not null then
    raise exception 'FAIL rejoin after confirmation: %', row_to_json(r);
  end if;
end $$;

-- ── 7. Block: pair hidden and unconfirmable, other pairs untouched ────────
do $$
begin
  perform pg_temp.act(6);
  if not pg_temp.sees(pg_temp.pid('e1g6')) or not pg_temp.sees(pg_temp.pid('e2g6')) then
    raise exception 'FAIL fixture: guest 6 plans missing before block';
  end if;
end $$;
reset role;
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.uid(1), pg_temp.uid(6));
set local role authenticated;
do $$
begin
  perform pg_temp.act(6);
  if pg_temp.n_rows() <> 0 then raise exception 'FAIL blocked guest still lists plans'; end if;
  perform pg_temp.expect(format('select pg_temp.confirm(%L)', pg_temp.pid('e2g6')), 'unavailable');
  perform pg_temp.act(1);
  if pg_temp.sees(pg_temp.pid('e1g6')) or pg_temp.sees(pg_temp.pid('e2g6')) then
    raise exception 'FAIL organizer still lists blocked pair';
  end if;
  perform pg_temp.expect(format('select pg_temp.confirm(%L)', pg_temp.pid('e2g6')), 'unavailable');
  if not pg_temp.sees(pg_temp.pid('e1g3')) or not pg_temp.sees(pg_temp.pid('e2g2')) then
    raise exception 'FAIL block hid other pairs';
  end if;
end $$;

-- ── 8. Cancel: open plans close, completed plans stay ─────────────────────
do $$
begin
  perform pg_temp.act(1);
  perform public.cancel_event(pg_temp.ev(1));
  perform public.cancel_event(pg_temp.ev(2));
  if pg_temp.sees(pg_temp.pid('e1g2')) or pg_temp.sees(pg_temp.pid('e1g3'))
     or pg_temp.sees(pg_temp.pid('e1g5')) or pg_temp.sees(pg_temp.pid('e2g5')) then
    raise exception 'FAIL cancelled plans still listed';
  end if;
  if not pg_temp.sees(pg_temp.pid('e2g2')) or not pg_temp.sees(pg_temp.pid('e2g3')) then
    raise exception 'FAIL cancel hid completed plans';
  end if;
  perform pg_temp.act(5);
  perform pg_temp.expect(format('select pg_temp.confirm(%L)', pg_temp.pid('e2g5')), 'unavailable');
  perform pg_temp.expect(format('select public.join_event(%L)', pg_temp.ev(1)), 'unavailable');
  perform pg_temp.act(3);
  perform pg_temp.confirm(pg_temp.pid('e2g3'));  -- replay on an archived plan still answers
end $$;
reset role;

do $$
begin
  if exists (select 1 from public.event_plans where event_id = pg_temp.ev(1)
               and (status <> 'cancelled' or organizer_confirmed_at is not null
                    or guest_confirmed_at is not null))
     or not exists (select 1 from public.event_plans where id = pg_temp.pid('e2g5') and status = 'cancelled')
     or (select count(*) from public.event_plans where event_id = pg_temp.ev(2)
           and status = 'active' and completed_at = now()) <> 2 then
    raise exception 'FAIL cancel state';
  end if;
end $$;

-- ── 9. Time: archived plans survive, old open plans still complete ────────
-- Move ev2 a month into the past (events are immutable for everyone else).
alter table public.events disable trigger events_guard;
update public.events set starts_at = now() - interval '30 days' where id = pg_temp.ev(2);
alter table public.events enable trigger events_guard;
set local role authenticated;
do $$
begin
  -- Organizer: e2g2, e2g3 (archived) and e3g3 (open, 49 h old).
  perform pg_temp.act(1);
  if pg_temp.n_rows() <> 3 or not pg_temp.sees(pg_temp.pid('e2g2'))
     or not pg_temp.sees(pg_temp.pid('e2g3')) or not pg_temp.sees(pg_temp.pid('e3g3')) then
    raise exception 'FAIL plans after time passed (organizer)';
  end if;
  perform pg_temp.confirm(pg_temp.pid('e2g2'));  -- replay long after: still a no-op
  perform pg_temp.act(2);
  if not exists (select 1 from public.list_event_plans() l where l.plan_id = pg_temp.pid('e2g2')
                 and l.completed_at = now() and l.my_confirmed and l.other_confirmed) then
    raise exception 'FAIL archived plan after time passed (guest)';
  end if;
  -- The old open plan completes on the second side.
  perform pg_temp.act(3);
  perform pg_temp.confirm(pg_temp.pid('e3g3'));
  if not exists (select 1 from public.list_event_plans() l where l.plan_id = pg_temp.pid('e3g3')
                 and l.completed_at = now() and l.my_confirmed and l.other_confirmed) then
    raise exception 'FAIL late double confirmation';
  end if;
end $$;
reset role;

-- ── 10. Table guard, even for the table owner ─────────────────────────────
do $$
begin
  perform pg_temp.expect(format('update public.event_plans set guest_confirmed_at = null where id = %L',
    pg_temp.pid('e2g2')), 'plan_locked');
  perform pg_temp.expect(format('update public.event_plans set completed_at = now() - interval ''1 day'' where id = %L',
    pg_temp.pid('e2g2')), 'plan_locked');
  perform pg_temp.expect(format('update public.event_plans set guest_id = %L where id = %L',
    pg_temp.uid(4), pg_temp.pid('e1g2')), 'plan_immutable');
  perform pg_temp.expect(format('update public.event_plans set status = ''active'', closed_at = null where id = %L',
    pg_temp.pid('e1g2')), 'invalid_plan_transition');
  perform pg_temp.expect(format(
    'insert into public.event_plans (event_id, organizer_id, guest_id, organizer_confirmed_at, guest_confirmed_at, completed_at)
     values (%L, %L, %L, now(), now(), now())', pg_temp.ev(3), pg_temp.uid(1), pg_temp.uid(4)), 'invalid_event_plan');
  perform pg_temp.expect(format(
    'insert into public.event_plans (event_id, organizer_id, guest_id) values (%L, %L, %L)',
    pg_temp.ev(3), pg_temp.uid(1), pg_temp.uid(3)), '23505');
end $$;

-- ── 11. Backfill of memberships that predate the plans ────────────────────
insert into public.events (id, organizer_id, request_id, title, activity, starts_at, cell_lat, cell_lon)
  values (pg_temp.ev(4), pg_temp.uid(1), gen_random_uuid(), 'Masa oyunu', 'board-games',
          now() + interval '2 days', 819, 580),
         (pg_temp.ev(5), pg_temp.uid(1), gen_random_uuid(), 'İptal sergi', 'exhibition',
          now() + interval '2 days', 819, 580);
alter table public.event_attendees disable trigger event_plans_on_join;
insert into public.event_attendees (event_id, user_id)
  values (pg_temp.ev(4), pg_temp.uid(8)), (pg_temp.ev(5), pg_temp.uid(8));
alter table public.event_attendees enable trigger event_plans_on_join;
update public.events set status = 'cancelled', cancelled_at = now() where id = pg_temp.ev(5);
do $$
declare n int;
begin
  if exists (select 1 from public.event_plans where guest_id = pg_temp.uid(8)) then
    raise exception 'FAIL fixture: guest 8 already has plans';
  end if;
  n := public.event_plans_backfill();
  if n <> 2 then raise exception 'FAIL backfill created % plans, expected 2', n; end if;
  if not exists (select 1 from public.event_plans where event_id = pg_temp.ev(4) and guest_id = pg_temp.uid(8)
                   and organizer_id = pg_temp.uid(1) and status = 'active')
     or not exists (select 1 from public.event_plans where event_id = pg_temp.ev(5) and guest_id = pg_temp.uid(8)
                   and status = 'cancelled' and closed_at is not null) then
    raise exception 'FAIL backfilled plans wrong';
  end if;
  if public.event_plans_backfill() <> 0 then raise exception 'FAIL backfill not idempotent'; end if;
  if not exists (select 1 from public.event_plans where id = pg_temp.pid('e2g2') and completed_at = now())
     or not exists (select 1 from public.event_plans where id = pg_temp.pid('e2g5') and status = 'cancelled') then
    raise exception 'FAIL backfill touched existing plans';
  end if;
end $$;
set local role authenticated;
do $$
begin
  perform pg_temp.act(8);
  if pg_temp.n_rows() <> 1
     or not exists (select 1 from public.list_event_plans() l where l.event_id = pg_temp.ev(4)) then
    raise exception 'FAIL backfilled guest view';
  end if;
end $$;
reset role;

-- ── 12. Age: an ineligible counterpart hides even archived plans ──────────
do $$
declare d date := (public.nearby_today() - interval '10 years')::date;
begin
  update public.profile_private set birth_year = extract(year from d), birth_date = d
    where user_id = 'e9e9e9e9-0000-4000-8000-000000000003';
end $$;
set local role authenticated;
do $$
begin
  perform pg_temp.act(1);
  if pg_temp.sees(pg_temp.pid('e2g3')) or pg_temp.sees(pg_temp.pid('e3g3')) then
    raise exception 'FAIL ineligible guest''s plans listed';
  end if;
  perform pg_temp.expect(format('select pg_temp.confirm(%L)', pg_temp.pid('e2g3')), 'unavailable');
  if not pg_temp.sees(pg_temp.pid('e2g2')) then raise exception 'FAIL age change hid another pair'; end if;
  perform pg_temp.act(3);
  perform pg_temp.expect('select * from public.list_event_plans()', 'age_restricted');
  perform pg_temp.expect(format('select pg_temp.confirm(%L)', pg_temp.pid('e2g3')), 'age_restricted');
end $$;
reset role;

-- ── 13. Account deletion removes only that account's plans ────────────────
delete from auth.users where id = 'e9e9e9e9-0000-4000-8000-000000000002';
do $$
begin
  if exists (select 1 from public.event_plans where guest_id = 'e9e9e9e9-0000-4000-8000-000000000002') then
    raise exception 'FAIL plans survive guest deletion';
  end if;
  if not exists (select 1 from public.event_plans where id = pg_temp.pid('e2g3') and completed_at is not null) then
    raise exception 'FAIL deletion removed another pair''s plan';
  end if;
end $$;
delete from auth.users where id = 'e9e9e9e9-0000-4000-8000-000000000001';
do $$
begin
  if exists (select 1 from public.event_plans where organizer_id = 'e9e9e9e9-0000-4000-8000-000000000001') then
    raise exception 'FAIL plans survive organizer deletion';
  end if;
end $$;

do $$ begin raise notice 'ALL EVENT PLAN CHECKS PASSED'; end $$;
rollback;
