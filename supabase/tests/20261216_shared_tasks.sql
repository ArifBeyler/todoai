-- Checks for 20261216_shared_tasks.sql (shared tasks and their frozen frame).
--
-- Same rules as the other files here: ONE transaction ending in ROLLBACK,
-- throwaway test UUIDs, no personal data. Run as a whole in the Supabase SQL
-- Editor (or psql as postgres) on a local/branch database. Any failed check
-- aborts with "FAIL …"; success ends with the notice
-- "ALL SHARED TASK CHECKS PASSED" before the rollback.
--
-- Accounts: 1 sender, 2 friend (recipient), 3 second friend, 4 adult
-- stranger, 5 anonymous session.

begin;

create temporary table fixture (n int primary key, uid uuid not null, anon boolean not null);
insert into fixture values
  (1, 'c3c3c3c3-0000-4000-8000-000000000001', false),
  (2, 'c3c3c3c3-0000-4000-8000-000000000002', false),
  (3, 'c3c3c3c3-0000-4000-8000-000000000003', false),
  (4, 'c3c3c3c3-0000-4000-8000-000000000004', false),
  (5, 'c3c3c3c3-0000-4000-8000-000000000005', true);
grant select on fixture to authenticated, anon;

insert into auth.users (id, aud, role, is_anonymous)
  select uid, 'authenticated', 'authenticated', anon from fixture;
insert into auth.identities (user_id, provider, provider_id, identity_data)
  select uid, 'apple', uid::text, '{}'::jsonb from fixture where not anon;
update public.profile_private set birth_year = 1990, birth_date = '1990-01-01'
  where user_id in (select uid from fixture);
update public.profiles p
  set display_name = 'Test ' || f.n,
      avatar = case when f.n = 3 then null
               else jsonb_build_object('hair', f.n, 'skin', 100 + f.n, 'shirt', 200 + f.n,
                                       'face', jsonb_build_array(1, 2)) end
  from fixture f where p.id = f.uid;
insert into public.friendships (requester_id, addressee_id, status)
  select a.uid, b.uid, 'accepted' from fixture a, fixture b
  where (a.n, b.n) in ((1, 2), (1, 3));

create function pg_temp.uid(k int) returns uuid language sql stable as
  $$ select f.uid from fixture f where f.n = k $$;

-- Act as account k (JWT claims as PostgREST sets them).
create function pg_temp.act(k int) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', f.uid, 'role', 'authenticated', 'is_anonymous', f.anon)::text, true)
  from fixture f where f.n = k
$$;

-- Run stmt; it must fail with message (or SQLSTATE) err.
create function pg_temp.expect(stmt text, err text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    if sqlerrm = err or sqlstate = err then return; end if;
    raise exception 'FAIL expected % but got "%" from: %', err, sqlerrm, stmt;
  end;
  raise exception 'FAIL expected % but succeeded: %', err, stmt;
end $$;

create function pg_temp.send(req uuid, peer int, title text, place text default null)
returns uuid language sql as $$
  select public.send_shared_task(req, pg_temp.uid(peer), title, now() + interval '2 hours', 45, place)
$$;

-- ── 1. No direct client access; helpers are private ───────────────────────
do $$
declare who text;
begin
  foreach who in array array['anon', 'authenticated'] loop
    execute format('set local role %I', who);
    perform pg_temp.act(1);
    perform pg_temp.expect('select 1 from public.shared_tasks', '42501');
    perform pg_temp.expect(format(
      'insert into public.shared_tasks (sender_id, recipient_id, request_id, title, starts_at, duration_minutes)
       values (%L, %L, gen_random_uuid(), ''x'', now(), 30)', pg_temp.uid(1), pg_temp.uid(2)), '42501');
    perform pg_temp.expect('update public.shared_tasks set title = ''x''', '42501');
    perform pg_temp.expect('delete from public.shared_tasks', '42501');
    perform pg_temp.expect('select public.shared_task_avatar(null)', '42501');
    perform pg_temp.expect('select public.shared_task_lock(gen_random_uuid())', '42501');
    reset role;
  end loop;
  set local role anon;
  perform pg_temp.expect('select * from public.list_shared_tasks()', '42501');
  perform pg_temp.expect(format('select public.send_shared_task(gen_random_uuid(), %L, ''x'', now(), 30, null)',
    pg_temp.uid(2)), '42501');
  reset role;
end $$;

-- ── 2. Sending: eligibility, validation, idempotency ──────────────────────
set local role authenticated;
do $$
declare
  req constant uuid := 'c3c3c3c3-1111-4000-8000-000000000001';
  t uuid; t2 uuid; r record;
begin
  -- Anonymous session, stranger, self and missing peer are all refused.
  perform pg_temp.act(5);
  perform pg_temp.expect('select pg_temp.send(gen_random_uuid(), 1, ''Yürüyüş'')', 'not_allowed');
  perform pg_temp.act(1);
  perform pg_temp.expect('select pg_temp.send(gen_random_uuid(), 4, ''Yürüyüş'')', 'not_allowed');
  perform pg_temp.expect('select pg_temp.send(gen_random_uuid(), 1, ''Yürüyüş'')', 'not_allowed');
  perform pg_temp.expect('select public.send_shared_task(gen_random_uuid(), null, ''x'', now(), 30, null)', 'not_allowed');

  -- Input validation.
  perform pg_temp.expect('select pg_temp.send(gen_random_uuid(), 2, ''   '')', 'invalid_shared_task');
  perform pg_temp.expect(format('select pg_temp.send(gen_random_uuid(), 2, %L)', repeat('a', 81)), 'invalid_shared_task');
  perform pg_temp.expect(format('select pg_temp.send(gen_random_uuid(), 2, %L)', 'a' || chr(1)), 'invalid_shared_task');
  perform pg_temp.expect(format('select pg_temp.send(gen_random_uuid(), 2, ''x'', %L)', repeat('p', 81)), 'invalid_shared_task');
  perform pg_temp.expect('select pg_temp.send(null, 2, ''x'')', 'invalid_shared_task');
  perform pg_temp.expect(format('select public.send_shared_task(gen_random_uuid(), %L, ''x'', now(), 4, null)',
    pg_temp.uid(2)), 'invalid_shared_task');
  perform pg_temp.expect(format('select public.send_shared_task(gen_random_uuid(), %L, ''x'', now(), 1441, null)',
    pg_temp.uid(2)), 'invalid_shared_task');
  perform pg_temp.expect(format('select public.send_shared_task(gen_random_uuid(), %L, ''x'', ''infinity'', 30, null)',
    pg_temp.uid(2)), 'invalid_shared_task');
  perform pg_temp.expect(format('select public.send_shared_task(gen_random_uuid(), %L, ''x'', now() - interval ''2 days'', 30, null)',
    pg_temp.uid(2)), 'invalid_shared_task');
  perform pg_temp.expect(format('select public.send_shared_task(gen_random_uuid(), %L, ''x'', now() + interval ''400 days'', 30, null)',
    pg_temp.uid(2)), 'invalid_shared_task');

  -- Happy path; whitespace is normalized, a blank place becomes null.
  t := pg_temp.send(req, 2, E'  Moda\n  yürüyüşü ', '   ');
  if t is null then raise exception 'FAIL send returned null'; end if;
  -- Same request id + same payload → same task (retry); other payload → rejected.
  if pg_temp.send(req, 2, 'Moda yürüyüşü') is distinct from t then
    raise exception 'FAIL idempotent retry returned another id';
  end if;
  perform pg_temp.expect(format('select pg_temp.send(%L, 2, ''Başka'')', req), 'invalid_request_id');
  perform pg_temp.expect(format('select pg_temp.send(%L, 3, ''Moda yürüyüşü'')', req), 'invalid_request_id');
  -- The same request id from another sender is a separate task.
  perform pg_temp.act(2);
  t2 := pg_temp.send(req, 1, 'Kahve', 'Kadıköy');
  if t2 = t then raise exception 'FAIL request id not scoped to sender'; end if;

  -- Both sides see the task; names come from profiles; outsiders see nothing.
  perform pg_temp.act(1);
  select * into r from public.list_shared_tasks() l where l.id = t;
  if r.title <> 'Moda yürüyüşü' or r.place is not null or r.status <> 'pending'
     or r.duration_minutes <> 45 or r.peer_name <> 'Test 2'
     or r.peer_avatar <> '{"hair":2,"skin":102,"shirt":202}'::jsonb
     or r.frame_spec is not null or r.accepted_at is not null then
    raise exception 'FAIL sender row wrong: %', row_to_json(r);
  end if;
  perform pg_temp.act(2);
  select * into r from public.list_shared_tasks() l where l.id = t;
  if r.peer_name is distinct from 'Test 1' then raise exception 'FAIL recipient view wrong'; end if;
  perform pg_temp.act(4);
  if exists (select 1 from public.list_shared_tasks()) then raise exception 'FAIL stranger sees tasks'; end if;
  perform pg_temp.act(3);
  if exists (select 1 from public.list_shared_tasks()) then raise exception 'FAIL other friend sees tasks'; end if;

  perform set_config('test.t', t::text, true);
  perform set_config('test.t2', t2::text, true);
end $$;

-- ── 3. Responding and completing; caller-only flags ───────────────────────
do $$
declare
  t constant uuid := current_setting('test.t')::uuid;
  r record;
begin
  -- Only the recipient answers; nobody completes a pending task.
  perform pg_temp.act(1);
  perform pg_temp.expect(format('select public.respond_shared_task(%L, true)', t), 'not_allowed');
  perform pg_temp.expect(format('select public.set_shared_task_done(%L, true)', t), 'not_accepted');
  perform pg_temp.act(3);
  perform pg_temp.expect(format('select public.respond_shared_task(%L, true)', t), 'not_allowed');
  perform pg_temp.act(2);
  perform pg_temp.expect(format('select public.respond_shared_task(%L, null)', t), 'invalid_answer');
  perform pg_temp.expect(format('select public.respond_shared_task(%L, true)', gen_random_uuid()), 'not_allowed');
  perform public.respond_shared_task(t, true);
  perform public.respond_shared_task(t, true);  -- same answer: no-op
  perform pg_temp.expect(format('select public.respond_shared_task(%L, false)', t), 'not_pending');

  -- Sender marks done, undoes, redoes; only their own flag moves.
  perform pg_temp.act(1);
  perform public.set_shared_task_done(t, true);
  select * into r from public.list_shared_tasks() l where l.id = t;
  if r.status <> 'accepted' or r.accepted_at is null or r.sender_done_at is null
     or r.recipient_done_at is not null or r.frame_spec is not null then
    raise exception 'FAIL after sender done: %', row_to_json(r);
  end if;
  perform public.set_shared_task_done(t, false);
  if (select l.sender_done_at from public.list_shared_tasks() l where l.id = t) is not null then
    raise exception 'FAIL undo kept flag';
  end if;
  perform public.set_shared_task_done(t, true);
  perform public.set_shared_task_done(t, true);  -- same value: no-op
  perform pg_temp.act(3);
  perform pg_temp.expect(format('select public.set_shared_task_done(%L, true)', t), 'not_allowed');
  perform pg_temp.act(1);
  if (select l.recipient_done_at from public.list_shared_tasks() l where l.id = t) is not null then
    raise exception 'FAIL caller changed the other side''s flag';
  end if;

  -- Recipient completes: the first double completion freezes the frame.
  perform pg_temp.act(2);
  perform public.set_shared_task_done(t, true);
  select * into r from public.list_shared_tasks() l where l.id = t;
  if r.frame_spec is distinct from jsonb_build_object(
       'sender', '{"hair":1,"skin":101,"shirt":201}'::jsonb,
       'recipient', '{"hair":2,"skin":102,"shirt":202}'::jsonb,
       'title', 'Moda yürüyüşü') then
    raise exception 'FAIL frame spec wrong: %', r.frame_spec;
  end if;
  perform set_config('test.frame', r.frame_spec::text, true);
  perform set_config('test.sender_done', r.sender_done_at::text, true);
end $$;
reset role;

-- ── 4. Frozen frame: immune to profile edits, flags and direct writes ─────
update public.profiles set avatar = '{"hair":9,"skin":9,"shirt":9}', display_name = 'Test 1b'
  where id = 'c3c3c3c3-0000-4000-8000-000000000001';
do $$
declare t constant uuid := current_setting('test.t')::uuid;
begin
  -- Even the table owner can't alter a frozen frame or the task fields.
  perform pg_temp.expect(format('update public.shared_tasks set frame_spec = ''{}'' where id = %L', t), 'frame_locked');
  perform pg_temp.expect(format('update public.shared_tasks set sender_done_at = null, frame_spec = null where id = %L', t), 'frame_locked');
  perform pg_temp.expect(format('update public.shared_tasks set title = ''x'' where id = %L', t), 'shared_task_immutable');
  perform pg_temp.expect(format('update public.shared_tasks set status = ''declined'', accepted_at = null where id = %L', t),
    'invalid_shared_task_transition');
  perform pg_temp.expect(format('insert into public.shared_tasks (sender_id, recipient_id, request_id, title, starts_at,
    duration_minutes, status, accepted_at) values (%L, %L, gen_random_uuid(), ''x'', now(), 30, ''accepted'', now())',
    pg_temp.uid(1), pg_temp.uid(2)), 'invalid_shared_task');
end $$;

set local role authenticated;
do $$
declare
  t constant uuid := current_setting('test.t')::uuid;
  frame constant jsonb := current_setting('test.frame')::jsonb;
  f1 jsonb; f2 jsonb;
begin
  perform pg_temp.act(1);
  perform pg_temp.expect(format('select public.set_shared_task_done(%L, false)', t), 'not_allowed');
  perform public.set_shared_task_done(t, true);  -- no-op, no error
  select l.frame_spec into f1 from public.list_shared_tasks() l where l.id = t;
  if (select l.sender_done_at::text from public.list_shared_tasks() l where l.id = t)
     <> current_setting('test.sender_done') then
    raise exception 'FAIL frozen completion time changed';
  end if;
  perform pg_temp.act(2);
  perform pg_temp.expect(format('select public.set_shared_task_done(%L, false)', t), 'not_allowed');
  select l.frame_spec into f2 from public.list_shared_tasks() l where l.id = t;
  -- Both devices get the identical, unchanged spec; the live name did change.
  if f1 is distinct from frame or f2 is distinct from frame then
    raise exception 'FAIL frame changed after freeze: % / %', f1, f2;
  end if;
  if (select l.peer_name from public.list_shared_tasks() l where l.id = t) <> 'Test 1b' then
    raise exception 'FAIL peer name not live from profile';
  end if;
end $$;

-- ── 5. Decline, default avatar, and relationship changes after send ───────
do $$
declare
  t2 constant uuid := current_setting('test.t2')::uuid;
  t3 uuid; t4 uuid;
begin
  -- Recipient 1 declines 2's task; the sender still sees it as declined.
  perform pg_temp.act(1);
  perform public.respond_shared_task(t2, false);
  perform pg_temp.expect(format('select public.respond_shared_task(%L, true)', t2), 'not_pending');
  perform pg_temp.expect(format('select public.set_shared_task_done(%L, true)', t2), 'not_accepted');
  perform pg_temp.act(2);
  if (select l.status from public.list_shared_tasks() l where l.id = t2) <> 'declined' then
    raise exception 'FAIL declined status not visible to sender';
  end if;

  -- Friend 3 has no avatar: the frame uses the app default.
  perform pg_temp.act(1);
  t3 := pg_temp.send(gen_random_uuid(), 3, 'Kitap');
  t4 := pg_temp.send(gen_random_uuid(), 3, 'Sinema');
  perform pg_temp.act(3);
  perform public.respond_shared_task(t3, true);
  perform public.set_shared_task_done(t3, true);
  perform pg_temp.act(1);
  perform public.set_shared_task_done(t3, true);
  if (select l.frame_spec -> 'recipient' from public.list_shared_tasks() l where l.id = t3)
     is distinct from '{"hair":5454145,"skin":14460035,"shirt":5860263}'::jsonb then
    raise exception 'FAIL default avatar not used';
  end if;
  if (select l.peer_avatar from public.list_shared_tasks() l where l.id = t3) is not null then
    raise exception 'FAIL invalid avatar exposed';
  end if;
  perform set_config('test.t4', t4::text, true);
end $$;
reset role;

-- Block after send: the pair's tasks vanish and freeze for both sides.
insert into public.blocks (blocker_id, blocked_id)
  values ('c3c3c3c3-0000-4000-8000-000000000003', 'c3c3c3c3-0000-4000-8000-000000000001');
set local role authenticated;
do $$
declare t4 constant uuid := current_setting('test.t4')::uuid;
begin
  perform pg_temp.act(3);
  perform pg_temp.expect(format('select public.respond_shared_task(%L, true)', t4), 'not_allowed');
  if exists (select 1 from public.list_shared_tasks()) then raise exception 'FAIL blocked peer listed'; end if;
  perform pg_temp.act(1);
  if exists (select 1 from public.list_shared_tasks() l where l.recipient_id = pg_temp.uid(3)) then
    raise exception 'FAIL blocked peer listed to the blocked side';
  end if;
  if not exists (select 1 from public.list_shared_tasks() l where l.recipient_id = pg_temp.uid(2)) then
    raise exception 'FAIL block hid an unrelated pair';
  end if;
  perform pg_temp.expect('select pg_temp.send(gen_random_uuid(), 3, ''x'')', 'not_allowed');
end $$;
reset role;

-- Unfriend after send (block lifted): still unavailable.
delete from public.blocks where blocker_id = 'c3c3c3c3-0000-4000-8000-000000000003';
update public.friendships set status = 'removed'
  where least(requester_id, addressee_id) = 'c3c3c3c3-0000-4000-8000-000000000001'
    and greatest(requester_id, addressee_id) = 'c3c3c3c3-0000-4000-8000-000000000003';
set local role authenticated;
do $$
declare t4 constant uuid := current_setting('test.t4')::uuid;
begin
  perform pg_temp.act(3);
  perform pg_temp.expect(format('select public.respond_shared_task(%L, true)', t4), 'not_allowed');
  if exists (select 1 from public.list_shared_tasks()) then raise exception 'FAIL ex-friend listed'; end if;
end $$;
reset role;

-- Recipient no longer counts as an adult after send: unavailable to both.
do $$
declare d date := (public.nearby_today() - interval '10 years')::date;
begin
  update public.profile_private set birth_date = null
    where user_id = 'c3c3c3c3-0000-4000-8000-000000000002';
  update public.profile_private set birth_year = extract(year from d), birth_date = d
    where user_id = 'c3c3c3c3-0000-4000-8000-000000000002';
end $$;
set local role authenticated;
do $$
declare t constant uuid := current_setting('test.t')::uuid;
begin
  perform pg_temp.act(1);
  if exists (select 1 from public.list_shared_tasks()) then raise exception 'FAIL minor peer listed'; end if;
  perform pg_temp.expect('select pg_temp.send(gen_random_uuid(), 2, ''x'')', 'not_allowed');
  perform pg_temp.act(2);
  perform pg_temp.expect(format('select public.set_shared_task_done(%L, true)', t), 'not_allowed');
  if exists (select 1 from public.list_shared_tasks()) then raise exception 'FAIL minor sees tasks'; end if;
end $$;
reset role;

-- ── 6. Rate limit: 30 new tasks per sender per 24 hours ───────────────────
update public.profile_private set birth_year = 1990, birth_date = '1990-01-01'
  where user_id = 'c3c3c3c3-0000-4000-8000-000000000002';
insert into public.shared_tasks (sender_id, recipient_id, request_id, title, starts_at, duration_minutes)
  select 'c3c3c3c3-0000-4000-8000-000000000001', 'c3c3c3c3-0000-4000-8000-000000000002',
         gen_random_uuid(), 'Dolgu ' || i, now() + interval '1 hour', 30
  from generate_series(1, 30 - (select count(*)::int from public.shared_tasks
                                  where sender_id = 'c3c3c3c3-0000-4000-8000-000000000001')) i;
set local role authenticated;
do $$
begin
  perform pg_temp.act(1);
  perform pg_temp.expect('select pg_temp.send(gen_random_uuid(), 2, ''x'')', 'rate_limited');
  -- A retry of an existing request id still answers.
  if pg_temp.send('c3c3c3c3-1111-4000-8000-000000000001', 2, 'Moda yürüyüşü')
     is distinct from current_setting('test.t')::uuid then
    raise exception 'FAIL retry blocked by rate limit';
  end if;
end $$;
reset role;

-- ── 7. Account deletion removes the account's tasks ───────────────────────
delete from auth.users where id = 'c3c3c3c3-0000-4000-8000-000000000002';
do $$
begin
  if exists (select 1 from public.shared_tasks
             where 'c3c3c3c3-0000-4000-8000-000000000002' in (sender_id, recipient_id)) then
    raise exception 'FAIL tasks survive account deletion';
  end if;
end $$;

do $$ begin raise notice 'ALL SHARED TASK CHECKS PASSED'; end $$;
rollback;
