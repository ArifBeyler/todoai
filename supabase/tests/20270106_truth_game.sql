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
do $$ declare c text; r jsonb; card_id int; begin
 perform pg_temp.as_quiz_user(1);c:=public.truth_game('create')->>'code';
 perform set_config('qa.truth_code',c,true);
 perform pg_temp.as_quiz_user(2);r:=public.truth_game('join',c);assert r->>'phase'='ready';
 perform pg_temp.as_quiz_user(3);r:=public.truth_game('join',c);assert r->>'message'='room_unavailable';
 perform pg_temp.as_quiz_user(1);r:=public.truth_game('start',c);assert r->>'phase'='choose';
 perform pg_temp.as_quiz_user(2);r:=public.truth_game('dare',c,1);assert r->>'phase'='choose';
 perform pg_temp.as_quiz_user(1);r:=public.truth_game('truth',c,1);card_id:=(r->>'card')::int;assert card_id between 1 and 8;
 r:=public.truth_game('answer',c,1,'Birlikte kamp');assert r->>'turn'='2';
 r:=public.truth_game('answer',c,1,'Tekrar');assert jsonb_array_length(r->'history')=1;
 perform pg_temp.as_quiz_user(2);r:=public.truth_game('join',c);assert r->'history'->0->>'text'='Birlikte kamp' and r->>'seat'='2';
 r:=public.truth_game('dare',c,2);assert r->>'kind'='dare';
 r:=public.truth_game('pass',c,2);assert r->'history'->1->>'status'='pass';
 perform pg_temp.as_quiz_user(1);r:=public.truth_game('truth',c,3);assert (r->>'card')::int<>card_id;
end $$;
reset role;
update public.truth_rooms set deadline=clock_timestamp()-interval '5 minutes' where code=current_setting('qa.truth_code');
set local role authenticated;
do $$ declare r jsonb;begin
 perform pg_temp.as_quiz_user(1);r:=public.truth_game('read',current_setting('qa.truth_code'));
 assert r->>'phase'='finished' and jsonb_array_length(r->'history')=6;
end $$;
rollback;
