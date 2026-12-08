begin;
create table public.pong_rooms (
 code text primary key, host uuid not null references public.profiles(id) on delete cascade,
 guest uuid references public.profiles(id) on delete cascade, check (guest<>host),
 expires_at timestamptz not null default(now()+interval '2 hours'),
 phase text not null default 'waiting', shot int not null default 0,
 cleared int[] not null default '{0,0}',
 scores int[] not null default '{0,0}', last_hit boolean, last_throw int[]
);
create index pong_rooms_expiry on public.pong_rooms(expires_at);
create index pong_rooms_host on public.pong_rooms(host);
create index pong_rooms_guest on public.pong_rooms(guest);
alter table public.pong_rooms enable row level security;
revoke all on public.pong_rooms from public,anon,authenticated;

create function public.pong_game(p_op text,p_code text default '',p_shot int default 0,p_x int default null,p_y int default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=public.event_viewer(); r public.pong_rooms%rowtype; player int; hit boolean; mask int:=0; idx int; cx int; cy int;
begin
 if p_op is null or p_op not in ('create','join','read','start','throw','leave') then raise exception 'invalid_action'; end if;
 if p_op in ('create','join') then
   perform pg_advisory_xact_lock(hashtextextended(me::text,738));
   select * into r from public.pong_rooms where (host=me or guest=me) and expires_at>now() and phase not in ('closed','finished') order by expires_at desc limit 1;
   if found and p_op='join' and r.code<>upper(trim(p_code)) then raise exception 'already_in_room'; end if;
   if r.code is null then
     if not public.mola_entry_allowed(me,'cup_'||p_op,case when p_op='join' then 8 else 4 end) then raise exception 'room_rate_limit'; end if;
     if p_op='create' then
       delete from public.pong_rooms where expires_at<now();
       insert into public.pong_rooms(code,host)
       values(upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),me) returning * into r;
     end if;
   end if;
 end if;
 select * into r from public.pong_rooms where code=coalesce(r.code,upper(trim(p_code))) and expires_at>now() for update;
 if p_op='join' and r.phase='waiting' and me<>r.host and public.event_person_ok(r.host) and not public.nearby_blocked(me,r.host) then
   update public.pong_rooms set guest=me,phase='ready' where code=r.code returning * into r;
 end if;
 if me=r.host then player:=1; elsif me=r.guest then player:=2; else
   perform set_config('response.status','400',true); return jsonb_build_object('message','room_unavailable');
 end if;
 if p_op<>'leave' and r.guest is not null and (not public.event_person_ok(r.host) or not public.event_person_ok(r.guest) or public.nearby_blocked(r.host,r.guest)) then raise exception 'room_unavailable'; end if;
 if p_op='start' and player=1 and r.phase='ready' then
   update public.pong_rooms set phase='playing',shot=1 where code=r.code returning * into r;
 elsif p_op='throw' and r.phase='playing' and p_shot=r.shot then
   if player<>2-mod(r.shot,2) then raise exception 'wrong_role'; end if;
   if p_x is null or p_y is null or p_x not between 0 and 100 or p_y not between 0 and 100 then raise exception 'invalid_shot'; end if;
   -- Landing coordinates after one tabletop bounce, in board units (320 x 400).
   -- Four back cups, then three, two and one in the front row.
   hit:=false;
   for idx in 0..9 loop
     cx:=(array[100,140,180,220,120,160,200,140,180,160])[idx+1];
     cy:=(array[61,61,61,61,85,85,85,109,109,133])[idx+1];
     if (r.cleared[player] & (1<<idx))=0 and
       ((p_x*3.2-cx)/18)^2 + ((225-p_y*1.8-cy)/10)^2<=1 then
       hit:=true; mask:=1<<idx; exit;
     end if;
   end loop;
   update public.pong_rooms set scores[player]=scores[player]+case when hit then 1 else 0 end,last_hit=hit,last_throw=array[p_x,p_y,cleared[player]],
     cleared[player]=case when hit then cleared[player] | mask else cleared[player] end,
     phase=case when shot=10 then 'finished' else 'playing' end,shot=shot+1 where code=r.code returning * into r;
 elsif p_op='leave' then
   update public.pong_rooms set phase='closed' where code=r.code returning * into r;
 end if;
 return jsonb_build_object('code',r.code,'phase',r.phase,'shot',r.shot,'player',player,'cleared',r.cleared,'scores',r.scores,'lastHit',r.last_hit,'lastThrow',r.last_throw,
 'names',array[(select display_name from public.profiles where id=r.host),(select display_name from public.profiles where id=r.guest)]);
end $$;
revoke all on function public.pong_game(text,text,int,int,int) from public,anon;
grant execute on function public.pong_game(text,text,int,int,int) to authenticated;
commit;
