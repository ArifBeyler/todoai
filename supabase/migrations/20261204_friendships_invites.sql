-- Dayko slice 2: invites and mutual friendships.
-- docs/tasks/2026-12-02-dilim-2.md §2; docs/plans/backend-plan.md review items 1–3, 6, 10.
--
-- All social writes go through SECURITY DEFINER RPCs that require a real
-- (non-anonymous) account. Clients read their own friendship rows and the
-- profiles of accepted friends and pending-request counterparts; invites and
-- redeem attempts are never readable from the client.

-- ── Friendships ───────────────────────────────────────────────────────────
-- One row per user pair. Unfriending is a status change ('removed'), not a
-- delete, so later Realtime subscribers see it through RLS (review item 10).
create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'removed')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  updated_at timestamptz not null default now(),
  check (requester_id <> addressee_id)
);

create unique index friendships_pair on public.friendships
  (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_requester on public.friendships (requester_id, status);
create index friendships_addressee on public.friendships (addressee_id, status);

create trigger friendships_touch before update on public.friendships
  for each row execute function public.touch_updated_at();

-- Allowed status changes. Only the RPCs below write; this is defense in depth.
--   pending  → accepted | declined | removed (cancel)
--   accepted → removed
--   declined → pending (new request) | accepted (invite)
--   removed  → pending (new request) | accepted (invite)
create function public.friendships_check_transition() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status not in ('pending', 'accepted') then
      raise exception 'invalid_friendship_status';
    end if;
    return new;
  end if;
  if least(new.requester_id, new.addressee_id) <> least(old.requester_id, old.addressee_id)
     or greatest(new.requester_id, new.addressee_id) <> greatest(old.requester_id, old.addressee_id) then
    raise exception 'friendship_pair_immutable';
  end if;
  if not (
    (old.status = 'pending' and new.status in ('accepted', 'declined', 'removed'))
    or (old.status = 'accepted' and new.status = 'removed')
    or (old.status in ('declined', 'removed') and new.status in ('pending', 'accepted'))
  ) then
    raise exception 'invalid_friendship_transition';
  end if;
  return new;
end $$;
revoke execute on function public.friendships_check_transition() from public, anon, authenticated;

create trigger friendships_transition before insert or update on public.friendships
  for each row execute function public.friendships_check_transition();

alter table public.friendships enable row level security;
revoke all on public.friendships from anon, authenticated;
grant select on public.friendships to authenticated;

create policy "friendships: read own" on public.friendships
  for select to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));

-- ── Profile visibility (replaces slice 1's own-row-only policy) ───────────
-- Self, accepted friends and the other side of a pending request. Declined or
-- removed pairs lose access. The subquery runs under the caller's friendships
-- policy, which already limits it to rows the caller is part of.
drop policy "profiles: read own" on public.profiles;
create policy "profiles: read self, friends, pending" on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.friendships f
      where f.status in ('pending', 'accepted')
        and (
          (f.requester_id = (select auth.uid()) and f.addressee_id = profiles.id)
          or (f.addressee_id = (select auth.uid()) and f.requester_id = profiles.id)
        )
    )
  );
-- profile_private keeps its owner-only policy from slice 1.

-- ── Invites ───────────────────────────────────────────────────────────────
-- No client access at all: codes are created and redeemed only through RPCs.
create table public.invites (
  code text primary key check (code ~ '^[A-Z2-9]{10,16}$'),
  inviter_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'friend' check (kind in ('friend')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_by uuid references public.profiles (id) on delete set null,
  used_at timestamptz
);
create index invites_inviter on public.invites (inviter_id, created_at desc);

alter table public.invites enable row level security;
revoke all on public.invites from anon, authenticated;

-- Redeem attempts, for server-side throttling. Also client-invisible.
create table public.invite_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  ok boolean not null,
  at timestamptz not null default now()
);
create index invite_attempts_user on public.invite_attempts (user_id, at desc);

alter table public.invite_attempts enable row level security;
revoke all on public.invite_attempts from anon, authenticated;
revoke all on sequence public.invite_attempts_id_seq from anon, authenticated;

-- ── Helpers (server-internal) ─────────────────────────────────────────────
create function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships
    where least(requester_id, addressee_id) = least(a, b)
      and greatest(requester_id, addressee_id) = greatest(a, b)
      and status = 'accepted'
  )
$$;
revoke execute on function public.are_friends(uuid, uuid) from public, anon, authenticated;

-- Caller must be signed in with a real account that has an Apple identity
-- (the JWT says non-anonymous AND auth.identities has an apple row, so other
-- sign-in methods the project may keep can't reach social writes).
-- Returns auth.uid().
create function public.require_real_account() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.is_real_account()
     or not exists (select 1 from auth.identities i where i.user_id = me and i.provider = 'apple') then
    raise exception 'not_real_account';
  end if;
  return me;
end $$;
revoke execute on function public.require_real_account() from public, anon, authenticated;

-- 10 characters from a 32-symbol alphabet without 0/O and 1/I: 50 random
-- bits. Bytes come from gen_random_uuid() (strong randomness, no extension
-- needed); the UUID's version/variant bytes 6 and 8 are skipped. 256 is a
-- multiple of 32, so `% 32` is unbiased.
create function public.random_invite_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  positions constant int[] := array[0, 1, 2, 3, 4, 5, 9, 10, 11, 12];
  out text := '';
  p int;
begin
  foreach p in array positions loop
    out := out || substr(alphabet, (get_byte(bytes, p) % 32) + 1, 1);
  end loop;
  return out;
end $$;
revoke execute on function public.random_invite_code() from public, anon, authenticated;

-- Public profile fields of a user, for RPC results.
create function public.profile_card(uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'handle', p.handle, 'display_name', p.display_name, 'avatar', p.avatar)
  from public.profiles p where p.id = uid
$$;
revoke execute on function public.profile_card(uuid) from public, anon, authenticated;

-- ── create_invite ─────────────────────────────────────────────────────────
-- 7-day, single-use friend invite. At most 20 per account per day.
create function public.create_invite(kind text default 'friend') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_real_account();
  c text;
  exp timestamptz := now() + interval '7 days';
begin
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
revoke execute on function public.create_invite(text) from public, anon;
grant execute on function public.create_invite(text) to authenticated;

-- ── redeem_invite ─────────────────────────────────────────────────────────
-- Consumes the code and writes an accepted friendship in one transaction.
-- Business outcomes are returned (not raised) so the throttle row survives:
--   { ok: true, already: bool, friend: {id, handle, display_name, avatar} }
--   { ok: false, error: invalid | expired | used | own_code | rate_limited }
-- Concurrency: the invite row is locked first (a second redeemer of the same
-- code waits, then sees `used`), then the pair row (two codes for the same
-- pair can't produce two rows: unique pair index + row lock).
create function public.redeem_invite(code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_real_account();
  norm text := upper(regexp_replace(coalesce(redeem_invite.code, ''), '[^A-Za-z0-9]', '', 'g'));
  inv public.invites%rowtype;
  pair public.friendships%rowtype;
  fail text;
begin
  -- One redeem at a time per account: the throttle check and its attempt row
  -- are serialized, so parallel bad guesses can't exceed the limit. Taken
  -- before the invite row lock; nothing takes them in the other order.
  perform pg_advisory_xact_lock(hashtextextended('dayko.invite_redeem:' || me::text, 0));
  if (select count(*) from public.invite_attempts a
        where a.user_id = me and not a.ok and a.at > now() - interval '15 minutes') >= 8 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;

  if norm !~ '^[A-Z2-9]{10,16}$' then
    fail := 'invalid';
  else
    select * into inv from public.invites i where i.code = norm for update;
    if not found then fail := 'invalid';
    elsif inv.used_by is not null or inv.used_at is not null then fail := 'used';
    elsif inv.expires_at <= now() then fail := 'expired';
    elsif inv.inviter_id = me then fail := 'own_code';
    end if;
  end if;

  if fail is not null then
    insert into public.invite_attempts (user_id, ok) values (me, false);
    return jsonb_build_object('ok', false, 'error', fail);
  end if;

  insert into public.friendships (requester_id, addressee_id, status, responded_at)
    values (inv.inviter_id, me, 'accepted', now())
    on conflict do nothing
    returning * into pair;

  if not found then
    select * into pair from public.friendships f
      where least(f.requester_id, f.addressee_id) = least(inv.inviter_id, me)
        and greatest(f.requester_id, f.addressee_id) = greatest(inv.inviter_id, me)
      for update;
    -- The row vanished (concurrent account deletion): abort, keep the code.
    if not found then raise exception 'friendship_conflict'; end if;
    if pair.status = 'accepted' then
      -- Already friends: leave the code unused.
      insert into public.invite_attempts (user_id, ok) values (me, true);
      return jsonb_build_object('ok', true, 'already', true,
        'friend', public.profile_card(inv.inviter_id));
    end if;
    update public.friendships f
      set status = 'accepted', requester_id = inv.inviter_id, addressee_id = me,
          responded_at = now()
      where f.id = pair.id;
  end if;

  update public.invites i set used_by = me, used_at = now() where i.code = inv.code;
  insert into public.invite_attempts (user_id, ok) values (me, true);
  return jsonb_build_object('ok', true, 'already', false,
    'friend', public.profile_card(inv.inviter_id));
end $$;
revoke execute on function public.redeem_invite(text) from public, anon;
grant execute on function public.redeem_invite(text) to authenticated;

-- ── send_friend_request (server-internal in this slice) ───────────────────
-- Direct request (no invite). Both sides 18+ (13–17 are invite-only), the
-- target must be a real account and allow requests from the caller.
-- Returns the resulting status: 'pending' or 'accepted' (they had asked you).
-- Pilot decision (task file, after review): NOT callable from the app yet.
-- Connections start only from an invite code the other side shared, so no
-- one can probe a UUID's age bracket or request setting, or reopen profile
-- access after a decline/unfriend by asking again. Discover (slice 9) will
-- expose it with rate limits and blocks.
create function public.send_friend_request(target uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_real_account();
  rule text;
  pair public.friendships%rowtype;
  had_row boolean;
begin
  if target is null or target = me then raise exception 'invalid_target'; end if;
  select pp.requests_from into rule
    from public.profile_private pp
    join auth.users u on u.id = pp.user_id
    where pp.user_id = target and coalesce(u.is_anonymous, false) = false;
  if not found then raise exception 'invalid_target'; end if;
  if not (public.is_adult(me) and public.is_adult(target)) then
    raise exception 'age_restricted';
  end if;

  select * into pair from public.friendships f
    where least(f.requester_id, f.addressee_id) = least(me, target)
      and greatest(f.requester_id, f.addressee_id) = greatest(me, target)
    for update;
  had_row := found;

  if had_row then
    if pair.status = 'accepted' then return 'accepted'; end if;
    if pair.status = 'pending' then
      if pair.requester_id = me then return 'pending'; end if;
      -- They already asked me: asking back means yes.
      update public.friendships f set status = 'accepted', responded_at = now()
        where f.id = pair.id;
      return 'accepted';
    end if;
  end if;

  if rule = 'nobody' then raise exception 'requests_closed'; end if;
  if rule = 'friends_of_friends' and not exists (
    select 1 from public.friendships a
    where a.status = 'accepted' and me in (a.requester_id, a.addressee_id)
      and public.are_friends(
        target, case when a.requester_id = me then a.addressee_id else a.requester_id end)
  ) then
    raise exception 'requests_closed';
  end if;

  if had_row then
    -- declined/removed → a new request from me. If they declined me recently, wait.
    if pair.status = 'declined' and pair.requester_id = me
       and pair.responded_at > now() - interval '30 days' then
      raise exception 'declined_recently';
    end if;
    update public.friendships f
      set status = 'pending', requester_id = me, addressee_id = target,
          created_at = now(), responded_at = null
      where f.id = pair.id;
    return 'pending';
  end if;

  insert into public.friendships (requester_id, addressee_id) values (me, target)
    on conflict do nothing;
  if not found then
    -- A concurrent request for the same pair won; report its state.
    return (select f.status from public.friendships f
      where least(f.requester_id, f.addressee_id) = least(me, target)
        and greatest(f.requester_id, f.addressee_id) = greatest(me, target));
  end if;
  return 'pending';
end $$;
revoke execute on function public.send_friend_request(uuid) from public, anon, authenticated;

-- ── respond_friend_request ────────────────────────────────────────────────
-- Only the addressee of a pending request can answer it.
create function public.respond_friend_request(requester uuid, accept boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_real_account();
  next_status text := case when accept then 'accepted' else 'declined' end;
begin
  if accept is null then raise exception 'invalid_answer'; end if;
  update public.friendships f
    set status = next_status, responded_at = now()
    where f.requester_id = respond_friend_request.requester
      and f.addressee_id = me and f.status = 'pending';
  if not found then raise exception 'no_pending_request'; end if;
  return next_status;
end $$;
revoke execute on function public.respond_friend_request(uuid, boolean) from public, anon;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;

-- ── unfriend ──────────────────────────────────────────────────────────────
-- Ends an accepted friendship (either side) or cancels my own pending request.
create function public.unfriend(other uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_real_account();
begin
  update public.friendships f
    set status = 'removed'
    where least(f.requester_id, f.addressee_id) = least(me, other)
      and greatest(f.requester_id, f.addressee_id) = greatest(me, other)
      and (f.status = 'accepted' or (f.status = 'pending' and f.requester_id = me));
  if not found then raise exception 'not_friends'; end if;
end $$;
revoke execute on function public.unfriend(uuid) from public, anon;
grant execute on function public.unfriend(uuid) to authenticated;
