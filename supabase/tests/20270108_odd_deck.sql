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



-- Permissions on the catalog and per-player history stay server-only.
set local role authenticated;
do $$ begin
 assert not has_table_privilege(current_user,'public.odd_word_pairs','select');
 assert not has_table_privilege(current_user,'public.odd_word_draws','select');
 perform pg_temp.as_quiz_user(1);
 perform set_config('qa.odd_code',public.odd_game('create')->>'code',true);
 perform pg_temp.as_quiz_user(2); perform public.odd_game('join',current_setting('qa.odd_code'));
 perform pg_temp.as_quiz_user(3); perform public.odd_game('join',current_setting('qa.odd_code'));
end $$;
reset role;

do $$
declare
 c text:=current_setting('qa.odd_code'); round_no int; seat int; r jsonb;
 seen_ids int[]:='{}'; tiers int[]:='{}'; words text[];
 pick public.odd_word_pairs%rowtype; english boolean; deck_size int;
begin
 select count(*) into deck_size from public.odd_word_pairs;
 assert deck_size=48;
 assert (select count(*) from (select difficulty from public.odd_word_pairs group by difficulty having count(*)=16) tiers)=3;
 for round_no in 1..deck_size+1 loop
  -- Re-open the same QA room without discarding the cross-room player history.
  update public.odd_rooms set phase='waiting',phase_ends=null where code=c;
  perform pg_temp.as_quiz_user(1); english:= round_no%2=0;
  if english then r:=public.odd_game('start',c,'en');else r:=public.odd_game('start',c);end if;
  assert r->>'phase'='clue';
  words:='{}';
  for seat in 1..3 loop
   perform pg_temp.as_quiz_user(seat);
   r:=public.odd_game('read',c);
   assert r->>'oddWord' is null and r->>'commonWord' is null and r->>'oddSeat' is null;
   words:=array_append(words,r->>'word');
  end loop;
  assert (select count(distinct w) from unnest(words) w)=2;
  select p.* into strict pick from public.odd_word_pairs p
   where (case when english then array[p.en_a,p.en_b] else array[p.tr_a,p.tr_b] end) <@ words;
  if round_no<=deck_size then assert not pick.id=any(seen_ids);
  else assert pick.id=seen_ids[1]; end if;
  if round_no<=3 then assert not pick.difficulty=any(tiers);tiers:=array_append(tiers,pick.difficulty::int);end if;
  seen_ids:=array_append(seen_ids,pick.id::int);
  assert (select count(*) from public.odd_word_draws where pair_id=pick.id and player in (select id from qa_quiz))=3;
  -- Duplicate start must preserve both the word and the original assignment.
  perform pg_temp.as_quiz_user(1); r:=public.odd_game('start',c);
  assert r->>'word'=words[1];
 end loop;
 assert (select count(*) from public.odd_word_draws where player in (select id from qa_quiz))=3*deck_size;
end $$;
rollback;
