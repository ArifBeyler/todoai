-- Push for the social moments that so far only showed up when the app was
-- opened: a new request to connect, a request being accepted, and someone
-- joining your event. Delivered through the existing dm_push_outbox /
-- dispatch-notifications pipeline (claim → prepare → APNs → finish).
--
-- * Opt-in per device: only installations whose app knows the new routes call
--   register_social_device, so older builds never get a push they cannot open.
-- * The account preference is profile_private.notify_requests (already in the
--   baseline, default true); Ayarlar → Arkadaşlık istekleri now writes it.
-- * No names in the alert text. The payload carries only what the tap needs;
--   prepare_authorized_push rechecks the relationship, blocks and account
--   state right before sending.
-- * Plus housekeeping: finished outbox rows and old notices are pruned daily,
--   and a widget push token APNs rejects is cleared.

alter table public.dm_push_devices add column social_push boolean not null default false;

create function public.register_social_device(installation_id uuid, generation bigint, enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid := public.require_real_account();
begin
  update public.dm_push_devices d set social_push = coalesce(enabled, false)
    from public.dm_push_installations i
    where i.id = register_social_device.installation_id
      and i.generation = register_social_device.generation
      and d.installation_id = i.id and d.user_id = me;
end $$;
revoke all on function public.register_social_device(uuid, bigint, boolean) from public, anon;
grant execute on function public.register_social_device(uuid, bigint, boolean) to authenticated;

create table public.social_notices (
  id uuid primary key default gen_random_uuid(),
  recipient uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('request', 'accepted', 'event_plan')),
  -- friendships.id for request/accepted, event_plans.id for event_plan.
  subject uuid not null,
  created_at timestamptz not null default now()
);
create index social_notices_recent on public.social_notices(recipient, kind, subject, created_at desc);
create index social_notices_age on public.social_notices(created_at);
alter table public.social_notices enable row level security;
revoke all on public.social_notices from public, anon, authenticated;

-- Every outbox row is exactly one of: message, crush alert, social notice.
do $$
declare c text;
begin
  for c in select conname from pg_constraint
    where conrelid = 'public.dm_push_outbox'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%num_nonnulls%'
  loop
    execute format('alter table public.dm_push_outbox drop constraint %I', c);
  end loop;
end $$;
alter table public.dm_push_outbox
  add column social_notice uuid references public.social_notices(id) on delete cascade,
  add constraint dm_push_outbox_one_kind check (num_nonnulls(message_id, crush_alert, social_notice) = 1),
  add unique (social_notice, device_id);

-- One notice per (recipient, kind, subject) per day; a re-request after a
-- removal the next day notifies again.
create function public.enqueue_social_notice(p_recipient uuid, p_kind text, p_subject uuid)
returns void language plpgsql security definer set search_path='' as $$
declare notice uuid;
begin
  if p_recipient is null or p_subject is null then return; end if;
  if not exists (select from public.dm_push_devices d
      join public.profile_private pp on pp.user_id = d.user_id and pp.notify_requests
      where d.user_id = p_recipient and d.social_push) then return; end if;
  if exists (select from public.social_notices n where n.recipient = p_recipient and n.kind = p_kind
      and n.subject = p_subject and n.created_at > now() - interval '24 hours') then return; end if;
  insert into public.social_notices(recipient, kind, subject) values (p_recipient, p_kind, p_subject)
    returning id into notice;
  insert into public.dm_push_outbox(social_notice, device_id, recipient_id)
    select notice, d.id, p_recipient from public.dm_push_devices d
      where d.user_id = p_recipient and d.social_push
    on conflict do nothing;
end $$;
revoke all on function public.enqueue_social_notice(uuid, text, uuid) from public, anon, authenticated;

create function public.friendship_social_push() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.hidden_by_safety then return null; end if;
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status <> 'pending' or old.requester_id <> new.requester_id) then
    perform public.enqueue_social_notice(new.addressee_id, 'request', new.id);
  elsif tg_op = 'UPDATE' and new.status = 'accepted' and old.status = 'pending' then
    perform public.enqueue_social_notice(new.requester_id, 'accepted', new.id);
  end if;
  return null;
end $$;
revoke all on function public.friendship_social_push() from public, anon, authenticated;
create trigger friendships_social_push after insert or update of status, requester_id on public.friendships
  for each row execute function public.friendship_social_push();

create function public.event_plan_social_push() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.status = 'active' then
    perform public.enqueue_social_notice(new.organizer_id, 'event_plan', new.id);
  end if;
  return null;
end $$;
revoke all on function public.event_plan_social_push() from public, anon, authenticated;
create trigger event_plans_social_push after insert on public.event_plans
  for each row execute function public.event_plan_social_push();

-- Same body as 20261225 plus the social branch. prepare_dm_push (20261228)
-- wraps this and adds the device language.
create or replace function public.prepare_authorized_push(job_id uuid, job_lease uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare j public.dm_push_outbox%rowtype;
begin
  select * into j from public.dm_push_outbox where id=job_id and lease_id=job_lease and status='sending';
  if not found then return null; end if;
  if j.message_id is not null then return public.prepare_message_alert(job_id,job_lease); end if;
  if j.social_notice is not null then
    return (select jsonb_build_object('type','social','kind',n.kind,'token',d.token,'environment',d.environment,
        'topic',d.topic,'recipient',d.user_id,'thread',n.kind||':'||n.subject::text,
        'subject',case when n.kind='event_plan' then n.subject::text end,
        'other',case when n.kind='accepted' then f.addressee_id::text end)
      from public.social_notices n
      join public.dm_push_devices d on d.id=j.device_id and d.user_id=j.recipient_id and d.user_id=n.recipient and d.social_push
      join public.profile_private pp on pp.user_id=d.user_id and pp.notify_requests
      left join public.friendships f on n.kind in ('request','accepted') and f.id=n.subject
      left join public.event_plans p on n.kind='event_plan' and p.id=n.subject
      where n.id=j.social_notice
        and j.available_at>now() and j.attempts<=8 and j.created_at>now()-interval '24 hours'
        and public.direct_message_account_ok(d.user_id)
        and case n.kind
          when 'request' then f.status='pending' and f.addressee_id=d.user_id and not f.hidden_by_safety
            and not public.nearby_blocked(f.requester_id,f.addressee_id)
          when 'accepted' then f.status='accepted' and f.requester_id=d.user_id and not f.hidden_by_safety
            and not public.nearby_blocked(f.requester_id,f.addressee_id)
            and public.direct_message_account_ok(f.addressee_id)
          when 'event_plan' then p.status='active' and p.organizer_id=d.user_id
            and not public.nearby_blocked(p.organizer_id,p.guest_id)
          else false end);
  end if;
  return (select jsonb_build_object('type','crush_suggestions','token',d.token,'environment',d.environment,
      'topic',d.topic,'recipient',d.user_id,'thread',j.crush_alert)
    from public.dm_push_devices d where d.id=j.device_id and d.user_id=j.recipient_id
    and d.crush_zone is not null and extract(hour from now() at time zone d.crush_zone) between 9 and 20
    and j.available_at>now() and j.created_at>now()-interval '24 hours' and j.attempts<=8
    and exists(select from public.ranked_crushes(d.user_id) r join public.crush_alert_peers ap
      on ap.alert=j.crush_alert and ap.peer=r.peer and ap.recipient=d.user_id));
end $$;
revoke all on function public.prepare_authorized_push(uuid,uuid) from public,anon,authenticated,service_role;

-- ── Housekeeping ───────────────────────────────────────────────────────────
create function public.prune_push_history() returns void
language sql security definer set search_path='' as $$
  delete from public.dm_push_outbox
    where status in ('sent','skipped','failed') and updated_at < now() - interval '7 days';
  delete from public.social_notices where created_at < now() - interval '30 days';
$$;
revoke all on function public.prune_push_history() from public, anon, authenticated;
select cron.schedule('crushdot-push-prune', '17 3 * * *', 'select public.prune_push_history()');

-- Called by dispatch-notifications when APNs answers Unregistered or
-- BadDeviceToken for a widget token. The installation stays; the app sets a
-- fresh token on its next sync.
create function public.clear_widget_push_token(p_token text) returns void
language sql security definer set search_path='' as $$
  update public.widget_installations set push_token = null, push_environment = null
    where push_token = p_token
$$;
revoke all on function public.clear_widget_push_token(text) from public, anon, authenticated;
grant execute on function public.clear_widget_push_token(text) to service_role;
