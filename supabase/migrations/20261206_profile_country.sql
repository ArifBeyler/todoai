-- Crushdot onboarding: manual, private country choice.
--
-- Stored next to birth_year in the owner-only profile_private row, never in
-- the public profiles row. Only an ISO 3166-1 alpha-2 shape is accepted; the
-- app validates against its full list. Null means "not chosen" — no default,
-- no backfill, and profiles.city is left exactly as it is.
-- Idempotent so a local re-run is harmless. Not applied to the remote project
-- as part of this slice.

alter table public.profile_private
  add column if not exists country_code text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profile_private_country_code_check'
      and conrelid = 'public.profile_private'::regclass
  ) then
    alter table public.profile_private
      add constraint profile_private_country_code_check
      check (country_code is null or country_code ~ '^[A-Z]{2}$');
  end if;
end $$;

-- Owner may change it like the other private settings ("private: update own"
-- already limits rows to auth.uid()). birth_year stays write-once via
-- set_birth_year(); this grant does not touch it.
grant update (country_code) on public.profile_private to authenticated;

comment on column public.profile_private.country_code is
  'ISO 3166-1 alpha-2, chosen manually by the owner. Private; null = not chosen.';
