begin;
alter table public.odd_rooms add column phase_ends timestamptz;
update public.odd_rooms set phase_ends=clock_timestamp()+case phase when 'clue' then interval '60 seconds' else interval '30 seconds' end
where phase in ('clue','vote');
create or replace function public.odd_game(p_op text,p_code text default '',p_text text default '',p_vote int default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=public.event_viewer(); r public.odd_rooms%rowtype; seat int; n int; words text[]; counts int[]; top_votes int; caught boolean;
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
  select pair into words from (values(array['vapur','feribot']), (array['simit','poğaça']), (array['keman','viyola']), (array['pusula','harita']), (array['kamp','piknik']), (array['paten','kaykay']),(array['kahve','kakao']),(array['göl','gölet'])) p(pair) order by random() limit 1;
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
