-- Run against a disposable migrated database as postgres. All writes roll back.
begin;
-- Fix the clock for reproducible birthday and leap-day boundaries.
create or replace function public.nearby_today() returns date
language sql stable set search_path = '' as $$ select date '2026-02-28' $$;

insert into auth.users(id, aud, role, is_anonymous)
select id::uuid, 'authenticated', 'authenticated', false from (values
  ('aaaaaaaa-1414-4000-8000-000000000001'), -- 18 today
  ('aaaaaaaa-1414-4000-8000-000000000002'), -- 18 tomorrow
  ('aaaaaaaa-1414-4000-8000-000000000003'), -- year-only, then adult
  ('aaaaaaaa-1414-4000-8000-000000000004')  -- 29 February
) u(id);
insert into auth.identities(user_id, provider, provider_id, identity_data)
select id,'apple',id::text,'{}'::jsonb from auth.users
where id::text like 'aaaaaaaa-1414-4000-8000-00000000000_';

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1414-4000-8000-000000000001","is_anonymous":false}',true);
select public.set_birth_date('2008-02-28');
select public.set_birth_date('2008-02-28');
do $$
begin
  if public.set_nearby_area(100,200)->>'ok' <> 'true' then raise exception '18th birthday failed'; end if;
  perform set_config('test.invite', public.create_invite()->>'code',true);
  begin perform public.set_birth_date('1990-02-28'); raise exception 'date was changed';
    exception when raise_exception then if sqlerrm <> 'birth_date_already_set' then raise; end if; end;
  begin update public.profile_private set birth_date='1990-02-28'; raise exception 'raw date was writable';
    exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1414-4000-8000-000000000002","is_anonymous":false}',true);
select public.set_birth_date('2008-03-01');
do $$
begin
  if public.nearby_people()->>'state' <> 'underage' then raise exception 'minor discovered people'; end if;
  if public.set_nearby_area(100,200)->>'error' <> 'underage' then raise exception 'minor visible'; end if;
  begin perform public.create_invite(); raise exception 'minor created invite';
    exception when raise_exception then if sqlerrm <> 'age_restricted' then raise; end if; end;
  begin perform public.redeem_invite(current_setting('test.invite')); raise exception 'minor redeemed invite';
    exception when raise_exception then if sqlerrm <> 'unavailable' then raise; end if; end;
end $$;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1414-4000-8000-000000000003","is_anonymous":false}',true);
select public.set_birth_year(1990::smallint);
do $$
declare card jsonb;
begin
  if public.nearby_people()->>'state' <> 'age_unknown' then raise exception 'legacy year granted access'; end if;
  begin perform public.set_birth_date('1980-04-02'); raise exception 'year changed';
    exception when raise_exception then if sqlerrm <> 'birth_year_mismatch' then raise; end if; end;
  perform public.set_birth_date('1990-04-02');
  perform public.set_nearby_area(100,200);
  card := public.nearby_people()->'people'->0;
  if card->>'age' is distinct from '18' or card ?| array['birth_date','birth_year'] then raise exception 'invalid public card'; end if;
  if public.redeem_invite(current_setting('test.invite'))->>'ok' is distinct from 'true' then raise exception 'adult invite failed'; end if;
  if exists(select from public.profile_private where user_id <> auth.uid()) then raise exception 'read another birthday'; end if;
  if not exists(select from public.friendships) then raise exception 'adult friendship hidden'; end if;
end $$;
-- Simulate a friendship/pending edge stored under the old year-only model.
reset role;
alter table public.friendships disable trigger friendships_guard_block;
insert into public.friendships(requester_id, addressee_id,status)
values ('aaaaaaaa-1414-4000-8000-000000000001','aaaaaaaa-1414-4000-8000-000000000002','pending');
insert into public.friendships(requester_id,addressee_id,status,responded_at)
values ('aaaaaaaa-1414-4000-8000-000000000003','aaaaaaaa-1414-4000-8000-000000000002','accepted',now());
alter table public.friendships enable trigger friendships_guard_block;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1414-4000-8000-000000000002","is_anonymous":false}',true);
do $$
begin
  if exists(select from public.friendships) or exists(select from public.pending_request_cards())
     or exists(select from public.list_message_threads()) then raise exception 'minor saw old relationship'; end if;
  begin perform public.respond_friend_request('aaaaaaaa-1414-4000-8000-000000000001',true); raise exception 'minor accepted old request';
    exception when raise_exception then if sqlerrm <> 'unavailable' then raise; end if; end;
  begin perform public.send_direct_message('aaaaaaaa-1414-4000-8000-000000000003',gen_random_uuid(),'test'); raise exception 'minor sent DM on old edge';
    exception when raise_exception then if sqlerrm <> 'unavailable' then raise; end if; end;
  perform public.relationship_block('aaaaaaaa-1414-4000-8000-000000000001');
end $$;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1414-4000-8000-000000000004","is_anonymous":false}',true);
do $$
begin
  begin perform public.set_birth_date('2015-02-28'); raise exception 'under 13 was accepted';
    exception when raise_exception then if sqlerrm <> 'invalid_birth_date' then raise; end if; end;
  perform public.set_birth_date('2008-02-29');
  if public.nearby_people()->>'state' <> 'underage' then raise exception 'leap-day birthday advanced early'; end if;
end $$;
reset role;
create or replace function public.nearby_today() returns date
language sql stable set search_path='' as $$ select date '2026-03-01' $$;
do $$
begin
  if public.profile_age_years('aaaaaaaa-1414-4000-8000-000000000004') <> 18 then raise exception 'leap-day age did not advance'; end if;
end $$;
rollback;
