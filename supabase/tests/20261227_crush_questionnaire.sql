begin;
create temporary table qa_quiz (n int primary key, id uuid default gen_random_uuid());
insert into qa_quiz(n) values(1),(2);
grant select on qa_quiz to authenticated;
insert into auth.users(id,aud,role,is_anonymous) select id,'authenticated','authenticated',false from qa_quiz;
insert into auth.identities(user_id,provider,provider_id,identity_data) select id,'apple',id::text,'{}' from qa_quiz;
update public.profile_private set birth_date='1990-01-01',birth_year=1990 where user_id in(select id from qa_quiz);
update public.profiles p set display_name='Quiz QA '||q.n from qa_quiz q where q.id=p.id;
create function pg_temp.as_quiz_user(who int) returns void language sql as $$
 select set_config('request.jwt.claims',jsonb_build_object('sub',id,'role','authenticated','is_anonymous',false)::text,true)
 from qa_quiz where n=who
$$;

set local role authenticated;
do $$ declare u record; k text;
begin
  for u in select * from qa_quiz loop
    perform pg_temp.as_quiz_user(u.n);
    perform public.crush_set_match_preferences('nonbinary',null,array['everyone']);
    perform public.crush_set_visibility(true);
    foreach k in array array['cd-001','cd-021','cd-041','cd-061','cd-081','cd-101','cd-121','cd-141','cd-161'] loop
      perform public.crush_save_answer(k,1);
    end loop;
  end loop;
  perform pg_temp.as_quiz_user(1);
  perform public.crush_save_answer('cd-181',0);
  perform public.crush_save_answer('cd-181',0);
  if public.crush_my_preferences()->'answers'->>'cd-181' is distinct from '0' then raise exception 'neutral answer lost'; end if;
  if exists(select from public.crush_suggestions() where name='Quiz QA 2') then raise exception 'nine-answer peer suggested'; end if;
  perform pg_temp.as_quiz_user(2);
  if exists(select from public.crush_suggestions() where name='Quiz QA 1') then raise exception 'nine-answer viewer eligible'; end if;
  perform public.crush_save_answer('cd-181',0);
  if not exists(select from public.crush_suggestions() where name='Quiz QA 1') then raise exception 'eligible completed pair missing'; end if;
  perform public.crush_save_answer('cd-181',null);
  if exists(select from public.crush_suggestions() where name='Quiz QA 1') then raise exception 'deleted answer still counted'; end if;
end $$;
reset role;
select 'PASS: completion threshold, neutral response, editing, deletion and reciprocal eligibility' as verification;
rollback;
