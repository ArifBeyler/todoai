-- Checks for 20270112_account_deletion_cleanup.sql (delete_my_account).
--
-- Same rules as the other files here: ONE transaction ending in ROLLBACK,
-- throwaway test UUIDs, no personal data. Run as a whole in the Supabase SQL
-- Editor (or psql as postgres) on a local/branch database. Any failed check
-- aborts with "FAIL …"; success ends with the notice
-- "ALL ACCOUNT DELETION CHECKS PASSED" before the rollback.
--
-- Accounts: 1 deletes itself, 2 and 3 stay. 1 sits in a word-game room with
-- 2 and 3 and has accepted a rematch that 2 proposed.

begin;

create temporary table fixture (n int primary key, uid uuid not null);
insert into fixture values
  (1, 'd3d3d3d3-0000-4000-8000-000000000001'),
  (2, 'd3d3d3d3-0000-4000-8000-000000000002'),
  (3, 'd3d3d3d3-0000-4000-8000-000000000003');
grant select on fixture to authenticated, anon;

insert into auth.users (id, aud, role, is_anonymous)
  select uid, 'authenticated', 'authenticated', false from fixture;
insert into auth.identities (user_id, provider, provider_id, identity_data)
  select uid, 'apple', uid::text, '{}'::jsonb from fixture;

create function pg_temp.act(k int) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', f.uid, 'role', 'authenticated', 'is_anonymous', false)::text, true)
  from fixture f where f.n = k
$$;

insert into public.odd_rooms (code, members, phase) values
  ('D000000001', array['d3d3d3d3-0000-4000-8000-000000000001',
                       'd3d3d3d3-0000-4000-8000-000000000002',
                       'd3d3d3d3-0000-4000-8000-000000000003']::uuid[], 'result'),
  ('D000000002', array['d3d3d3d3-0000-4000-8000-000000000002',
                       'd3d3d3d3-0000-4000-8000-000000000003']::uuid[], 'result');
insert into public.mola_rematches values
  ('odd', 'D000000001', gen_random_uuid(), 'odd', 'd3d3d3d3-0000-4000-8000-000000000002',
   array['d3d3d3d3-0000-4000-8000-000000000002',
         'd3d3d3d3-0000-4000-8000-000000000001']::uuid[],
   'pending', null, 'tr', now() + interval '2 minutes', now() + interval '1 hour'),
  ('odd', 'D000000002', gen_random_uuid(), 'odd', 'd3d3d3d3-0000-4000-8000-000000000002',
   array['d3d3d3d3-0000-4000-8000-000000000002']::uuid[],
   'pending', null, 'tr', now() + interval '2 minutes', now() + interval '1 hour');

-- ── 1. Signed-out callers cannot delete anything ───────────────────────────
do $$
begin
  perform set_config('request.jwt.claims', '{"role":"authenticated"}', true);
  begin
    perform public.delete_my_account();
  exception when others then
    if sqlerrm = 'not_signed_in' then return; end if;
    raise exception 'FAIL expected not_signed_in but got "%"', sqlerrm;
  end;
  raise exception 'FAIL delete_my_account ran without a user';
end $$;

-- ── 2. Account 1 deletes itself ────────────────────────────────────────────
select pg_temp.act(1);
set local role authenticated;
select public.delete_my_account();
reset role;

do $$
declare
  gone constant uuid := 'd3d3d3d3-0000-4000-8000-000000000001';
  c record;
  hits bigint;
begin
  if exists (select 1 from auth.users where id = gone) then
    raise exception 'FAIL auth user survives';
  end if;
  if exists (select 1 from public.profiles where id = gone) then
    raise exception 'FAIL profile survives';
  end if;
  if exists (select 1 from public.odd_rooms where code = 'D000000001') then
    raise exception 'FAIL word-game room with the deleted member survives';
  end if;
  if exists (select 1 from public.mola_rematches where source_code = 'D000000001') then
    raise exception 'FAIL rematch of the deleted member survives';
  end if;

  -- No uuid or uuid[] column in public may still hold the deleted id.
  for c in
    select col.table_name, col.column_name, col.udt_name
    from information_schema.columns col
    join information_schema.tables t
      on t.table_schema = col.table_schema and t.table_name = col.table_name
    where col.table_schema = 'public' and t.table_type = 'BASE TABLE'
      and col.udt_name in ('uuid', '_uuid')
  loop
    if c.udt_name = 'uuid' then
      execute format('select count(*) from public.%I where %I = $1', c.table_name, c.column_name)
        into hits using gone;
    else
      execute format('select count(*) from public.%I where $1 = any(%I)', c.table_name, c.column_name)
        into hits using gone;
    end if;
    if hits > 0 then
      raise exception 'FAIL deleted id remains in public.%.% (% rows)', c.table_name, c.column_name, hits;
    end if;
  end loop;

  -- ── 3. Other accounts are untouched ──────────────────────────────────────
  if (select count(*) from auth.users where id in
        ('d3d3d3d3-0000-4000-8000-000000000002', 'd3d3d3d3-0000-4000-8000-000000000003')) <> 2 then
    raise exception 'FAIL another account was removed';
  end if;
  if not exists (select 1 from public.odd_rooms where code = 'D000000002') then
    raise exception 'FAIL a room without the deleted member was removed';
  end if;
  if not exists (select 1 from public.mola_rematches where source_code = 'D000000002') then
    raise exception 'FAIL a rematch without the deleted member was removed';
  end if;

  raise notice 'ALL ACCOUNT DELETION CHECKS PASSED';
end $$;

rollback;
