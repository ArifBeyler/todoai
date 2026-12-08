-- A daily map reveal can start a request. Only the recipient's consent creates
-- a friendship. Safety actions use a reveal or an existing relationship.
create table public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_target on public.blocks(blocked_id);

-- Reports survive account deletion so that moderation can finish a case.
create table public.moderation_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null,
  target_id uuid not null,
  reason text not null check (reason in ('harassment','fake','underage','other')),
  status text not null default 'open' check (status in ('open','reviewed','closed')),
  created_at timestamptz not null default now(),
  unique (reporter_id, target_id),
  check (reporter_id <> target_id)
);
create index moderation_reports_open on public.moderation_reports(created_at) where status = 'open';
alter table public.blocks enable row level security;
alter table public.moderation_reports enable row level security;
revoke all on public.blocks, public.moderation_reports from public, anon, authenticated;
grant select, update (status) on public.moderation_reports to service_role;

alter table public.friendships
  add column via_nearby boolean not null default false,
  add column hidden_by_safety boolean not null default false;
-- Metadata updates don't constitute transitions. Keep validating all changes
-- to the pair and its status.
drop trigger friendships_transition on public.friendships;
create trigger friendships_transition before insert or update of status, requester_id, addressee_id
  on public.friendships for each row execute function public.friendships_check_transition();

alter policy "friendships: read own" on public.friendships using (
  not hidden_by_safety and (select auth.uid()) in (requester_id, addressee_id)
);
alter policy "profiles: read friends and pending" on public.profiles using (
  exists (select 1 from public.friendships f
    where (f.status = 'accepted' or (f.status = 'pending' and not f.via_nearby))
      and ((f.requester_id = (select auth.uid()) and f.addressee_id = profiles.id)
        or (f.addressee_id = (select auth.uid()) and f.requester_id = profiles.id)))
);

create or replace function public.nearby_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;
revoke execute on function public.nearby_blocked(uuid,uuid) from public, anon, authenticated;

create function public.social_pair_lock(a uuid,b uuid) returns void
language sql volatile set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended(
    'crushdot.relationship:' || least(a,b)::text || greatest(a,b)::text, 0))
$$;
revoke execute on function public.social_pair_lock(uuid,uuid) from public, anon, authenticated;

-- All invite redemptions, including the "already friends" branch, attempt an
-- INSERT before reading the existing pair. Serialize that decision with block.
create function public.guard_social_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.social_pair_lock(new.requester_id,new.addressee_id);
  if public.nearby_blocked(new.requester_id,new.addressee_id) then
    raise exception 'unavailable';
  end if;
  return new;
end $$;
revoke execute on function public.guard_social_insert() from public, anon, authenticated;
create trigger friendships_guard_block before insert on public.friendships
  for each row execute function public.guard_social_insert();

create function public.own_nearby_target(person_key uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select r.target_id from public.nearby_reveals r
  where r.viewer_id = (select auth.uid()) and r.day = public.nearby_today()
    and r.token = person_key and r.target_id <> r.viewer_id
$$;
revoke execute on function public.own_nearby_target(uuid) from public, anon, authenticated;

create function public.nearby_request(person_key uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_real_account();
  target uuid := public.own_nearby_target(person_key);
  cell public.nearby_presence%rowtype;
  result text;
begin
  if target is null then raise exception 'unavailable'; end if;
  perform public.social_pair_lock(me,target);
  select * into cell from public.nearby_presence p where p.user_id = me;
  if public.nearby_viewer_state() <> 'ok' or cell.cell_lat is null
     or cell.updated_at <= now() - interval '3 days'
     or not public.nearby_eligible(me,cell.cell_lat,cell.cell_lon,target)
  then raise exception 'unavailable'; end if;
  result := public.send_friend_request(target);
  if result = 'pending' then
    update public.friendships f set via_nearby = true
    where f.requester_id=me and f.addressee_id=target and not f.via_nearby;
  end if;
  return result;
end $$;

create or replace function public.respond_friend_request(requester uuid, accept boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_real_account();
  edge public.friendships%rowtype;
  next_status text := case when accept then 'accepted' else 'declined' end;
begin
  if accept is null then raise exception 'invalid_answer'; end if;
  perform public.social_pair_lock(me,requester);
  select * into edge from public.friendships f
    where f.requester_id=requester and f.addressee_id=me for update;
  if not found or edge.hidden_by_safety or public.nearby_blocked(me,requester)
  then raise exception 'no_pending_request'; end if;
  if edge.status=next_status then return next_status; end if;
  if edge.status <> 'pending' then raise exception 'no_pending_request'; end if;
  if accept and edge.via_nearby and
    (public.nearby_viewer_state() <> 'ok' or not public.nearby_account_ok(requester)
     or not public.nearby_adult(requester))
  then raise exception 'unavailable'; end if;
  update public.friendships set status=next_status,responded_at=now() where id=edge.id;
  return next_status;
end $$;

-- Report retries preserve the original case/reason. Accept safety actions even
-- after a block or changed location, while still enforcing caller provenance.
create function public.apply_relationship_safety(target uuid, map_key uuid, report_reason text, reporting boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_real_account();
  subject uuid;
begin
  if reporting and (report_reason is null or report_reason not in ('harassment','fake','underage','other'))
  then raise exception 'invalid_reason'; end if;
  if map_key is not null then
    subject := public.own_nearby_target(map_key);
  else
    select case when f.requester_id=me then f.addressee_id else f.requester_id end into subject
      from public.friendships f where least(f.requester_id,f.addressee_id)=least(me,target)
       and greatest(f.requester_id,f.addressee_id)=greatest(me,target) and target is not null;
  end if;
  if subject is null or subject=me then raise exception 'unavailable'; end if;
  perform public.social_pair_lock(me,subject);
  if reporting then
    insert into public.moderation_reports(reporter_id,target_id,reason)
      values(me,subject,report_reason) on conflict (reporter_id,target_id) do nothing;
  end if;
  -- A deleted account can still be reported via a valid reveal.
  if exists(select 1 from public.profiles where id=subject) then
    insert into public.blocks(blocker_id,blocked_id) values(me,subject) on conflict do nothing;
  end if;
  update public.friendships f set hidden_by_safety=true
    where least(f.requester_id,f.addressee_id)=least(me,subject)
      and greatest(f.requester_id,f.addressee_id)=greatest(me,subject) and not f.hidden_by_safety;
  update public.friendships f set status='removed',responded_at=now()
    where least(f.requester_id,f.addressee_id)=least(me,subject)
      and greatest(f.requester_id,f.addressee_id)=greatest(me,subject)
      and f.status in ('accepted','pending');
end $$;
revoke execute on function public.apply_relationship_safety(uuid,uuid,text,boolean) from public,anon,authenticated;

create function public.nearby_block(person_key uuid) returns void
language sql security definer set search_path='' as $$
  select public.apply_relationship_safety(null,person_key,null,false)
$$;
create function public.nearby_report(person_key uuid,reason text) returns void
language sql security definer set search_path='' as $$
  select public.apply_relationship_safety(null,person_key,reason,true)
$$;
create function public.relationship_block(other uuid) returns void
language sql security definer set search_path='' as $$
  select public.apply_relationship_safety(other,null,null,false)
$$;
create function public.relationship_report(other uuid,reason text) returns void
language sql security definer set search_path='' as $$
  select public.apply_relationship_safety(other,null,reason,true)
$$;

create function public.nearby_request_states() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_object_agg(r.token,case when f.status='accepted' then 'accepted'
    when f.requester_id=r.viewer_id then 'outgoing' else 'incoming' end),'{}'::jsonb)
  from public.nearby_reveals r join public.friendships f
    on least(f.requester_id,f.addressee_id)=least(r.viewer_id,r.target_id)
      and greatest(f.requester_id,f.addressee_id)=greatest(r.viewer_id,r.target_id)
  where r.viewer_id=(select auth.uid()) and r.day=public.nearby_today()
    and f.status in ('pending','accepted') and not f.hidden_by_safety
    and (select public.nearby_viewer_state())='ok'
$$;

create function public.pending_request_cards()
returns table(requester_id uuid,addressee_id uuid,display_name text,avatar jsonb)
language sql stable security definer set search_path='' as $$
  select f.requester_id,f.addressee_id,p.display_name,public.nearby_avatar(p.avatar)
  from public.friendships f join public.profiles p on p.id=case
    when f.requester_id=(select auth.uid()) then f.addressee_id else f.requester_id end
  where (select auth.uid()) in (f.requester_id,f.addressee_id)
    and f.status='pending' and not f.hidden_by_safety
    and (select public.is_real_account()) and (select public.nearby_account_ok(auth.uid()))
  order by f.created_at desc
$$;

revoke all on function public.nearby_request(uuid),public.respond_friend_request(uuid,boolean),
 public.nearby_block(uuid), public.nearby_report(uuid,text), public.relationship_block(uuid),
 public.relationship_report(uuid,text), public.nearby_request_states(), public.pending_request_cards()
 from public,anon;
grant execute on function public.nearby_request(uuid),public.respond_friend_request(uuid,boolean),
 public.nearby_block(uuid), public.nearby_report(uuid,text), public.relationship_block(uuid),
 public.relationship_report(uuid,text), public.nearby_request_states(), public.pending_request_cards()
 to authenticated;
