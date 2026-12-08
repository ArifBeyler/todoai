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
do $$ declare c text; r jsonb; x int; y int; n int; score jsonb;
begin
 perform pg_temp.as_quiz_user(1); c:=public.pong_game('create')->>'code';
 perform pg_temp.as_quiz_user(2); perform public.pong_game('join',c);
 assert public.pong_game('start',c)->>'phase'='ready';
 perform pg_temp.as_quiz_user(3); assert public.pong_game('join',c)->>'message'='room_unavailable';
 perform pg_temp.as_quiz_user(1); r:=public.pong_game('start',c);
 for n in 1..10 loop
  perform pg_temp.as_quiz_user(2-mod(n,2));
  x:=50; y:=51; -- front cup; later attempts at that cleared spot miss.
  if mod(n,2)=0 then x:=0; end if;
  r:=public.pong_game('throw',c,n,x,y); assert (r->>'shot')::int=n+1;
  score:=r->'scores'; assert public.pong_game('throw',c,n,x,y)->'scores'=score;
 end loop;
 assert r->>'phase'='finished' and r->'cleared'='[512,0]'::jsonb and r->'scores'='[1,0]'::jsonb;
end $$;
reset role;
rollback;
