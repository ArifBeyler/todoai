begin;
create temporary table qa_quiz (n int primary key, id uuid default gen_random_uuid());
insert into qa_quiz(n) values(1),(2),(3);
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
do $$ declare c text; r jsonb; i int; begin
 perform pg_temp.as_quiz_user(1); c:=public.odd_game('create')->>'code';
 perform set_config('qa.odd_code',c,true);
 for i in 2..3 loop perform pg_temp.as_quiz_user(i);perform public.odd_game('join',c);end loop;
 perform pg_temp.as_quiz_user(1);r:=public.odd_game('start',c);
 assert (r->>'remaining')::int between 59 and 60;
 r:=public.odd_game('clue',c,'Uzaktan tanırım');
 assert (public.odd_game('join',c) - 'remaining')=(r - 'remaining');
end $$;
reset role;
update public.odd_rooms set phase_ends=clock_timestamp()-interval '5 seconds' where code=current_setting('qa.odd_code');
set local role authenticated;
do $$ declare c text:=current_setting('qa.odd_code');r jsonb;begin
 perform pg_temp.as_quiz_user(2);r:=public.odd_game('clue',c,'Geç ipucu');
 assert r->>'phase'='vote' and (r->>'remaining')::int between 24 and 25;
 assert not (r->'clues' ? '2');
 r:=public.odd_game('vote',c,'',1);assert (r->>'votesCast')::int=1;
end $$;
reset role;
update public.odd_rooms set phase_ends=clock_timestamp()-interval '1 second' where code=current_setting('qa.odd_code');
set local role authenticated;
do $$ declare r jsonb;begin
 perform pg_temp.as_quiz_user(3);r:=public.odd_game('join',current_setting('qa.odd_code'));
 assert r->>'phase'='result' and (r->>'seat')::int=3 and (r->>'votesCast')::int=1;
end $$;
reset role;
-- No client polls during either phase. The returning member sees the result immediately.
update public.odd_rooms set phase='clue',votes='{}',phase_ends=clock_timestamp()-interval '31 seconds'
where code=current_setting('qa.odd_code');
set local role authenticated;
do $$ declare r jsonb;begin
 perform pg_temp.as_quiz_user(1);r:=public.odd_game('read',current_setting('qa.odd_code'));
 assert r->>'phase'='result' and (r->>'votesCast')::int=0 and r->>'remaining' is null;
end $$;
reset role;
rollback;
