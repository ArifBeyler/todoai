-- Four eligible adults in the same cell. The two review accounts may only see
-- each other; the other two still see each other. The fixtures roll back.
begin;
create temporary table fixture (n int primary key, uid uuid default gen_random_uuid());
insert into fixture(n) values (1),(2),(3),(4);
grant select on fixture to authenticated;
insert into auth.users(id,aud,role,is_anonymous) select uid,'authenticated','authenticated',false from fixture;
insert into auth.identities(user_id,provider,provider_id,identity_data)
select uid,'apple',uid::text,'{}'::jsonb from fixture;
update public.profile_private set birth_year=1990, birth_date='1990-01-01'
where user_id in (select uid from fixture);
update public.profiles p set display_name='Test '||f.n from fixture f where p.id=f.uid;
-- A pre-existing outsider edge disappears after classification.
insert into public.friendships(requester_id,addressee_id,status)
select a.uid,b.uid,'pending' from fixture a, fixture b where a.n=1 and b.n=3;
-- These slot changes are transaction-local and rolled back, including when
-- the two actual review accounts have already been provisioned.
insert into public.app_review_accounts(user_id,slot) select uid,n from fixture where n<=2
on conflict (slot) do update set user_id=excluded.user_id;
-- Tokens from before enrollment cannot be used to contact the other cohort.
insert into public.nearby_reveals(viewer_id,target_id,day)
select a.uid,b.uid,public.nearby_today() from fixture a, fixture b where (a.n,b.n) in ((1,3),(3,1));
select set_config('test.mixed_token_1',token::text,true) from public.nearby_reveals where viewer_id=(select uid from fixture where n=1);
select set_config('test.mixed_token_3',token::text,true) from public.nearby_reveals where viewer_id=(select uid from fixture where n=3);
set local role authenticated;
do $$
declare who record; expected record; snapshot jsonb; invite text;
begin
  begin perform 1 from public.app_review_accounts; raise exception 'review membership readable';
    exception when insufficient_privilege then null; end;
  for who in select * from fixture order by n loop
    perform set_config('request.jwt.claims',jsonb_build_object('sub',who.uid,'is_anonymous',false,'role','authenticated')::text,true);
    perform public.set_nearby_area(-1800,0);
  end loop;
  for who in select * from fixture order by n loop
    select * into expected from fixture where n = case when who.n % 2 = 1 then who.n+1 else who.n-1 end;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',who.uid,'is_anonymous',false,'role','authenticated')::text,true);
    snapshot := public.nearby_people();
    if snapshot->>'state' is distinct from 'ok' or jsonb_array_length(snapshot->'people') <> 1
       or snapshot->'people'->0->>'name' is distinct from ('Test '||expected.n) then
      raise exception 'review isolation failed for %',who.n;
    end if;
    if exists(select 1 from public.pending_request_cards()) or exists(select 1 from public.friendships) then
      raise exception 'mixed pair edge was readable';
    end if;
    if who.n in (1,3) then
      begin perform public.nearby_request(current_setting('test.mixed_token_'||who.n)::uuid); raise exception 'mixed map token resolved';
        exception when raise_exception then if sqlerrm <> 'unavailable' then raise; end if; end;
      begin perform public.send_direct_message((select uid from fixture where n=case who.n when 1 then 3 else 1 end),gen_random_uuid(),'test');
        raise exception 'mixed direct message accepted';
        exception when raise_exception then if sqlerrm <> 'unavailable' then raise; end if; end;
    end if;
    if who.n=1 then invite := public.create_invite()->>'code'; end if;
    if who.n=3 then
      begin perform public.redeem_invite(invite); raise exception 'mixed pair could redeem invite';
        exception when raise_exception then if sqlerrm <> 'unavailable' then raise; end if; end;
    end if;
  end loop;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',(select uid from fixture where n=1),'role','authenticated','is_anonymous',false)::text,true);
  if public.nearby_request((public.nearby_people()->'people'->0->>'key')::uuid) <> 'pending' then raise exception 'review pair cannot request'; end if;
end $$;
rollback;
