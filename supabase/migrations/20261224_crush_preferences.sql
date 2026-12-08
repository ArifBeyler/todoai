-- v1 choice numbers are 1-based and immutable; 0 means no preference.
create table public.crush_questions (
  id text primary key, topic smallint not null, choice_count smallint not null
);
insert into public.crush_questions values
  ('cd-001', 1, 3),
  ('cd-002', 1, 2),
  ('cd-021', 2, 2),
  ('cd-022', 2, 3),
  ('cd-041', 3, 3),
  ('cd-042', 3, 3),
  ('cd-061', 4, 3),
  ('cd-062', 4, 3),
  ('cd-081', 5, 3),
  ('cd-082', 5, 2),
  ('cd-101', 6, 2),
  ('cd-102', 6, 3),
  ('cd-121', 7, 3),
  ('cd-122', 7, 2),
  ('cd-141', 8, 3),
  ('cd-142', 8, 3),
  ('cd-161', 9, 2),
  ('cd-162', 9, 3),
  ('cd-181', 10, 3),
  ('cd-182', 10, 2),
  ('cd-201', 11, 2),
  ('cd-202', 11, 2),
  ('cd-221', 12, 2),
  ('cd-222', 12, 3),
  ('cd-241', 13, 2),
  ('cd-242', 13, 2),
  ('cd-261', 14, 2),
  ('cd-262', 14, 2),
  ('cd-281', 15, 2),
  ('cd-282', 15, 3),
  ('cd-301', 16, 3),
  ('cd-302', 16, 3),
  ('cd-321', 17, 3),
  ('cd-322', 17, 2),
  ('cd-341', 18, 3),
  ('cd-342', 18, 3),
  ('cd-361', 19, 2),
  ('cd-362', 19, 2),
  ('cd-381', 20, 3),
  ('cd-382', 20, 3);
create table public.crush_answers (
  owner uuid references public.profiles(id) on delete cascade,
  question text references public.crush_questions(id),
  choice smallint not null,
  primary key(owner, question)
);
create table public.crush_members (
  owner uuid primary key references public.profiles(id) on delete cascade
);
alter table public.crush_questions enable row level security;
alter table public.crush_answers enable row level security;
alter table public.crush_members enable row level security;
revoke all on public.crush_questions, public.crush_answers, public.crush_members from public, anon, authenticated;

create function public.crush_my_preferences() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid := public.event_viewer();
begin
  return jsonb_build_object('enabled', exists(select from public.crush_members where owner=me),
    'answers', coalesce((select jsonb_object_agg(question,choice) from public.crush_answers where owner=me),'{}'::jsonb));
end $$;

create function public.crush_save_answer(p_question text,p_choice integer) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid := public.event_viewer();
begin
  if not exists(select from public.crush_questions where id=p_question
    and (p_choice is null or p_choice between 0 and choice_count)) then raise exception 'invalid_choice'; end if;
  if p_choice is null then
    delete from public.crush_answers where owner=me and question=p_question;
  else
    insert into public.crush_answers values(me,p_question,p_choice)
      on conflict(owner,question) do update set choice=excluded.choice;
  end if;
end $$;

create function public.crush_set_visibility(p_enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid := public.require_real_account();
begin
  if p_enabled then
    perform public.event_viewer();
    insert into public.crush_members values(me) on conflict do nothing;
  else
    delete from public.crush_members where owner=me;
  end if;
end $$;

create function public.crush_suggestions()
returns table(name text, years integer, avatar jsonb, reason text, choice integer)
language plpgsql stable security definer set search_path='' as $$
declare me uuid := public.event_viewer();
begin
  if not exists(select from public.crush_members where owner=me) then return; end if;
  return query
  with compared as (
    select b.owner,q.topic,a.question,a.choice as answer,a.choice=b.choice as agrees
    from public.crush_answers a
    join public.crush_answers b on b.question=a.question and b.owner<>me and b.choice>0
    join public.crush_members m on m.owner=b.owner
    join public.crush_questions q on q.id=a.question
    where a.owner=me and a.choice>0
  ), topics as (
    select c.owner,c.topic,count(*) as n,avg(c.agrees::int) as score,
      min(c.question) filter(where c.agrees and c.topic between 6 and 19) as shared
    from compared c group by c.owner,c.topic
  ), ranked as (
    select t.owner,avg(t.score) as score,min(t.shared) as shared
    from topics t group by t.owner
    having sum(t.n)>=5 and count(*)>=3 and avg(t.score)>=0.65 and min(t.shared) is not null
  )
  select left(p.display_name,40)::text,public.profile_age_years(r.owner),
    public.nearby_avatar(p.avatar),r.shared,a.choice::integer
  from ranked r join public.profiles p on p.id=r.owner
  join public.crush_answers a on a.owner=me and a.question=r.shared
  where public.event_person_ok(r.owner) and not public.nearby_blocked(me,r.owner)
    and not exists(select from public.friendships f where
      (f.requester_id=me and f.addressee_id=r.owner) or (f.requester_id=r.owner and f.addressee_id=me))
    and not exists(select from public.moderation_reports mr where
      (mr.reporter_id=me and mr.target_id=r.owner) or (mr.reporter_id=r.owner and mr.target_id=me))
  order by r.score desc,r.owner limit 3;
end $$;

revoke all on function public.crush_my_preferences(),public.crush_save_answer(text,integer),
  public.crush_set_visibility(boolean),public.crush_suggestions() from public, anon, authenticated;
grant execute on function public.crush_my_preferences(),public.crush_save_answer(text,integer),
  public.crush_set_visibility(boolean),public.crush_suggestions() to authenticated;
