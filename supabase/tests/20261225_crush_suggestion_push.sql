-- Roll back every account, job and pg_net request. No test token reaches APNs.
begin;
create temporary table qa_crush_push(n integer primary key, id uuid default gen_random_uuid(), installation uuid default gen_random_uuid());
insert into qa_crush_push(n) values(1),(2);
grant select on qa_crush_push to authenticated;
insert into auth.users(id,aud,role,is_anonymous) select id,'authenticated','authenticated',false from qa_crush_push;
insert into auth.identities(user_id,provider,provider_id,identity_data) select id,'apple',id::text,'{}' from qa_crush_push;
update public.profile_private set birth_date='1990-01-01',birth_year=1990 where user_id in(select id from qa_crush_push);
update public.profiles p set display_name='Push QA '||q.n from qa_crush_push q where q.id=p.id;
set local role authenticated;
do $$ declare u record; k text; zone_name text;
begin
select name into strict zone_name from pg_timezone_names where extract(hour from now() at time zone name)=12 limit 1;
for u in select * from qa_crush_push loop
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u.id,'role','authenticated','is_anonymous',false)::text,true);
 foreach k in array array['cd-001','cd-021','cd-041','cd-101','cd-121','cd-141','cd-161','cd-181','cd-201','cd-221'] loop perform public.crush_save_answer(k,1); end loop;
 perform public.crush_set_match_preferences(case when u.n=1 then 'woman' else 'man' end, null,
   case when u.n=1 then array['man'] else array['woman'] end);
 perform public.crush_set_visibility(true);
 perform public.register_dm_push(replace(u.installation::text,'-','')||replace(u.id::text,'-',''),'sandbox',u.installation,'com.arifbeyler.dayframe.pushqa',1);
 perform public.register_crush_device(u.installation,1,zone_name);
 if u.n=1 then
   perform public.set_push_language(u.installation,1,'en');
   perform public.set_push_language(u.installation,0,'tr');
 else
   perform public.set_push_language((select installation from qa_crush_push where n=1),1,'tr');
 end if;
end loop;
end $$;
reset role;
select public.collect_crush_alerts();
select public.collect_crush_alerts();
do $$ declare j record; payload jsonb; jobs integer:=0;
begin
 for j in update public.dm_push_outbox set status='sending',lease_id=gen_random_uuid(),available_at=now()+interval '3 minutes'
   where recipient_id in(select id from qa_crush_push) returning * loop
   payload:=public.prepare_dm_push(j.id,j.lease_id);
   if payload->>'type' is distinct from 'crush_suggestions' or (payload->>'recipient')::uuid is distinct from j.recipient_id then raise exception 'wrong delivery'; end if;
   if payload->>'language' is distinct from
     (select case when n=1 then 'en' else 'tr' end from qa_crush_push where id=j.recipient_id)
     then raise exception 'wrong device language or stale binding'; end if;
   jobs:=jobs+1;
 end loop;
 if jobs<>2 then raise exception 'expected two deliveries, got %',jobs; end if;
 -- Recheck mutual preferences at delivery time, even if the job was queued earlier.
 update public.crush_match_preferences set interested_in=array['nonbinary'] where owner=(select id from qa_crush_push where n=1);
 if exists(select from public.dm_push_outbox j2 where j2.recipient_id in(select id from qa_crush_push)
    and public.prepare_dm_push(j2.id,j2.lease_id) is not null) then raise exception 'preference change ignored for queued push'; end if;
 update public.crush_match_preferences set interested_in=array['man'] where owner=(select id from qa_crush_push where n=1);
 insert into public.blocks(blocker_id,blocked_id) select a.id,b.id from qa_crush_push a,qa_crush_push b where a.n=1 and b.n=2;
 if exists(select from public.dm_push_outbox j2 where j2.recipient_id in(select id from qa_crush_push)
    and public.prepare_dm_push(j2.id,j2.lease_id) is not null) then raise exception 'stale recommendation delivered'; end if;
end $$;
select 'PASS: two recipients, duplicate suppression, blocked delivery suppressed' as verification;
rollback;
