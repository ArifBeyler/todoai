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
do $$ declare c text; r jsonb; words text[]:='{}'; i int;
begin
 perform pg_temp.as_quiz_user(1); c:=public.odd_game('create')->>'code';
 assert public.odd_game('start',c)->>'phase'='waiting';
 for i in 2..3 loop perform pg_temp.as_quiz_user(i); perform public.odd_game('join',c);end loop;
 perform pg_temp.as_quiz_user(1);perform public.odd_game('start',c);
 for i in 1..3 loop
  perform pg_temp.as_quiz_user(i);r:=public.odd_game('read',c);
  assert r->>'word' is not null and r->>'oddSeat' is null and r->>'oddWord' is null;
  words:=array_append(words,r->>'word');perform public.odd_game('clue',c,'Çocukluğumdan hatırlıyorum');
  r:=public.odd_game('clue',c,'İkinci');assert r->'clues'->>i::text='Çocukluğumdan hatırlıyorum';
 end loop;
 assert (select count(distinct w) from unnest(words) w)=2;
 for i in 1..3 loop perform pg_temp.as_quiz_user(i);r:=public.odd_game('vote',c,'',i%3+1);end loop;
 assert r->>'phase'='result' and r->>'caught'='false' and r->>'oddSeat' is not null;
end $$;
reset role;
rollback;
