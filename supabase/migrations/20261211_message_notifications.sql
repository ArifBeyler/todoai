-- Read receipts stay private to their reader. A client acknowledges only a
-- rendered message from this same thread; older devices cannot rewind it.
create table public.dm_read_watermarks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  friendship_id uuid not null references public.friendships(id) on delete cascade,
  seen_position bigint not null,
  primary key(user_id,friendship_id)
);
-- Secret per-install UUID and advancing client generation bind account changes.
-- Tombstones remain after opt-out so delayed registration cannot resurrect it.
create table public.dm_push_installations (
  id uuid primary key, generation bigint not null check(generation>0)
);
alter table public.dm_push_installations enable row level security;
revoke all on public.dm_push_installations from public,anon,authenticated;
create table public.dm_push_devices (
  id uuid primary key default gen_random_uuid(),
  installation_id uuid not null unique references public.dm_push_installations(id),
  user_id uuid not null references public.profiles(id) on delete cascade,
  token text not null check(length(token) between 32 and 512 and token ~ '^[0-9a-f]+$'),
  environment text not null check(environment in ('sandbox','production')),
  topic text not null check(topic in ('com.arifbeyler.dayframe','com.arifbeyler.dayframe.pushqa')),
  registered_at timestamptz not null default now(),
  unique(environment,topic,token)
);
create index dm_push_devices_user on public.dm_push_devices(user_id);
create table public.dm_push_outbox (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.direct_messages(id) on delete cascade,
  device_id uuid not null references public.dm_push_devices(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check(status in ('pending','sending','sent','skipped','failed')),
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  lease_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  provider_status int,
  unique(message_id,device_id)
);
create index dm_push_work on public.dm_push_outbox(available_at) where status in ('pending','sending');
alter table public.dm_read_watermarks enable row level security;
alter table public.dm_push_devices enable row level security;
alter table public.dm_push_outbox enable row level security;
revoke all on public.dm_read_watermarks,public.dm_push_devices,public.dm_push_outbox from public,anon,authenticated;

create function public.dm_unread_for(reader uuid) returns table(other_id uuid,unread_count int)
language sql stable security definer set search_path='' as $$
  select m.sender_id,count(*)::int
  from public.friendships f join public.direct_messages m on m.friendship_id=f.id
  left join public.dm_read_watermarks w on w.user_id=reader and w.friendship_id=f.id
  where reader in (f.requester_id,f.addressee_id) and m.sender_id<>reader
    and m.position>coalesce(w.seen_position,0) and f.status='accepted' and not f.hidden_by_safety
    and public.direct_message_account_ok(reader) and public.direct_message_account_ok(m.sender_id)
    and not public.nearby_blocked(reader,m.sender_id)
  group by m.sender_id
$$;
create function public.dm_unread_counts() returns table(other_id uuid,unread_count int)
language sql stable security definer set search_path='' as $$
  select * from public.dm_unread_for((select auth.uid())) where (select public.is_real_account())
$$;
create function public.mark_direct_messages_read(other uuid,through_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); edge uuid:=public.direct_message_edge(other); pos bigint;
begin
  select m.position into pos from public.direct_messages m where m.id=through_id and m.friendship_id=edge;
  if pos is null then raise exception 'unavailable'; end if;
  insert into public.dm_read_watermarks as w(user_id,friendship_id,seen_position) values(me,edge,pos)
    on conflict(user_id,friendship_id) do update set seen_position=excluded.seen_position
    where w.seen_position<excluded.seen_position;
end $$;

create function public.advance_dm_installation(installation_id uuid,generation bigint) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if installation_id is null or generation is null or generation <= 0 or generation>9007199254740991 then
    raise exception 'invalid_registration';
  end if;
  insert into public.dm_push_installations as i(id,generation) values(installation_id,generation)
    on conflict(id) do update set generation=excluded.generation where i.generation<excluded.generation;
  return found;
end $$;
revoke all on function public.advance_dm_installation(uuid,bigint) from public,anon,authenticated;

create function public.register_dm_push(token text,environment text,installation_id uuid,topic text,generation bigint) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=public.require_real_account(); normalized text:=lower(trim(token)); existing public.dm_push_devices%rowtype;
begin
  if not public.nearby_account_ok(me) then raise exception 'unavailable'; end if;
  if normalized is null or length(normalized) not between 32 and 512 or normalized !~ '^[0-9a-f]+$' or length(normalized)%2<>0
    or environment is null or environment not in ('sandbox','production') or topic is null
    or topic not in ('com.arifbeyler.dayframe','com.arifbeyler.dayframe.pushqa')
  then raise exception 'invalid_registration'; end if;
  if not public.advance_dm_installation(installation_id,generation) then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('crushdot.push.token:'||environment||topic||normalized,0));
  -- A token being reported by another installation cannot silently transfer
  -- to a guessed device id; rotation/rebind requires the installation secret.
  if exists(select 1 from public.dm_push_devices d where d.token=normalized
      and d.environment=register_dm_push.environment and d.topic=register_dm_push.topic and d.installation_id<>register_dm_push.installation_id)
    then raise exception 'installation_conflict'; end if;
  select * into existing from public.dm_push_devices d where d.installation_id=register_dm_push.installation_id for update;
  if existing.user_id=me and existing.token=normalized and existing.environment=environment and existing.topic=topic then
    update public.dm_push_devices set registered_at=clock_timestamp() where id=existing.id;
    return;
  end if;
  -- Rotating the row id cascades pending deliveries for its prior owner/token.
  delete from public.dm_push_devices d where d.id=existing.id;
  insert into public.dm_push_devices(user_id,installation_id,token,environment,topic)
  values(me,register_dm_push.installation_id,normalized,register_dm_push.environment,register_dm_push.topic);
end $$;
create function public.unregister_dm_push(installation_id uuid,generation bigint) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'unavailable'; end if;
  if not public.advance_dm_installation(installation_id,generation) then return; end if;
  delete from public.dm_push_devices d where d.installation_id=unregister_dm_push.installation_id;
end $$;

create function public.enqueue_dm_push() returns trigger
language plpgsql security definer set search_path='' as $$
declare recipient uuid;
begin
  select case when f.requester_id=new.sender_id then f.addressee_id else f.requester_id end into recipient
    from public.friendships f where f.id=new.friendship_id;
  insert into public.dm_push_outbox(message_id,device_id,recipient_id)
  select new.id,d.id,recipient from public.dm_push_devices d
    join public.profile_private p on p.user_id=d.user_id and p.notify_messages
    where d.user_id=recipient on conflict do nothing;
  return null;
end $$;
create trigger direct_messages_enqueue after insert on public.direct_messages
  for each row execute function public.enqueue_dm_push();

-- Lease one bounded batch. An expired lease can be retried. A stale worker
-- cannot acknowledge a new worker's attempt.
create function public.claim_dm_push() returns table(job_id uuid,job_lease uuid)
language sql security definer set search_path='' as $$
  with due as (
    select j.id from public.dm_push_outbox j where j.status in ('pending','sending')
      and j.available_at<=now() order by j.available_at,j.id limit 20 for update skip locked
  ) update public.dm_push_outbox j set status='sending',lease_id=gen_random_uuid(),
      attempts=j.attempts+1,available_at=now()+interval '3 minutes',updated_at=now()
    from due where due.id=j.id returning j.id,j.lease_id
$$;
-- Recheck current registration, owner's preferences, unread position and both
-- parties immediately before contacting APNs. Only the dispatcher can call it.
create function public.prepare_dm_push(job_id uuid,job_lease uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('token',d.token,'environment',d.environment,'topic',d.topic,'sender',m.sender_id,
    'recipient',d.user_id,'message',m.id,'thread',f.id,
    'badge',(select coalesce(sum(u.unread_count),0) from public.dm_unread_for(d.user_id) u))
  from public.dm_push_outbox j join public.dm_push_devices d on d.id=j.device_id and d.user_id=j.recipient_id
  join public.direct_messages m on m.id=j.message_id join public.friendships f on f.id=m.friendship_id
  join public.profile_private pp on pp.user_id=d.user_id and pp.notify_messages
  left join public.dm_read_watermarks w on w.friendship_id=f.id and w.user_id=d.user_id
  where j.id=job_id and j.lease_id=job_lease and j.status='sending' and j.available_at>now()
    and j.attempts<=8 and j.created_at>now()-interval '24 hours'
    and m.position>coalesce(w.seen_position,0) and f.status='accepted' and not f.hidden_by_safety
    and public.direct_message_account_ok(d.user_id) and public.direct_message_account_ok(m.sender_id)
    and not public.nearby_blocked(d.user_id,m.sender_id)
$$;
create function public.finish_dm_push(job_id uuid,job_lease uuid,outcome text,http_status int,
                                      invalid_before timestamptz default null) returns void
language plpgsql security definer set search_path='' as $$
declare job public.dm_push_outbox%rowtype;
begin
  if outcome not in ('sent','retry','skipped','failed','invalid_token') or outcome is null then raise exception 'invalid_outcome'; end if;
  select * into job from public.dm_push_outbox j where j.id=job_id and j.lease_id=job_lease and j.status='sending' for update;
  if not found then return; end if;
  if outcome='invalid_token' then
    delete from public.dm_push_devices d where d.id=job.device_id and d.registered_at<=coalesce(invalid_before,job.updated_at);
  end if;
  update public.dm_push_outbox set status=case
    when outcome='retry' and job.attempts<8 then 'pending'
    when outcome in ('retry','invalid_token') then 'failed' else outcome end,
    available_at=now()+make_interval(secs=>least(3600,15*(2^least(job.attempts,8))::int)),
    lease_id=null,updated_at=now(),provider_status=http_status where id=job_id;
end $$;
revoke all on function public.dm_unread_for(uuid),public.enqueue_dm_push(),public.claim_dm_push(),
  public.prepare_dm_push(uuid,uuid),public.finish_dm_push(uuid,uuid,text,int,timestamptz) from public,anon,authenticated;
grant execute on function public.claim_dm_push(),public.prepare_dm_push(uuid,uuid),
  public.finish_dm_push(uuid,uuid,text,int,timestamptz) to service_role;
revoke all on function public.dm_unread_counts(),public.mark_direct_messages_read(uuid,uuid),
 public.register_dm_push(text,text,uuid,text,bigint),public.unregister_dm_push(uuid,bigint) from public,anon;
grant execute on function public.dm_unread_counts(),public.mark_direct_messages_read(uuid,uuid),
 public.register_dm_push(text,text,uuid,text,bigint),public.unregister_dm_push(uuid,bigint) to authenticated;
