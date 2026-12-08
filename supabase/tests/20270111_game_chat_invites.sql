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


insert into public.friendships(requester_id,addressee_id,status) values
 ((select id from qa_quiz where n=1),(select id from qa_quiz where n=2),'accepted');
set local role authenticated;
do $$ declare a uuid:=(select id from qa_quiz where n=1); b uuid:=(select id from qa_quiz where n=2);
 c uuid:=(select id from qa_quiz where n=3); g text; k text; mid uuid; nonce uuid; body text;
begin
 foreach g in array array['who','truth','cups','odd'] loop
  perform pg_temp.as_quiz_user(1); nonce:=gen_random_uuid(); mid:=public.send_game_chat_invite(b,g,nonce);
  assert public.send_game_chat_invite(b,g,nonce)=mid;
  assert public.send_game_chat_invite(b,g,gen_random_uuid())=mid;
  select m.body into body from public.read_direct_messages(b) m where m.id=mid;
  assert body like '%dayframe://games/join?game='||g||'&code=%';
  assert (select state from public.game_chat_invite_states(b,array[mid]))='member';
  perform pg_temp.as_quiz_user(2);
  assert public.send_game_chat_invite(a,g,gen_random_uuid())=mid;
  select code into k from public.game_chat_invite_states(a,array[mid]) where state='open';
  assert k is not null;
  case g when 'who' then perform public.who_game('join',k); when 'cups' then perform public.pong_series('join',k);
  when 'odd' then perform public.odd_game('join',k); else perform public.truth_game('join',k,0,'deck32');end case;
  assert (select state from public.game_chat_invite_states(a,array[mid]))='member';
  perform pg_temp.as_quiz_user(3);
  assert not exists(select from public.game_chat_invite_states(a,array[mid]));
 end loop;
 perform pg_temp.as_quiz_user(1);
 begin perform public.send_game_chat_invite(c,'who',gen_random_uuid());raise exception 'unexpected';
 exception when raise_exception then if sqlerrm<>'unavailable' then raise;end if; end;
end $$;
rollback;
