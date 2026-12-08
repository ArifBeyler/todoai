begin;
create table public.cup_rooms (
 code text primary key, host uuid not null references public.profiles(id) on delete cascade,
 guest uuid references public.profiles(id) on delete cascade, check (guest<>host),
 expires_at timestamptz not null default(now()+interval '2 hours'),
 phase text not null default 'waiting', shot int not null default 0,
 target_x int not null, target_y int not null,
 scores int[] not null default '{0,0}', last_hit boolean
);
create index cup_rooms_expiry on public.cup_rooms(expires_at);
create index cup_rooms_host on public.cup_rooms(host);
create index cup_rooms_guest on public.cup_rooms(guest);
alter table public.cup_rooms enable row level security;
revoke all on public.cup_rooms from public,anon,authenticated;

create function public.cup_game(p_op text,p_code text default '',p_shot int default 0,p_x int default null,p_y int default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=public.event_viewer(); r public.cup_rooms%rowtype; player int; hit boolean;
begin
 if p_op is null or p_op not in ('create','join','read','start','throw','leave') then raise exception 'invalid_action'; end if;
 if p_op in ('create','join') then
   perform pg_advisory_xact_lock(hashtextextended(me::text,737));
   select * into r from public.cup_rooms where (host=me or guest=me) and expires_at>now() and phase not in ('closed','finished') order by expires_at desc limit 1;
   if found and p_op='join' and r.code<>upper(trim(p_code)) then raise exception 'already_in_room'; end if;
   if r.code is null then
     if not public.mola_entry_allowed(me,'cup_'||p_op,case when p_op='join' then 8 else 4 end) then raise exception 'room_rate_limit'; end if;
     if p_op='create' then
       delete from public.cup_rooms where expires_at<now();
       insert into public.cup_rooms(code,host,target_x,target_y)
       values(upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),me,20+floor(random()*61)::int,20+floor(random()*61)::int) returning * into r;
     end if;
   end if;
 end if;
 select * into r from public.cup_rooms where code=coalesce(r.code,upper(trim(p_code))) and expires_at>now() for update;
 if p_op='join' and r.phase='waiting' and me<>r.host and public.event_person_ok(r.host) and not public.nearby_blocked(me,r.host) then
   update public.cup_rooms set guest=me,phase='ready' where code=r.code returning * into r;
 end if;
 if me=r.host then player:=1; elsif me=r.guest then player:=2; else
   perform set_config('response.status','400',true); return jsonb_build_object('message','room_unavailable');
 end if;
 if p_op<>'leave' and r.guest is not null and (not public.event_person_ok(r.host) or not public.event_person_ok(r.guest) or public.nearby_blocked(r.host,r.guest)) then raise exception 'room_unavailable'; end if;
 if p_op='start' and player=1 and r.phase='ready' then
   update public.cup_rooms set phase='playing',shot=1 where code=r.code returning * into r;
 elsif p_op='throw' and r.phase='playing' and p_shot=r.shot then
   if player<>2-mod(r.shot,2) then raise exception 'wrong_role'; end if;
   if p_x is null or p_y is null or p_x not between 0 and 100 or p_y not between 0 and 100 then raise exception 'invalid_shot'; end if;
   hit:=(p_x-r.target_x)^2+(p_y-r.target_y)^2<=12^2;
   update public.cup_rooms set scores[player]=scores[player]+case when hit then 1 else 0 end,last_hit=hit,
     target_x=case when mod(shot,2)=0 then 20+floor(random()*61)::int else target_x end,
     target_y=case when mod(shot,2)=0 then 20+floor(random()*61)::int else target_y end,
     phase=case when shot=10 then 'finished' else 'playing' end,shot=shot+1 where code=r.code returning * into r;
 elsif p_op='leave' then
   update public.cup_rooms set phase='closed' where code=r.code returning * into r;
 end if;
 return jsonb_build_object('code',r.code,'phase',r.phase,'shot',r.shot,'player',player,'x',r.target_x,'y',r.target_y,'scores',r.scores,'lastHit',r.last_hit,
 'names',array[(select display_name from public.profiles where id=r.host),(select display_name from public.profiles where id=r.guest)]);
end $$;
revoke all on function public.cup_game(text,text,int,int,int) from public,anon;
grant execute on function public.cup_game(text,text,int,int,int) to authenticated;
commit;
