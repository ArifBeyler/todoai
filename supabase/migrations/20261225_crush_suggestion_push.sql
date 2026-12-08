-- One ranking for both the visible list and notification delivery.
create function public.ranked_crushes(me uuid)
returns table(peer uuid,name text,years integer,avatar jsonb,reason text,choice integer)
language sql stable security definer set search_path='' as $$
  with compared as (
    select b.owner,q.topic,a.question,a.choice as answer,a.choice=b.choice as agrees
    from public.crush_answers a
    join public.crush_answers b on b.question=a.question and b.owner<>me and b.choice>0
    join public.crush_members m on m.owner=b.owner
    join public.crush_questions q on q.id=a.question
    where a.owner=me and a.choice>0 and public.event_person_ok(me)
      and exists(select from public.crush_members m where m.owner=me)
  ), topics as (
    select c.owner,c.topic,count(*) as n,avg(c.agrees::int) as score,
      min(c.question) filter(where c.agrees and c.topic between 6 and 19) as shared
    from compared c group by c.owner,c.topic
  ), ranked as (
    select t.owner,avg(t.score) as score,min(t.shared) as shared
    from topics t group by t.owner
    having sum(t.n)>=5 and count(*)>=3 and avg(t.score)>=0.65 and min(t.shared) is not null
  )
  select r.owner,left(p.display_name,40)::text,public.profile_age_years(r.owner),
    public.nearby_avatar(p.avatar),r.shared,a.choice::integer
  from ranked r join public.profiles p on p.id=r.owner
  join public.crush_answers a on a.owner=me and a.question=r.shared
  where public.event_person_ok(r.owner) and not public.nearby_blocked(me,r.owner)
    and not exists(select from public.friendships f where
      (f.requester_id=me and f.addressee_id=r.owner) or (f.requester_id=r.owner and f.addressee_id=me))
    and not exists(select from public.moderation_reports mr where
      (mr.reporter_id=me and mr.target_id=r.owner) or (mr.reporter_id=r.owner and mr.target_id=me))
  order by r.score desc,r.owner limit 3;
$$;
revoke all on function public.ranked_crushes(uuid) from public,anon,authenticated;

create or replace function public.crush_suggestions()
returns table(name text,years integer,avatar jsonb,reason text,choice integer)
language sql stable security definer set search_path='' as $$
  select r.name,r.years,r.avatar,r.reason,r.choice from public.ranked_crushes(public.event_viewer()) with ordinality r order by r.ordinality
$$;

-- Only installations running a version that knows the list route subscribe.
alter table public.dm_push_devices add column crush_zone text;
create function public.register_crush_device(installation_id uuid,generation bigint,zone text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.require_real_account();
begin
  if zone is not null and not exists(select from pg_catalog.pg_timezone_names z where z.name=zone)
    then raise exception 'invalid_zone'; end if;
  update public.dm_push_devices d set crush_zone=zone
    from public.dm_push_installations i where i.id=register_crush_device.installation_id
    and i.generation=register_crush_device.generation and d.installation_id=i.id and d.user_id=me;
end $$;
revoke all on function public.register_crush_device(uuid,bigint,text) from public,anon;
grant execute on function public.register_crush_device(uuid,bigint,text) to authenticated;

create table public.crush_alerts (
 id uuid primary key default gen_random_uuid(), recipient uuid not null references public.crush_members(owner) on delete cascade,
 created_at timestamptz not null default now()
);
create index crush_alert_recency on public.crush_alerts(recipient,created_at desc);
create table public.crush_alert_peers (
 recipient uuid not null references public.crush_members(owner) on delete cascade,
 peer uuid not null references public.crush_members(owner) on delete cascade,
 alert uuid not null references public.crush_alerts(id) on delete cascade, primary key(recipient,peer)
);
alter table public.crush_alerts enable row level security;
alter table public.crush_alert_peers enable row level security;
revoke all on public.crush_alerts,public.crush_alert_peers from public,anon,authenticated;
alter table public.dm_push_outbox alter column message_id drop not null,
  add column crush_alert uuid references public.crush_alerts(id) on delete cascade,
  add check(num_nonnulls(message_id,crush_alert)=1), add unique(crush_alert,device_id);

create function public.collect_crush_alerts() returns void
language plpgsql security definer set search_path='' as $$
declare me uuid; peers uuid[]; alert_id uuid;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('crushdot.collect_crush_alerts',0)) then return; end if;
  for me in select m.owner from public.crush_members m
    where exists(select from public.dm_push_devices d where d.user_id=m.owner and d.crush_zone is not null
      and extract(hour from now() at time zone d.crush_zone) between 9 and 20)
    and not exists(select from public.crush_alerts a where a.recipient=m.owner and a.created_at>now()-interval '24 hours')
  loop
    select array_agg(r.peer) into peers from public.ranked_crushes(me) r
      where not exists(select from public.crush_alert_peers ap where ap.recipient=me and ap.peer=r.peer);
    if peers is null then continue; end if;
    insert into public.crush_alerts(recipient) values(me) returning id into alert_id;
    insert into public.crush_alert_peers select me,p,alert_id from unnest(peers) p;
    insert into public.dm_push_outbox(crush_alert,device_id,recipient_id)
      select alert_id,d.id,me from public.dm_push_devices d where d.user_id=me and d.crush_zone is not null
        and extract(hour from now() at time zone d.crush_zone) between 9 and 20;
  end loop;
end $$;
revoke all on function public.collect_crush_alerts() from public,anon,authenticated;

alter function public.prepare_dm_push(uuid,uuid) rename to prepare_message_alert;
revoke all on function public.prepare_message_alert(uuid,uuid) from service_role;
create function public.prepare_dm_push(job_id uuid,job_lease uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare j public.dm_push_outbox%rowtype;
begin
  select * into j from public.dm_push_outbox where id=job_id and lease_id=job_lease and status='sending';
  if not found then return null; end if;
  if j.message_id is not null then return public.prepare_message_alert(job_id,job_lease); end if;
  return (select jsonb_build_object('type','crush_suggestions','token',d.token,'environment',d.environment,
      'topic',d.topic,'recipient',d.user_id,'thread',j.crush_alert)
    from public.dm_push_devices d where d.id=j.device_id and d.user_id=j.recipient_id
    and d.crush_zone is not null and extract(hour from now() at time zone d.crush_zone) between 9 and 20
    and j.available_at>now() and j.created_at>now()-interval '24 hours' and j.attempts<=8
    and exists(select from public.ranked_crushes(d.user_id) r join public.crush_alert_peers ap
      on ap.alert=j.crush_alert and ap.peer=r.peer and ap.recipient=d.user_id));
end $$;
revoke all on function public.prepare_dm_push(uuid,uuid) from public,anon,authenticated;
grant execute on function public.prepare_dm_push(uuid,uuid) to service_role;
select cron.schedule('crushdot-new-suggestions','*/5 * * * *','select public.collect_crush_alerts()');
