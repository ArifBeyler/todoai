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


-- The source rooms are finished matches for the test accounts.
insert into public.truth_rooms(code,host,guest,phase)
 select 'A000000001',a.id,b.id,'finished' from qa_quiz a,qa_quiz b where a.n=1 and b.n=2;
insert into public.odd_rooms(code,members,phase)
 select 'B000000001',array_agg(id order by n),'result' from qa_quiz;
set local role authenticated;
do $$ declare r jsonb;offer uuid; prior uuid;code text;g text;source text:='truth';source_code text:='A000000001';begin
 perform pg_temp.as_quiz_user(3);
 begin perform public.mola_rematch(source,source_code);raise exception 'outsider_read';exception when others then assert sqlerrm='room_unavailable';end;
 perform pg_temp.as_quiz_user(1);
 r:=public.mola_rematch(source,source_code,'propose','cups');offer:=(r->>'offer')::uuid;
 assert r->>'state'='pending' and r->>'count'='1';
 r:=public.mola_rematch(source,source_code,'accept',null,offer);assert r->>'state'='pending';
 perform pg_temp.as_quiz_user(2);
 r:=public.mola_rematch(source,source_code,'decline',null,offer);assert r->>'state'='declined';
 r:=public.mola_rematch(source,source_code,'accept',null,offer);assert r->>'state'='declined';
 perform pg_temp.as_quiz_user(1);
 r:=public.mola_rematch(source,source_code,'propose','cups',offer);prior:=offer;offer:=(r->>'offer')::uuid;assert offer<>prior;
 perform pg_temp.as_quiz_user(2);
 r:=public.mola_rematch(source,source_code,'accept',null,prior);assert r->>'state'='pending';
 r:=public.mola_rematch(source,source_code,'accept',null,offer);code:=r->>'nextCode';assert r->>'state'='ready' and length(code)=10;
 assert public.pong_series('read',code)->>'phase'='playing';
 perform pg_temp.as_quiz_user(1);assert public.pong_series('read',code)->>'phase'='playing';
 assert public.mola_rematch(source,source_code,'accept',null,offer)->>'nextCode'=code;
end $$;
reset role;
update public.pong_series_rooms set phase='finished' where host in(select id from qa_quiz) and guest in(select id from qa_quiz);
set local role authenticated;
do $$ declare r jsonb;offer uuid;c text; begin
 perform pg_temp.as_quiz_user(1); c:=public.mola_rematch('truth','A000000001')->>'nextCode';
 r:=public.mola_rematch('cups',c,'propose','who');offer:=(r->>'offer')::uuid;
 perform pg_temp.as_quiz_user(2);
 r:=public.mola_rematch('cups',c,'accept',null,offer);
 assert public.who_game('read',r->>'nextCode')->>'phase'='playing';
end $$;
reset role;
update public.who_rooms set phase='finished' where host in(select id from qa_quiz) and guest in(select id from qa_quiz);
set local role authenticated;
do $$ declare r jsonb;offer uuid;c text; begin
 perform pg_temp.as_quiz_user(1); c:=public.mola_rematch('truth','A000000001')->>'nextCode';
 c:=public.mola_rematch('cups',c)->>'nextCode';
 r:=public.mola_rematch('who',c,'propose','truth');offer:=(r->>'offer')::uuid;
 perform pg_temp.as_quiz_user(2);r:=public.mola_rematch('who',c,'accept',null,offer);
 assert public.truth_game('read',r->>'nextCode')->>'phase'='choose';

 perform pg_temp.as_quiz_user(1);
 begin perform public.mola_rematch('odd','B000000001','propose','cups');raise exception 'lost_seats';exception when others then assert sqlerrm='invalid_game';end;
 perform pg_temp.as_quiz_user(2);r:=public.mola_rematch('odd','B000000001','propose','odd',null,'en');offer:=(r->>'offer')::uuid;
 perform pg_temp.as_quiz_user(1);r:=public.mola_rematch('odd','B000000001','accept',null,offer);assert r->>'state'='pending' and r->>'count'='2';
 perform pg_temp.as_quiz_user(3);r:=public.mola_rematch('odd','B000000001','accept',null,offer);
 assert r->>'state'='ready';c:=r->>'nextCode';
 for i in 1..3 loop perform pg_temp.as_quiz_user(i);assert public.odd_game('read',c)->>'phase'='clue';end loop;
end $$;
reset role;
insert into public.truth_rooms(code,host,guest,phase)
 select 'C000000001',a.id,b.id,'finished' from qa_quiz a,qa_quiz b where a.n=2 and b.n=3;
set local role authenticated;
do $$ declare r jsonb;begin
 perform pg_temp.as_quiz_user(3);
 r:=public.mola_rematch('truth','C000000001','propose','truth');assert r->>'state'='pending';
 perform pg_temp.as_quiz_user(2);
 begin perform public.mola_rematch('truth','C000000001','accept',null,(r->>'offer')::uuid);raise exception 'active_room_overwritten';
 exception when others then assert sqlerrm='already_in_room';end;
 assert public.mola_rematch('truth','C000000001')->>'count'='1';
end $$;
reset role;
update public.mola_rematches set respond_by=now()-interval '1 second' where source_code='C000000001';
set local role authenticated;
do $$ declare r jsonb;begin
 perform pg_temp.as_quiz_user(2);r:=public.mola_rematch('truth','C000000001');
 r:=public.mola_rematch('truth','C000000001','accept',null,(r->>'offer')::uuid);
 assert r->>'state'='expired' and r->>'nextCode' is null;
end $$;
reset role;
insert into public.blocks(blocker_id,blocked_id) select a.id,b.id from qa_quiz a,qa_quiz b where a.n=2 and b.n=3;
set local role authenticated;
do $$ begin
 perform pg_temp.as_quiz_user(3);
 begin perform public.mola_rematch('truth','C000000001');raise exception 'blocked_game';exception when others then assert sqlerrm='room_unavailable';end;
end $$;
rollback;
