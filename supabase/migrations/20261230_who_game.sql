begin;

create table public.who_cards (
  answer text primary key,
  forbidden text[] not null
);
insert into public.who_cards values
 ('Kemal Sunal','{oyuncu,Şaban,Hababam}'), ('Barış Manço','{şarkıcı,Domates,Adam}'),
 ('Sezen Aksu','{şarkıcı,Minik,Serçe}'), ('Tarkan','{megastar,şarkıcı,Şımarık}'),
 ('Nasreddin Hoca','{eşek,fıkra,göl}'), ('Pinokyo','{burun,yalan,tahta}'),
 ('Külkedisi','{ayakkabı,bal kabağı,prens}'), ('Pamuk Prenses','{elma,cüce,ayna}'),
 ('Sherlock Holmes','{dedektif,Watson,Londra}'), ('Harry Potter','{büyücü,Hogwarts,asa}'),
 ('Rapunzel','{saç,kule,örgü}'), ('Barbie','{pembe,bebek,Ken}'),
 ('Batman','{yarasa,Gotham,Bruce}'), ('Süpermen','{Krypton,pelerin,Clark}'),
 ('Örümcek Adam','{ağ,Peter,Marvel}'), ('Shrek','{yeşil,bataklık,Fiona}');

create table public.who_rooms (
 code text primary key,
 host uuid not null references public.profiles(id) on delete cascade,
 guest uuid references public.profiles(id) on delete cascade,
 check(host <> guest),
 expires_at timestamptz not null default (now()+interval '2 hours'),
 cards text[] not null,
 turn smallint not null default 0,
 phase text not null default 'waiting',
 deadline timestamptz,
 clues text[] not null default '{}',
 guesses int not null default 0,
 scores int[] not null default '{0,0}',
 last_points int not null default 0
);
create index who_rooms_expiry on public.who_rooms(expires_at);
alter table public.who_cards enable row level security;
alter table public.who_rooms enable row level security;
revoke all on public.who_cards, public.who_rooms from public, anon, authenticated;

create function public.who_fold(v text) returns text language sql immutable set search_path='' as $$
 select regexp_replace(translate(lower(translate(v,'Iİ','ii')),'ıöüçşğ','ioucsg'),'[^a-z0-9]','','g')
$$;
revoke all on function public.who_fold(text) from public,anon,authenticated;

create function public.who_game(p_op text, p_code text default '', p_turn int default 0, p_text text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid := public.event_viewer(); r public.who_rooms%rowtype; card public.who_cards%rowtype;
 player int; guesser int; txt text := trim(coalesce(p_text,'')); word text; now_at timestamptz;
 result text; points int; player_names text[]; avatar jsonb; 
begin
 if p_op not in ('create','join','read','start','guess','clue','next','leave') then raise exception 'invalid_action'; end if;
 if p_op='create' then
   perform pg_advisory_xact_lock(hashtextextended(me::text,736));
   delete from public.who_rooms where expires_at < now();
   select * into r from public.who_rooms where host=me and phase not in ('finished','closed') order by expires_at desc limit 1 for update;
   if not found then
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
 if r.guest is not null and (not public.event_person_ok(r.guest) or not public.event_person_ok(r.host) or public.nearby_blocked(r.host,r.guest)) then raise exception 'room_unavailable'; end if;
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
     update public.who_rooms set turn=turn+1,phase='playing',deadline=now_at+interval '60 seconds',clues='{}',guesses=0,last_points=0 where code=r.code returning * into r;
   end if;
 end if;
 guesser:=case when r.turn%2=0 then 2 else 1 end;
 select * into card from public.who_cards where answer=r.cards[r.turn];
 if p_op in ('clue','guess') and r.phase='playing' and r.turn=p_turn then
   if length(txt) not between 1 and 140 then raise exception 'invalid_text'; end if;
   if p_op='clue' then
     if player=guesser then raise exception 'wrong_role'; end if;
     foreach word in array (card.forbidden || string_to_array(card.answer,' ')) loop
       if length(public.who_fold(word))>1 and strpos(public.who_fold(txt),public.who_fold(word))>0 then raise exception 'forbidden_word'; end if;
     end loop;
     if cardinality(r.clues)>=24 then raise exception 'clue_limit'; end if;
     if not txt=any(r.clues) then update public.who_rooms set clues=array_append(clues,txt) where code=r.code returning * into r; end if;
   else
     if player<>guesser then raise exception 'wrong_role'; end if;
     if public.who_fold(txt)=public.who_fold(card.answer) then
       points:=100+5*ceil(extract(epoch from r.deadline-now_at))::int;
       update public.who_rooms set scores[guesser]=scores[guesser]+points,phase='result',last_points=points where code=r.code returning * into r;
       update public.who_rooms set scores[3-guesser]=scores[3-guesser]+case when cardinality(clues)>0 then 100 else 0 end where code=r.code returning * into r;
     else
       update public.who_rooms set guesses=guesses+1 where code=r.code returning * into r;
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
