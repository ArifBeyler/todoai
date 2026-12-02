-- Dayko social baseline, slice 1: identity and profiles.
-- docs/plans/backend-plan.md §1 plus review items 1, 3 and 6.

create extension if not exists citext with schema extensions;

-- ── Profiles ──────────────────────────────────────────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle extensions.citext unique check (handle::text ~ '^[a-z0-9_.]{3,24}$'),
  display_name text not null default '' check (char_length(display_name) <= 40),
  avatar jsonb,
  bio text check (char_length(bio) <= 160),
  interests text[] not null default '{}' check (cardinality(interests) <= 8),
  city text check (char_length(city) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Owner-only settings and age. Not readable by anyone else.
create table public.profile_private (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  birth_year smallint check (birth_year between 1900 and 2100),
  discoverable boolean not null default false,
  requests_from text not null default 'everyone'
    check (requests_from in ('everyone', 'friends_of_friends', 'nobody')),
  notify_requests boolean not null default true,
  notify_messages boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.profile_private enable row level security;

-- Start from nothing; grant only what the app needs (TRUNCATE would bypass RLS).
revoke all on public.profiles, public.profile_private from anon, authenticated;
grant select on public.profiles, public.profile_private to authenticated;

-- Slice 2 widens this to friends and pending-request counterparts.
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

-- Columns the client may change; id and timestamps stay server-owned.
grant update (handle, display_name, avatar, bio, interests, city) on public.profiles to authenticated;
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "private: read own" on public.profile_private
  for select to authenticated using (user_id = (select auth.uid()));
-- birth_year is write-once through set_birth_year(); the rest is editable.
grant update (discoverable, requests_from, notify_requests, notify_messages)
  on public.profile_private to authenticated;
create policy "private: update own" on public.profile_private
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ── Timestamps ────────────────────────────────────────────────────────────
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger private_touch before update on public.profile_private
  for each row execute function public.touch_updated_at();

-- ── New auth user → profile rows ──────────────────────────────────────────
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  insert into public.profile_private (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Users created before this migration (anonymous photo-conversion sessions).
insert into public.profiles (id) select id from auth.users on conflict do nothing;
insert into public.profile_private (user_id) select id from auth.users on conflict do nothing;

-- ── Age ───────────────────────────────────────────────────────────────────
-- Write-once: a birth year can be set but not changed from the app.
create function public.set_birth_year(year smallint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if year is null or year < 1900 or year > extract(year from now())::int - 13 then
    raise exception 'invalid_birth_year';
  end if;
  if not exists (select 1 from public.profile_private where user_id = me) then
    raise exception 'profile_missing';
  end if;
  update public.profile_private set birth_year = year
    where user_id = me and birth_year is null;
  if not found then raise exception 'birth_year_already_set'; end if;
end $$;
revoke execute on function public.set_birth_year(smallint) from public, anon;
grant execute on function public.set_birth_year(smallint) to authenticated;

-- 18+ by birth year, counted conservatively (the whole 18th year must be over).
-- Only for other definer functions (slice 2 on); not callable from the app, so
-- no one can probe another user's age bracket.
create function public.is_adult(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select extract(year from now())::int - birth_year > 18
       from public.profile_private where user_id = uid),
    false)
$$;
revoke execute on function public.is_adult(uuid) from public, anon, authenticated;

-- Real (non-anonymous) account: required for every social action from slice 2 on.
create function public.is_real_account() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, true) = false
$$;
revoke execute on function public.is_real_account() from public, anon;
grant execute on function public.is_real_account() to authenticated;

-- ── Delete account (App Store) ────────────────────────────────────────────
-- Removes the auth user; profile rows cascade. Apple token revocation runs in
-- an Edge Function before this (slice 8).
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  delete from auth.users where id = me;
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
