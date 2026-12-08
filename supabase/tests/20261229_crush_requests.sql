begin;
create temporary table qa_quiz (n int primary key, id uuid default gen_random_uuid());
insert into qa_quiz(n) values(1),(2);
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
do $$ declare u record; k text; card text; a uuid; b uuid;
begin
  for u in select * from qa_quiz loop
    perform pg_temp.as_quiz_user(u.n);
    perform public.crush_set_match_preferences('nonbinary',null,array['everyone']);
    perform public.crush_set_visibility(true);
    foreach k in array array['cd-001','cd-021','cd-041','cd-061','cd-081','cd-101','cd-121','cd-141','cd-161','cd-181'] loop
      perform public.crush_save_answer(k,1);
    end loop;
  end loop;
  select id into a from qa_quiz where n=1;
  select id into b from qa_quiz where n=2;
  perform pg_temp.as_quiz_user(1);
  select card_key into strict card from public.crush_request_cards() where name='Quiz QA 2';
  perform pg_temp.as_quiz_user(2);
  begin
    perform public.request_crush(card);
    raise exception 'another viewer used the card';
  exception when raise_exception then if sqlerrm <> 'unavailable' then raise; end if; end;
  perform pg_temp.as_quiz_user(1);
  if public.request_crush(card) is distinct from 'pending'
    or public.request_crush(card) is distinct from 'pending' then raise exception 'request/retry failed'; end if;
  if exists(select from public.crush_request_cards() where card_key=card) then raise exception 'pending peer suggested'; end if;
  perform pg_temp.as_quiz_user(2);
  if (select count(*) from public.pending_request_cards() where requester_id=a) <> 1 then raise exception 'missing or duplicate request'; end if;
  if exists(select from public.list_message_threads() where other_id=a) then raise exception 'chat opened before consent'; end if;
  if public.respond_friend_request(a,true) is distinct from 'accepted' then raise exception 'accept failed'; end if;
  if not exists(select from public.list_message_threads() where other_id=a) then raise exception 'receiver thread missing'; end if;
  perform public.send_direct_message(a,gen_random_uuid(),'Merhaba');
  perform pg_temp.as_quiz_user(1);
  if not exists(select from public.list_message_threads() where other_id=b) then raise exception 'sender thread missing'; end if;
  if not exists(select from public.read_direct_messages(b) where body='Merhaba') then raise exception 'message missing'; end if;
end $$;
reset role;
select 'PASS: suggestion, request/retry, inbox, consent, shared thread and first message' as verification;
rollback;
