-- Keep the legacy year for older app builds, but never infer a birth date from it.
-- profile_private has owner-only SELECT and column-specific UPDATE grants.
alter table public.profile_private add column birth_date date
  check (birth_date >= date '1900-01-01'
         and birth_year is not null and extract(year from birth_date) = birth_year
         or birth_date is null);

create function public.set_birth_date(dob date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  saved public.profile_private%rowtype;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if dob is null or not isfinite(dob) or dob < date '1900-01-01'
     or dob > (public.nearby_today() - interval '13 years')::date then
    raise exception 'invalid_birth_date';
  end if;

  select * into saved from public.profile_private where user_id = me for update;
  if not found then raise exception 'profile_missing'; end if;
  if saved.birth_date = dob then return; end if;
  if saved.birth_date is not null then raise exception 'birth_date_already_set'; end if;
  if saved.birth_year <> extract(year from dob) then raise exception 'birth_year_mismatch'; end if;
  update public.profile_private set birth_date = dob, birth_year = extract(year from dob)::smallint
    where user_id = me;
end $$;
revoke all on function public.set_birth_date(date) from public, anon, authenticated;
grant execute on function public.set_birth_date(date) to authenticated;

-- UTC calendar age, including the birthday itself. The result and helpers are
-- private; the map places only the whole age on an already eligible card.
create function public.profile_age_years(uid uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select extract(year from age(public.nearby_today()::timestamp, p.birth_date::timestamp))::int
  from public.profile_private p where p.user_id = uid
$$;
revoke all on function public.profile_age_years(uuid) from public, anon, authenticated;

create or replace function public.is_adult(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.profile_age_years(uid) >= 18, false)
$$;

create or replace function public.nearby_adult(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_adult(uid)
$$;

create or replace function public.nearby_viewer_state() returns text
language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null then 'not_signed_in'
    when not public.is_real_account() or not public.nearby_account_ok(auth.uid()) then 'not_real_account'
    when age_years is null then 'age_unknown'
    when age_years < 18 then 'underage'
    else 'ok' end
  from public.profile_age_years(auth.uid()) as age_years
$$;

-- An invite code can create an accepted edge without going through the map.
-- Use the same rules there, including ON CONFLICT ("already friends") retries.
create or replace function public.guard_social_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.social_pair_lock(new.requester_id, new.addressee_id);
  if public.nearby_blocked(new.requester_id, new.addressee_id)
     or not public.is_adult(new.requester_id) or not public.is_adult(new.addressee_id) then
    raise exception 'unavailable';
  end if;
  return new;
end $$;

-- Existing pending requests created by an older build must also pass the gate.
-- Keep decline, block, report and removal available.
create trigger friendships_age_and_block_accept before update of status on public.friendships
  for each row when (new.status = 'accepted' and old.status <> 'accepted')
  execute function public.guard_social_insert();

-- Guard reads of previously revealed edges, including direct REST queries.
-- Check ownership of the edge inside the function so its id cannot probe
-- another user's age. The existing peer-profile policy uses this same RLS.
create function public.can_view_social_edge(edge_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friendships f where f.id = edge_id
    and auth.uid() in (f.requester_id, f.addressee_id) and not f.hidden_by_safety
    and public.is_adult(f.requester_id) and public.is_adult(f.addressee_id))
$$;
revoke all on function public.can_view_social_edge(uuid) from public, anon, authenticated;
grant execute on function public.can_view_social_edge(uuid) to authenticated;
alter policy "friendships: read own" on public.friendships using (
  (select auth.uid()) in (requester_id, addressee_id) and public.can_view_social_edge(id)
);

create or replace function public.create_invite(kind text default 'friend') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_real_account();
  c text;
  exp timestamptz := now() + interval '7 days';
begin
  if not public.is_adult(me) then raise exception 'age_restricted'; end if;
  -- One create at a time per account, so parallel calls can't all pass the cap.
  perform pg_advisory_xact_lock(hashtextextended('dayko.invite_create:' || me::text, 0));
  if kind is distinct from 'friend' then raise exception 'unsupported_invite_kind'; end if;
  if (select count(*) from public.invites i
        where i.inviter_id = me and i.created_at > now() - interval '1 day') >= 20 then
    raise exception 'rate_limited';
  end if;
  for attempt in 1..5 loop
    c := public.random_invite_code();
    begin
      insert into public.invites (code, inviter_id, kind, expires_at) values (c, me, 'friend', exp);
      return jsonb_build_object('code', c, 'expires_at', exp);
    exception when unique_violation then
      -- 50-bit collision: try another code.
    end;
  end loop;
  raise exception 'invite_code_failed';
end $$;

create or replace function public.nearby_request_states() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_object_agg(r.token,case when f.status='accepted' then 'accepted'
    when f.requester_id=r.viewer_id then 'outgoing' else 'incoming' end),'{}'::jsonb)
  from public.nearby_reveals r join public.friendships f
    on least(f.requester_id,f.addressee_id)=least(r.viewer_id,r.target_id)
      and greatest(f.requester_id,f.addressee_id)=greatest(r.viewer_id,r.target_id)
  where r.viewer_id=(select auth.uid()) and r.day=public.nearby_today()
    and f.status in ('pending','accepted') and not f.hidden_by_safety
    and public.is_adult(f.requester_id) and public.is_adult(f.addressee_id)
    and (select public.nearby_viewer_state())='ok'
$$;

create or replace function public.pending_request_cards()
returns table(requester_id uuid,addressee_id uuid,display_name text,avatar jsonb)
language sql stable security definer set search_path='' as $$
  select f.requester_id,f.addressee_id,p.display_name,public.nearby_avatar(p.avatar)
  from public.friendships f join public.profiles p on p.id=case
    when f.requester_id=(select auth.uid()) then f.addressee_id else f.requester_id end
  where (select auth.uid()) in (f.requester_id,f.addressee_id)
    and f.status='pending' and not f.hidden_by_safety
    and public.is_adult(f.requester_id) and public.is_adult(f.addressee_id)
    and (select public.is_real_account()) and (select public.nearby_account_ok(auth.uid()))
  order by f.created_at desc
$$;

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
           'age', public.profile_age_years(r.target_id),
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
