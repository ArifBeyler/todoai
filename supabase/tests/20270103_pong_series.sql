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
do $$ declare c text; r jsonb; a int; n int:=0; i int; shots int[][]:=array[
 [0,0,1],[0,0,2],[50,51,2],[0,0,1],[0,0,1],[50,51,2],
 [44,64,2],[56,64,2],[38,78,2],[0,0,1],
 [44,64,1],[56,64,1],[38,78,1],[50,78,1],[63,78,1],[31,91,1],[44,91,1],[56,91,1],[69,91,1]];
begin
 perform pg_temp.as_quiz_user(1); c:=public.pong_series('create')->>'code';
 perform pg_temp.as_quiz_user(2); perform public.pong_series('join',c);
 perform pg_temp.as_quiz_user(1); r:=public.pong_series('start',c);
 for i in 1..array_length(shots,1) loop
   a:=(r->>'shooter')::int; perform pg_temp.as_quiz_user(a); n:=n+1;
   r:=public.pong_series('throw',c,n,shots[i][1],shots[i][2]);
   assert (r->>'shooter')::int=shots[i][3], 'unexpected player at shot '||i;
   assert public.pong_series('throw',c,n,shots[i][1],shots[i][2])->'scores'=r->'scores';
 end loop;
 assert r->>'phase'='finished' and (r->'scores'->>0)::int=10;
end $$;
reset role;
rollback;
