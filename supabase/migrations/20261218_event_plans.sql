-- Crushdot: private Planlarım for adult events (builds on 20261217_events.sql).
-- Tests: supabase/tests/20261218_event_plans.sql. Not deployed by this change.
--
-- Every organizer–guest pair of an event gets one private plan row the moment
-- the guest joins. An event with N guests has N independent plans; a guest
-- only ever sees their own plan, the organizer sees one row per guest. Each
-- side confirms on its own; the first moment both have confirmed, the server
-- stamps completed_at once. plan_id plus that completed_at are the durable
-- identity and timestamp of the pair's shared journal entry.
--
-- Lifecycle (driven by triggers, so join_event / withdraw_event /
-- report_event / cancel_event and moderation take-downs need no change):
--   join (event_attendees insert)   → plan created, or a withdrawn plan reopened
--                                     with the SAME plan_id and no confirmations.
--                                     Repeated / racing joins keep one row
--                                     (unique (event_id, guest_id) + upsert).
--   withdraw / report (attendee row deleted) → open plan 'withdrawn', both
--                                     confirmations cleared.
--   cancel (events open → cancelled) → open plans 'cancelled', cleared.
--   completed plans never change again (archived): withdraw, cancel and the
--   normal time expiry don't touch or hide them.
--
-- Participants can confirm any time after the scheduled start.
--
-- Visibility (re-checked on every call, like list_events):
--   caller: event_viewer() (signed in, real, not banned, adult);
--   counterpart: event_person_ok() (real, not banned, adult);
--   pair: no block either way and same review cohort (nearby_blocked).
--   A plan failing any check is hidden from both sides and can't be confirmed,
--   archived rows included; the row itself is kept (account deletion removes
--   it by cascade).
--
-- Privacy
--   * list_event_plans() takes no argument and returns only rows where the
--     caller is the organizer or the guest. Guests never see other guests.
--   * The caller gets their own account id. The counterpart is represented
--     by a plan-scoped identifier, never by their private account id.
--   * Clients have no table privileges; the two RPCs are the only way in.
--
-- Errors (confirm_event_plan)
--   not_signed_in | not_real_account | age_restricted   caller gate
--   unavailable   unknown plan, not the caller's, withdrawn, cancelled, blocked
--                 or ineligible counterpart (no existence probing)
--   not_started   before the event's start
-- A repeated confirmation (own side already confirmed, or plan completed) is a
-- silent no-op.
--
-- Lock order: social_pair_lock → events row → event_plans row (confirm,
-- join_event). cancel_event: events row → event_plans rows. withdraw: attendee
-- row → event_plans row. Nothing takes an events lock after a plan lock.

-- ── Table ─────────────────────────────────────────────────────────────────
create table public.event_plans (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  -- Copy of events.organizer_id (immutable there), so access checks and the
  -- pair lock don't need the event row.
  organizer_id uuid not null references public.profiles (id) on delete cascade,
  guest_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'withdrawn', 'cancelled')),
  organizer_confirmed_at timestamptz,
  guest_confirmed_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  unique (event_id, guest_id),
  check (organizer_id <> guest_id),
  check ((status = 'active') = (closed_at is null)),
  check (status = 'active'
         or (organizer_confirmed_at is null and guest_confirmed_at is null and completed_at is null)),
  check (completed_at is null
         or (organizer_confirmed_at is not null and guest_confirmed_at is not null))
);
create index event_plans_organizer on public.event_plans (organizer_id);
create index event_plans_guest on public.event_plans (guest_id);

alter table public.event_plans enable row level security;
revoke all on public.event_plans from public, anon, authenticated;
-- No policies. Moderation (service_role) may read; nothing else.
revoke all on public.event_plans from service_role;
grant select on public.event_plans to service_role;

-- Defense in depth; only the triggers and confirm_event_plan write.
--   insert without confirmations; pair fields fixed; completed rows frozen;
--   a confirmation is set once while active; active ↔ withdrawn, active →
--   cancelled.
create function public.event_plans_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.organizer_confirmed_at is not null or new.guest_confirmed_at is not null
       or new.completed_at is not null then
      raise exception 'invalid_event_plan';
    end if;
    return new;
  end if;
  if (new.id, new.event_id, new.organizer_id, new.guest_id, new.created_at)
     is distinct from
     (old.id, old.event_id, old.organizer_id, old.guest_id, old.created_at) then
    raise exception 'plan_immutable';
  end if;
  if old.completed_at is not null and new is distinct from old then
    raise exception 'plan_locked';
  end if;
  if new.status <> old.status
     and not ((old.status = 'active' and new.status in ('withdrawn', 'cancelled'))
              or (old.status = 'withdrawn' and new.status = 'active')) then
    raise exception 'invalid_plan_transition';
  end if;
  if old.status = 'active' and new.status = 'active'
     and ((old.organizer_confirmed_at is not null
           and new.organizer_confirmed_at is distinct from old.organizer_confirmed_at)
       or (old.guest_confirmed_at is not null
           and new.guest_confirmed_at is distinct from old.guest_confirmed_at)) then
    raise exception 'plan_immutable';
  end if;
  return new;
end $$;
create trigger event_plans_guard before insert or update on public.event_plans
  for each row execute function public.event_plans_guard();

-- ── Lifecycle triggers (security definer: moderation's service_role and the
--    events RPCs fire them without table privileges on event_plans) ────────
-- Join: create the pair's plan, or reopen a withdrawn one with the same id.
-- Completed and cancelled plans are left as they are.
create function public.event_plans_on_join() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  org uuid;
begin
  select e.organizer_id into org from public.events e where e.id = new.event_id;
  if org is null or org = new.user_id then return null; end if;
  insert into public.event_plans as p (event_id, organizer_id, guest_id)
    values (new.event_id, org, new.user_id)
  on conflict (event_id, guest_id) do update
    set status = 'active', closed_at = null,
        organizer_confirmed_at = null, guest_confirmed_at = null
    where p.status = 'withdrawn' and p.completed_at is null;
  return null;
end $$;

-- Leave (withdraw_event, report_event): an open plan closes and forgets both
-- confirmations. Skipped while the event or the guest is being deleted (the
-- plan goes by cascade anyway).
create function public.event_plans_on_leave() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.event_plans p
    set status = 'withdrawn', closed_at = now(),
        organizer_confirmed_at = null, guest_confirmed_at = null
    where p.event_id = old.event_id and p.guest_id = old.user_id
      and p.status = 'active' and p.completed_at is null
      and exists (select 1 from public.events e where e.id = old.event_id)
      and exists (select 1 from public.profiles pr where pr.id = old.user_id);
  return null;
end $$;

-- Cancel (cancel_event or a moderation take-down): open plans close.
create function public.event_plans_on_cancel() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.event_plans p
    set status = 'cancelled', closed_at = now(),
        organizer_confirmed_at = null, guest_confirmed_at = null
    where p.event_id = new.id and p.status = 'active' and p.completed_at is null;
  return null;
end $$;

create trigger event_plans_on_join after insert on public.event_attendees
  for each row execute function public.event_plans_on_join();
create trigger event_plans_on_leave after delete on public.event_attendees
  for each row execute function public.event_plans_on_leave();
create trigger event_plans_on_cancel after update of status on public.events
  for each row when (old.status = 'open' and new.status = 'cancelled')
  execute function public.event_plans_on_cancel();

-- ── Backfill ──────────────────────────────────────────────────────────────
-- One plan per existing membership without one: active for open events,
-- cancelled for cancelled ones. Never touches an existing plan, so it can be
-- re-run safely. Returns the number of plans created.
create function public.event_plans_backfill() returns integer
language plpgsql set search_path = '' as $$
declare
  n integer;
begin
  insert into public.event_plans (event_id, organizer_id, guest_id, status, closed_at, created_at)
  select a.event_id, e.organizer_id, a.user_id,
    case when e.status = 'open' then 'active' else 'cancelled' end,
    case when e.status = 'open' then null else coalesce(e.cancelled_at, now()) end,
    a.joined_at
  from public.event_attendees a
  join public.events e on e.id = a.event_id
  where a.user_id <> e.organizer_id
  on conflict (event_id, guest_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function
  public.event_plans_guard(),
  public.event_plans_on_join(),
  public.event_plans_on_leave(),
  public.event_plans_on_cancel(),
  public.event_plans_backfill()
  from public, anon, authenticated;

-- The triggers above already hold their table locks for the rest of this
-- migration, so no join or withdraw can slip between them and the backfill.
select public.event_plans_backfill();

-- ── list_event_plans ──────────────────────────────────────────────────────
-- The caller's pending and completed plans. Names come from live profiles.
create function public.list_event_plans()
returns table(plan_id uuid, event_id uuid, title text, activity text, starts_at timestamptz,
  organizer_id uuid, guest_id uuid, organizer_name text, guest_name text,
  my_confirmed boolean, other_confirmed boolean, completed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  me uuid := public.event_viewer();
begin
  return query
  select p.id, p.event_id, e.title, e.activity, e.starts_at,
    case when p.organizer_id = me then me else p.id end,
    case when p.guest_id = me then me else p.id end,
    left(btrim(org.display_name), 40),
    left(btrim(gst.display_name), 40),
    case when p.organizer_id = me then p.organizer_confirmed_at is not null
         else p.guest_confirmed_at is not null end,
    case when p.organizer_id = me then p.guest_confirmed_at is not null
         else p.organizer_confirmed_at is not null end,
    p.completed_at
  from public.event_plans p
  join public.events e on e.id = p.event_id
  join public.profiles org on org.id = p.organizer_id
  join public.profiles gst on gst.id = p.guest_id
  where (p.organizer_id = me or p.guest_id = me)
    and public.event_person_ok(case when p.organizer_id = me then p.guest_id else p.organizer_id end)
    and not public.nearby_blocked(p.organizer_id, p.guest_id)
    and (p.completed_at is not null
         or (p.status = 'active' and e.status = 'open'))
  order by p.completed_at is not null, e.starts_at, p.id;
end $$;

-- ── confirm_event_plan ────────────────────────────────────────────────────
-- Sets only the caller's own side. Both sides serialize on the pair lock and
-- the plan row, so exactly one call stamps completed_at.
create function public.confirm_event_plan(p_plan_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.event_viewer();
  pl public.event_plans%rowtype;
  ev public.events%rowtype;
  peer uuid;
begin
  select * into pl from public.event_plans p
    where p.id = p_plan_id and (p.organizer_id = me or p.guest_id = me);
  if not found then raise exception 'unavailable'; end if;
  -- organizer_id / guest_id are immutable (event_plans_guard): safe unlocked.
  peer := case when pl.organizer_id = me then pl.guest_id else pl.organizer_id end;

  perform public.social_pair_lock(me, peer);
  -- FOR SHARE waits for a concurrent cancel and then sees its result.
  select * into ev from public.events e where e.id = pl.event_id for share;
  if not found then raise exception 'unavailable'; end if;
  select * into pl from public.event_plans p where p.id = p_plan_id for update;
  if not found then raise exception 'unavailable'; end if;

  if not public.event_person_ok(peer) or public.nearby_blocked(me, peer) then
    raise exception 'unavailable';
  end if;
  if pl.completed_at is not null then return; end if;  -- replay after completion
  if pl.status <> 'active' or ev.status <> 'open' then raise exception 'unavailable'; end if;
  if (case when pl.organizer_id = me then pl.organizer_confirmed_at
           else pl.guest_confirmed_at end) is not null then
    return;                                             -- replay of own side
  end if;
  if now() < ev.starts_at then raise exception 'not_started'; end if;

  if pl.organizer_id = me then
    update public.event_plans p
      set organizer_confirmed_at = now(),
          completed_at = case when p.guest_confirmed_at is not null then now() end
      where p.id = pl.id;
  else
    update public.event_plans p
      set guest_confirmed_at = now(),
          completed_at = case when p.organizer_confirmed_at is not null then now() end
      where p.id = pl.id;
  end if;
end $$;

revoke all on function public.list_event_plans(), public.confirm_event_plan(uuid)
  from public, anon;
grant execute on function public.list_event_plans(), public.confirm_event_plan(uuid)
  to authenticated;
