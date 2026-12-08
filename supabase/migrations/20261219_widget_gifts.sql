-- Widget gifts: one account sends a textless pixel picture (a bundled preset,
-- never an upload) to one peer's home-screen widget.
-- Client: src/together/widgetGifts.ts. Additive only; not deployed by this change.
--
-- Who may send to whom (checked on send AND again on every delivery):
--   friend  an accepted friendship that is not hidden by safety, both accounts
--           real/eligible adults, no block either way (direct_message_edge()).
--   plan    a COMPLETED event plan (both confirmed "Birlikte yaptık") the
--           caller is part of; the counterpart is resolved here from the plan,
--           so the client never needs their account id. Both accounts
--           event_person_ok(), no block either way, same review cohort
--           (nearby_blocked()).
-- Recipient consent: profile_private.accept_widget_gifts, default OFF, set only
-- by the owner through set_widget_gift_optin(). Sending to someone who has not
-- opted in fails with not_accepting; turning it off stops delivery at once.
--
-- Delivery: fetch_widget_gift() returns the caller's newest still-eligible
-- gift and stamps delivered_at (the app calls it when it
-- syncs). The server only stores a preset key; the image is bundled in the app.
--
-- Clients have no table privileges; the four RPCs are the only way in.
--
-- Errors (send_widget_gift, matched by giftError() in the client):
--   not_signed_in | not_real_account    caller gate (require_real_account)
--   invalid_gift          bad preset / target shape
--   invalid_request_id    request id reused with different data
--   unavailable           not a friend / plan unknown, not yours, not completed,
--                         blocked or ineligible (no existence probing)
--   not_accepting         recipient has not opted in
--   rate_limited          > 20 sends per 24 h, or the same pair within 30 s
--
-- Lock order: per-sender send lock → social_pair_lock (same as blocks/unfriend).

alter table public.profile_private
  add column if not exists accept_widget_gifts boolean not null default false;

create table if not exists public.widget_gifts (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  -- Client-generated idempotency key, unique per sender.
  request_id uuid not null,
  preset text not null check (preset in ('couple', 'cafe')),
  via text not null check (via in ('friend', 'plan')),
  plan_id uuid references public.event_plans (id) on delete cascade,
  created_at timestamptz not null default now(),
  delivered_at timestamptz,
  unique (sender_id, request_id),
  check (sender_id <> recipient_id),
  check ((via = 'plan') = (plan_id is not null))
);
create index if not exists widget_gifts_recipient on public.widget_gifts (recipient_id, created_at desc);
create index if not exists widget_gifts_sender on public.widget_gifts (sender_id, created_at desc);

alter table public.widget_gifts enable row level security;
revoke all on public.widget_gifts from public, anon, authenticated;
-- No policies.

-- Defense in depth: only delivered_at may change, once.
create or replace function public.widget_gifts_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.id, new.sender_id, new.recipient_id, new.request_id, new.preset, new.via,
      new.plan_id, new.created_at)
     is distinct from
     (old.id, old.sender_id, old.recipient_id, old.request_id, old.preset, old.via,
      old.plan_id, old.created_at)
     or (old.delivered_at is not null and new.delivered_at is distinct from old.delivered_at) then
    raise exception 'gift_immutable';
  end if;
  return new;
end $$;
drop trigger if exists widget_gifts_guard on public.widget_gifts;
create trigger widget_gifts_guard before update on public.widget_gifts
  for each row execute function public.widget_gifts_guard();

-- ── Helper: is this pair (still) allowed? ────────────────────────────────
-- `me` must be auth.uid() (direct_message_edge reads the session).
create or replace function public.widget_gift_pair_ok(me uuid, peer uuid, p_via text, p_plan uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select me is not null and peer is not null and me <> peer
    and me = (select auth.uid())
    and not public.nearby_blocked(me, peer)
    and case p_via
      when 'friend' then public.direct_message_edge(peer) is not null
      when 'plan' then exists (
        select 1 from public.event_plans p
        where p.id = p_plan and p.completed_at is not null
          and ((p.organizer_id = me and p.guest_id = peer)
               or (p.guest_id = me and p.organizer_id = peer)))
        and public.event_person_ok(me) and public.event_person_ok(peer)
      else false
    end
$$;
revoke all on function public.widget_gifts_guard(), public.widget_gift_pair_ok(uuid, uuid, text, uuid)
  from public, anon, authenticated;

-- ── Opt-in ───────────────────────────────────────────────────────────────
create or replace function public.widget_gift_optin() returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public.require_real_account();
begin
  return coalesce((select pp.accept_widget_gifts from public.profile_private pp where pp.user_id = me), false);
end $$;

create or replace function public.set_widget_gift_optin(p_on boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_real_account();
begin
  if p_on is null then raise exception 'invalid_gift'; end if;
  update public.profile_private pp set accept_widget_gifts = p_on where pp.user_id = me;
  if not found then raise exception 'unavailable'; end if;
  return p_on;
end $$;

-- ── send_widget_gift ─────────────────────────────────────────────────────
-- Exactly one of p_friend (friend's account id) or p_plan (completed plan id).
create or replace function public.send_widget_gift(p_request_id uuid, p_preset text,
  p_friend uuid default null, p_plan uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_real_account();
  v_via text;
  peer uuid;
  g public.widget_gifts%rowtype;
begin
  if p_request_id is null or p_preset is null or p_preset not in ('couple', 'cafe')
     or (p_friend is null) = (p_plan is null) then
    raise exception 'invalid_gift';
  end if;
  v_via := case when p_plan is not null then 'plan' else 'friend' end;

  -- Serializes this sender's sends (idempotency + rate limit).
  perform pg_advisory_xact_lock(hashtextextended('crushdot.widget_gift:' || me::text, 0));

  select * into g from public.widget_gifts w where w.sender_id = me and w.request_id = p_request_id;
  if found then
    if g.preset <> p_preset or g.via <> v_via
       or (v_via = 'friend' and g.recipient_id <> p_friend)
       or (v_via = 'plan' and g.plan_id <> p_plan) then
      raise exception 'invalid_request_id';
    end if;
    return jsonb_build_object('id', g.id, 'created_at', g.created_at);
  end if;

  if v_via = 'friend' then
    peer := p_friend;
  else
    select case when p.organizer_id = me then p.guest_id else p.organizer_id end into peer
      from public.event_plans p
      where p.id = p_plan and (p.organizer_id = me or p.guest_id = me);
  end if;
  if peer is null or peer = me then raise exception 'unavailable'; end if;

  perform public.social_pair_lock(me, peer);
  if not public.widget_gift_pair_ok(me, peer, v_via, p_plan) then
    raise exception 'unavailable';
  end if;
  if not coalesce((select pp.accept_widget_gifts from public.profile_private pp
                   where pp.user_id = peer), false) then
    raise exception 'not_accepting';
  end if;
  if (select count(*) from public.widget_gifts w
      where w.sender_id = me and w.created_at > now() - interval '24 hours') >= 20
     or exists (select 1 from public.widget_gifts w
                where w.sender_id = me and w.recipient_id = peer
                  and w.created_at > now() - interval '30 seconds') then
    raise exception 'rate_limited';
  end if;

  insert into public.widget_gifts (sender_id, recipient_id, request_id, preset, via, plan_id)
    values (me, peer, p_request_id, p_preset, v_via, p_plan)
    returning * into g;
  return jsonb_build_object('id', g.id, 'created_at', g.created_at);
end $$;

-- ── fetch_widget_gift ────────────────────────────────────────────────────
-- The caller's newest gift whose pair is still allowed, only
-- while the caller accepts gifts. Stamps delivered_at on first delivery.
create or replace function public.fetch_widget_gift()
returns table(id uuid, preset text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  me uuid := public.require_real_account();
  g public.widget_gifts%rowtype;
begin
  if not coalesce((select pp.accept_widget_gifts from public.profile_private pp
                   where pp.user_id = me), false) then
    return;
  end if;
  select w.* into g from public.widget_gifts w
    where w.recipient_id = me
      and public.widget_gift_pair_ok(me, w.sender_id, w.via, w.plan_id)
    order by w.created_at desc, w.id
    limit 1;
  if not found then return; end if;
  if g.delivered_at is null then
    update public.widget_gifts w set delivered_at = now() where w.id = g.id and w.delivered_at is null;
  end if;
  return query select g.id, g.preset, g.created_at;
end $$;

revoke all on function public.widget_gift_optin(), public.set_widget_gift_optin(boolean),
  public.send_widget_gift(uuid, text, uuid, uuid), public.fetch_widget_gift()
  from public, anon;
grant execute on function public.widget_gift_optin(), public.set_widget_gift_optin(boolean),
  public.send_widget_gift(uuid, text, uuid, uuid), public.fetch_widget_gift()
  to authenticated;
