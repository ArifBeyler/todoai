-- Dayko: email and Google accounts may use social features.
-- docs/tasks/2026-12-02-eposta-google-girisi.md
--
-- Slice 2 (20261204_friendships_invites.sql, already deployed) let only
-- Apple-linked accounts through require_real_account(). This replaces that
-- one helper; every social RPC already calls it, so nothing else changes.
--
-- A caller passes when ALL of these hold:
--   * signed in, and the JWT says non-anonymous (public.is_real_account());
--   * auth.users agrees the account is not anonymous (the JWT alone could be
--     stale for a few minutes; the row is the source of truth);
--   * the account has at least one accepted identity:
--       - an 'apple' or 'google' identity (the provider verified it), or
--       - an 'email' identity AND auth.users.email_confirmed_at is set
--         (an email that was added but never confirmed with its code does
--         not count; an anonymous user's pending email change neither).
-- Anything else (phone, unconfirmed email, other providers) raises
-- not_real_account, exactly as before.
--
-- Project setting this relies on (orchestrator, not in this file): email
-- confirmation stays ON, so a confirmed email always means the owner typed
-- the code we sent.

create or replace function public.require_real_account() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.is_real_account() or not exists (
    select 1 from auth.users u
    where u.id = me
      and coalesce(u.is_anonymous, false) = false
      and (
        exists (select 1 from auth.identities i
                where i.user_id = me and i.provider in ('apple', 'google'))
        or (
          u.email_confirmed_at is not null
          and exists (select 1 from auth.identities i
                      where i.user_id = me and i.provider = 'email')
        )
      )
  ) then
    raise exception 'not_real_account';
  end if;
  return me;
end $$;
revoke execute on function public.require_real_account() from public, anon, authenticated;
