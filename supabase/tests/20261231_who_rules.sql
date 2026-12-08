begin;
do $$ begin
 assert not public.who_contains_term('Çocukken görmüştüm','Ken');
 assert public.who_contains_term('Onu Ken ile gördüm','Ken');
 assert public.who_contains_term('Oyuncunun arkadaşı','oyuncu');
 assert public.who_contains_term('Bir bal kabağı var','bal kabağı');
end $$;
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
do $$ declare r jsonb; c text; secret text; word text; t int; g int; h int; points jsonb;
begin
 perform pg_temp.as_quiz_user(1);
 c:=public.who_game('create')->>'code';
 assert public.who_game('create')->>'code'=c;
 perform pg_temp.as_quiz_user(2);
 assert public.who_game('join',c)->>'phase'='ready';
 assert public.who_game('start',c)->>'phase'='ready';
 assert public.who_game('create')->>'code'=c;
 perform pg_temp.as_quiz_user(3);
 assert public.who_game('join',c)->>'message'='room_unavailable';
 for t in 2..8 loop
   assert public.who_game('join','0000000000')->>'message'='room_unavailable';
 end loop;
 begin perform public.who_game('join',c); raise exception 'budget missing';
 exception when raise_exception then if sqlerrm<>'room_rate_limit' then raise; end if; end;
 perform pg_temp.as_quiz_user(1);
 assert public.who_game('start',c)->>'phase'='playing';
 for t in 1..6 loop
   g:=case when t%2=1 then 1 else 2 end; h:=3-g;
   perform pg_temp.as_quiz_user(h);
   r:=public.who_game('read',c); secret:=r->>'answer'; word:=r->'forbidden'->>0;
   assert secret is not null;
   begin perform public.who_game('clue',c,t,word); raise exception 'word guard missing';
   exception when raise_exception then if sqlerrm<>'forbidden_word' then raise; end if; end;
   perform public.who_game('clue',c,t,'Çocukken görmüştüm');
   begin perform public.who_game('clue',c,t,'Çocukken görmüştüm'); raise exception 'duplicate allowed';
   exception when raise_exception then if sqlerrm<>'duplicate_clue' then raise; end if; end;
   begin perform public.who_game('clue',c,t,'Hatırlıyor musun'); raise exception 'timer missing';
   exception when raise_exception then if sqlerrm<>'wait_clue' then raise; end if; end;
   perform pg_temp.as_quiz_user(g);
   assert public.who_game('read',c)->>'answer' is null;
   begin perform public.who_game('clue',c,t,'Sıra kimde'); raise exception 'wrong role allowed';
   exception when raise_exception then if sqlerrm<>'wrong_role' then raise; end if; end;
   r:=public.who_game('guess',c,t,secret); assert r->>'phase'='result';
   points:=r->'scores'; assert public.who_game('guess',c,t,secret)->'scores'=points;
   r:=public.who_game('next',c,t); assert r->>'phase'=case when t=6 then 'finished' else 'playing' end;
 end loop;
 perform pg_temp.as_quiz_user(1); c:=public.who_game('create')->>'code';
 perform pg_temp.as_quiz_user(2); perform public.who_game('join',c);
 perform pg_temp.as_quiz_user(1); perform public.who_game('start',c);
 assert public.who_game('guess',c,1,'Bilmiyorum')->>'reply'='miss';
 begin perform public.who_game('guess',c,1,'Başka biri'); raise exception 'guess timer missing';
 exception when raise_exception then if sqlerrm<>'wait_guess' then raise; end if; end;
 perform set_config('test.who_code',c,true);
end $$;
reset role;
-- Exercise boundary states without waiting through real-time cooldowns.
update public.who_rooms set guesses=10,last_guess_at=null,clues=array_fill('Önceki ipucu'::text,array[6]) where code=current_setting('test.who_code');
set local role authenticated;
do $$ declare c text:=current_setting('test.who_code'); begin
 begin perform public.who_game('guess',c,1,'Birisi'); raise exception 'cap missing';
 exception when raise_exception then if sqlerrm<>'guess_limit' then raise; end if; end;
 perform pg_temp.as_quiz_user(2);
 begin perform public.who_game('clue',c,1,'Yeni ipucu'); raise exception 'cap missing';
 exception when raise_exception then if sqlerrm<>'clue_limit' then raise; end if; end;
 assert public.who_game('leave',c)->>'phase'='closed';
 perform pg_temp.as_quiz_user(1);
 assert public.who_game('next',c,1)->>'phase'='closed';
end $$;
reset role;

-- A player who blocks their partner must still be able to leave.
set local role authenticated;
do $$ declare c text; begin
 perform pg_temp.as_quiz_user(1); c:=public.who_game('create')->>'code';
 perform pg_temp.as_quiz_user(2); perform public.who_game('join',c);
 perform pg_temp.as_quiz_user(1); perform public.who_game('start',c);
 perform set_config('test.who_code',c,true);
end $$;
reset role;
update public.who_rooms set deadline=clock_timestamp()-interval '1 second' where code=current_setting('test.who_code');
set local role authenticated;
do $$ declare r jsonb; begin
 r:=public.who_game('guess',current_setting('test.who_code'),1,'Son tahmin');
 assert r->>'phase'='result' and r->'scores'='[0,0]'::jsonb;
end $$;
reset role;
insert into public.blocks(blocker_id,blocked_id) select a.id,b.id from qa_quiz a,qa_quiz b where a.n=1 and b.n=2;
set local role authenticated;
do $$ declare c text:=current_setting('test.who_code'); begin
 perform pg_temp.as_quiz_user(2);
 begin perform public.who_game('read',c); raise exception 'block not respected';
 exception when raise_exception then if sqlerrm<>'room_unavailable' then raise; end if; end;
 assert public.who_game('leave',c)->>'phase'='closed';
 perform pg_temp.as_quiz_user(1); c:=public.who_game('create')->>'code';
 perform pg_temp.as_quiz_user(2);
 assert public.who_game('join',c)->>'message'='room_unavailable';
 perform pg_temp.as_quiz_user(1); perform public.who_game('leave',c);
 begin perform public.who_game('create'); raise exception 'creation budget missing';
 exception when raise_exception then if sqlerrm<>'room_rate_limit' then raise; end if; end;
end $$;
reset role;
rollback;
