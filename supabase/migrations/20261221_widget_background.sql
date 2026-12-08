-- Widget background feed: the home-screen widget fetches the recipient's newest
-- gift itself on its WidgetKit timeline, without the app running and without
-- any Supabase session (no access/refresh token ever leaves the app).
-- Client: src/pixel/widgetInstallation.ts, targets/dayframe-widget/GiftFeed.swift.
-- Builds on 20261219_widget_gifts.sql. Additive only; not deployed by this change.
--
-- Installation secret: 32 random bytes (base64url, 43 chars) generated on the
-- phone, kept in the shared keychain (this device only). Only its SHA-256 is
-- stored here. Possession of the secret is the whole credential and it grants
-- exactly one thing: the owner's newest still-eligible gift (id, preset,
-- created_at) — the same answer fetch_widget_gift() gives the signed-in app.
--
-- Registration needs a real signed-in account and is idempotent for that
-- account. A secret or installation id that belongs to another account is
-- never taken over ('unavailable'); the client then rotates to a fresh pair.
-- The app rotates/revokes on every account change; deleting the account
-- cascades. Max 5 installations per account (oldest dropped).
--
-- Anonymous callers (the widget) get only the secret-scoped RPCs below; none of
-- them reveals anything without a valid secret, and a 256-bit secret cannot be
-- guessed. Clients have no table privileges.
--
-- Feed answers (widget_feed):
--   {"status":"ok","gift":null}                         definite: no gift / opted out
--   {"status":"ok","gift":{"id","preset","created_at"}} created_at = UTC ms, ISO 8601 "Z"
--   {"status":"revoked"}                                unknown secret or owner no longer real
-- Both "gift":null and "revoked" are authoritative: the widget drops any gift it kept.
--
-- iOS 26 widget push: set_widget_push_token() stores the APNs widget token and
-- its environment ('sandbox' | 'production') on the installation. The push
-- dispatcher (service role, not part of this change) reads the table directly.

create table if not exists public.widget_installations (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  secret_hash bytea not null unique check (octet_length(secret_hash) = 32),
  -- (Postgres regex repetition counts stop at 255, hence the length check.)
  push_token text check (push_token ~ '^[0-9a-f]+$' and char_length(push_token) between 64 and 512),
  push_environment text check (push_environment in ('sandbox', 'production')),
  push_token_at timestamptz,
  created_at timestamptz not null default now(),
  last_feed_at timestamptz,
  check ((push_token is null) = (push_environment is null))
);
create index if not exists widget_installations_user on public.widget_installations (user_id, created_at desc);
create unique index if not exists widget_installations_push_token
  on public.widget_installations (push_token) where push_token is not null;

alter table public.widget_installations enable row level security;
revoke all on public.widget_installations from public, anon, authenticated;
-- No policies.

-- ── Helpers (internal) ───────────────────────────────────────────────────
-- SHA-256 of a well-formed secret, else null (never matches a row).
create or replace function public.widget_secret_hash(p_secret text) returns bytea
language sql immutable set search_path = '' as $$
  select case when p_secret ~ '^[A-Za-z0-9_-]{43}$'
    then sha256(convert_to(p_secret, 'UTF8')) end
$$;

-- require_real_account() for a given account instead of the session.
create or replace function public.widget_account_real(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select uid is not null and exists (
    select 1 from auth.users u
    where u.id = uid
      and coalesce(u.is_anonymous, false) = false
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= now())
      and (
        exists (select 1 from auth.identities i
                where i.user_id = uid and i.provider in ('apple', 'google'))
        or (
          u.email_confirmed_at is not null
          and exists (select 1 from auth.identities i
                      where i.user_id = uid and i.provider = 'email')
        )
      ))
$$;

-- widget_gift_pair_ok() without a session: same rules, `me` passed in.
-- friend: the direct_message_edge() conditions; plan: unchanged.
create or replace function public.widget_gift_pair_ok_for(me uuid, peer uuid, p_via text, p_plan uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select me is not null and peer is not null and me <> peer
    and public.widget_account_real(me)
    and not public.nearby_blocked(me, peer)
    and case p_via
      when 'friend' then exists (
        select 1 from public.friendships f
        where least(f.requester_id, f.addressee_id) = least(me, peer)
          and greatest(f.requester_id, f.addressee_id) = greatest(me, peer)
          and f.status = 'accepted' and not f.hidden_by_safety)
        and public.direct_message_account_ok(me) and public.direct_message_account_ok(peer)
      when 'plan' then exists (
        select 1 from public.event_plans p
        where p.id = p_plan and p.completed_at is not null
          and ((p.organizer_id = me and p.guest_id = peer)
               or (p.guest_id = me and p.organizer_id = peer)))
        and public.event_person_ok(me) and public.event_person_ok(peer)
      else false
    end
$$;

revoke all on function public.widget_secret_hash(text), public.widget_account_real(uuid),
  public.widget_gift_pair_ok_for(uuid, uuid, text, uuid)
  from public, anon, authenticated;

-- ── register_widget_installation (signed-in app) ─────────────────────────
create or replace function public.register_widget_installation(p_installation uuid, p_secret text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_real_account();
  h bytea := public.widget_secret_hash(p_secret);
begin
  if p_installation is null or h is null then raise exception 'invalid_installation'; end if;
  perform pg_advisory_xact_lock(hashtextextended('crushdot.widget_install:' || me::text, 0));

  -- Same account, same id, same secret: already registered.
  if exists (select 1 from public.widget_installations w
             where w.id = p_installation and w.secret_hash = h and w.user_id = me) then
    return jsonb_build_object('id', p_installation);
  end if;
  -- Any other row holding this id or secret: never reclaimed.
  if exists (select 1 from public.widget_installations w
             where w.id = p_installation or w.secret_hash = h) then
    raise exception 'unavailable';
  end if;

  begin
    insert into public.widget_installations (id, user_id, secret_hash)
      values (p_installation, me, h);
  exception when unique_violation then
    raise exception 'unavailable';
  end;

  delete from public.widget_installations w
    where w.user_id = me and w.id in (
      select x.id from public.widget_installations x where x.user_id = me
      order by x.created_at desc, x.id offset 5);
  return jsonb_build_object('id', p_installation);
end $$;

-- ── revoke_widget_installation (app, any session state) ──────────────────
-- Holding the secret is the authority to delete it (sign-out, account switch).
create or replace function public.revoke_widget_installation(p_secret text)
returns void language sql security definer set search_path = '' as $$
  delete from public.widget_installations w where w.secret_hash = public.widget_secret_hash(p_secret)
$$;

-- ── widget_feed (widget, no session) ─────────────────────────────────────
create or replace function public.widget_feed(p_secret text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  inst public.widget_installations%rowtype;
  g public.widget_gifts%rowtype;
begin
  select * into inst from public.widget_installations w
    where w.secret_hash = public.widget_secret_hash(p_secret);
  if not found or not public.widget_account_real(inst.user_id) then
    return jsonb_build_object('status', 'revoked');
  end if;

  update public.widget_installations w set last_feed_at = now()
    where w.id = inst.id and (w.last_feed_at is null or w.last_feed_at < now() - interval '1 minute');

  if not coalesce((select pp.accept_widget_gifts from public.profile_private pp
                   where pp.user_id = inst.user_id), false) then
    return jsonb_build_object('status', 'ok', 'gift', null);
  end if;

  select w.* into g from public.widget_gifts w
    where w.recipient_id = inst.user_id
      and public.widget_gift_pair_ok_for(inst.user_id, w.sender_id, w.via, w.plan_id)
    order by w.created_at desc, w.id
    limit 1;
  if not found then
    return jsonb_build_object('status', 'ok', 'gift', null);
  end if;
  if g.delivered_at is null then
    update public.widget_gifts w set delivered_at = now() where w.id = g.id and w.delivered_at is null;
  end if;
  return jsonb_build_object('status', 'ok', 'gift', jsonb_build_object(
    'id', g.id,
    'preset', g.preset,
    'created_at', to_char(g.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')));
end $$;

-- ── set_widget_push_token (widget, iOS 26+) ──────────────────────────────
-- p_token: lowercase hex APNs widget push token, or null to clear.
-- p_environment: 'sandbox' (development-signed build) | 'production'.
create or replace function public.set_widget_push_token(p_secret text, p_token text,
  p_environment text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  inst_id uuid;
begin
  if p_token is not null and (p_token !~ '^[0-9a-f]+$' or char_length(p_token) not between 64 and 512
     or p_environment is null or p_environment not in ('sandbox', 'production')) then
    raise exception 'invalid_token';
  end if;
  select w.id into inst_id from public.widget_installations w
    where w.secret_hash = public.widget_secret_hash(p_secret)
    for update;
  if inst_id is null then return jsonb_build_object('status', 'revoked'); end if;
  -- One device token belongs to one (the newest) installation.
  if p_token is not null then
    update public.widget_installations w
      set push_token = null, push_environment = null, push_token_at = now()
      where w.push_token = p_token and w.id <> inst_id;
  end if;
  update public.widget_installations w
    set push_token = p_token,
        push_environment = case when p_token is null then null else p_environment end,
        push_token_at = now()
    where w.id = inst_id
      and (w.push_token is distinct from p_token
           or w.push_environment is distinct from (case when p_token is null then null else p_environment end));
  return jsonb_build_object('status', 'ok');
end $$;

revoke all on function public.register_widget_installation(uuid, text),
  public.revoke_widget_installation(text), public.widget_feed(text),
  public.set_widget_push_token(text, text, text)
  from public, anon, authenticated;
grant execute on function public.register_widget_installation(uuid, text) to authenticated;
grant execute on function public.revoke_widget_installation(text), public.widget_feed(text),
  public.set_widget_push_token(text, text, text)
  to anon, authenticated;
