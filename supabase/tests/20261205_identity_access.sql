-- Access checks for 20261205_email_google_identities.sql (run after both
-- 20261204_friendships_invites.sql and this migration).
--
-- Same rules as 20261204_friendships_access.sql: ONE transaction ending in
-- ROLLBACK, throwaway test UUIDs and example.test addresses, no personal
-- data. Run as a whole in the Supabase SQL Editor (or psql as postgres). Any
-- failed check aborts with "FAIL …"; success ends with the notice
-- "ALL IDENTITY CHECKS PASSED" before the rollback.
--
-- Accounts (…01–…08):
--   01 Apple (regression)               02 Google
--   03 confirmed email                  04 email added, never confirmed
--   05 anonymous with a pending email   06 JWT says real, row still anonymous
--   07 non-anonymous, phone only        08 anonymous that upgrades by email
--                                          link (same UUID before and after)
--
-- Schema: through 20261214_private_birth_date.sql. Every account gets the
-- same synthetic adult birth date, so each rejection below is about the
-- identity, not age: require_real_account() runs before the age gate.
-- Age-specific cases live in 20261204_friendships_access.sql.

begin;

-- ── Fixtures (as postgres) ────────────────────────────────────────────────
insert into auth.users (id, aud, role, is_anonymous, email, email_confirmed_at, email_change) values
  ('a1a1a1a1-0000-4000-8000-000000000001', 'authenticated', 'authenticated', false, null, null, ''),
  ('a1a1a1a1-0000-4000-8000-000000000002', 'authenticated', 'authenticated', false, 'g1@example.test', now(), ''),
  ('a1a1a1a1-0000-4000-8000-000000000003', 'authenticated', 'authenticated', false, 'm1@example.test', now(), ''),
  ('a1a1a1a1-0000-4000-8000-000000000004', 'authenticated', 'authenticated', false, 'u1@example.test', null, ''),
  ('a1a1a1a1-0000-4000-8000-000000000005', 'authenticated', 'authenticated', true,  null, null, 'n1@example.test'),
  ('a1a1a1a1-0000-4000-8000-000000000006', 'authenticated', 'authenticated', true,  null, null, ''),
  ('a1a1a1a1-0000-4000-8000-000000000007', 'authenticated', 'authenticated', false, null, null, ''),
  ('a1a1a1a1-0000-4000-8000-000000000008', 'authenticated', 'authenticated', true,  null, null, 'k1@example.test');
insert into auth.identities (user_id, provider, provider_id, identity_data) values
  ('a1a1a1a1-0000-4000-8000-000000000001', 'apple',  'test-apple-01',  '{}'),
  ('a1a1a1a1-0000-4000-8000-000000000002', 'google', 'test-google-02', '{}'),
  ('a1a1a1a1-0000-4000-8000-000000000003', 'email',  'test-email-03',  '{}'),
  ('a1a1a1a1-0000-4000-8000-000000000004', 'email',  'test-email-04',  '{}'),
  ('a1a1a1a1-0000-4000-8000-000000000007', 'phone',  'test-phone-07',  '{}');
-- Private adult birth date (year must match the date, table check).
update public.profile_private set birth_year = 1990, birth_date = date '1990-06-15'
  where user_id::text like 'a1a1a1a1-0000-4000-8000-00000000000_';
do $$
begin
  if (select count(*) from public.profile_private
      where user_id::text like 'a1a1a1a1-0000-4000-8000-00000000000_'
        and birth_date is not null) <> 8 then
    raise exception 'FAIL fixture birth dates';
  end if;
end $$;

-- ── 1. Rejected: unconfirmed, anonymous, stale JWT, phone-only ────────────
set local role authenticated;
do $$
declare
  -- (user, JWT is_anonymous claim, label)
  cases constant text[][] := array[
    ['a1a1a1a1-0000-4000-8000-000000000004', 'false', 'unconfirmed email'],
    ['a1a1a1a1-0000-4000-8000-000000000005', 'true',  'anonymous with pending email'],
    ['a1a1a1a1-0000-4000-8000-000000000006', 'false', 'stale non-anonymous JWT'],
    ['a1a1a1a1-0000-4000-8000-000000000007', 'false', 'phone-only account'],
    ['a1a1a1a1-0000-4000-8000-000000000001', 'true',  'Apple with anonymous JWT'],
    ['a1a1a1a1-0000-4000-8000-000000000003', 'true',  'confirmed email with anonymous JWT']];
  c text[];
begin
  foreach c slice 1 in array cases loop
    perform set_config('request.jwt.claims', jsonb_build_object(
      'sub', c[1], 'role', 'authenticated', 'is_anonymous', c[2]::boolean)::text, true);
    begin perform public.create_invite('friend'); raise exception 'FAIL % create_invite', c[3];
    exception when raise_exception then if sqlerrm <> 'not_real_account' then raise; end if; end;
    begin perform public.redeem_invite('ABCDEFGHJK'); raise exception 'FAIL % redeem_invite', c[3];
    exception when raise_exception then if sqlerrm <> 'not_real_account' then raise; end if; end;
    begin perform public.respond_friend_request('a1a1a1a1-0000-4000-8000-000000000002', true);
      raise exception 'FAIL % respond_friend_request', c[3];
    exception when raise_exception then if sqlerrm <> 'not_real_account' then raise; end if; end;
    begin perform public.unfriend('a1a1a1a1-0000-4000-8000-000000000002');
      raise exception 'FAIL % unfriend', c[3];
    exception when raise_exception then if sqlerrm <> 'not_real_account' then raise; end if; end;
  end loop;
end $$;
reset role;

-- ── 2. Accepted: Apple (regression), Google, confirmed email ─────────────
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a1a1a1a1-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}', true);
do $$
declare c text := public.create_invite('friend') ->> 'code';
begin
  if c is null then raise exception 'FAIL Apple create_invite'; end if;
  perform set_config('test.apple_code', c, true);
end $$;

select set_config('request.jwt.claims',
  '{"sub":"a1a1a1a1-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}', true);
do $$
declare
  c text := public.create_invite('friend') ->> 'code';
  r jsonb := public.redeem_invite(current_setting('test.apple_code'));
begin
  if c is null then raise exception 'FAIL Google create_invite'; end if;
  perform set_config('test.google_code', c, true);
  if (r ->> 'ok')::boolean is not true then raise exception 'FAIL Google redeems Apple invite: %', r; end if;
end $$;

select set_config('request.jwt.claims',
  '{"sub":"a1a1a1a1-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}', true);
do $$
declare r jsonb := public.redeem_invite(current_setting('test.google_code'));
begin
  if (r ->> 'ok')::boolean is not true then raise exception 'FAIL email redeems Google invite: %', r; end if;
  if (r -> 'friend' ->> 'id')::uuid <> 'a1a1a1a1-0000-4000-8000-000000000002' then
    raise exception 'FAIL email sees wrong inviter';
  end if;
  -- The confirmed-email account reads its new friend's profile…
  if not exists (select 1 from public.profiles where id = 'a1a1a1a1-0000-4000-8000-000000000002') then
    raise exception 'FAIL email cannot read friend profile';
  end if;
  -- …but not strangers.
  if exists (select 1 from public.profiles where id = 'a1a1a1a1-0000-4000-8000-000000000001') then
    raise exception 'FAIL email reads stranger profile';
  end if;
end $$;
reset role;

-- ── 3. Anonymous → email link keeps the same UUID ─────────────────────────
-- Before the link is opened, 08 is anonymous with a pending email: rejected.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a1a1a1a1-0000-4000-8000-000000000008","role":"authenticated","is_anonymous":true}', true);
do $$
begin
  begin perform public.create_invite('friend'); raise exception 'FAIL 08 before confirmation';
  exception when raise_exception then if sqlerrm <> 'not_real_account' then raise; end if; end;
end $$;
reset role;

-- What GoTrue does when the email-change link is opened: same row, email
-- confirmed, email identity added, no longer anonymous.
update auth.users
  set is_anonymous = false, email = 'k1@example.test', email_change = '', email_confirmed_at = now()
  where id = 'a1a1a1a1-0000-4000-8000-000000000008';
insert into auth.identities (user_id, provider, provider_id, identity_data)
  values ('a1a1a1a1-0000-4000-8000-000000000008', 'email', 'test-email-08', '{}');

set local role authenticated;
-- A JWT minted before the upgrade still says anonymous: rejected until refresh.
select set_config('request.jwt.claims',
  '{"sub":"a1a1a1a1-0000-4000-8000-000000000008","role":"authenticated","is_anonymous":true}', true);
do $$
begin
  begin perform public.create_invite('friend'); raise exception 'FAIL 08 with old anonymous JWT';
  exception when raise_exception then if sqlerrm <> 'not_real_account' then raise; end if; end;
end $$;
select set_config('request.jwt.claims',
  '{"sub":"a1a1a1a1-0000-4000-8000-000000000008","role":"authenticated","is_anonymous":false}', true);
do $$
declare r jsonb := public.create_invite('friend');
begin
  if r ->> 'code' is null then raise exception 'FAIL 08 after confirmation'; end if;
  -- Same UUID: the profile created for the anonymous user is still the one in use.
  if (select count(*) from public.profiles where id = 'a1a1a1a1-0000-4000-8000-000000000008') <> 1 then
    raise exception 'FAIL 08 profile row not kept';
  end if;
  -- …and so is its private birth date, readable only by the owner.
  if (select birth_date from public.profile_private
      where user_id = 'a1a1a1a1-0000-4000-8000-000000000008') is distinct from date '1990-06-15' then
    raise exception 'FAIL 08 birth date not kept';
  end if;
  if exists (select 1 from public.profile_private
             where user_id <> 'a1a1a1a1-0000-4000-8000-000000000008') then
    raise exception 'FAIL 08 reads other private rows';
  end if;
  begin perform public.profile_age_years('a1a1a1a1-0000-4000-8000-000000000008');
    raise exception 'FAIL profile_age_years callable';
  exception when insufficient_privilege then null; end;
  -- The helper itself stays server-internal.
  begin perform public.require_real_account(); raise exception 'FAIL require_real_account callable';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$ begin raise notice 'ALL IDENTITY CHECKS PASSED'; end $$;
rollback;
