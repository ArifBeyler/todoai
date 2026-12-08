-- Checks for 20270114_social_push.sql (request / accepted / event join push).
--
-- Same rules as the other files here: ONE transaction ending in ROLLBACK,
-- throwaway test UUIDs, no personal data. Run as a whole in the Supabase SQL
-- Editor (or psql as postgres) on a local/branch database. Any failed check
-- aborts with "FAIL …"; success ends with the notice
-- "ALL SOCIAL PUSH CHECKS PASSED" before the rollback.
--
-- Covers queueing only. Delivery (prepare_dm_push → APNs) needs a lease from
-- claim_dm_push and is checked on a device.
--
-- Accounts: 1 and 2 have social push on, 3 has a device but social push off,
-- 4 turned request notifications off in settings.

begin;

create temporary table fixture (n int primary key, uid uuid not null, inst uuid not null);
insert into fixture values
  (1, '50c1a150-0000-4000-8000-000000000001', '50c1a150-1111-4000-8000-000000000001'),
  (2, '50c1a150-0000-4000-8000-000000000002', '50c1a150-1111-4000-8000-000000000002'),
  (3, '50c1a150-0000-4000-8000-000000000003', '50c1a150-1111-4000-8000-000000000003'),
  (4, '50c1a150-0000-4000-8000-000000000004', '50c1a150-1111-4000-8000-000000000004');

insert into auth.users (id, aud, role, is_anonymous)
  select uid, 'authenticated', 'authenticated', false from fixture;
insert into auth.identities (user_id, provider, provider_id, identity_data)
  select uid, 'apple', uid::text, '{}'::jsonb from fixture;
insert into public.dm_push_installations (id, generation) select inst, 1 from fixture;
insert into public.dm_push_devices (installation_id, user_id, token, environment, topic, social_push)
  select inst, uid, repeat(to_hex(n), 64), 'sandbox', 'com.arifbeyler.dayframe', n <> 3 from fixture;
update public.profile_private set notify_requests = false
  where user_id = '50c1a150-0000-4000-8000-000000000004';
-- Friendship inserts require two adults (guard_social_insert).
update public.profile_private set birth_year = 1990, birth_date = '1990-01-01'
  where user_id in (select uid from fixture);

create function pg_temp.uid(k int) returns uuid language sql stable as
  $$ select f.uid from fixture f where f.n = k $$;
create function pg_temp.queued(k int, kind text) returns bigint language sql stable as $$
  select count(*) from public.dm_push_outbox j join public.social_notices n on n.id = j.social_notice
  where j.recipient_id = pg_temp.uid(k) and n.kind = queued.kind
$$;

-- ── 1. A new request reaches the addressee only ────────────────────────────
insert into public.friendships (requester_id, addressee_id) values (pg_temp.uid(1), pg_temp.uid(2));
do $$ begin
  if pg_temp.queued(2, 'request') <> 1 then raise exception 'FAIL request not queued for addressee'; end if;
  if pg_temp.queued(1, 'request') <> 0 then raise exception 'FAIL request queued for requester'; end if;
end $$;

-- ── 2. Accepting it reaches the requester ──────────────────────────────────
update public.friendships set status = 'accepted', responded_at = now()
  where requester_id = pg_temp.uid(1) and addressee_id = pg_temp.uid(2);
do $$ begin
  if pg_temp.queued(1, 'accepted') <> 1 then raise exception 'FAIL accepted not queued for requester'; end if;
  if pg_temp.queued(2, 'accepted') <> 0 then raise exception 'FAIL accepted queued for the one who accepted'; end if;
end $$;

-- ── 3. The same request again within a day is not queued twice ─────────────
update public.friendships set status = 'removed' where requester_id = pg_temp.uid(1) and addressee_id = pg_temp.uid(2);
update public.friendships set status = 'pending' where requester_id = pg_temp.uid(1) and addressee_id = pg_temp.uid(2);
do $$ begin
  if pg_temp.queued(2, 'request') <> 1 then raise exception 'FAIL duplicate request push within 24 hours'; end if;
end $$;

-- ── 4. Device without social push, and account with requests off ───────────
insert into public.friendships (requester_id, addressee_id) values (pg_temp.uid(1), pg_temp.uid(3));
insert into public.friendships (requester_id, addressee_id) values (pg_temp.uid(1), pg_temp.uid(4));
do $$ begin
  if pg_temp.queued(3, 'request') <> 0 then raise exception 'FAIL pushed to a device that did not opt in'; end if;
  if pg_temp.queued(4, 'request') <> 0 then raise exception 'FAIL pushed although request notifications are off'; end if;
  if exists (select 1 from public.social_notices where recipient in (pg_temp.uid(3), pg_temp.uid(4))) then
    raise exception 'FAIL notice stored for a recipient who gets no push';
  end if;
end $$;

-- ── 5. Hidden (blocked) pairs are not notified ─────────────────────────────
update public.friendships set hidden_by_safety = true, status = 'removed'
  where requester_id = pg_temp.uid(1) and addressee_id = pg_temp.uid(2);
update public.friendships set status = 'pending', requester_id = pg_temp.uid(2), addressee_id = pg_temp.uid(1)
  where least(requester_id, addressee_id) = least(pg_temp.uid(1), pg_temp.uid(2))
    and greatest(requester_id, addressee_id) = greatest(pg_temp.uid(1), pg_temp.uid(2));
do $$ begin
  if pg_temp.queued(1, 'request') <> 0 then raise exception 'FAIL request pushed inside a hidden pair'; end if;
end $$;

-- ── 6. Housekeeping removes only old finished rows ─────────────────────────
update public.dm_push_outbox set status = 'sent', updated_at = now() - interval '8 days'
  where recipient_id = pg_temp.uid(1);
select public.prune_push_history();
do $$ begin
  if exists (select 1 from public.dm_push_outbox where recipient_id = pg_temp.uid(1)) then
    raise exception 'FAIL old sent rows survive pruning';
  end if;
  if pg_temp.queued(2, 'request') <> 1 then raise exception 'FAIL pruning removed a fresh row'; end if;
  raise notice 'ALL SOCIAL PUSH CHECKS PASSED';
end $$;

rollback;
