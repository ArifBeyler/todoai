-- Checks for 20261217_events.sql (adult events: create/list/cancel,
-- join/withdraw, report).
--
-- Same rules as the other files here: ONE transaction ending in ROLLBACK,
-- throwaway test UUIDs, no personal data. Run as a whole in the Supabase SQL
-- Editor (or psql as postgres) on a local/branch database. Any failed check
-- aborts with "FAIL …"; success ends with the notice
-- "ALL EVENT CHECKS PASSED" before the rollback.
--
-- Accounts: 1 organizer, 2 adult guest (1's friend until 2 reports 1's event),
-- 3 adult (blocked by 1 later), 4 minor, 5 anonymous session,
-- 6 non-anonymous without a sign-in identity, 7 adult bystander (1's friend,
-- saved area far away; attends an event someone else reports).
-- Area: Moda ≈ cell (819, 580); (820, 581) is a neighbour; (800, 560) is far.
-- Area listing only works for the caller's own fresh saved cell
-- (set_nearby_area): 2 saves (820, 581), 3 saves (819, 580), 7 saves (800, 560).

begin;

create temporary table fixture (n int primary key, uid uuid not null, anon boolean not null,
                                ident boolean not null);
insert into fixture values
  (1, 'e7e7e7e7-0000-4000-8000-000000000001', false, true),
  (2, 'e7e7e7e7-0000-4000-8000-000000000002', false, true),
  (3, 'e7e7e7e7-0000-4000-8000-000000000003', false, true),
  (4, 'e7e7e7e7-0000-4000-8000-000000000004', false, true),
  (5, 'e7e7e7e7-0000-4000-8000-000000000005', true, false),
  (6, 'e7e7e7e7-0000-4000-8000-000000000006', false, false),
  (7, 'e7e7e7e7-0000-4000-8000-000000000007', false, true);
grant select on fixture to authenticated, anon;

insert into auth.users (id, aud, role, is_anonymous)
  select uid, 'authenticated', 'authenticated', anon from fixture;
insert into auth.identities (user_id, provider, provider_id, identity_data)
  select uid, 'apple', uid::text, '{}'::jsonb from fixture where ident;
update public.profile_private set birth_year = 1990, birth_date = '1990-01-01'
  where user_id in (select uid from fixture where n <> 4);
do $$
declare d date := (public.nearby_today() - interval '10 years')::date;
begin
  update public.profile_private set birth_year = extract(year from d), birth_date = d
    where user_id = 'e7e7e7e7-0000-4000-8000-000000000004';
end $$;
update public.profiles p
  set display_name = 'Test ' || f.n,
      avatar = jsonb_build_object('hair', f.n, 'skin', 100 + f.n, 'shirt', 200 + f.n,
                                  'face', jsonb_build_array(1, 2))
  from fixture f where p.id = f.uid;

create function pg_temp.uid(k int) returns uuid language sql stable as
  $$ select f.uid from fixture f where f.n = k $$;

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

-- Create a walk tomorrow (fixed now() inside the transaction, so retries match).
create function pg_temp.mk(req uuid, title text, place text default null,
  lat int default 819, lon int default 580) returns uuid language sql as $$
  select public.create_event(req, title, 'walk', now() + interval '1 day', lat, lon, place)
$$;

-- Is event e in list_events(lat, lon) for the current caller?
create function pg_temp.listed(e uuid, lat int default null, lon int default null)
returns boolean language sql as $$
  select exists (select 1 from public.list_events(lat, lon) l where l.id = e)
$$;

-- Act as account k and save (or refresh) its nearby area through the real RPC.
create function pg_temp.area(k int, lat int, lon int) returns void language plpgsql as $$
declare res jsonb;
begin
  perform pg_temp.act(k);
  res := public.set_nearby_area(lat, lon);
  if res ->> 'ok' is distinct from 'true' then
    raise exception 'FAIL set_nearby_area for %: %', k, res;
  end if;
end $$;

-- ── 1. No direct client access; helpers are private ───────────────────────
do $$
declare who text; t text;
begin
  foreach who in array array['anon', 'authenticated'] loop
    execute format('set local role %I', who);
    perform pg_temp.act(1);
    foreach t in array array['public.events', 'public.event_attendees', 'public.event_reports'] loop
      perform pg_temp.expect(format('select 1 from %s', t), '42501');
      perform pg_temp.expect(format('delete from %s', t), '42501');
    end loop;
    perform pg_temp.expect(format(
      'insert into public.events (organizer_id, request_id, title, activity, starts_at, cell_lat, cell_lon)
       values (%L, gen_random_uuid(), ''x'', ''walk'', now() + interval ''1 day'', 819, 580)',
       pg_temp.uid(1)), '42501');
    perform pg_temp.expect(format(
      'insert into public.event_attendees (event_id, user_id) values (gen_random_uuid(), %L)',
       pg_temp.uid(1)), '42501');
    perform pg_temp.expect(format(
      'insert into public.event_reports (reporter_id, event_id, organizer_id, event_title, reason)
       values (%L, gen_random_uuid(), %L, ''x'', ''other'')', pg_temp.uid(1), pg_temp.uid(2)), '42501');
    perform pg_temp.expect('update public.events set status = ''cancelled''', '42501');
    perform pg_temp.expect('update public.event_reports set status = ''closed''', '42501');
    perform pg_temp.expect('select public.event_viewer()', '42501');
    perform pg_temp.expect('select public.event_person_ok(null)', '42501');
    perform pg_temp.expect('select public.event_normalize(''x'')', '42501');
    reset role;
  end loop;

  set local role anon;
  perform pg_temp.expect('select * from public.list_events(819, 580)', '42501');
  perform pg_temp.expect('select pg_temp.mk(gen_random_uuid(), ''x'')', '42501');
  perform pg_temp.expect('select public.join_event(gen_random_uuid())', '42501');
  perform pg_temp.expect('select public.withdraw_event(gen_random_uuid())', '42501');
  perform pg_temp.expect('select public.cancel_event(gen_random_uuid())', '42501');
  perform pg_temp.expect('select public.report_event(gen_random_uuid(), ''other'')', '42501');
  reset role;
end $$;

-- ── 2. Caller gate: signed in, real account, adult ────────────────────────
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claims', '{"role":"authenticated"}', true);
  perform pg_temp.expect('select pg_temp.mk(gen_random_uuid(), ''x'')', 'not_signed_in');
  perform pg_temp.expect('select public.withdraw_event(gen_random_uuid())', 'not_signed_in');
  perform pg_temp.expect('select public.cancel_event(gen_random_uuid())', 'not_signed_in');

  perform pg_temp.act(5);  -- anonymous session
  perform pg_temp.expect('select pg_temp.mk(gen_random_uuid(), ''x'')', 'not_real_account');
  perform pg_temp.expect('select * from public.list_events(819, 580)', 'not_real_account');
  perform pg_temp.act(6);  -- no sign-in identity
  perform pg_temp.expect('select pg_temp.mk(gen_random_uuid(), ''x'')', 'not_real_account');
  perform pg_temp.expect('select public.join_event(gen_random_uuid())', 'not_real_account');
  perform pg_temp.act(4);  -- minor
  perform pg_temp.expect('select pg_temp.mk(gen_random_uuid(), ''x'')', 'age_restricted');
  perform pg_temp.expect('select * from public.list_events(819, 580)', 'age_restricted');
  perform pg_temp.expect('select public.report_event(gen_random_uuid(), ''other'')', 'age_restricted');
end $$;

-- ── 3. Create: validation, normalization, idempotency ─────────────────────
do $$
declare
  req constant uuid := 'e7e7e7e7-1111-4000-8000-000000000001';
  e uuid; e2 uuid;
begin
  perform pg_temp.act(1);
  perform pg_temp.expect('select pg_temp.mk(null, ''x'')', 'invalid_event');
  perform pg_temp.expect('select pg_temp.mk(gen_random_uuid(), ''   '')', 'invalid_event');
  perform pg_temp.expect('select pg_temp.mk(gen_random_uuid(), null)', 'invalid_event');
  perform pg_temp.expect(format('select pg_temp.mk(gen_random_uuid(), %L)', repeat('a', 81)), 'invalid_event');
  perform pg_temp.expect(format('select pg_temp.mk(gen_random_uuid(), %L)', 'a' || chr(1)), 'invalid_event');
  perform pg_temp.expect(format('select pg_temp.mk(gen_random_uuid(), ''x'', %L)', repeat('p', 61)), 'invalid_event');
  perform pg_temp.expect('select pg_temp.mk(gen_random_uuid(), ''x'', null, 1800, 580)', 'invalid_event');
  perform pg_temp.expect('select pg_temp.mk(gen_random_uuid(), ''x'', null, 819, -3601)', 'invalid_event');
  perform pg_temp.expect('select pg_temp.mk(gen_random_uuid(), ''x'', null, null, 580)', 'invalid_event');
  perform pg_temp.expect('select public.create_event(gen_random_uuid(), ''x'', ''party'',
    now() + interval ''1 day'', 819, 580, null)', 'invalid_event');
  perform pg_temp.expect('select public.create_event(gen_random_uuid(), ''x'', null,
    now() + interval ''1 day'', 819, 580, null)', 'invalid_event');
  perform pg_temp.expect('select public.create_event(gen_random_uuid(), ''x'', ''walk'',
    now(), 819, 580, null)', 'invalid_event');
  perform pg_temp.expect('select public.create_event(gen_random_uuid(), ''x'', ''walk'',
    now() + interval ''61 days'', 819, 580, null)', 'invalid_event');
  perform pg_temp.expect('select public.create_event(gen_random_uuid(), ''x'', ''walk'',
    ''infinity'', 819, 580, null)', 'invalid_event');
  if exists (select 1 from public.list_events(null, null)) then
    raise exception 'FAIL rejected create left a row';
  end if;

  -- Whitespace is collapsed; a blank place becomes null.
  e := pg_temp.mk(req, E'  Moda\n  sahil   yürüyüşü ', '   ');
  if e is null then raise exception 'FAIL create returned null'; end if;
  -- Same request id + same normalized payload → same event (double tap).
  if pg_temp.mk(req, 'Moda sahil yürüyüşü') is distinct from e then
    raise exception 'FAIL idempotent retry returned another id';
  end if;
  if (select count(*) from public.list_events(null, null)) <> 1 then
    raise exception 'FAIL retry created a second event';
  end if;
  perform pg_temp.expect(format('select pg_temp.mk(%L, ''Başka'')', req), 'invalid_request_id');
  perform pg_temp.expect(format('select pg_temp.mk(%L, ''Moda sahil yürüyüşü'', ''Moda'')', req),
    'invalid_request_id');
  perform pg_temp.expect(format('select pg_temp.mk(%L, ''Moda sahil yürüyüşü'', null, 820, 580)', req),
    'invalid_request_id');

  -- The same request id from another organizer is a separate event.
  perform pg_temp.act(2);
  e2 := pg_temp.mk(req, 'Kahve', 'Kadıköy Çarşı');
  if e2 = e then raise exception 'FAIL request id not scoped to organizer'; end if;

  perform set_config('test.e', e::text, true);
  perform set_config('test.e2', e2::text, true);
end $$;

-- ── 4. List: saved approximate area, ownership, no ids ────────────────────
do $$
declare
  e constant uuid := current_setting('test.e')::uuid;
  e2 constant uuid := current_setting('test.e2')::uuid;
  r record;
begin
  -- No saved cell: the argument alone authorizes nothing, even the event's cell.
  perform pg_temp.act(7);
  if pg_temp.listed(e, 819, 580) or pg_temp.listed(e2, 820, 581) then
    raise exception 'FAIL area listed without a saved cell';
  end if;
  -- Saved far away: only the saved cell's neighbourhood, never another argument.
  perform pg_temp.area(7, 800, 560);
  if pg_temp.listed(e, 800, 560) or pg_temp.listed(e, 819, 580) or pg_temp.listed(e2, 819, 580) then
    raise exception 'FAIL event listed outside the saved area';
  end if;

  perform pg_temp.area(2, 820, 581);
  perform pg_temp.area(3, 819, 580);

  perform pg_temp.act(2);
  select * into r from public.list_events(820, 581) l where l.id = e;
  if r.id is null or r.title <> 'Moda sahil yürüyüşü' or r.activity <> 'walk'
     or r.place_label is not null or r.cell_lat <> 819 or r.cell_lon <> 580
     or r.organizer_name <> 'Test 1'
     or r.organizer_avatar <> '{"hair":1,"skin":101,"shirt":201}'::jsonb
     or r.organizer_friend_id is not null or r.is_mine or r.joined or r.attendee_count <> 0 then
    raise exception 'FAIL neighbour view wrong: %', row_to_json(r);
  end if;
  select * into r from public.list_events(820, 581) l where l.id = e2;
  if r.id is null or not r.is_mine or r.place_label <> 'Kadıköy Çarşı'
     or r.organizer_friend_id is not null then
    raise exception 'FAIL own row wrong: %', row_to_json(r);
  end if;

  -- Any cell other than the saved one (even the event's own cell), or no
  -- area: only own events. The grid can't be scanned via the argument.
  if pg_temp.listed(e, 819, 580) or pg_temp.listed(e, 800, 560) or pg_temp.listed(e, null, null) then
    raise exception 'FAIL event listed for a cell other than the saved one';
  end if;
  if not pg_temp.listed(e2, 800, 560) or not pg_temp.listed(e2, null, null)
     or not pg_temp.listed(e2, 819, 580) then
    raise exception 'FAIL own event missing outside its area';
  end if;
  perform pg_temp.expect('select * from public.list_events(819, null)', 'invalid_area');
  perform pg_temp.expect('select * from public.list_events(819, 3600)', 'invalid_area');

  perform pg_temp.act(3);
  if not pg_temp.listed(e, 819, 580) or not pg_temp.listed(e2, 819, 580) then
    raise exception 'FAIL same-cell adult does not see events';
  end if;
end $$;
reset role;

-- A saved cell older than 3 days no longer authorizes area listing.
update public.nearby_presence set updated_at = now() - interval '3 days'
  where user_id = 'e7e7e7e7-0000-4000-8000-000000000002';
set local role authenticated;
do $$
declare e constant uuid := current_setting('test.e')::uuid;
begin
  perform pg_temp.act(2);
  if pg_temp.listed(e, 820, 581) then raise exception 'FAIL stale saved cell still lists area'; end if;
  -- Refreshing the same cell (no move) restores it.
  perform pg_temp.area(2, 820, 581);
  if not pg_temp.listed(e, 820, 581) then raise exception 'FAIL refreshed saved cell lists nothing'; end if;
end $$;
reset role;

-- Accepted friendship 1–2: the organizer id is revealed for the chat link.
insert into public.friendships (requester_id, addressee_id, status)
  values ('e7e7e7e7-0000-4000-8000-000000000001', 'e7e7e7e7-0000-4000-8000-000000000002', 'accepted'),
-- Accepted friendship 1–7: must survive 2's report of 1's event (only that pair changes).
         ('e7e7e7e7-0000-4000-8000-000000000001', 'e7e7e7e7-0000-4000-8000-000000000007', 'accepted');
-- Ongoing (started 1 h ago) and finished (3 h ago) events of organizer 1.
insert into public.events (organizer_id, request_id, title, activity, starts_at, cell_lat, cell_lon)
  values ('e7e7e7e7-0000-4000-8000-000000000001', 'e7e7e7e7-2222-4000-8000-000000000001',
          'Süren', 'coffee', now() - interval '1 hour', 819, 580),
         ('e7e7e7e7-0000-4000-8000-000000000001', 'e7e7e7e7-2222-4000-8000-000000000002',
          'Biten', 'coffee', now() - interval '3 hours', 819, 580);

-- ── 5. Join / withdraw ────────────────────────────────────────────────────
set local role authenticated;
do $$
declare
  e constant uuid := current_setting('test.e')::uuid;
  ongoing uuid;
  r record;
begin
  perform pg_temp.act(1);
  select l.id into ongoing from public.list_events(null, null) l where l.title = 'Süren';
  if ongoing is null then raise exception 'FAIL ongoing event not listed'; end if;
  if exists (select 1 from public.list_events(null, null) l where l.title = 'Biten') then
    raise exception 'FAIL finished event listed';
  end if;
  perform pg_temp.expect(format('select public.join_event(%L)', e), 'own_event');

  perform pg_temp.act(2);
  if (select l.organizer_friend_id from public.list_events(820, 581) l where l.id = e)
     is distinct from pg_temp.uid(1) then
    raise exception 'FAIL friend organizer id not exposed';
  end if;
  if public.join_event(e) <> 'joined' or public.join_event(e) <> 'joined' then
    raise exception 'FAIL join did not answer joined';
  end if;
  -- Reopened elsewhere (no area): the joined event is still there, once.
  select * into r from public.list_events(null, null) l where l.id = e;
  if r.id is null or not r.joined or r.attendee_count <> 1 then
    raise exception 'FAIL joined row wrong: %', row_to_json(r);
  end if;
  perform pg_temp.expect(format('select public.join_event(%L)', gen_random_uuid()), 'unavailable');
  perform pg_temp.expect(format('select public.join_event(%L)', ongoing), 'unavailable');

  perform pg_temp.act(1);
  if (select l.attendee_count from public.list_events(null, null) l where l.id = e) <> 1 then
    raise exception 'FAIL organizer count wrong';
  end if;

  perform pg_temp.act(4);
  perform pg_temp.expect(format('select public.join_event(%L)', e), 'age_restricted');

  perform pg_temp.act(2);
  if public.withdraw_event(e) <> 'withdrawn' or public.withdraw_event(e) <> 'withdrawn' then
    raise exception 'FAIL withdraw did not answer withdrawn';
  end if;
  select * into r from public.list_events(820, 581) l where l.id = e;
  if r.id is null or r.joined or r.attendee_count <> 0 then
    raise exception 'FAIL withdraw kept membership: %', row_to_json(r);
  end if;
  if pg_temp.listed(e, null, null) then raise exception 'FAIL withdrawn event still pinned'; end if;
  perform public.withdraw_event(gen_random_uuid());  -- unknown id: silent no-op
  perform public.join_event(e);                       -- stays joined for section 6
end $$;

-- ── 6. Cancel: owner only, idempotent, disappears ─────────────────────────
do $$
declare
  e constant uuid := current_setting('test.e')::uuid;
begin
  perform pg_temp.act(2);
  perform pg_temp.expect(format('select public.cancel_event(%L)', e), 'not_allowed');
  perform pg_temp.expect(format('select public.cancel_event(%L)', gen_random_uuid()), 'not_allowed');
  perform pg_temp.act(3);
  perform pg_temp.expect(format('select public.cancel_event(%L)', e), 'not_allowed');

  perform pg_temp.act(1);
  if public.cancel_event(e) <> 'cancelled' or public.cancel_event(e) <> 'cancelled' then
    raise exception 'FAIL cancel did not answer cancelled';
  end if;
  if pg_temp.listed(e, 819, 580) then raise exception 'FAIL cancelled event listed to organizer'; end if;
  -- A late retry of the create returns the same (cancelled) event, not a new one.
  if pg_temp.mk('e7e7e7e7-1111-4000-8000-000000000001', 'Moda sahil yürüyüşü') is distinct from e then
    raise exception 'FAIL create retry after cancel';
  end if;

  perform pg_temp.act(2);
  if pg_temp.listed(e, 820, 581) or pg_temp.listed(e, null, null) then
    raise exception 'FAIL cancelled event listed to attendee';
  end if;
  perform pg_temp.expect(format('select public.join_event(%L)', e), 'unavailable');
  perform public.withdraw_event(e);  -- leaving still works
end $$;

-- ── 7. Block: hidden and unjoinable, report still possible ────────────────
do $$
declare e3 uuid;
begin
  perform pg_temp.act(1);
  e3 := pg_temp.mk(gen_random_uuid(), 'Sergi turu', 'Yeldeğirmeni');
  perform pg_temp.act(3);
  perform public.join_event(e3);
  perform set_config('test.e3', e3::text, true);
end $$;
reset role;
insert into public.blocks (blocker_id, blocked_id)
  values ('e7e7e7e7-0000-4000-8000-000000000001', 'e7e7e7e7-0000-4000-8000-000000000003');
set local role authenticated;
do $$
declare e3 constant uuid := current_setting('test.e3')::uuid;
begin
  perform pg_temp.act(3);
  if pg_temp.listed(e3, 819, 580) or pg_temp.listed(e3, null, null) then
    raise exception 'FAIL blocked side still sees event';
  end if;
  perform pg_temp.expect(format('select public.join_event(%L)', e3), 'unavailable');

  perform pg_temp.act(1);
  if (select l.attendee_count from public.list_events(null, null) l where l.id = e3) <> 1 then
    raise exception 'FAIL pre-block membership count';
  end if;
  -- Reporting after the block works and ends the reporter's membership.
  perform pg_temp.act(3);
  if public.report_event(e3, 'harassment') <> 'reported' then raise exception 'FAIL report after block'; end if;
  perform pg_temp.act(1);
  if (select l.attendee_count from public.list_events(null, null) l where l.id = e3) <> 0 then
    raise exception 'FAIL report kept the reporter''s membership';
  end if;
  -- An unrelated adult is unaffected.
  perform pg_temp.act(2);
  if not pg_temp.listed(e3, 820, 581) then raise exception 'FAIL block hid event from others'; end if;
end $$;

-- ── 8. Report: validation, retry keeps reason, pair block, others untouched ─
do $$
declare
  e constant uuid := current_setting('test.e')::uuid;
  e3 constant uuid := current_setting('test.e3')::uuid;
begin
  perform pg_temp.act(2);
  perform pg_temp.expect(format('select public.report_event(%L, ''spam!'')', e3), 'invalid_reason');
  perform pg_temp.expect(format('select public.report_event(%L, null)', e3), 'invalid_reason');
  perform pg_temp.expect(format('select public.report_event(%L, ''fake'')', gen_random_uuid()), 'unavailable');
  perform pg_temp.act(1);
  perform pg_temp.expect(format('select public.report_event(%L, ''fake'')', e3), 'own_event');

  -- 7 (far saved area) attends too; the joined event shows without an area.
  perform pg_temp.act(7);
  if public.join_event(e3) <> 'joined' or not pg_temp.listed(e3, null, null) then
    raise exception 'FAIL bystander join';
  end if;

  perform pg_temp.act(2);
  perform public.join_event(e3);
  -- Before the report: 2 sees 1's events in the area, with the friend link.
  if (select l.organizer_friend_id from public.list_events(820, 581) l where l.id = e3)
       is distinct from pg_temp.uid(1)
     or not exists (select 1 from public.list_events(820, 581) l where l.title = 'Süren') then
    raise exception 'FAIL pre-report view wrong';
  end if;
  if public.report_event(e3, 'fake') <> 'reported' or public.report_event(e3, 'harassment') <> 'reported' then
    raise exception 'FAIL report did not answer reported';
  end if;
  -- The reporter now blocks the organizer: all of 1's events are gone for 2.
  if pg_temp.listed(e3, 820, 581) or pg_temp.listed(e3, null, null)
     or exists (select 1 from public.list_events(820, 581) l where l.title = 'Süren') then
    raise exception 'FAIL reported organizer still listed to reporter';
  end if;
  perform pg_temp.expect(format('select public.join_event(%L)', e3), 'unavailable');
  -- Cancelled events can still be reported, after the block too.
  if public.report_event(e, 'other') <> 'reported' then
    raise exception 'FAIL report of cancelled event after block';
  end if;

  -- Other attendees keep their membership and view.
  perform pg_temp.act(7);
  if not pg_temp.listed(e3, null, null) then raise exception 'FAIL report hid event from another attendee'; end if;
  perform pg_temp.act(1);
  if (select l.attendee_count from public.list_events(null, null) l where l.id = e3) <> 1 then
    raise exception 'FAIL report changed other attendees';
  end if;
end $$;
reset role;

do $$
declare
  u1 constant uuid := 'e7e7e7e7-0000-4000-8000-000000000001';
  u2 constant uuid := 'e7e7e7e7-0000-4000-8000-000000000002';
  u7 constant uuid := 'e7e7e7e7-0000-4000-8000-000000000007';
begin
  if (select count(*) from public.event_reports where reporter_id = u2) <> 2 then
    raise exception 'FAIL report retry duplicated a case';
  end if;
  if not exists (select 1 from public.event_reports
        where reporter_id = u2
          and event_id = current_setting('test.e3')::uuid and reason = 'fake' and status = 'open'
          and organizer_id = u1 and event_title = 'Sergi turu') then
    raise exception 'FAIL report row wrong or reason overwritten';
  end if;
  if exists (select 1 from public.event_attendees
        where event_id = current_setting('test.e3')::uuid
          and user_id in (u2, 'e7e7e7e7-0000-4000-8000-000000000003'))
     or not exists (select 1 from public.event_attendees
        where event_id = current_setting('test.e3')::uuid and user_id = u7) then
    raise exception 'FAIL reporters still attend or bystander lost membership';
  end if;
  -- Pair safety, as relationship_report: block + friendship hidden and removed.
  if not exists (select 1 from public.blocks where blocker_id = u2 and blocked_id = u1) then
    raise exception 'FAIL report did not block the organizer';
  end if;
  if not exists (select 1 from public.friendships
        where requester_id = u1 and addressee_id = u2 and hidden_by_safety and status = 'removed') then
    raise exception 'FAIL reported pair friendship not hidden and removed';
  end if;
  -- Only that pair changes; event reports are not moderation_reports.
  if not exists (select 1 from public.friendships
        where requester_id = u1 and addressee_id = u7 and not hidden_by_safety and status = 'accepted')
     or exists (select 1 from public.blocks where u7 in (blocker_id, blocked_id)) then
    raise exception 'FAIL report affected another pair';
  end if;
  if exists (select 1 from public.moderation_reports
        where reporter_id in (select uid from fixture) or target_id in (select uid from fixture)) then
    raise exception 'FAIL event report wrote moderation_reports';
  end if;
end $$;

-- Report rate limit: 20 new reports per reporter per 24 hours (2 exist).
insert into public.event_reports (reporter_id, event_id, organizer_id, event_title, reason)
  select 'e7e7e7e7-0000-4000-8000-000000000002', gen_random_uuid(),
         'e7e7e7e7-0000-4000-8000-000000000001', 'Dolgu', 'other'
  from generate_series(1, 18);
set local role authenticated;
do $$
declare e4 uuid;
begin
  perform pg_temp.act(3);
  e4 := pg_temp.mk(gen_random_uuid(), 'Masa oyunu akşamı');
  perform set_config('test.e4', e4::text, true);
  perform pg_temp.act(2);
  perform pg_temp.expect(format('select public.report_event(%L, ''fake'')', e4), 'rate_limited');
  -- A retry of an existing report still answers.
  if public.report_event(current_setting('test.e3')::uuid, 'fake') <> 'reported' then
    raise exception 'FAIL report retry blocked by rate limit';
  end if;
  -- The rate-limited report applied nothing: 2 has not blocked 3 and can
  -- still join and see 3's event (by membership and in its saved area).
  if public.join_event(e4) <> 'joined' or not pg_temp.listed(e4, null, null)
     or not pg_temp.listed(e4, 820, 581) then
    raise exception 'FAIL rate-limited report had side effects';
  end if;
end $$;
reset role;

-- ── 9. Immutability, even for the table owner ─────────────────────────────
do $$
declare
  e constant uuid := current_setting('test.e')::uuid;
  e3 constant uuid := current_setting('test.e3')::uuid;
begin
  perform pg_temp.expect(format('update public.events set title = ''x'' where id = %L', e3), 'event_immutable');
  perform pg_temp.expect(format('update public.events set cell_lat = 1 where id = %L', e3), 'event_immutable');
  perform pg_temp.expect(format('update public.events set organizer_id = %L where id = %L',
    pg_temp.uid(2), e3), 'event_immutable');
  perform pg_temp.expect(format('update public.events set status = ''open'', cancelled_at = null where id = %L', e),
    'invalid_event_transition');
  perform pg_temp.expect(format('update public.events set cancelled_at = now() - interval ''1 day'' where id = %L', e),
    'event_immutable');
  perform pg_temp.expect(format('insert into public.events (organizer_id, request_id, title, activity, starts_at,
    cell_lat, cell_lon, status, cancelled_at) values (%L, gen_random_uuid(), ''x'', ''walk'', now(), 819, 580,
    ''cancelled'', now())', pg_temp.uid(1)), 'invalid_event');
end $$;

-- ── 10. Create rate limit: 10 new events per organizer per 24 hours ───────
insert into public.events (organizer_id, request_id, title, activity, starts_at, cell_lat, cell_lon)
  select 'e7e7e7e7-0000-4000-8000-000000000001', gen_random_uuid(), 'Dolgu ' || i, 'sport',
         now() + interval '2 days', 819, 580
  from generate_series(1, 10 - (select count(*)::int from public.events
                                  where organizer_id = 'e7e7e7e7-0000-4000-8000-000000000001')) i;
set local role authenticated;
do $$
begin
  perform pg_temp.act(1);
  perform pg_temp.expect('select pg_temp.mk(gen_random_uuid(), ''x'')', 'rate_limited');
  if pg_temp.mk('e7e7e7e7-1111-4000-8000-000000000001', 'Moda sahil yürüyüşü')
     is distinct from current_setting('test.e')::uuid then
    raise exception 'FAIL create retry blocked by rate limit';
  end if;
end $$;
reset role;

-- ── 11. Organizer no longer eligible: their events vanish for others ──────
do $$
declare d date := (public.nearby_today() - interval '10 years')::date;
begin
  update public.profile_private set birth_year = extract(year from d), birth_date = d
    where user_id = 'e7e7e7e7-0000-4000-8000-000000000003';
end $$;
set local role authenticated;
do $$
declare e4 constant uuid := current_setting('test.e4')::uuid;
begin
  perform pg_temp.act(2);
  if pg_temp.listed(e4, 820, 581) or pg_temp.listed(e4, null, null) then
    raise exception 'FAIL ineligible organizer''s event listed';
  end if;
  perform pg_temp.expect(format('select public.join_event(%L)', e4), 'unavailable');
  perform pg_temp.act(3);
  perform pg_temp.expect('select * from public.list_events(null, null)', 'age_restricted');
  -- Owner actions without the gate still work.
  if public.cancel_event(e4) <> 'cancelled' then raise exception 'FAIL ineligible owner cannot cancel'; end if;
end $$;
reset role;

-- ── 12. Account deletion ──────────────────────────────────────────────────
delete from auth.users where id = 'e7e7e7e7-0000-4000-8000-000000000003';
delete from auth.users where id = 'e7e7e7e7-0000-4000-8000-000000000001';
do $$
begin
  if exists (select 1 from public.events where organizer_id in
       ('e7e7e7e7-0000-4000-8000-000000000001', 'e7e7e7e7-0000-4000-8000-000000000003')) then
    raise exception 'FAIL events survive organizer deletion';
  end if;
  if exists (select 1 from public.event_attendees where event_id in
       (current_setting('test.e4')::uuid, current_setting('test.e3')::uuid)) then
    raise exception 'FAIL memberships survive event deletion';
  end if;
  if not exists (select 1 from public.event_reports
       where organizer_id = 'e7e7e7e7-0000-4000-8000-000000000001'
         and event_id = current_setting('test.e3')::uuid) then
    raise exception 'FAIL moderation case lost with the account';
  end if;
  if not exists (select 1 from public.events where id = current_setting('test.e2')::uuid) then
    raise exception 'FAIL deletion removed another organizer''s event';
  end if;
end $$;

do $$ begin raise notice 'ALL EVENT CHECKS PASSED'; end $$;
rollback;
