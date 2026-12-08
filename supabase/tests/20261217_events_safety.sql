-- Safety regressions for 20261217_events.sql (review blockers):
--   A. list_events lists an area only for the caller's own saved, fresh
--      nearby_presence cell; own and joined events survive any area.
--   B. report_event applies the same pair safety as relationship_report:
--      block organizer, hide + remove the friendship, stop queued DM pushes,
--      and changes nothing for anyone else.
-- Base behaviour lives in supabase/tests/20261217_events.sql.
--
-- Same rules as the other files here: ONE transaction ending in ROLLBACK,
-- throwaway test UUIDs, no personal data. Run as a whole in the Supabase SQL
-- Editor (or psql as postgres) on a local/branch database. Any failed check
-- aborts with "FAIL …"; success ends with the notice
-- "ALL EVENT SAFETY CHECKS PASSED" before the rollback. The DM wake trigger
-- is disabled inside the transaction, so nothing is sent over the network.
--
-- Accounts (all adult, real): 1 organizer, 2 reporter (friend of 1),
-- 3 bystander (friend of 1 and 2, attends the reported event), 4 area
-- scanner, 5 second organizer (pending request to 2).
-- Cells: Moda (819, 580); neighbour (820, 581); far (800, 560).

begin;

create temporary table fixture (n int primary key, uid uuid not null);
insert into fixture values
  (1, 'e8e8e8e8-0000-4000-8000-000000000001'),
  (2, 'e8e8e8e8-0000-4000-8000-000000000002'),
  (3, 'e8e8e8e8-0000-4000-8000-000000000003'),
  (4, 'e8e8e8e8-0000-4000-8000-000000000004'),
  (5, 'e8e8e8e8-0000-4000-8000-000000000005');
grant select on fixture to authenticated;

insert into auth.users (id, aud, role, is_anonymous)
  select uid, 'authenticated', 'authenticated', false from fixture;
insert into auth.identities (user_id, provider, provider_id, identity_data)
  select uid, 'apple', uid::text, '{}'::jsonb from fixture;
update public.profile_private set birth_year = 1990, birth_date = '1990-01-01'
  where user_id in (select uid from fixture);
update public.profiles p set display_name = 'Test ' || f.n
  from fixture f where p.id = f.uid;

create function pg_temp.uid(k int) returns uuid language sql stable as
  $$ select f.uid from fixture f where f.n = k $$;
create function pg_temp.ev(k int) returns uuid language sql immutable as
  $$ select ('e8e8e8e8-eeee-4000-8000-' || lpad(k::text, 12, '0'))::uuid $$;

create function pg_temp.act(k int) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', f.uid, 'role', 'authenticated', 'is_anonymous', false)::text, true)
  from fixture f where f.n = k
$$;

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

create function pg_temp.listed(e uuid, lat int default null, lon int default null)
returns boolean language sql as $$
  select exists (select 1 from public.list_events(lat, lon) l where l.id = e)
$$;

-- Events (fixed ids). 1 Moda/org 1; 2 far/org 5; 3 far/org 5, 4 joined;
-- 4 far/org 4 (own); 5 Moda/org 1, reported later, 2 and 3 attend;
-- 6 Moda/org 1, never reported.
insert into public.events (id, organizer_id, request_id, title, activity, starts_at, cell_lat, cell_lon)
  select pg_temp.ev(k), pg_temp.uid(o), gen_random_uuid(), t, 'walk', now() + interval '1 day', la, lo
  from (values (1, 1, 'Moda yürüyüşü', 819, 580), (2, 5, 'Uzak kahve', 800, 560),
               (3, 5, 'Katıldığım', 800, 560),     (4, 4, 'Benim', 800, 560),
               (5, 1, 'Rapor edilecek', 819, 580), (6, 1, 'Diğer etkinlik', 819, 580))
       as v(k, o, t, la, lo);
insert into public.event_attendees (event_id, user_id) values
  (pg_temp.ev(3), pg_temp.uid(4)),
  (pg_temp.ev(5), pg_temp.uid(2)),
  (pg_temp.ev(5), pg_temp.uid(3));

-- ── A. Area is authorized by the caller's saved nearby cell ───────────────
set local role authenticated;
do $$
begin
  perform pg_temp.act(4);
  -- No saved cell: any area argument lists only own + joined.
  if pg_temp.listed(pg_temp.ev(1), 819, 580) then raise exception 'FAIL unsaved area listed'; end if;
  if pg_temp.listed(pg_temp.ev(2), 800, 560) then raise exception 'FAIL unsaved far area listed'; end if;
  if not pg_temp.listed(pg_temp.ev(3), 819, 580) or not pg_temp.listed(pg_temp.ev(3))
     or not pg_temp.listed(pg_temp.ev(4), 819, 580) or not pg_temp.listed(pg_temp.ev(4)) then
    raise exception 'FAIL own/joined lost without a saved area';
  end if;
  perform pg_temp.expect('select * from public.list_events(819, null)', 'invalid_area');

  -- Saved (820, 581): its neighbourhood lists, other cells don't, even adjacent ones.
  if public.set_nearby_area(820, 581) ->> 'ok' <> 'true' then raise exception 'FAIL set area'; end if;
  if not pg_temp.listed(pg_temp.ev(1), 820, 581) then raise exception 'FAIL saved area not listed'; end if;
  if pg_temp.listed(pg_temp.ev(1), 819, 580) then raise exception 'FAIL unsaved adjacent cell listed'; end if;
  if pg_temp.listed(pg_temp.ev(2), 800, 560) then raise exception 'FAIL unsaved far cell listed'; end if;
  if pg_temp.listed(pg_temp.ev(1)) then raise exception 'FAIL null area listed area events'; end if;
  if not pg_temp.listed(pg_temp.ev(3), 800, 560) or not pg_temp.listed(pg_temp.ev(4), 800, 560) then
    raise exception 'FAIL own/joined lost on area mismatch';
  end if;

  -- Moving the saved cell moves the listing.
  perform public.set_nearby_area(800, 560);
  if not pg_temp.listed(pg_temp.ev(2), 800, 560) then raise exception 'FAIL moved area not listed'; end if;
  if pg_temp.listed(pg_temp.ev(1), 820, 581) then raise exception 'FAIL old area still listed'; end if;
end $$;
reset role;

-- Move budget used up: a new cell can't be saved, so it can't be listed.
update public.nearby_presence set moves = 12, moves_day = public.nearby_today()
  where user_id = 'e8e8e8e8-0000-4000-8000-000000000004';
set local role authenticated;
do $$
begin
  perform pg_temp.act(4);
  if public.set_nearby_area(819, 580) ->> 'error' is distinct from 'rate_limited' then
    raise exception 'FAIL move throttle';
  end if;
  if pg_temp.listed(pg_temp.ev(1), 819, 580) then raise exception 'FAIL throttled cell listed'; end if;
  if not pg_temp.listed(pg_temp.ev(2), 800, 560) then raise exception 'FAIL throttle lost saved area'; end if;
end $$;
reset role;

-- Stale cell (older than 3 days, as nearby_people): no area rows.
update public.nearby_presence set updated_at = now() - interval '4 days'
  where user_id = 'e8e8e8e8-0000-4000-8000-000000000004';
set local role authenticated;
do $$
begin
  perform pg_temp.act(4);
  if pg_temp.listed(pg_temp.ev(2), 800, 560) then raise exception 'FAIL stale area listed'; end if;
  if not pg_temp.listed(pg_temp.ev(3), 800, 560) or not pg_temp.listed(pg_temp.ev(4), 800, 560) then
    raise exception 'FAIL own/joined lost with stale area';
  end if;
  -- Fresh again, then switched off: no area rows, own/joined stay.
  perform public.set_nearby_area(800, 560);
  if not pg_temp.listed(pg_temp.ev(2), 800, 560) then raise exception 'FAIL refreshed area not listed'; end if;
  perform public.leave_nearby();
  if pg_temp.listed(pg_temp.ev(2), 800, 560) then raise exception 'FAIL area listed after leave_nearby'; end if;
  if not pg_temp.listed(pg_temp.ev(3)) or not pg_temp.listed(pg_temp.ev(4)) then
    raise exception 'FAIL own/joined lost after leave_nearby';
  end if;
end $$;
reset role;

-- ── B. Report = pair safety, nothing else ─────────────────────────────────
-- Relationships: 1–2, 1–3, 2–3 accepted; 5→2 pending.
insert into public.friendships (requester_id, addressee_id, status)
  select pg_temp.uid(a), pg_temp.uid(b), s
  from (values (1, 2, 'accepted'), (1, 3, 'accepted'), (2, 3, 'accepted'), (5, 2, 'pending'))
       as v(a, b, s);
insert into public.nearby_presence (user_id, cell_lat, cell_lon, moves_day, moves)
  select pg_temp.uid(k), 819, 580, public.nearby_today(), 1 from generate_series(2, 3) k;

-- One queued DM push from 1 to 2 and one from 1 to 3 (no network: the wake
-- trigger is off for this transaction only).
alter table public.dm_push_outbox disable trigger immediate_dm_dispatch;
insert into public.dm_push_installations (id, generation) values
  ('e8e8e8e8-dddd-4000-8000-000000000002', 1), ('e8e8e8e8-dddd-4000-8000-000000000003', 1);
insert into public.dm_push_devices (user_id, installation_id, token, environment, topic)
  select pg_temp.uid(k), ('e8e8e8e8-dddd-4000-8000-00000000000' || k)::uuid,
         repeat(lpad(k::text, 2, '0'), 32), 'sandbox', 'com.arifbeyler.dayframe'
  from generate_series(2, 3) k;
insert into public.direct_messages (friendship_id, sender_id, client_id, body)
  select f.id, pg_temp.uid(1), gen_random_uuid(), 'Merhaba'
  from public.friendships f
  where f.requester_id = pg_temp.uid(1) and f.addressee_id in (pg_temp.uid(2), pg_temp.uid(3));
update public.dm_push_outbox set status = 'sending', lease_id = gen_random_uuid(),
    available_at = now() + interval '3 minutes'
  where recipient_id in ('e8e8e8e8-0000-4000-8000-000000000002', 'e8e8e8e8-0000-4000-8000-000000000003');

-- The leased fixture job only; later DMs in this test queue new pending jobs.
create function pg_temp.push_ready(k int) returns boolean language sql as $$
  select public.prepare_dm_push(j.id, j.lease_id) is not null
  from public.dm_push_outbox j where j.recipient_id = pg_temp.uid(k) and j.status = 'sending'
$$;
create function pg_temp.edge(a int, b int) returns public.friendships language sql as $$
  select f.* from public.friendships f
  where least(f.requester_id, f.addressee_id) = least(pg_temp.uid(a), pg_temp.uid(b))
    and greatest(f.requester_id, f.addressee_id) = greatest(pg_temp.uid(a), pg_temp.uid(b))
$$;

do $$
begin
  if pg_temp.push_ready(2) is not true or pg_temp.push_ready(3) is not true then
    raise exception 'FAIL fixture pushes not deliverable before the report';
  end if;
end $$;

set local role authenticated;
do $$
begin
  perform pg_temp.act(2);
  if (select l.organizer_friend_id from public.list_events(819, 580) l where l.id = pg_temp.ev(6))
     is distinct from pg_temp.uid(1) then
    raise exception 'FAIL fixture: friend organizer not visible before report';
  end if;
  if public.report_event(pg_temp.ev(5), 'unsafe') <> 'reported'
     or public.report_event(pg_temp.ev(5), 'other') <> 'reported' then
    raise exception 'FAIL report did not answer reported';
  end if;

  -- All of the organizer's events are gone for the reporter, not only this one.
  if pg_temp.listed(pg_temp.ev(5), 819, 580) or pg_temp.listed(pg_temp.ev(6), 819, 580)
     or pg_temp.listed(pg_temp.ev(1), 819, 580) then
    raise exception 'FAIL blocked organizer''s events still listed to reporter';
  end if;
  perform pg_temp.expect(format('select public.join_event(%L)', pg_temp.ev(6)), 'unavailable');
  -- The chat is closed too.
  perform pg_temp.expect(format('select public.send_direct_message(%L, gen_random_uuid(), ''x'')',
    pg_temp.uid(1)), 'unavailable');
  -- Unrelated relationship of the reporter still works.
  perform public.send_direct_message(pg_temp.uid(3), gen_random_uuid(), 'Selam');

  -- Bystander: still friends with the organizer, still attending, count drops by one.
  perform pg_temp.act(3);
  if not exists (select 1 from public.list_events(819, 580) l
                 where l.id = pg_temp.ev(5) and l.joined and l.attendee_count = 1
                   and l.organizer_friend_id = pg_temp.uid(1)) then
    raise exception 'FAIL bystander''s view changed by someone else''s report';
  end if;
  perform public.send_direct_message(pg_temp.uid(1), gen_random_uuid(), 'Selam');

  -- Organizer: event stays open, own list intact.
  perform pg_temp.act(1);
  if not exists (select 1 from public.list_events(null, null) l
                 where l.id = pg_temp.ev(5) and l.is_mine and l.attendee_count = 1) then
    raise exception 'FAIL organizer''s event changed by report';
  end if;
  perform pg_temp.expect(format('select public.send_direct_message(%L, gen_random_uuid(), ''x'')',
    pg_temp.uid(2)), 'unavailable');
end $$;
reset role;

do $$
declare f public.friendships;
begin
  -- Exactly one block, reporter → organizer.
  if (select count(*) from public.blocks
        where blocker_id in (select uid from fixture) or blocked_id in (select uid from fixture)) <> 1
     or not exists (select 1 from public.blocks
        where blocker_id = pg_temp.uid(2) and blocked_id = pg_temp.uid(1)) then
    raise exception 'FAIL report did not create exactly the reporter→organizer block';
  end if;
  f := pg_temp.edge(1, 2);
  if not f.hidden_by_safety or f.status <> 'removed' then
    raise exception 'FAIL reported pair friendship not hidden/removed: %', row_to_json(f);
  end if;
  f := pg_temp.edge(1, 3);
  if f.hidden_by_safety or f.status <> 'accepted' then raise exception 'FAIL bystander friendship changed'; end if;
  f := pg_temp.edge(2, 3);
  if f.hidden_by_safety or f.status <> 'accepted' then raise exception 'FAIL reporter''s other friendship changed'; end if;
  f := pg_temp.edge(2, 5);
  if f.hidden_by_safety or f.status <> 'pending' then raise exception 'FAIL unrelated pending request changed'; end if;

  -- Queued push to the reporter is dropped at dispatch; the bystander's isn't.
  if pg_temp.push_ready(2) is not false then raise exception 'FAIL push to reporter still deliverable'; end if;
  if pg_temp.push_ready(3) is not true then raise exception 'FAIL bystander push suppressed'; end if;

  -- One case, original reason; no relationship report filed; reporter left only this event.
  if (select count(*) from public.event_reports where reporter_id = pg_temp.uid(2)) <> 1
     or not exists (select 1 from public.event_reports where reporter_id = pg_temp.uid(2)
                    and event_id = pg_temp.ev(5) and reason = 'unsafe') then
    raise exception 'FAIL report case wrong';
  end if;
  if exists (select 1 from public.moderation_reports where reporter_id in (select uid from fixture)) then
    raise exception 'FAIL event report filed a relationship report';
  end if;
  if exists (select 1 from public.event_attendees where event_id = pg_temp.ev(5) and user_id = pg_temp.uid(2))
     or not exists (select 1 from public.event_attendees where event_id = pg_temp.ev(5) and user_id = pg_temp.uid(3))
     or not exists (select 1 from public.event_attendees where event_id = pg_temp.ev(3) and user_id = pg_temp.uid(4)) then
    raise exception 'FAIL report changed someone else''s membership';
  end if;
  if (select status from public.events where id = pg_temp.ev(5)) <> 'open' then
    raise exception 'FAIL report changed the event';
  end if;
end $$;

-- Pending request: reporting its sender's event removes and hides it.
set local role authenticated;
do $$
begin
  perform pg_temp.act(2);
  if public.report_event(pg_temp.ev(2), 'fake') <> 'reported' then raise exception 'FAIL second report'; end if;
  -- Someone attending another of that organizer's events is untouched.
  perform pg_temp.act(4);
  if not pg_temp.listed(pg_temp.ev(3)) then raise exception 'FAIL third party lost a joined event'; end if;
end $$;
reset role;

do $$
declare f public.friendships := pg_temp.edge(2, 5);
begin
  if not f.hidden_by_safety or f.status <> 'removed' then
    raise exception 'FAIL pending request not hidden/removed: %', row_to_json(f);
  end if;
  if not exists (select 1 from public.blocks where blocker_id = pg_temp.uid(2) and blocked_id = pg_temp.uid(5))
     or exists (select 1 from public.blocks where pg_temp.uid(4) in (blocker_id, blocked_id)) then
    raise exception 'FAIL second report blocks wrong';
  end if;
end $$;

do $$ begin raise notice 'ALL EVENT SAFETY CHECKS PASSED'; end $$;
rollback;
