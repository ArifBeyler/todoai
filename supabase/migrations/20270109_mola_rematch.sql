begin;

create table public.mola_rematches (
 source_game text not null, source_code text not null,
 offer uuid not null, target text not null, proposer uuid not null,
 accepted uuid[] not null, state text not null,
 next_code text, locale text not null,
 respond_by timestamptz not null, expires_at timestamptz not null,
 primary key(source_game,source_code)
);
create index mola_rematches_expiry on public.mola_rematches(expires_at);
alter table public.mola_rematches enable row level security;
revoke all on public.mola_rematches from public,anon,authenticated;

create function public.mola_rematch(p_game text,p_code text,p_op text default 'read',
 p_target text default null,p_offer uuid default null,p_locale text default 'tr')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=public.event_viewer(); room_code text:=upper(trim(p_code)); players uuid[];
 until_at timestamptz; phase_now text; m public.mola_rematches%rowtype;
 other uuid; ordered uuid[]; game_lock int; occupied boolean; fresh jsonb;
begin
 if p_op is null or p_op not in ('read','propose','accept','decline') then raise exception 'invalid_action'; end if;
 case p_game
 when 'who' then select array[host,guest],expires_at,phase into players,until_at,phase_now from public.who_rooms where code=room_code for update;
 when 'cups' then select array[host,guest],expires_at,phase into players,until_at,phase_now from public.pong_series_rooms where code=room_code for update;
 when 'truth' then select array[host,guest],expires_at,phase into players,until_at,phase_now from public.truth_rooms where code=room_code for update;
 when 'odd' then select members,expires_at,phase into players,until_at,phase_now from public.odd_rooms where code=room_code for update;
 else raise exception 'invalid_game';
 end case;
 if players is null or array_position(players,me) is null or array_position(players,null) is not null
    or until_at<=now() or phase_now<>(case when p_game='odd' then 'result' else 'finished' end)
 then raise exception 'room_unavailable'; end if;
 if exists(select from unnest(players) u,unnest(players) v where
    not public.event_person_ok(u) or (u<>v and public.nearby_blocked(u,v))) then raise exception 'room_unavailable'; end if;

 select * into m from public.mola_rematches where source_game=p_game and source_code=room_code;
 if m.state='pending' and m.respond_by<=clock_timestamp() then
  update public.mola_rematches set state='expired' where source_game=p_game and source_code=room_code returning * into m;
 end if;
 if p_op='propose' and (m.state is null or m.state in ('declined','expired')) and m.offer is not distinct from p_offer then
  if p_target is null or p_target not in ('who','cups','truth','odd')
    or ((p_target='odd') is distinct from (cardinality(players)>=3)) then raise exception 'invalid_game'; end if;
  if not public.mola_entry_allowed(me,'rematch_offer',4) then raise exception 'room_rate_limit'; end if;
  delete from public.mola_rematches where expires_at<now();
  insert into public.mola_rematches values(p_game,room_code,gen_random_uuid(),p_target,me,array[me],'pending',null,
      case when p_locale='en' then 'en' else 'tr' end,least(clock_timestamp()+interval '2 minutes',until_at),until_at)
  on conflict(source_game,source_code) do update set offer=excluded.offer,target=excluded.target,proposer=excluded.proposer,
      accepted=excluded.accepted,state='pending',next_code=null,locale=excluded.locale,respond_by=excluded.respond_by,expires_at=excluded.expires_at
  returning * into m;
 elsif p_op='decline' and m.state='pending' and m.offer=p_offer then
  update public.mola_rematches set state='declined' where source_game=p_game and source_code=room_code returning * into m;
 elsif p_op='accept' and m.state='pending' and m.offer=p_offer and not me=any(m.accepted) then
  update public.mola_rematches set accepted=array_append(accepted,me) where source_game=p_game and source_code=room_code returning * into m;
  if cardinality(m.accepted)=cardinality(players) then
   -- Serialize against standard room creation/join for every participant, in stable order.
   game_lock:=case m.target when 'who' then 736 when 'cups' then 739 when 'odd' then 740 else 741 end;
   for other in select u from unnest(players) u order by u loop
    perform pg_advisory_xact_lock(hashtextextended(other::text,game_lock));
   end loop;
   case m.target
   when 'who' then select exists(select from public.who_rooms where (host=any(players) or guest=any(players)) and phase not in ('finished','closed') and expires_at>now()) into occupied;
   when 'cups' then select exists(select from public.pong_series_rooms where (host=any(players) or guest=any(players)) and phase not in ('finished','closed') and expires_at>now()) into occupied;
   when 'truth' then select exists(select from public.truth_rooms where (host=any(players) or guest=any(players)) and phase not in ('finished','closed') and expires_at>now()) into occupied;
   when 'odd' then select exists(select from public.odd_rooms where members && players and phase not in ('result','closed') and expires_at>now()) into occupied;
   end case;
   if occupied then raise exception 'already_in_room'; end if;
   ordered:=array_prepend(me,array_remove(players,me));
   case m.target
   when 'who' then
    fresh:=public.who_game('create');
    update public.who_rooms set guest=ordered[2],phase='ready' where code=fresh->>'code';
    fresh:=public.who_game('start',fresh->>'code');
   when 'cups' then
    fresh:=public.pong_series('create');
    update public.pong_series_rooms set guest=ordered[2],phase='ready' where code=fresh->>'code';
    fresh:=public.pong_series('start',fresh->>'code');
   when 'truth' then
    fresh:=public.truth_game('create','',0,'deck32');
    update public.truth_rooms set guest=ordered[2],phase='ready',expanded_seats=3 where code=fresh->>'code';
    fresh:=public.truth_game('start',fresh->>'code');
   when 'odd' then
    fresh:=public.odd_game('create');
    update public.odd_rooms set members=ordered where code=fresh->>'code';
    fresh:=public.odd_game('start',fresh->>'code',m.locale);
   end case;
   if fresh->>'code' is null or fresh->>'phase' not in ('playing','choose','clue') then raise exception 'room_unavailable';end if;
   update public.mola_rematches set state='ready',next_code=fresh->>'code' where source_game=p_game and source_code=room_code returning * into m;
  end if;
 end if;
 return jsonb_build_object('state',coalesce(m.state,'idle'),'offer',m.offer,'target',m.target,'nextCode',m.next_code,
  'total',cardinality(players),'count',coalesce(cardinality(m.accepted),0),'mine',coalesce(me=any(m.accepted),false),
  'proposerSeat',array_position(players,m.proposer));
end $$;
revoke all on function public.mola_rematch(text,text,text,text,uuid,text) from public,anon;
grant execute on function public.mola_rematch(text,text,text,text,uuid,text) to authenticated;
commit;
