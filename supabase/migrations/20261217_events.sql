-- Crushdot: adult events (Keşfet → Etkinlikler).
-- Tests: supabase/tests/20261217_events.sql and
--        supabase/tests/20261217_events_safety.sql. Not deployed by this change.
--
-- An adult account creates an event with a title, an activity, a start time
-- and an approximate area. Other adults in or next to that area list it,
-- join, withdraw and report it. Only the organizer can cancel it.
--
-- Privacy
--   * The area is the 0.05° grid cell from 20261207_nearby.sql (cell_lat,
--     cell_lon). The phone never sends a coordinate. An optional short
--     place label ("Moda Sahili") is the organizer's public meeting point.
--   * Listing by area only works for the caller's own saved, fresh
--     nearby_presence cell (set_nearby_area: opt-in, max 12 moves per UTC
--     day). Any other cell, or no saved cell, lists only the caller's own and
--     joined events, so the grid can't be scanned by changing the argument.
--   * Results never contain another account's id. The one exception is the
--     organizer of an event who is already an accepted, eligible friend
--     (direct_message_edge), so the client can open the existing chat.
--     Joining an event never grants messaging.
--   * Attendees are only a count; no attendee identity is returned.
--
-- Eligibility (re-checked on every call; same predicates as nearby/messages)
--   * caller: require_real_account(), not banned (nearby_account_ok),
--     is_adult() from the private birth date;
--   * organizer of a listed or joined event: nearby_account_ok + is_adult;
--   * no block either way and same review cohort: nearby_blocked().
--   Withdraw and cancel need only a signed-in owner, so leaving never fails
--   on a gate. Report needs an eligible caller but works after a block or a
--   cancellation.
--
-- Safety
--   Reporting an event has the same pair effect as relationship_report /
--   nearby_report (apply_relationship_safety), under social_pair_lock: the
--   reporter blocks the organizer, and any friendship between the two is
--   hidden_by_safety and removed (which also stops queued DM pushes, since
--   prepare_dm_push re-checks both). Nothing else changes for anyone else:
--   no moderation_reports row (event_reports is the case), other attendees
--   keep their membership.
--
-- Clients have no table privileges; the RPCs below are the only way in.
--
-- Errors
--   not_signed_in | not_real_account | age_restricted   caller gate
--   invalid_event       bad create input (incl. start not in (now, now+60d])
--   invalid_request_id  request id reused with a different payload
--   invalid_area        list with only one cell coordinate / out of range
--   invalid_reason      report reason outside the list
--   unavailable         unknown, cancelled, started, blocked, reported or
--                       ineligible event (no existence probing)
--   own_event           organizer joining or reporting their own event
--   not_allowed         cancelling an event the caller doesn't organize
--   rate_limited        > 10 creates or > 20 reports per 24 h
--
-- Lock order: per-account advisory lock → social_pair_lock → events row.
-- report_event: report lock → social_pair_lock. join_event: social_pair_lock
-- → events row. Safety actions (apply_relationship_safety) take
-- social_pair_lock too, so a block and a join can't interleave.

-- ── Tables ────────────────────────────────────────────────────────────────
create table public.events (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.profiles (id) on delete cascade,
  -- Client-generated idempotency key, unique per organizer.
  request_id uuid not null,
  title text not null
    check (char_length(title) between 1 and 80 and title ~ '[^[:space:]]' and title !~ '[[:cntrl:]]'),
  activity text not null
    check (activity in ('walk', 'coffee', 'concert', 'exhibition', 'sport', 'board-games')),
  starts_at timestamptz not null check (isfinite(starts_at)),
  cell_lat integer not null check (cell_lat between -1800 and 1799),
  cell_lon integer not null check (cell_lon between -3600 and 3599),
  place_label text
    check (place_label is null or (char_length(place_label) between 1 and 60
           and place_label ~ '[^[:space:]]' and place_label !~ '[[:cntrl:]]')),
  status text not null default 'open' check (status in ('open', 'cancelled')),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  unique (organizer_id, request_id),
  check ((status = 'cancelled') = (cancelled_at is not null))
);
create index events_open_area on public.events (cell_lat, cell_lon, starts_at) where status = 'open';
create index events_organizer on public.events (organizer_id, created_at desc);

create table public.event_attendees (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index event_attendees_user on public.event_attendees (user_id);

-- Reports survive account and event deletion so moderation can finish a
-- case; organizer and title are snapshots, deliberately without FKs.
create table public.event_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null,
  event_id uuid not null,
  organizer_id uuid not null,
  event_title text not null,
  reason text not null check (reason in ('harassment', 'fake', 'unsafe', 'underage', 'other')),
  status text not null default 'open' check (status in ('open', 'reviewed', 'closed')),
  created_at timestamptz not null default now(),
  unique (reporter_id, event_id),
  check (reporter_id <> organizer_id)
);
create index event_reports_open on public.event_reports (created_at) where status = 'open';
create index event_reports_reporter on public.event_reports (reporter_id, created_at);

alter table public.events enable row level security;
alter table public.event_attendees enable row level security;
alter table public.event_reports enable row level security;
revoke all on public.events, public.event_attendees, public.event_reports
  from public, anon, authenticated;
-- No policies. Moderation (service_role) reads everything, closes reports
-- and can take an event down; nothing else.
revoke all on public.events, public.event_attendees, public.event_reports from service_role;
grant select on public.events, public.event_attendees, public.event_reports to service_role;
grant update (status, cancelled_at) on public.events to service_role;
grant update (status) on public.event_reports to service_role;

-- Defense in depth; only the RPCs (and moderation) write.
--   insert as open; open → cancelled once; event fields fixed at insert.
create function public.events_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'open' or new.cancelled_at is not null then
      raise exception 'invalid_event';
    end if;
    return new;
  end if;
  if (new.id, new.organizer_id, new.request_id, new.title, new.activity, new.starts_at,
      new.cell_lat, new.cell_lon, new.place_label, new.created_at)
     is distinct from
     (old.id, old.organizer_id, old.request_id, old.title, old.activity, old.starts_at,
      old.cell_lat, old.cell_lon, old.place_label, old.created_at) then
    raise exception 'event_immutable';
  end if;
  if new.status <> old.status and not (old.status = 'open' and new.status = 'cancelled') then
    raise exception 'invalid_event_transition';
  end if;
  if old.status = 'cancelled' and new.cancelled_at is distinct from old.cancelled_at then
    raise exception 'event_immutable';
  end if;
  return new;
end $$;
revoke all on function public.events_guard() from public, anon, authenticated;
create trigger events_guard before insert or update on public.events
  for each row execute function public.events_guard();

-- ── Helpers (server-internal) ─────────────────────────────────────────────
-- Caller gate. Returns auth.uid() or raises.
create function public.event_viewer() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public.require_real_account();
begin
  if not public.nearby_account_ok(me) then raise exception 'not_real_account'; end if;
  if not public.is_adult(me) then raise exception 'age_restricted'; end if;
  return me;
end $$;

-- Another account may appear as organizer / count as attendee.
create function public.event_person_ok(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.nearby_account_ok(uid) and public.is_adult(uid)
$$;

-- Collapse whitespace; blank → null.
create function public.event_normalize(t text) returns text
language sql immutable set search_path = '' as $$
  select nullif(btrim(regexp_replace(coalesce(t, ''), '[[:space:]]+', ' ', 'g')), '')
$$;

revoke all on function public.event_viewer(), public.event_person_ok(uuid),
  public.event_normalize(text) from public, anon, authenticated;

-- ── create_event ──────────────────────────────────────────────────────────
-- Idempotent per (organizer, request_id): a retry with the same normalized
-- payload returns the original id (even after cancellation); a different
-- payload is rejected. At most 10 new events per organizer per 24 hours.
create function public.create_event(p_request_id uuid, p_title text, p_activity text,
  p_starts_at timestamptz, p_lat_cell integer, p_lon_cell integer, p_place_label text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.event_viewer();
  norm_title text := public.event_normalize(p_title);
  norm_place text := public.event_normalize(p_place_label);
  ev public.events%rowtype;
  new_id uuid;
begin
  if p_request_id is null
     or norm_title is null or char_length(norm_title) > 80 or norm_title ~ '[[:cntrl:]]'
     or p_activity is null
     or p_activity not in ('walk', 'coffee', 'concert', 'exhibition', 'sport', 'board-games')
     or p_starts_at is null or not isfinite(p_starts_at)
     or p_lat_cell is null or p_lon_cell is null
     or p_lat_cell not between -1800 and 1799 or p_lon_cell not between -3600 and 3599
     or (norm_place is not null and (char_length(norm_place) > 60 or norm_place ~ '[[:cntrl:]]'))
  then raise exception 'invalid_event'; end if;

  -- Serializes this organizer's request ids and rate limit.
  perform pg_advisory_xact_lock(hashtextextended('crushdot.event_create:' || me::text, 0));

  select * into ev from public.events e
    where e.organizer_id = me and e.request_id = p_request_id;
  if found then
    if (ev.title, ev.activity, ev.starts_at, ev.cell_lat, ev.cell_lon, ev.place_label)
       is distinct from (norm_title, p_activity, p_starts_at, p_lat_cell, p_lon_cell, norm_place) then
      raise exception 'invalid_request_id';
    end if;
    return ev.id;
  end if;

  -- Only new events need a plausible time; a retry above stays valid later.
  if p_starts_at <= now() or p_starts_at > now() + interval '60 days' then
    raise exception 'invalid_event';
  end if;
  if (select count(*) from public.events e
        where e.organizer_id = me and e.created_at > now() - interval '1 day') >= 10 then
    raise exception 'rate_limited';
  end if;

  insert into public.events
    (organizer_id, request_id, title, activity, starts_at, cell_lat, cell_lon, place_label)
    values (me, p_request_id, norm_title, p_activity, p_starts_at, p_lat_cell, p_lon_cell, norm_place)
    returning id into new_id;
  return new_id;
end $$;

-- ── list_events ───────────────────────────────────────────────────────────
-- Open events that started at most 2 hours ago, from
--   * the caller's own events (any area),
--   * events the caller joined (any area, so a reopened app shows them),
--   * the given cell and its 8 neighbours, but only when the given cell is
--     the caller's own saved nearby_presence cell, updated in the last 3
--     days (the same freshness nearby_people uses). Both args null, no saved
--     cell, a stale cell or any other cell → no area rows, no error.
-- Others' events also need an eligible, unblocked organizer and no report
-- from the caller. Cancelled events disappear for everyone. Max 100 rows.
create function public.list_events(p_lat_cell integer, p_lon_cell integer)
returns table(id uuid, title text, activity text, starts_at timestamptz,
  cell_lat integer, cell_lon integer, place_label text,
  organizer_name text, organizer_avatar jsonb, organizer_friend_id uuid,
  is_mine boolean, joined boolean, attendee_count integer)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  me uuid := public.event_viewer();
  area_lat integer;
  area_lon integer;
begin
  if (p_lat_cell is null) <> (p_lon_cell is null)
     or p_lat_cell not between -1800 and 1799 or p_lon_cell not between -3600 and 3599 then
    raise exception 'invalid_area';
  end if;

  -- The argument only selects; the server's saved cell authorizes. Moving
  -- that cell goes through set_nearby_area and its daily move limit.
  if p_lat_cell is not null then
    select np.cell_lat, np.cell_lon into area_lat, area_lon
      from public.nearby_presence np
      where np.user_id = me
        and np.cell_lat = p_lat_cell and np.cell_lon = p_lon_cell
        and np.updated_at > now() - interval '3 days';
  end if;

  return query
  select e.id, e.title, e.activity, e.starts_at, e.cell_lat, e.cell_lon, e.place_label,
    left(btrim(p.display_name), 40),
    public.nearby_avatar(p.avatar),
    case when e.organizer_id <> me and public.direct_message_edge(e.organizer_id) is not null
         then e.organizer_id end,
    e.organizer_id = me,
    exists (select 1 from public.event_attendees a where a.event_id = e.id and a.user_id = me),
    (select count(*)::int from public.event_attendees a
       where a.event_id = e.id and public.event_person_ok(a.user_id))
  from public.events e
  join public.profiles p on p.id = e.organizer_id
  where e.status = 'open'
    and e.starts_at > now() - interval '2 hours'
    and (e.organizer_id = me
      or ((exists (select 1 from public.event_attendees a
                   where a.event_id = e.id and a.user_id = me)
           or (area_lat is not null
               and e.cell_lat between area_lat - 1 and area_lat + 1
               and public.nearby_adjacent(area_lat, area_lon, e.cell_lat, e.cell_lon)))
          and public.event_person_ok(e.organizer_id)
          and not public.nearby_blocked(me, e.organizer_id)
          and not exists (select 1 from public.event_reports r
                          where r.reporter_id = me and r.event_id = e.id)))
  order by e.starts_at, e.id
  limit 100;
end $$;

-- ── join_event ────────────────────────────────────────────────────────────
-- Idempotent: joining twice keeps one membership. New joins only before the
-- start; a retry for an existing membership still answers 'joined'.
create function public.join_event(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.event_viewer();
  org uuid;
  ev public.events%rowtype;
begin
  select e.organizer_id into org from public.events e where e.id = p_id;
  if org is null then raise exception 'unavailable'; end if;
  if org = me then raise exception 'own_event'; end if;

  perform public.social_pair_lock(me, org);
  -- FOR SHARE waits for a concurrent cancel and then sees its result.
  select * into ev from public.events e where e.id = p_id for share;
  if not found or ev.status <> 'open'
     or not public.event_person_ok(org) or public.nearby_blocked(me, org)
     or exists (select 1 from public.event_reports r where r.reporter_id = me and r.event_id = p_id)
  then raise exception 'unavailable'; end if;

  if exists (select 1 from public.event_attendees a where a.event_id = p_id and a.user_id = me) then
    return 'joined';
  end if;
  if ev.starts_at <= now() then raise exception 'unavailable'; end if;

  insert into public.event_attendees (event_id, user_id) values (p_id, me)
    on conflict do nothing;
  return 'joined';
end $$;

-- ── withdraw_event ────────────────────────────────────────────────────────
-- Always allowed for a signed-in caller; unknown ids are a silent no-op.
create function public.withdraw_event(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  delete from public.event_attendees a where a.event_id = p_id and a.user_id = me;
  return 'withdrawn';
end $$;

-- ── cancel_event ──────────────────────────────────────────────────────────
-- Organizer only, whatever their current eligibility. Repeating is a no-op.
create function public.cancel_event(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  ev public.events%rowtype;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into ev from public.events e
    where e.id = p_id and e.organizer_id = me for update;
  if not found then raise exception 'not_allowed'; end if;
  if ev.status = 'cancelled' then return 'cancelled'; end if;
  update public.events e set status = 'cancelled', cancelled_at = now() where e.id = p_id;
  return 'cancelled';
end $$;

-- ── report_event ──────────────────────────────────────────────────────────
-- Enters the moderation queue. A retry keeps the original reason. Works for
-- cancelled events and after a block. The reporter's membership ends and
-- the event is hidden from them. At most 20 new reports per 24 hours.
-- Like relationship_report, the reporter also blocks the organizer and any
-- friendship between the two is hidden and removed; only this pair changes.
create function public.report_event(p_id uuid, p_reason text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.event_viewer();
  ev public.events%rowtype;
begin
  if p_reason is null or p_reason not in ('harassment', 'fake', 'unsafe', 'underage', 'other') then
    raise exception 'invalid_reason';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('crushdot.event_report:' || me::text, 0));

  select * into ev from public.events e where e.id = p_id;
  if not found then raise exception 'unavailable'; end if;
  if ev.organizer_id = me then raise exception 'own_event'; end if;

  -- Same lock as apply_relationship_safety, join_event and friend requests:
  -- a concurrent join or request for this pair sees the block afterwards.
  -- organizer_id is immutable (events_guard), so reading it unlocked is safe.
  perform public.social_pair_lock(me, ev.organizer_id);

  if not exists (select 1 from public.event_reports r
                 where r.reporter_id = me and r.event_id = p_id) then
    if (select count(*) from public.event_reports r
          where r.reporter_id = me and r.created_at > now() - interval '1 day') >= 20 then
      raise exception 'rate_limited';
    end if;
    insert into public.event_reports (reporter_id, event_id, organizer_id, event_title, reason)
      values (me, p_id, ev.organizer_id, ev.title, p_reason)
      on conflict (reporter_id, event_id) do nothing;
  end if;

  -- Pair safety, as in apply_relationship_safety (20261208_nearby_safety).
  if exists (select 1 from public.profiles p where p.id = ev.organizer_id) then
    insert into public.blocks (blocker_id, blocked_id) values (me, ev.organizer_id)
      on conflict do nothing;
  end if;
  update public.friendships f set hidden_by_safety = true
    where least(f.requester_id, f.addressee_id) = least(me, ev.organizer_id)
      and greatest(f.requester_id, f.addressee_id) = greatest(me, ev.organizer_id)
      and not f.hidden_by_safety;
  update public.friendships f set status = 'removed', responded_at = now()
    where least(f.requester_id, f.addressee_id) = least(me, ev.organizer_id)
      and greatest(f.requester_id, f.addressee_id) = greatest(me, ev.organizer_id)
      and f.status in ('accepted', 'pending');

  delete from public.event_attendees a where a.event_id = p_id and a.user_id = me;
  return 'reported';
end $$;

revoke all on function
  public.create_event(uuid, text, text, timestamptz, integer, integer, text),
  public.list_events(integer, integer),
  public.join_event(uuid),
  public.withdraw_event(uuid),
  public.cancel_event(uuid),
  public.report_event(uuid, text)
  from public, anon;
grant execute on function
  public.create_event(uuid, text, text, timestamptz, integer, integer, text),
  public.list_events(integer, integer),
  public.join_event(uuid),
  public.withdraw_event(uuid),
  public.cancel_event(uuid),
  public.report_event(uuid, text)
  to authenticated;
