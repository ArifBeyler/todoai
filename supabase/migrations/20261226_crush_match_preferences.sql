-- Preferences are private to the account. Existing members acquire no default
-- gender or audience: they become eligible again after choosing for themselves.
create table public.crush_match_preferences (
  owner uuid primary key references public.profiles(id) on delete cascade,
  gender text not null check (gender in ('woman', 'man', 'nonbinary', 'self_described', 'undisclosed')),
  description text,
  interested_in text[] not null,
  check (case when gender = 'self_described'
    then description is not null and char_length(description) between 1 and 80
    else description is null end),
  check (array_ndims(interested_in) = 1 and cardinality(interested_in) between 1 and 3
    and array_position(interested_in, null) is null
    and (interested_in = array['everyone'] or interested_in <@ array['woman','man','nonbinary']))
);
alter table public.crush_match_preferences enable row level security;
revoke all on public.crush_match_preferences from public, anon, authenticated;

create function public.crush_get_match_preferences() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.event_viewer();
begin
  return (select jsonb_build_object('gender', p.gender, 'description', p.description, 'interested_in', p.interested_in)
    from public.crush_match_preferences p where p.owner = me);
end $$;

create function public.crush_set_match_preferences(p_gender text, p_description text, p_interested_in text[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_real_account();
  label text := public.event_normalize(p_description);
  audience text[];
begin
  -- Serialize simultaneous visibility and settings changes for this owner.
  perform 1 from public.profiles where id = me for update;
  if p_gender is null and p_description is null and p_interested_in is null then
    delete from public.crush_members where owner = me;
    delete from public.crush_match_preferences where owner = me;
    return;
  end if;
  perform public.event_viewer();
  if p_gender is null or p_gender not in ('woman','man','nonbinary','self_described','undisclosed')
     or (p_gender = 'self_described' and (label is null or char_length(label) > 80))
     or (p_gender <> 'self_described' and label is not null)
     or p_interested_in is null or cardinality(p_interested_in) not between 1 and 3
     or array_ndims(p_interested_in) <> 1 then
    raise exception 'invalid_match_preferences';
  end if;
  if array_position(p_interested_in, null) is not null or not (
    p_interested_in = array['everyone'] or p_interested_in <@ array['woman','man','nonbinary']
  ) then raise exception 'invalid_match_preferences'; end if;
  select array_agg(distinct interest order by interest) into audience from unnest(p_interested_in) interest;
  insert into public.crush_match_preferences(owner,gender,description,interested_in)
    values(me,p_gender,label,audience)
    on conflict(owner) do update set gender=excluded.gender, description=excluded.description,
      interested_in=excluded.interested_in;
end $$;

create or replace function public.crush_set_visibility(p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.require_real_account();
begin
  perform 1 from public.profiles where id = me for update;
  if p_enabled then
    perform public.event_viewer();
    if not exists(select from public.crush_match_preferences where owner = me) then
      raise exception 'match_preferences_required';
    end if;
    insert into public.crush_members values(me) on conflict do nothing;
  else
    delete from public.crush_members where owner = me;
  end if;
end $$;

revoke all on function public.crush_get_match_preferences(),
  public.crush_set_match_preferences(text,text,text[]) from public, anon, authenticated;
grant execute on function public.crush_get_match_preferences(),
  public.crush_set_match_preferences(text,text,text[]) to authenticated;

-- One ranking for both the visible list and notification delivery.
create or replace function public.ranked_crushes(me uuid)
returns table(peer uuid,name text,years integer,avatar jsonb,reason text,choice integer)
language sql stable security definer set search_path='' as $$
  with compared as (
    select b.owner,q.topic,a.question,a.choice as answer,a.choice=b.choice as agrees
    from public.crush_answers a
    join public.crush_answers b on b.question=a.question and b.owner<>me and b.choice>0
    join public.crush_members m on m.owner=b.owner
    join public.crush_match_preferences viewer on viewer.owner=me
    join public.crush_match_preferences candidate on candidate.owner=b.owner
      and ('everyone'=any(viewer.interested_in) or candidate.gender=any(viewer.interested_in))
      and ('everyone'=any(candidate.interested_in) or viewer.gender=any(candidate.interested_in))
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
