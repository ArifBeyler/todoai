-- Explicit "no preference" answers complete a question; the ranking below only
-- compares positive choices. The primary key guarantees one answer per question.
create function public.crush_questionnaire_complete(p_owner uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists(select from public.crush_answers where owner=p_owner offset 9 limit 1)
$$;
revoke all on function public.crush_questionnaire_complete(uuid) from public, anon, authenticated;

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
      and public.crush_questionnaire_complete(me)
      and public.crush_questionnaire_complete(b.owner)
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
