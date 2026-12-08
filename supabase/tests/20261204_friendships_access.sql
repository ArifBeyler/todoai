-- Access and flow checks for 20261204_friendships_invites.sql.
--
-- Runs in ONE transaction and ends with ROLLBACK: it creates throwaway
-- auth users (fixed test UUIDs, no personal data), impersonates them with
-- `set local role` + request.jwt.claims, and leaves nothing behind.
-- Run it as a whole in the Supabase SQL Editor (or psql as postgres) after
-- the migration. Any failed check aborts with "FAIL …"; success ends with
-- the notice "ALL CHECKS PASSED" before the rollback.
--
-- Accounts: A, B, C real adults (C is the unrelated third account),
-- D anonymous, E real minor, F real account without an accepted identity
-- (unconfirmed email), G real adult by legacy birth year only (no private
-- birth date yet).
--
-- Schema: through 20261214_private_birth_date.sql. Age now comes only from
-- profile_private.birth_date (owner-only, write-once via set_birth_date);
-- birth_year alone no longer makes anyone an adult, and create_invite and the
-- friendship insert/accept guard require both sides to be adults. Fixture
-- dates are synthetic and far from any 18th birthday, so the result does not
-- depend on the day the script runs.

begin;

-- ── Fixtures (as postgres) ────────────────────────────────────────────────
insert into auth.users (id, aud, role, is_anonymous) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'authenticated', 'authenticated', false),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'authenticated', 'authenticated', false),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'authenticated', 'authenticated', false),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'authenticated', 'authenticated', true),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'authenticated', 'authenticated', false),
  ('ffffffff-ffff-4fff-8fff-ffffffffffff', 'authenticated', 'authenticated', false),
  ('11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated', false);
-- Apple identities for A, B, C, E, G. F has only an email identity and no
-- confirmed email, so require_real_account() rejects it.
insert into auth.identities (user_id, provider, provider_id, identity_data) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'apple', 'test-apple-a', '{}'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'apple', 'test-apple-b', '{}'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'apple', 'test-apple-c', '{}'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'apple', 'test-apple-e', '{}'),
  ('ffffffff-ffff-4fff-8fff-ffffffffffff', 'email', 'test-email-f', '{}'),
  ('11111111-1111-4111-8111-111111111111', 'apple', 'test-apple-g', '{}');
-- Adults: a private birth date with a matching legacy year (table check).
update public.profile_private set birth_year = 1990, birth_date = date '1990-06-15'
  where user_id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
                    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
                    'cccccccc-cccc-4ccc-8ccc-cccccccccccc');
-- Minor: about 14 years and 1 month old, year kept consistent with the date.
update public.profile_private p
  set birth_date = d.dob, birth_year = extract(year from d.dob)::smallint
  from (select (current_date - interval '14 years 1 month')::date as dob) d
  where p.user_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
-- Legacy build: only the year, no private date. Not an adult on this schema.
update public.profile_private set birth_year = 1990
  where user_id = '11111111-1111-4111-8111-111111111111';
-- An already expired invite from A.
insert into public.invites (code, inviter_id, expires_at)
  values ('EXPRDCDEXX', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', now() - interval '1 minute');

-- Transition trigger rejects illegal statuses even for the owner role. An
-- adult pair, so the age/block insert guard passes and only the transition
-- rule can reject it.
do $$
begin
  insert into public.friendships (requester_id, addressee_id, status)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'declined');
  raise exception 'FAIL trigger allowed insert as declined';
exception when raise_exception then
  if sqlerrm <> 'invalid_friendship_status' then raise; end if;
end $$;

-- The insert guard refuses a direct accepted edge with a minor, even as postgres.
do $$
begin
  insert into public.friendships (requester_id, addressee_id, status)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'accepted');
  raise exception 'FAIL guard allowed accepted edge with a minor';
exception when raise_exception then
  if sqlerrm <> 'unavailable' then raise; end if;
end $$;

-- ── 1. Signed-out client (anon role) ──────────────────────────────────────
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  begin perform 1 from public.profiles; raise exception 'FAIL anon reads profiles';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.friendships; raise exception 'FAIL anon reads friendships';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.invites; raise exception 'FAIL anon reads invites';
  exception when insufficient_privilege then null; end;
  begin perform public.create_invite('friend'); raise exception 'FAIL anon create_invite';
  exception when insufficient_privilege then null; end;
  begin perform public.redeem_invite('ABCDEFGHJK'); raise exception 'FAIL anon redeem_invite';
  exception when insufficient_privilege then null; end;
  begin perform public.send_friend_request('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    raise exception 'FAIL anon send_friend_request';
  exception when insufficient_privilege then null; end;
  begin perform public.unfriend('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'); raise exception 'FAIL anon unfriend';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ── 2. Anonymous account D ────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"dddddddd-dddd-4ddd-8ddd-dddddddddddd","role":"authenticated","is_anonymous":true}', true);
do $$
begin
  begin perform public.create_invite('friend'); raise exception 'FAIL anonymous create_invite';
  exception when raise_exception then
    if sqlerrm <> 'not_real_account' then raise; end if; end;
  begin perform public.redeem_invite('EXPRDCDEXX'); raise exception 'FAIL anonymous redeem_invite';
  exception when raise_exception then
    if sqlerrm <> 'not_real_account' then raise; end if; end;
  begin perform public.send_friend_request('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    raise exception 'FAIL anonymous send_friend_request';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.invites; raise exception 'FAIL anonymous reads invites';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.invite_attempts; raise exception 'FAIL anonymous reads invite_attempts';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.profiles) <> 1 then raise exception 'FAIL anonymous sees other profiles'; end if;
  if (select count(*) from public.profile_private) <> 1 then raise exception 'FAIL anonymous sees other private rows'; end if;
end $$;
reset role;

-- ── 2b. Real account without an accepted identity (F, unconfirmed email) ──
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"ffffffff-ffff-4fff-8fff-ffffffffffff","role":"authenticated","is_anonymous":false}', true);
do $$
begin
  begin perform public.create_invite('friend'); raise exception 'FAIL unconfirmed-email create_invite';
  exception when raise_exception then
    if sqlerrm <> 'not_real_account' then raise; end if; end;
  begin perform public.redeem_invite('EXPRDCDEXX'); raise exception 'FAIL unconfirmed-email redeem_invite';
  exception when raise_exception then
    if sqlerrm <> 'not_real_account' then raise; end if; end;
end $$;
reset role;

-- ── 2c. Eligible account, legacy year only (G) ────────────────────────────
-- Year 1990 alone is not enough; the app must collect the private date first.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","is_anonymous":false}', true);
do $$
begin
  begin perform public.create_invite('friend'); raise exception 'FAIL year-only create_invite';
  exception when raise_exception then
    if sqlerrm <> 'age_restricted' then raise; end if; end;
  -- The date must agree with the saved year.
  begin perform public.set_birth_date(date '1991-03-01'); raise exception 'FAIL year mismatch accepted';
  exception when raise_exception then
    if sqlerrm <> 'birth_year_mismatch' then raise; end if; end;
  -- Owner-only column grants: the date can't be written directly.
  begin
    update public.profile_private set birth_date = date '1990-03-01'
      where user_id = '11111111-1111-4111-8111-111111111111';
    raise exception 'FAIL direct birth_date update';
  exception when insufficient_privilege then null; end;
  perform public.set_birth_date(date '1990-03-01');
  if (select birth_date from public.profile_private) is distinct from date '1990-03-01' then
    raise exception 'FAIL owner cannot read own birth_date';
  end if;
  -- Write-once: same date is a no-op, a different one is refused.
  perform public.set_birth_date(date '1990-03-01');
  begin perform public.set_birth_date(date '1990-04-01'); raise exception 'FAIL birth_date rewritten';
  exception when raise_exception then
    if sqlerrm <> 'birth_date_already_set' then raise; end if; end;
  -- Now an adult: invites work.
  if public.create_invite('friend') ->> 'code' is null then raise exception 'FAIL G invite after DOB'; end if;
end $$;
reset role;

-- ── 2d. Eligible account, minor (E) ───────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee","role":"authenticated","is_anonymous":false}', true);
do $$
begin
  begin perform public.create_invite('friend'); raise exception 'FAIL minor create_invite';
  exception when raise_exception then
    if sqlerrm <> 'age_restricted' then raise; end if; end;
  begin perform public.profile_age_years('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');
    raise exception 'FAIL profile_age_years callable';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ── 3. A creates an invite ────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","is_anonymous":false}', true);
do $$
declare
  r jsonb := public.create_invite('friend');
  c text := r ->> 'code';
begin
  if c !~ '^[A-Z2-9]{10}$' then raise exception 'FAIL code format %', c; end if;
  if (r ->> 'expires_at')::timestamptz < now() + interval '6 days' then raise exception 'FAIL expiry'; end if;
  perform set_config('test.code', c, true);
  begin perform public.create_invite('partner'); raise exception 'FAIL partner kind accepted';
  exception when raise_exception then if sqlerrm <> 'unsupported_invite_kind' then raise; end if; end;
  if public.redeem_invite(c) ->> 'error' is distinct from 'own_code' then raise exception 'FAIL own code'; end if;
  begin perform 1 from public.invites; raise exception 'FAIL A reads invites';
  exception when insufficient_privilege then null; end;
  -- Internal helpers are not callable from the app.
  begin perform public.are_friends(gen_random_uuid(), gen_random_uuid()); raise exception 'FAIL are_friends callable';
  exception when insufficient_privilege then null; end;
  begin perform public.is_adult(gen_random_uuid()); raise exception 'FAIL is_adult callable';
  exception when insufficient_privilege then null; end;
  begin perform public.profile_card(gen_random_uuid()); raise exception 'FAIL profile_card callable';
  exception when insufficient_privilege then null; end;
  begin perform public.random_invite_code(); raise exception 'FAIL random_invite_code callable';
  exception when insufficient_privilege then null; end;
  -- Direct requests are server-internal in this slice (pilot decision).
  begin perform public.send_friend_request('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
    raise exception 'FAIL send_friend_request callable';
  exception when insufficient_privilege then null; end;
  -- No direct writes.
  begin
    insert into public.friendships (requester_id, addressee_id)
      values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
    raise exception 'FAIL direct friendship insert';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.profiles) <> 1 then raise exception 'FAIL A sees strangers'; end if;
  begin perform public.profile_age_years(gen_random_uuid()); raise exception 'FAIL profile_age_years callable';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ── 3b. Minor E tries A's live code: no edge, code stays unused ───────────
-- Section 4 then proves B can still consume it.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee","role":"authenticated","is_anonymous":false}', true);
do $$
declare
  r jsonb;
begin
  begin
    r := public.redeem_invite(current_setting('test.code'));
    if (r ->> 'ok')::boolean is true then raise exception 'FAIL minor redeemed adult invite: %', r; end if;
  exception when raise_exception then
    if sqlerrm not in ('age_restricted', 'unavailable') then raise; end if;
  end;
  if exists (select 1 from public.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then
    raise exception 'FAIL minor sees A';
  end if;
end $$;
reset role;

do $$
begin
  if exists (select 1 from public.friendships
             where 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' in (requester_id, addressee_id)) then
    raise exception 'FAIL friendship row with a minor';
  end if;
end $$;

-- ── 4. B redeems A's code; second use, expired, wrong codes ───────────────
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated","is_anonymous":false}', true);
do $$
declare
  r jsonb;
begin
  -- Lower case and dashes are accepted.
  r := public.redeem_invite(lower(substr(current_setting('test.code'), 1, 5)) || '-' || substr(current_setting('test.code'), 6));
  if not (r ->> 'ok')::boolean or r -> 'friend' ->> 'id' <> 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' then
    raise exception 'FAIL redeem: %', r;
  end if;
  if public.redeem_invite(current_setting('test.code')) ->> 'error' is distinct from 'used' then
    raise exception 'FAIL second use';
  end if;
  if public.redeem_invite('EXPRDCDEXX') ->> 'error' is distinct from 'expired' then
    raise exception 'FAIL expired';
  end if;
  if public.redeem_invite('NOPE') ->> 'error' is distinct from 'invalid' then raise exception 'FAIL short code'; end if;
  if (select count(*) from public.friendships where status = 'accepted') <> 1 then
    raise exception 'FAIL B friendship row';
  end if;
  if not exists (select 1 from public.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then
    raise exception 'FAIL B cannot see friend A';
  end if;
  if exists (select 1 from public.profile_private where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then
    raise exception 'FAIL B sees A profile_private';
  end if;
  -- Friends still can't edit each other's profile.
  update public.profiles set display_name = 'x' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  if found then raise exception 'FAIL B updated A profile'; end if;
end $$;
reset role;

-- Exactly one friendship row for the pair; the code is consumed.
do $$
begin
  if (select count(*) from public.friendships) <> 1 then raise exception 'FAIL pair rows'; end if;
  if (select used_by from public.invites where code = current_setting('test.code'))
     is distinct from 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' then
    raise exception 'FAIL invite not consumed';
  end if;
end $$;

-- ── 5. C: unrelated third account, throttling ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","role":"authenticated","is_anonymous":false}', true);
do $$
begin
  if (select count(*) from public.profiles) <> 1 then raise exception 'FAIL C sees A or B'; end if;
  if (select count(*) from public.friendships) <> 0 then raise exception 'FAIL C sees A–B friendship'; end if;
  if public.redeem_invite(current_setting('test.code')) ->> 'error' is distinct from 'used' then
    raise exception 'FAIL C reuse';
  end if;
  for i in 1..7 loop perform public.redeem_invite('ZZZZZZZZZ' || i::text); end loop;
  if public.redeem_invite('ZZZZZZZZZZ') ->> 'error' is distinct from 'rate_limited' then
    raise exception 'FAIL throttle';
  end if;
end $$;
reset role;

-- The throttle rows survived (business errors are returned, not raised).
do $$
begin
  if (select count(*) from public.invite_attempts
      where user_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' and not ok) <> 8 then
    raise exception 'FAIL throttle rows';
  end if;
end $$;

-- ── 6. Pending → declined → re-request → accepted → removed (C and A) ─────
-- send_friend_request is server-internal: called here as postgres with C's
-- claims (the "test data" path for pending requests in this slice).
select set_config('request.jwt.claims',
  '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","role":"authenticated","is_anonymous":false}', true);
do $$
begin
  if public.send_friend_request('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 'pending' then raise exception 'FAIL C→A request'; end if;
  if public.send_friend_request('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 'pending' then raise exception 'FAIL repeat request'; end if;
  -- Minor and anonymous targets are refused.
  begin perform public.send_friend_request('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'); raise exception 'FAIL minor target';
  exception when raise_exception then if sqlerrm <> 'age_restricted' then raise; end if; end;
  begin perform public.send_friend_request('dddddddd-dddd-4ddd-8ddd-dddddddddddd'); raise exception 'FAIL anonymous target';
  exception when raise_exception then if sqlerrm <> 'invalid_target' then raise; end if; end;
end $$;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","role":"authenticated","is_anonymous":false}', true);
do $$
begin
  if not exists (select 1 from public.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then
    raise exception 'FAIL requester cannot see pending counterpart';
  end if;
  if exists (select 1 from public.profiles where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') then
    raise exception 'FAIL C sees B';
  end if;
  -- C can't answer its own request.
  begin perform public.respond_friend_request('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);
    raise exception 'FAIL requester answered own request';
  exception when raise_exception then if sqlerrm <> 'no_pending_request' then raise; end if; end;
end $$;
reset role;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","is_anonymous":false}', true);
do $$
begin
  if not exists (select 1 from public.profiles where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc') then
    raise exception 'FAIL addressee cannot see pending requester';
  end if;
  if public.respond_friend_request('cccccccc-cccc-4ccc-8ccc-cccccccccccc', false) <> 'declined' then
    raise exception 'FAIL decline';
  end if;
  if exists (select 1 from public.profiles where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc') then
    raise exception 'FAIL A still sees C after decline';
  end if;
end $$;
reset role;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","role":"authenticated","is_anonymous":false}', true);
do $$
begin
  if exists (select 1 from public.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then
    raise exception 'FAIL C still sees A after decline';
  end if;
  -- And C can't reopen it from the app.
  begin perform public.send_friend_request('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'); raise exception 'FAIL C re-request from app';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Server-internal: C's re-request within 30 days is refused.
do $$
begin
  begin perform public.send_friend_request('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'); raise exception 'FAIL cooldown';
  exception when raise_exception then if sqlerrm <> 'declined_recently' then raise; end if; end;
end $$;

-- A (who declined) may ask C later (server-internal); C accepts; then C unfriends.
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","is_anonymous":false}', true);
select public.send_friend_request('cccccccc-cccc-4ccc-8ccc-cccccccccccc');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","role":"authenticated","is_anonymous":false}', true);
do $$
begin
  if public.respond_friend_request('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true) <> 'accepted' then
    raise exception 'FAIL accept';
  end if;
  if not exists (select 1 from public.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then
    raise exception 'FAIL C cannot see friend A';
  end if;
  perform public.unfriend('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  if exists (select 1 from public.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then
    raise exception 'FAIL C still sees A after unfriend';
  end if;
  begin perform public.unfriend('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'); raise exception 'FAIL double unfriend';
  exception when raise_exception then if sqlerrm <> 'not_friends' then raise; end if; end;
end $$;
reset role;

-- ── 7. requests_from = nobody; A–B unfriend closes access ─────────────────
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated","is_anonymous":false}', true);
update public.profile_private set requests_from = 'nobody'
  where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
select public.unfriend('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
do $$
begin
  if exists (select 1 from public.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then
    raise exception 'FAIL B still sees A after unfriend';
  end if;
end $$;
reset role;

-- Server-internal: B's requests_from = nobody refuses C.
select set_config('request.jwt.claims',
  '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","role":"authenticated","is_anonymous":false}', true);
do $$
begin
  begin perform public.send_friend_request('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'); raise exception 'FAIL requests_from nobody';
  exception when raise_exception then if sqlerrm <> 'requests_closed' then raise; end if; end;
end $$;

-- A fresh invite re-connects a removed pair (same single row).
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","is_anonymous":false}', true);
select set_config('test.code2', public.create_invite('friend') ->> 'code', true);
reset role;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated","is_anonymous":false}', true);
do $$
begin
  if not (public.redeem_invite(current_setting('test.code2')) ->> 'ok')::boolean then
    raise exception 'FAIL re-invite after removal';
  end if;
end $$;
reset role;

do $$
begin
  if (select count(*) from public.friendships
      where least(requester_id, addressee_id) = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
        and greatest(requester_id, addressee_id) = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') <> 1 then
    raise exception 'FAIL duplicate pair rows';
  end if;
  raise notice 'ALL CHECKS PASSED';
end $$;

rollback;
