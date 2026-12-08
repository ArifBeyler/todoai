-- Crushdot: opt-in "Yakındakiler" (nearby people) on the map.
--
-- Privacy model
--   * The phone never sends coordinates. It sends only a grid cell index
--     (lat_cell, lon_cell) on a 0.05° grid (~5.5 km north–south, ~4 km
--     east–west at Istanbul). The cell is the "approximate area"; the map
--     draws the area, never a point.
--   * Visibility is an explicit opt-in: a cell is stored only after the user
--     turns the switch on. Turning it off clears the cell on the server
--     (leave_nearby). The row itself stays so the area-change throttle can't
--     be reset by toggling.
--   * Nothing here is readable from the client: all tables have RLS on, no
--     policies and no grants. Three SECURITY DEFINER RPCs are the only way in.
--   * Results carry no user id, handle, city, bio, birth year, country or
--     photo: an opaque per-day token, the display name, three avatar colour
--     integers (validated; any other avatar content, e.g. face pixels or URLs,
--     is dropped) and the area cell.
--
-- Eligibility (checked fresh on every call, for viewer and every candidate)
--   * signed in, non-anonymous, verified sign-in method (same rule as
--     require_real_account() in 20261205), not banned;
--   * adult, conservatively: birth_year < current UTC year - 18 (unknown age
--     is not adult);
--   * opted in with an area updated in the last 3 days;
--   * candidate's area is the viewer's cell or one of its 8 neighbours;
--   * no block either way, if public.blocks exists (it does not yet; see
--     nearby_blocked). If it exists with an unexpected shape, fail closed.
--
-- Daily cap
--   * At most 5 unique people are ever revealed to a viewer per UTC day
--     (nearby_reveals ledger). Repeating the call returns the same people
--     (if still eligible) without using new slots. People who opt out, age
--     out, block, move away or delete their account simply disappear; their
--     slot is NOT refilled. The ledger has no FK to the target, so an account
--     deletion can't free a slot either.
--   * The viewer must be visible to see others (reciprocal), so the
--     population can't be scanned silently; moving one's own area is
--     throttled to 12 changes per UTC day.
--
-- No sample or synthetic people exist in this schema. No premium SKU.
-- Not deployed by this change; the orchestrator applies it.

-- ── Tables ────────────────────────────────────────────────────────────────
create table if not exists public.nearby_presence (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  cell_lat integer check (cell_lat between -1800 and 1799),
  cell_lon integer check (cell_lon between -3600 and 3599),
  updated_at timestamptz not null default now(),
  moves_day date,
  moves integer not null default 0,
  check ((cell_lat is null) = (cell_lon is null))
);
create index if not exists nearby_presence_cell
  on public.nearby_presence (cell_lat, cell_lon) where cell_lat is not null;

create table if not exists public.nearby_reveals (
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  -- Deliberately no FK: deleting the target must not free the viewer's slot.
  target_id uuid not null,
  token uuid not null default gen_random_uuid(),
  revealed_at timestamptz not null default now(),
  primary key (viewer_id, day, target_id),
  unique (token)
);

alter table public.nearby_presence enable row level security;
alter table public.nearby_reveals enable row level security;
revoke all on public.nearby_presence, public.nearby_reveals from public, anon, authenticated;

-- ── Helpers (server-internal) ─────────────────────────────────────────────
create or replace function public.nearby_today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'utc')::date
$$;
revoke execute on function public.nearby_today() from public, anon, authenticated;

-- Strict 18+: the whole 18th calendar year must be over.
create or replace function public.nearby_adult(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select pp.birth_year < extract(year from (now() at time zone 'utc'))::int - 18
       from public.profile_private pp where pp.user_id = uid),
    false)
$$;
revoke execute on function public.nearby_adult(uuid) from public, anon, authenticated;

-- Verified, non-anonymous, not banned. Mirrors require_real_account() but for
-- any user id (it reads auth.users, not the caller's JWT).
create or replace function public.nearby_account_ok(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    where u.id = uid
      and coalesce(u.is_anonymous, false) = false
      and (u.banned_until is null or u.banned_until < now())
      and (
        exists (select 1 from auth.identities i
                where i.user_id = uid and i.provider in ('apple', 'google'))
        or (
          u.email_confirmed_at is not null
          and exists (select 1 from auth.identities i
                      where i.user_id = uid and i.provider = 'email')
        )
      )
  )
$$;
revoke execute on function public.nearby_account_ok(uuid) from public, anon, authenticated;

-- Blocks are planned (docs/plans/backend-plan.md: blocks(blocker_id,
-- blocked_id)) but not in the schema yet. When the table appears this starts
-- enforcing it with no new migration; an unexpected shape hides everyone.
create or replace function public.nearby_blocked(a uuid, b uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  hit boolean := false;
begin
  if to_regclass('public.blocks') is null then return false; end if;
  execute 'select exists (select 1 from public.blocks
             where (blocker_id = $1 and blocked_id = $2)
                or (blocker_id = $2 and blocked_id = $1))'
    into hit using a, b;
  return coalesce(hit, false);
exception when undefined_column or undefined_table or datatype_mismatch then
  return true;
end $$;
revoke execute on function public.nearby_blocked(uuid, uuid) from public, anon, authenticated;

-- Viewer gate, as a business state rather than an exception.
create or replace function public.nearby_viewer_state() returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  y smallint;
begin
  if me is null then return 'not_signed_in'; end if;
  if not public.is_real_account() or not public.nearby_account_ok(me) then
    return 'not_real_account';
  end if;
  select pp.birth_year into y from public.profile_private pp where pp.user_id = me;
  if y is null then return 'age_unknown'; end if;
  if not public.nearby_adult(me) then return 'underage'; end if;
  return 'ok';
end $$;
revoke execute on function public.nearby_viewer_state() from public, anon, authenticated;

-- Grid neighbourhood: same cell or one of 8 neighbours; longitude wraps.
create or replace function public.nearby_adjacent(alat int, alon int, blat int, blon int)
returns boolean
language sql immutable set search_path = '' as $$
  select abs(alat - blat) <= 1
     and least(abs(alon - blon), 7200 - abs(alon - blon)) <= 1
$$;
revoke execute on function public.nearby_adjacent(int, int, int, int) from public, anon, authenticated;

-- Only three colour integers survive; everything else in profiles.avatar
-- (face pixels, URLs, extra keys) is dropped. Null → the app draws a
-- locally generated fallback.
create or replace function public.nearby_avatar(a jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  k text;
  n numeric;
  out jsonb := '{}'::jsonb;
begin
  if a is null or jsonb_typeof(a) <> 'object' then return null; end if;
  foreach k in array array['hair', 'skin', 'shirt'] loop
    if jsonb_typeof(a -> k) is distinct from 'number' then return null; end if;
    n := (a ->> k)::numeric;
    if n <> trunc(n) or n < 0 or n > 16777215 then return null; end if;
    out := out || jsonb_build_object(k, n::int);
  end loop;
  return out;
end $$;
revoke execute on function public.nearby_avatar(jsonb) from public, anon, authenticated;

-- Is `target` currently visible to `me` (whose area is mlat/mlon)?
create or replace function public.nearby_eligible(me uuid, mlat int, mlon int, target uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.nearby_presence p
    where p.user_id = target
      and target <> me
      and p.cell_lat is not null
      and p.updated_at > now() - interval '3 days'
      and public.nearby_adjacent(mlat, mlon, p.cell_lat, p.cell_lon)
  )
  and public.nearby_account_ok(target)
  and public.nearby_adult(target)
  and not public.nearby_blocked(me, target)
$$;
revoke execute on function public.nearby_eligible(uuid, int, int, uuid) from public, anon, authenticated;

-- ── set_nearby_area ───────────────────────────────────────────────────────
-- Opt in, or refresh/move my area. Returns { ok: true } or
-- { ok: false, error: not_signed_in | not_real_account | age_unknown |
--   underage | invalid_area | rate_limited }.
create or replace function public.set_nearby_area(lat_cell integer, lon_cell integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  st text := public.nearby_viewer_state();
  cur public.nearby_presence%rowtype;
  today date := public.nearby_today();
  moved int;
begin
  if st <> 'ok' then return jsonb_build_object('ok', false, 'error', st); end if;
  if lat_cell is null or lon_cell is null
     or lat_cell not between -1800 and 1799
     or lon_cell not between -3600 and 3599 then
    return jsonb_build_object('ok', false, 'error', 'invalid_area');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('crushdot.nearby:' || me::text, 0));

  select * into cur from public.nearby_presence p where p.user_id = me for update;
  if not found then
    insert into public.nearby_presence (user_id, cell_lat, cell_lon, updated_at, moves_day, moves)
      values (me, lat_cell, lon_cell, now(), today, 1);
    return jsonb_build_object('ok', true);
  end if;

  if cur.cell_lat = lat_cell and cur.cell_lon = lon_cell then
    update public.nearby_presence p set updated_at = now() where p.user_id = me;
    return jsonb_build_object('ok', true);
  end if;

  moved := case when cur.moves_day = today then cur.moves else 0 end;
  if moved >= 12 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  update public.nearby_presence p
    set cell_lat = lat_cell, cell_lon = lon_cell, updated_at = now(),
        moves_day = today, moves = moved + 1
    where p.user_id = me;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.set_nearby_area(integer, integer) from public, anon;
grant execute on function public.set_nearby_area(integer, integer) to authenticated;

-- ── leave_nearby ──────────────────────────────────────────────────────────
-- Switch off: my area is removed immediately. Allowed for any signed-in
-- user, whatever their current eligibility, so leaving never fails on a gate.
create or replace function public.leave_nearby() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  update public.nearby_presence p
    set cell_lat = null, cell_lon = null, updated_at = now()
    where p.user_id = me;
end $$;
revoke execute on function public.leave_nearby() from public, anon;
grant execute on function public.leave_nearby() to authenticated;

-- ── nearby_people ─────────────────────────────────────────────────────────
-- { state, limit, used, me: {lat, lon} | null,
--   people: [{ key, name, avatar: {hair, skin, shirt} | null,
--              area: {lat, lon}, friend }] }
-- state: ok | not_visible | not_signed_in | not_real_account | age_unknown | underage
create or replace function public.nearby_people() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  st text := public.nearby_viewer_state();
  mine public.nearby_presence%rowtype;
  today date := public.nearby_today();
  cap constant int := 5;
  used int;
  people jsonb;
begin
  if st <> 'ok' then
    return jsonb_build_object('state', st, 'limit', cap, 'used', 0, 'me', null,
                              'people', '[]'::jsonb);
  end if;

  perform pg_advisory_xact_lock(hashtextextended('crushdot.nearby:' || me::text, 0));

  select * into mine from public.nearby_presence p where p.user_id = me;
  if not found or mine.cell_lat is null or mine.updated_at <= now() - interval '3 days' then
    return jsonb_build_object('state', 'not_visible', 'limit', cap, 'used', 0, 'me', null,
                              'people', '[]'::jsonb);
  end if;

  -- Only today's ledger matters; older rows are not kept.
  delete from public.nearby_reveals r where r.viewer_id = me and r.day < today;

  select count(*) into used from public.nearby_reveals r
    where r.viewer_id = me and r.day = today;

  if used < cap then
    -- Neighbouring cells first narrow the set; eligibility is then checked
    -- per row. Random order: no stable ranking to probe.
    insert into public.nearby_reveals (viewer_id, day, target_id)
    select me, today, c.user_id
    from (
      select p.user_id from public.nearby_presence p
      where p.cell_lat between mine.cell_lat - 1 and mine.cell_lat + 1
        and p.user_id <> me
        and not exists (select 1 from public.nearby_reveals r
                        where r.viewer_id = me and r.day = today and r.target_id = p.user_id)
        and public.nearby_eligible(me, mine.cell_lat, mine.cell_lon, p.user_id)
      order by random()
      limit cap - used
    ) c
    on conflict do nothing;
    select count(*) into used from public.nearby_reveals r
      where r.viewer_id = me and r.day = today;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'key', r.token,
           'name', left(btrim(pr.display_name), 40),
           'avatar', public.nearby_avatar(pr.avatar),
           'area', jsonb_build_object('lat', p.cell_lat, 'lon', p.cell_lon),
           'friend', public.are_friends(me, r.target_id)
         ) order by r.revealed_at), '[]'::jsonb)
    into people
    from public.nearby_reveals r
    join public.nearby_presence p on p.user_id = r.target_id
    join public.profiles pr on pr.id = r.target_id
    where r.viewer_id = me and r.day = today
      and public.nearby_eligible(me, mine.cell_lat, mine.cell_lon, r.target_id);

  return jsonb_build_object(
    'state', 'ok', 'limit', cap, 'used', least(used, cap),
    'me', jsonb_build_object('lat', mine.cell_lat, 'lon', mine.cell_lon),
    'people', people);
end $$;
revoke execute on function public.nearby_people() from public, anon;
grant execute on function public.nearby_people() to authenticated;
