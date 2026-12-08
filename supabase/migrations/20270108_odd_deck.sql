begin;

create table public.odd_word_pairs (
 id smallint primary key,
 difficulty smallint not null check (difficulty between 1 and 3),
 tr_a text not null, tr_b text not null,
 en_a text not null, en_b text not null,
 check (tr_a <> tr_b and en_a <> en_b)
);
create table public.odd_word_draws (
 player uuid not null references public.profiles(id) on delete cascade,
 pair_id smallint not null references public.odd_word_pairs(id),
 last_seen timestamptz not null,
 primary key (player,pair_id)
);
alter table public.odd_word_pairs enable row level security;
alter table public.odd_word_draws enable row level security;
revoke all on public.odd_word_pairs,public.odd_word_draws from public,anon,authenticated;

insert into public.odd_word_pairs (id,difficulty,tr_a,tr_b,en_a,en_b) values
 (1,1,'kamp','piknik','camping','picnic'),
 (2,1,'pusula','harita','compass','map'),
 (3,1,'paten','kaykay','roller skates','skateboard'),
 (4,1,'sinema','tiyatro','cinema','theater'),
 (5,1,'şemsiye','yağmurluk','umbrella','raincoat'),
 (6,1,'apartman','gökdelen','apartment building','skyscraper'),
 (7,1,'beşik','hamak','cradle','hammock'),
 (8,1,'mum','fener','candle','lantern'),
 (9,1,'eldiven','atkı','gloves','scarf'),
 (10,1,'kütüphane','kitapçı','library','bookshop'),
 (11,1,'uçurtma','balon','kite','balloon'),
 (12,1,'köprü','tünel','bridge','tunnel'),
 (13,1,'tencere','tava','pot','pan'),
 (14,1,'sandalye','tabure','chair','stool'),
 (15,1,'plaj','havuz','beach','pool'),
 (16,1,'orman','bahçe','forest','garden'),
 (17,2,'kahve','kakao','coffee','cocoa'),
 (18,2,'simit','poğaça','sesame ring','savory bun'),
 (19,2,'gitar','ukulele','guitar','ukulele'),
 (20,2,'postane','kargo şubesi','post office','parcel depot'),
 (21,2,'dürbün','teleskop','binoculars','telescope'),
 (22,2,'müze','galeri','museum','gallery'),
 (23,2,'valiz','sırt çantası','suitcase','backpack'),
 (24,2,'fırın','pastane','bakery','pastry shop'),
 (25,2,'volkan','gayzer','volcano','geyser'),
 (26,2,'tramvay','metro','tram','subway'),
 (27,2,'buz pisti','kayak pisti','ice rink','ski slope'),
 (28,2,'bateri','darbuka','drum kit','goblet drum'),
 (29,2,'pazar','panayır','market','fair'),
 (30,2,'karne','diploma','report card','diploma'),
 (31,2,'köy','kasaba','village','town'),
 (32,2,'dikiş','nakış','sewing','embroidery'),
 (33,3,'keman','viyola','violin','viola'),
 (34,3,'göl','gölet','lake','pond'),
 (35,3,'vapur','feribot','passenger ferry','car ferry'),
 (36,3,'prova','seçme','rehearsal','audition'),
 (37,3,'eskiz','taslak','sketch','draft'),
 (38,3,'ritim','tempo','rhythm','tempo'),
 (39,3,'reçel','marmelat','jam','marmalade'),
 (40,3,'portre','otoportre','portrait','self-portrait'),
 (41,3,'altyazı','dublaj','subtitles','dubbing'),
 (42,3,'çiy','kırağı','dew','frost'),
 (43,3,'arşiv','koleksiyon','archive','collection'),
 (44,3,'anı','günlük','memoir','diary'),
 (45,3,'afiş','broşür','poster','brochure'),
 (46,3,'viraj','kavşak','bend','junction'),
 (47,3,'sır','sürpriz','secret','surprise'),
 (48,3,'beste','düzenleme','composition','arrangement');

create or replace function public.odd_game(p_op text,p_code text default '',p_text text default '',p_vote int default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=public.event_viewer(); r public.odd_rooms%rowtype; seat int; n int; words text[]; picked public.odd_word_pairs%rowtype; counts int[]; top_votes int; caught boolean;
begin
 if p_op is null or p_op not in ('create','join','read','start','clue','vote','leave') then raise exception 'invalid_action'; end if;
 if p_op in ('create','join') then
  perform pg_advisory_xact_lock(hashtextextended(me::text,740));
  select * into r from public.odd_rooms where members @> array[me] and phase not in ('closed','result') and expires_at>now() order by expires_at desc limit 1;
  if found and p_op='join' and r.code<>upper(trim(p_code)) then raise exception 'already_in_room'; end if;
  if r.code is null then
   if not public.mola_entry_allowed(me,'odd_'||p_op,case when p_op='join' then 8 else 4 end) then raise exception 'room_rate_limit'; end if;
   if p_op='create' then
    delete from public.odd_rooms where expires_at<now();
    insert into public.odd_rooms(code,members) values(upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),array[me]) returning * into r;
   end if;
  end if;
 end if;
 select * into r from public.odd_rooms where code=coalesce(r.code,upper(trim(p_code))) and expires_at>now() for update;
 if p_op='join' and r.phase='waiting' and cardinality(r.members)<6 and not me=any(r.members)
 and not exists(select from unnest(r.members) u where not public.event_person_ok(u) or public.nearby_blocked(u,me)) then
  update public.odd_rooms set members=array_append(members,me) where code=r.code returning * into r;
 end if;
 seat:=array_position(r.members,me); n:=cardinality(r.members);
 if seat is null then perform set_config('response.status','400',true);return jsonb_build_object('message','room_unavailable');end if;
 if p_op<>'leave' and exists(select from unnest(r.members) u,unnest(r.members) v where not public.event_person_ok(u) or (u<>v and public.nearby_blocked(u,v))) then raise exception 'room_unavailable'; end if;
 -- Evaluate elapsed phases under the room lock. When everyone was offline,
 -- advance from the original cutoff instead of restarting a missed phase.
 if r.phase='clue' and r.phase_ends<=clock_timestamp() then
  update public.odd_rooms set phase='vote',phase_ends=phase_ends+interval '30 seconds' where code=r.code returning * into r;
 end if;
 if r.phase='vote' and r.phase_ends<=clock_timestamp() then
  update public.odd_rooms set phase='result',phase_ends=null where code=r.code returning * into r;
 end if;
 if p_op='leave' then
  update public.odd_rooms set phase='closed',phase_ends=null where code=r.code returning * into r;
 elsif p_op='start' and r.phase='waiting' and seat=1 and n>=3 then
  -- Prefer a pair nobody in the room has seen. Among fresh pairs,
  -- rotate difficulty by the least recently played tier, then draw at random.
  -- After the deck is exhausted, replay the least recently seen pair.
  with recent as (
   select pair_id,max(last_seen) as seen
   from public.odd_word_draws where player=any(r.members) group by pair_id
  )
  select p.* into strict picked from public.odd_word_pairs p
  left join recent h on h.pair_id=p.id
  order by h.seen asc nulls first,
    max(h.seen) over (partition by p.difficulty) asc nulls first,
    random() limit 1;
  insert into public.odd_word_draws(player,pair_id,last_seen)
  select member,picked.id,clock_timestamp() from unnest(r.members) member
  on conflict (player,pair_id) do update set last_seen=excluded.last_seen;
  -- The room shares the host's word language. Existing apps send an empty
  -- start payload and keep the Turkish deck. Secret words remain server-owned.
  words:=case when p_text='en' then array[picked.en_a,picked.en_b]
              else array[picked.tr_a,picked.tr_b] end;
  if random()<0.5 then words:=array[words[2],words[1]];end if;
  update public.odd_rooms set phase='clue',phase_ends=clock_timestamp()+interval '60 seconds',odd_seat=1+floor(random()*n)::int,common_word=words[1],odd_word=words[2] where code=r.code returning * into r;
 elsif p_op='clue' and r.phase='clue' and not r.clues ? seat::text then
  if p_text is null or length(trim(p_text)) not between 1 and 100 or p_text ~ '[[:cntrl:]]' or public.who_fold(p_text)='' then raise exception 'invalid_text'; end if;
  if public.who_contains_term(p_text,case when r.odd_seat=seat then r.odd_word else r.common_word end) then raise exception 'forbidden_word'; end if;
  update public.odd_rooms set clues=clues||jsonb_build_object(seat::text,trim(p_text)) where code=r.code returning * into r;
  if (select count(*) from jsonb_object_keys(r.clues))=n then update public.odd_rooms set phase='vote',phase_ends=clock_timestamp()+interval '30 seconds' where code=r.code returning * into r; end if;
 elsif p_op='vote' and r.phase='vote' and not r.votes ? seat::text then
  if p_vote is null or p_vote not between 1 and n or p_vote=seat then raise exception 'invalid_vote'; end if;
  update public.odd_rooms set votes=votes||jsonb_build_object(seat::text,p_vote) where code=r.code returning * into r;
  if (select count(*) from jsonb_object_keys(r.votes))=n then update public.odd_rooms set phase='result',phase_ends=null where code=r.code returning * into r;end if;
 end if;
 if r.phase='result' then
  select array(select (select count(*) from jsonb_each_text(r.votes) v where v.value::int=i) from generate_series(1,n) i) into counts;
  select max(c) into top_votes from unnest(counts) c;
  caught:=counts[r.odd_seat]=top_votes and cardinality(array_positions(counts,top_votes))=1;
 end if;
 return jsonb_build_object('code',r.code,'phase',r.phase,'seat',seat,'names',array(select coalesce(p.display_name,'?') from unnest(r.members) with ordinality m(id,i) left join public.profiles p on p.id=m.id order by i),
 'word',case when r.phase in ('clue','vote') then case when seat=r.odd_seat then r.odd_word else r.common_word end end,
 'remaining',case when r.phase in ('clue','vote') then greatest(0,ceil(extract(epoch from r.phase_ends-clock_timestamp()))::int) end,'clues',r.clues,'voted',r.votes ? seat::text,'votesCast',(select count(*) from jsonb_object_keys(r.votes)),
 'oddSeat',case when r.phase='result' then r.odd_seat end,'commonWord',case when r.phase='result' then r.common_word end,'oddWord',case when r.phase='result' then r.odd_word end,'caught',caught);
end $$;
revoke all on function public.odd_game(text,text,text,int) from public,anon;
grant execute on function public.odd_game(text,text,text,int) to authenticated;
commit;
