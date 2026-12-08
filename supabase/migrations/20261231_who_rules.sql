begin;
alter table public.who_rooms add column last_clue_at timestamptz, add column last_guess_at timestamptz;
create index who_rooms_guest on public.who_rooms(guest) where guest is not null;
create index who_rooms_host on public.who_rooms(host);

create table public.mola_entry_counts (
 player uuid references public.profiles(id) on delete cascade,
 action text not null, started timestamptz not null, attempts int not null,
 primary key(player,action)
);
alter table public.mola_entry_counts enable row level security;
revoke all on public.mola_entry_counts from public,anon,authenticated;

create function public.mola_entry_allowed(uid uuid, op text, cap int) returns boolean
language plpgsql set search_path='' as $$
declare accepted boolean;
begin
 insert into public.mola_entry_counts as b values(uid,op,clock_timestamp(),1)
 on conflict(player,action) do update set
   started=case when b.started<=excluded.started-interval '1 minute' then excluded.started else b.started end,
   attempts=case when b.started<=excluded.started-interval '1 minute' then 1 else b.attempts+1 end
 where b.attempts<cap or b.started<=excluded.started-interval '1 minute'
 returning true into accepted;
 return coalesce(accepted,false);
end $$;
revoke all on function public.mola_entry_allowed(uuid,text,int) from public,anon,authenticated;

-- Match a word or Turkish inflection at a word boundary; ignore case, accents
-- and separators between its letters (including in multi-word card entries).
create or replace function public.who_contains_term(msg text, term text) returns boolean
language sql immutable set search_path='' as $$
 select translate(lower(translate(msg,'Iİ','ii')),'ıöüçşğ','ioucsg') ~
   ('(^|[^a-z0-9])' || array_to_string(string_to_array(public.who_fold(term),null),'[^a-z0-9]*')
    || '((lar|ler)?(nin|nun|in|un|yi|yu|ya|ye|na|ne|dan|den|tan|ten|da|de|ta|te|la|le|lik|luk|si|su|i|u|a|e)?)($|[^a-z0-9])')
$$;
revoke all on function public.who_contains_term(text,text) from public,anon,authenticated;

create or replace function public.who_game(p_op text, p_code text default '', p_turn int default 0, p_text text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid := public.event_viewer(); r public.who_rooms%rowtype; card public.who_cards%rowtype;
 player int; guesser int; txt text := trim(coalesce(p_text,'')); word text; now_at timestamptz;
 result text; points int; player_names text[]; avatar jsonb; 
begin
 if p_op is null or p_op not in ('create','join','read','start','guess','clue','next','leave') then raise exception 'invalid_action'; end if;
 if p_op in ('create','join') then
   perform pg_advisory_xact_lock(hashtextextended(me::text,736));
   select * into r from public.who_rooms where (host=me or guest=me)
     and expires_at>now() and phase not in ('finished','closed') order by expires_at desc limit 1;
   if found and p_op='join' and r.code<>upper(trim(p_code)) then raise exception 'already_in_room'; end if;
   if p_op='join' and r.code is null then
     if not public.mola_entry_allowed(me,'who_join',8) then raise exception 'room_rate_limit'; end if;
     if not exists(select from public.who_rooms where code=upper(trim(p_code)) and expires_at>now()
        and guest is null and phase='waiting' and public.event_person_ok(host) and not public.nearby_blocked(me,host)) then
       -- A normal HTTP error lets the failed attempt commit to the account budget.
       perform set_config('response.status','400',true);
       return jsonb_build_object('message','room_unavailable');
     end if;
   end if;
 end if;
 if p_op='create' then
   if r.code is null then
     if not public.mola_entry_allowed(me,'who_create',4) then raise exception 'room_rate_limit'; end if;
     delete from public.who_rooms where expires_at < now();
     insert into public.who_rooms(code,host,cards)
       values(upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),me,
       array(select answer from public.who_cards order by random() limit 6)) returning * into r;
   end if;
 else
   select * into r from public.who_rooms where code=upper(trim(p_code)) and expires_at>now() for update;
   if not found then raise exception 'room_unavailable'; end if;
 end if;
 if p_op='join' and r.guest is null and r.phase='waiting' and me<>r.host then
   if not public.event_person_ok(r.host) or public.nearby_blocked(me,r.host) then raise exception 'room_unavailable'; end if;
   update public.who_rooms set guest=me,phase='ready' where code=r.code returning * into r;
 end if;
 if me=r.host then player:=1; elsif me=r.guest then player:=2; else raise exception 'room_unavailable'; end if;
 if r.guest is not null and p_op <> 'leave' and (not public.event_person_ok(r.guest) or not public.event_person_ok(r.host) or public.nearby_blocked(r.host,r.guest)) then raise exception 'room_unavailable'; end if;
 now_at:=clock_timestamp();
 if r.phase='playing' and r.deadline<=now_at then
   update public.who_rooms set phase='result',last_points=0 where code=r.code returning * into r;
 end if;
 if p_op='leave' then
   update public.who_rooms set phase='closed' where code=r.code returning * into r;
 elsif p_op='start' and r.phase='ready' and player=1 then
   update public.who_rooms set turn=1,phase='playing',deadline=now_at+interval '60 seconds' where code=r.code returning * into r;
 elsif p_op='next' and r.phase='result' and r.turn=p_turn then
   if r.turn=6 then
     update public.who_rooms set phase='finished' where code=r.code returning * into r;
   else
     update public.who_rooms set turn=turn+1,phase='playing',deadline=now_at+interval '60 seconds',clues='{}',guesses=0,last_clue_at=null,last_guess_at=null,last_points=0 where code=r.code returning * into r;
   end if;
 end if;
 guesser:=case when r.turn%2=0 then 2 else 1 end;
 select * into card from public.who_cards where answer=r.cards[r.turn];
 if p_op in ('clue','guess') and r.phase='playing' and r.turn=p_turn then
   if length(txt) not between 1 and 140 or txt ~ '[[:cntrl:]]' or length(public.who_fold(txt))=0 then raise exception 'invalid_text'; end if;
   if p_op='clue' then
     if player=guesser then raise exception 'wrong_role'; end if;
     foreach word in array (card.forbidden || string_to_array(card.answer,' ')) loop
       if length(public.who_fold(word))>1 and public.who_contains_term(txt,word) then raise exception 'forbidden_word'; end if;
     end loop;
     if exists(select from unnest(r.clues) c where public.who_fold(c)=public.who_fold(txt)) then raise exception 'duplicate_clue'; end if;
     if now_at < r.last_clue_at + interval '3 seconds' then raise exception 'wait_clue'; end if;
     if cardinality(r.clues)>=6 then raise exception 'clue_limit'; end if;
     if not txt=any(r.clues) then update public.who_rooms set last_clue_at=now_at,clues=array_append(clues,txt) where code=r.code returning * into r; end if;
   else
     if player<>guesser then raise exception 'wrong_role'; end if;
     if r.guesses>=10 then raise exception 'guess_limit'; end if;
     if now_at < r.last_guess_at + interval '2 seconds' then raise exception 'wait_guess'; end if;
     if public.who_fold(txt)=public.who_fold(card.answer) then
       points:=100+5*ceil(extract(epoch from r.deadline-now_at))::int;
       update public.who_rooms set scores[guesser]=scores[guesser]+points,phase='result',last_points=points where code=r.code returning * into r;
       update public.who_rooms set scores[3-guesser]=scores[3-guesser]+case when cardinality(clues)>0 then 100 else 0 end where code=r.code returning * into r;
     else
       update public.who_rooms set guesses=guesses+1,last_guess_at=now_at where code=r.code returning * into r;
       result:='miss';
     end if;
   end if;
 end if;
 select array[(select display_name from public.profiles where id=r.host),(select display_name from public.profiles where id=r.guest)] into player_names;
 select public.nearby_avatar(p.avatar) into avatar from public.profiles p where p.id=case when guesser=1 then r.host else r.guest end;
 return jsonb_build_object('code',r.code,'phase',r.phase,'turn',r.turn,'player',player,'guesser',guesser,'names',player_names,
   'avatar',avatar,'scores',r.scores,'points',r.last_points,'clues',r.clues,'reply',result,
   'remaining',greatest(0,ceil(extract(epoch from r.deadline-now_at))::int),
   'answer',case when r.phase in ('result','finished') or (r.phase='playing' and player<>guesser) then card.answer end,
   'forbidden',case when r.phase='playing' and player<>guesser then card.forbidden end);
end $$;
revoke all on function public.who_game(text,text,int,text) from public,anon;
grant execute on function public.who_game(text,text,int,text) to authenticated;
commit;
