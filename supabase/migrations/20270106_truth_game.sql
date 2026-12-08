begin;
create table public.truth_rooms (
 code text primary key,
 host uuid not null references public.profiles on delete cascade,
 guest uuid references public.profiles on delete cascade check (guest<>host),
 expires_at timestamptz not null default now()+interval '2 hours',
 phase text not null default 'waiting',
 turn int not null default 0,
 kind text,
 card int,
 deadline timestamptz,
 history jsonb not null default '[]'
);
create index truth_host on public.truth_rooms(host);
create index truth_guest on public.truth_rooms(guest);
create index truth_expiry on public.truth_rooms(expires_at);
alter table public.truth_rooms enable row level security;
revoke all on public.truth_rooms from public,anon,authenticated;

create function public.truth_game(p_op text,p_code text default '',p_turn int default 0,p_text text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=public.event_viewer(); r public.truth_rooms%rowtype; player int; selected int; verdict text;
begin
 if p_op is null or p_op not in ('create','join','read','start','truth','dare','answer','pass','leave') then raise exception 'invalid_action'; end if;
 if p_op in ('create','join') then
   perform pg_advisory_xact_lock(hashtextextended(me::text,741));
   select * into r from public.truth_rooms where (host=me or guest=me) and expires_at>now() and phase not in ('closed','finished') order by expires_at desc limit 1;
   if found and p_op='join' and r.code<>upper(trim(p_code)) then raise exception 'already_in_room'; end if;
   if r.code is null then
     if not public.mola_entry_allowed(me,'truth_'||p_op,case when p_op='join' then 8 else 4 end) then raise exception 'room_rate_limit'; end if;
     if p_op='create' then
       delete from public.truth_rooms where expires_at<now();
       insert into public.truth_rooms(code,host)
       values(upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),me) returning * into r;
     end if;
   end if;
 end if;
 select * into r from public.truth_rooms where code=coalesce(r.code,upper(trim(p_code))) and expires_at>now() for update;
 if p_op='join' and r.phase='waiting' and me<>r.host and public.event_person_ok(r.host) and not public.nearby_blocked(me,r.host) then
   update public.truth_rooms set guest=me,phase='ready' where code=r.code returning * into r;
 end if;
 if me=r.host then player:=1; elsif me=r.guest then player:=2; else
   perform set_config('response.status','400',true); return jsonb_build_object('message','room_unavailable');
 end if;
 if p_op<>'leave' and r.guest is not null and (not public.event_person_ok(r.host) or not public.event_person_ok(r.guest) or public.nearby_blocked(r.host,r.guest)) then raise exception 'room_unavailable'; end if;

 if p_op='leave' then
  update public.truth_rooms set phase='closed',deadline=null where code=r.code returning * into r;
 elsif p_op='start' and player=1 and r.phase='ready' then
  update public.truth_rooms set phase='choose',turn=1,deadline=clock_timestamp()+interval '90 seconds' where code=r.code returning * into r;
 end if;
 while r.phase in ('choose','respond') loop
  if clock_timestamp()>=r.deadline then verdict:='timeout';
  elsif p_turn is distinct from r.turn or player<>1+((r.turn-1)%2) then exit;
  elsif p_op in ('truth','dare') and r.phase='choose' then
   select n into selected from generate_series(1,8) n where not exists
     (select from jsonb_array_elements(r.history) h where h->>'kind'=p_op and (h->>'card')::int=n)
     order by random() limit 1;
   update public.truth_rooms set phase='respond',kind=p_op,card=selected where code=r.code returning * into r;
   exit;
  elsif p_op='answer' and r.phase='respond' then
   if nullif(trim(p_text),'') is null or length(p_text)>240 or p_text ~ '[[:cntrl:]]' then raise exception 'invalid_text';end if;
   verdict:='answer';
  elsif p_op='pass' then verdict:='pass';
  else exit;
  end if;
  update public.truth_rooms set history=history||jsonb_build_array(jsonb_build_object(
   'turn',turn,'kind',kind,'card',card,'status',verdict,'text',case when verdict='answer' then trim(p_text) end)),
   phase=case when turn=6 then 'finished' else 'choose' end,
   deadline=case when turn<6 then (case when verdict='timeout' then deadline else clock_timestamp() end)+interval '90 seconds' end,
   turn=least(6,turn+1),kind=null,card=null where code=r.code returning * into r;
 end loop;
 return jsonb_build_object('code',r.code,'phase',r.phase,'turn',r.turn,'seat',player,'kind',r.kind,'card',r.card,
   'history',r.history,'remaining',ceil(extract(epoch from r.deadline-clock_timestamp())),
   'names',array[(select display_name from public.profiles where id=r.host),(select display_name from public.profiles where id=r.guest)]);
end $$;
revoke all on function public.truth_game(text,text,int,text) from public,anon;
grant execute on function public.truth_game(text,text,int,text) to authenticated;
commit;
