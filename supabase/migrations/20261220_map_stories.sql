-- Map stories ("Haritada hikâye", 24 saat): one deliberate pixel frame per
-- account, shown on the Keşfet map at the owner's approximate area.
-- Client: src/discovery/mapStories.ts. Additive only; not deployed by this change.
--
-- Reuses the "Yakındakiler" rules of 20261207_nearby.sql / 20261208_nearby_safety.sql:
--   * Posting needs nearby_viewer_state() = 'ok' (real, verified, non-banned,
--     strictly adult) AND the explicit opt-in area (nearby_presence, fresh in
--     the last 3 days). Nothing here publishes or reads an area by itself.
--   * No coordinates or area are stored with the story. It is drawn at the
--     owner's CURRENT opted-in cell, so turning "görün" off (leave_nearby) or
--     letting the area expire hides the story at once.
--   * Others see a story only if its owner is among the people the server
--     already revealed to them today (nearby_reveals: same 5/day cap, adjacent
--     cells) and nearby_eligible() still holds (age, account, pair blocks).
--     So a story never reveals anyone the map would not already show.
--   * Results carry the per-day reveal token (already known to the viewer),
--     never a user id. The owner's own story comes back with own = true.
--
-- Image: only a small PNG data URI (signature + IHDR checked, ≤ 512×512,
-- ≤ 200 000 chars). The app sends its pixel-art output, never a JPEG photo.
--
-- Errors (post_map_story, matched by mapStoryError() in the client):
--   not_signed_in | not_real_account   require_real_account()
--   age_unknown | underage             viewer gate
--   not_visible                        no fresh opt-in area
--   invalid_story                      image/caption/request id shape
--   rate_limited                       > 12 posts per UTC day

create table if not exists public.map_stories (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  request_id uuid not null,
  -- An expired picture is hidden from all readers and cleared on the next owner read.
  image text not null check (char_length(image) <= 200000),
  caption text not null check (char_length(caption) <= 80 and caption !~ '[[:cntrl:]]'),
  created_at timestamptz not null default now(),
  posts_day date,
  posts integer not null default 0
);

alter table public.map_stories enable row level security;
revoke all on public.map_stories from public, anon, authenticated;
-- No policies: the RPCs below are the only way in.

-- PNG data URI with small dimensions. Anything else (JPEG photo, SVG, URL) fails.
create or replace function public.map_story_image_ok(img text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  b bytea;
  w bigint;
  h bigint;
begin
  if img is null or char_length(img) > 200000 or left(img, 22) <> 'data:image/png;base64,' then
    return false;
  end if;
  if substr(img, 23) !~ '^[A-Za-z0-9+/]+={0,2}$' then return false; end if;
  b := decode(substr(img, 23), 'base64');
  if octet_length(b) < 33
     or substring(b from 1 for 8) <> '\x89504e470d0a1a0a'::bytea
     or substring(b from 13 for 4) <> '\x49484452'::bytea then
    return false;
  end if;
  w := (get_byte(b, 16)::bigint << 24) | (get_byte(b, 17) << 16) | (get_byte(b, 18) << 8) | get_byte(b, 19);
  h := (get_byte(b, 20)::bigint << 24) | (get_byte(b, 21) << 16) | (get_byte(b, 22) << 8) | get_byte(b, 23);
  return w between 1 and 512 and h between 1 and 512;
exception when others then
  return false;
end $$;
revoke execute on function public.map_story_image_ok(text) from public, anon, authenticated;

-- ── post_map_story ────────────────────────────────────────────────────────
-- Replaces the caller's current story. Idempotent per request id.
-- Returns { created_at }.
create or replace function public.post_map_story(p_request_id uuid, p_image text, p_caption text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_real_account();
  st text := public.nearby_viewer_state();
  cur public.map_stories%rowtype;
  today date := public.nearby_today();
  cap text := btrim(coalesce(p_caption, ''));
  n int;
begin
  if st <> 'ok' then raise exception '%', st; end if;
  if p_request_id is null or char_length(cap) not between 1 and 80 or cap ~ '[[:cntrl:]]'
     or not public.map_story_image_ok(p_image) then
    raise exception 'invalid_story';
  end if;
  if not exists (select 1 from public.nearby_presence p
                 where p.user_id = me and p.cell_lat is not null
                   and p.updated_at > now() - interval '3 days') then
    raise exception 'not_visible';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('crushdot.map_story:' || me::text, 0));
  select * into cur from public.map_stories s where s.user_id = me for update;
  if found and cur.request_id = p_request_id then
    return jsonb_build_object('created_at', cur.created_at);
  end if;
  n := case when found and cur.posts_day = today then cur.posts else 0 end;
  if n >= 12 then raise exception 'rate_limited'; end if;

  insert into public.map_stories as s (user_id, request_id, image, caption, created_at, posts_day, posts)
    values (me, p_request_id, p_image, cap, now(), today, n + 1)
  on conflict (user_id) do update
    set request_id = excluded.request_id, image = excluded.image, caption = excluded.caption,
        created_at = excluded.created_at, posts_day = excluded.posts_day, posts = excluded.posts
  returning * into cur;
  return jsonb_build_object('created_at', cur.created_at);
end $$;

-- ── map_stories ───────────────────────────────────────────────────────────
-- { state, stories: [{ key | null, own, name, image, caption, created_at,
--                      area: { lat, lon } }] }
-- state: ok | not_visible | not_signed_in | not_real_account | age_unknown | underage
create or replace function public.map_stories() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  st text := public.nearby_viewer_state();
  mine public.nearby_presence%rowtype;
  today date := public.nearby_today();
  result jsonb;
begin
  if st <> 'ok' then
    return jsonb_build_object('state', st, 'stories', '[]'::jsonb);
  end if;
  -- The caller's expired picture is dropped (the day's post counter stays).
  update public.map_stories s set image = '', caption = ''
    where s.user_id = me and s.image <> '' and s.created_at <= now() - interval '24 hours';

  select * into mine from public.nearby_presence p where p.user_id = me;
  if not found or mine.cell_lat is null or mine.updated_at <= now() - interval '3 days' then
    return jsonb_build_object('state', 'not_visible', 'stories', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(x.story order by x.own desc, x.created_at desc), '[]'::jsonb)
    into result
  from (
    select true as own, s.created_at, jsonb_build_object(
             'key', null, 'own', true, 'name', left(btrim(pr.display_name), 40),
             'image', s.image, 'caption', s.caption, 'created_at', s.created_at,
             'area', jsonb_build_object('lat', mine.cell_lat, 'lon', mine.cell_lon)) as story
      from public.map_stories s join public.profiles pr on pr.id = s.user_id
      where s.user_id = me and s.image <> '' and s.created_at > now() - interval '24 hours'
    union all
    select false, s.created_at, jsonb_build_object(
             'key', r.token, 'own', false, 'name', left(btrim(pr.display_name), 40),
             'image', s.image, 'caption', s.caption, 'created_at', s.created_at,
             'area', jsonb_build_object('lat', p.cell_lat, 'lon', p.cell_lon))
      from public.nearby_reveals r
      join public.map_stories s on s.user_id = r.target_id
      join public.nearby_presence p on p.user_id = r.target_id
      join public.profiles pr on pr.id = r.target_id
      where r.viewer_id = me and r.day = today
        and s.image <> '' and s.created_at > now() - interval '24 hours'
        and public.nearby_eligible(me, mine.cell_lat, mine.cell_lon, r.target_id)
  ) x;
  return jsonb_build_object('state', 'ok', 'stories', result);
end $$;

revoke all on function public.post_map_story(uuid, text, text), public.map_stories()
  from public, anon;
grant execute on function public.post_map_story(uuid, text, text), public.map_stories()
  to authenticated;
