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
do $$ declare c text;begin
 perform pg_temp.as_quiz_user(1);c:=public.truth_game('create','',0,'deck32')->>'code';
 perform set_config('qa.deck_room',c,true);
 perform pg_temp.as_quiz_user(2);perform public.truth_game('join',c);
end $$;
reset role;
do $$ declare c text:=current_setting('qa.deck_room'); k text; cap int; r jsonb; begin
 foreach cap in array array[8,32] loop
  if cap=32 then perform pg_temp.as_quiz_user(2);perform public.truth_game('join',c,0,'deck32');end if;
  foreach k in array array['truth','dare'] loop
   -- Exclude every other card to make the draw test deterministic.
   update public.truth_rooms set turn=1,phase='choose',deadline=now()+interval '90 seconds',
    history=(select jsonb_agg(jsonb_build_object('card',n,'kind',k)) from generate_series(1,cap-1)n) where code=c;
   perform pg_temp.as_quiz_user(1);r:=public.truth_game(k,c,1);
   assert (r->>'card')::int=cap and r->>'phase'='respond';
  end loop;
 end loop;
end $$;
rollback;
