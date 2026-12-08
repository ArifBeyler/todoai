-- Checks for 20270113_safety_controls.sql (my_blocks, unblock, delete_map_story).
--
-- Same rules as the other files here: ONE transaction ending in ROLLBACK,
-- throwaway test UUIDs, no personal data. Run as a whole in the Supabase SQL
-- Editor (or psql as postgres) on a local/branch database. Any failed check
-- aborts with "FAIL …"; success ends with the notice
-- "ALL SAFETY CONTROL CHECKS PASSED" before the rollback.
--
-- Not covered here: crush_card_safety needs two accounts that rank as Crush
-- suggestions for each other (answers, preferences, age); check it in the
-- two-account device round.
--
-- Accounts: 1 blocks 2, 3 and 4. 3 also blocks 1. 1 reported 2.

begin;

create temporary table fixture (n int primary key, uid uuid not null);
insert into fixture values
  (1, '5afe5afe-0000-4000-8000-000000000001'),
  (2, '5afe5afe-0000-4000-8000-000000000002'),
  (3, '5afe5afe-0000-4000-8000-000000000003'),
  (4, '5afe5afe-0000-4000-8000-000000000004');
grant select on fixture to authenticated, anon;

insert into auth.users (id, aud, role, is_anonymous)
  select uid, 'authenticated', 'authenticated', false from fixture;
insert into auth.identities (user_id, provider, provider_id, identity_data)
  select uid, 'apple', uid::text, '{}'::jsonb from fixture;
update public.profiles p set display_name = 'Test ' || f.n from fixture f where p.id = f.uid;
-- Friendship inserts require two adults (guard_social_insert).
update public.profile_private set birth_year = 1990, birth_date = '1990-01-01'
  where user_id in (select uid from fixture);

create function pg_temp.uid(k int) returns uuid language sql stable as
  $$ select f.uid from fixture f where f.n = k $$;
create function pg_temp.act(k int) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', f.uid, 'role', 'authenticated', 'is_anonymous', false)::text, true)
  from fixture f where f.n = k
$$;

-- 1–2, 1–3 and 1–4 were friends; safety hid all three pairs.
-- New rows may only start as pending/accepted, so remove them afterwards.
insert into public.friendships (requester_id, addressee_id, status) values
  (pg_temp.uid(1), pg_temp.uid(2), 'accepted'),
  (pg_temp.uid(1), pg_temp.uid(3), 'accepted'),
  (pg_temp.uid(1), pg_temp.uid(4), 'accepted');
update public.friendships set status = 'removed', hidden_by_safety = true
  where requester_id = pg_temp.uid(1);
insert into public.blocks (blocker_id, blocked_id) values
  (pg_temp.uid(1), pg_temp.uid(2)), (pg_temp.uid(1), pg_temp.uid(3)),
  (pg_temp.uid(3), pg_temp.uid(1)), (pg_temp.uid(1), pg_temp.uid(4));
insert into public.moderation_reports (reporter_id, target_id, reason) values
  (pg_temp.uid(1), pg_temp.uid(2), 'other');
insert into public.map_stories (user_id, request_id, image, caption) values
  (pg_temp.uid(1), gen_random_uuid(), 'x', 'mine'), (pg_temp.uid(2), gen_random_uuid(), 'y', 'theirs');

create temporary table seen (k text, nm text);
grant all on seen to authenticated;

-- ── 1. The list shows only my own blocks, without user ids ─────────────────
select pg_temp.act(1);
set local role authenticated;
insert into seen select block_key, name from public.my_blocks();
reset role;
do $$
begin
  if (select count(*) from seen) <> 3 then raise exception 'FAIL my_blocks should list 3 people'; end if;
  if exists (select 1 from seen s join fixture f on s.k = f.uid::text) then
    raise exception 'FAIL my_blocks leaks a user id';
  end if;
end $$;

-- ── 2. Unblock: 4 is fully released, 2 (reported) and 3 (blocks back) stay hidden ──
select pg_temp.act(1);
set local role authenticated;
select public.unblock(s.k) from seen s;
select public.unblock('not-a-key');
select public.delete_map_story();
reset role;
do $$
begin
  if exists (select 1 from public.blocks where blocker_id = pg_temp.uid(1)) then
    raise exception 'FAIL own blocks survive unblock';
  end if;
  if not exists (select 1 from public.blocks where blocker_id = pg_temp.uid(3) and blocked_id = pg_temp.uid(1)) then
    raise exception 'FAIL unblock removed the other side''s block';
  end if;
  if (select hidden_by_safety from public.friendships where addressee_id = pg_temp.uid(4)) then
    raise exception 'FAIL pair 1–4 still hidden after unblock';
  end if;
  if not (select hidden_by_safety from public.friendships where addressee_id = pg_temp.uid(2)) then
    raise exception 'FAIL reported pair 1–2 was unhidden';
  end if;
  if not (select hidden_by_safety from public.friendships where addressee_id = pg_temp.uid(3)) then
    raise exception 'FAIL pair 1–3 was unhidden while 3 still blocks 1';
  end if;
  if exists (select 1 from public.friendships where requester_id = pg_temp.uid(1) and status <> 'removed') then
    raise exception 'FAIL unblock restored a friendship';
  end if;

  -- ── 3. Story: mine is cleared, theirs is untouched ─────────────────────────
  if (select image from public.map_stories where user_id = pg_temp.uid(1)) <> '' then
    raise exception 'FAIL own story survives delete_map_story';
  end if;
  if (select image from public.map_stories where user_id = pg_temp.uid(2)) <> 'y' then
    raise exception 'FAIL someone else''s story was changed';
  end if;
  raise notice 'ALL SAFETY CONTROL CHECKS PASSED';
end $$;

rollback;
