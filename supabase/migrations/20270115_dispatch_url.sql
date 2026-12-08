-- The push dispatcher's address no longer lives in function bodies
-- (20261212, 20261222 hard-coded the production project). It is read from the
-- Vault secret `crushdot_dispatch_url`:
--   * production keeps working: the secret is seeded with today's address the
--     first time this runs, if nobody set it before;
--   * a branch or local database points it at its own functions, or deletes
--     it to send nothing. Without the secret the outbox just waits.
--       select vault.update_secret(
--         (select id from vault.secrets where name = 'crushdot_dispatch_url'),
--         'https://<branch-ref>.supabase.co/functions/v1/dispatch-notifications');
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'crushdot_dispatch_url') then
    perform vault.create_secret(
      'https://hvcmuxvymnabrcyycskg.supabase.co/functions/v1/dispatch-notifications',
      'crushdot_dispatch_url');
  end if;
end $$;

create function public.dispatch_url() returns text
language sql stable security definer set search_path='' as $$
  select nullif(btrim(s.decrypted_secret), '') from vault.decrypted_secrets s where s.name = 'crushdot_dispatch_url'
$$;
revoke all on function public.dispatch_url() from public, anon, authenticated;

create or replace function public.wake_dm_dispatch() returns void
language plpgsql security definer set search_path='' as $$
declare worker_secret text; target text := public.dispatch_url();
begin
  if target is null then return; end if;
  if not exists(select 1 from public.dm_push_outbox where status in ('pending','sending') and available_at<=now())
  then return; end if;
  select s.decrypted_secret into strict worker_secret from vault.decrypted_secrets s where s.name='crushdot_dm_worker';
  perform net.http_post(
    url:=target,
    headers:=jsonb_build_object('Content-Type','application/json','x-worker-secret',worker_secret),
    body:='{}'::jsonb, timeout_milliseconds:=30000);
end $$;
revoke all on function public.wake_dm_dispatch() from public, anon, authenticated;

create or replace function public.wake_gift_widget() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  worker_secret text;
  target text := public.dispatch_url();
begin
  if target is not null and exists(select 1 from public.widget_installations i
      where i.user_id=new.recipient_id and i.push_token is not null) then
    select s.decrypted_secret into strict worker_secret from vault.decrypted_secrets s where s.name='crushdot_dm_worker';
    perform net.http_post(
      url:=target,
      headers:=jsonb_build_object('Content-Type','application/json','x-worker-secret',worker_secret),
      body:=jsonb_build_object('type','widget_gift','gift',new.id), timeout_milliseconds:=30000);
  end if;
  return new;
exception when others then
  -- Keep the gift even if pg_net is unavailable. WidgetKit also polls its
  -- timeline and resolves the same latest authorized gift on its next reload.
  raise warning 'Widget push enqueue failed (%)', SQLSTATE;
  return new;
end $$;
revoke all on function public.wake_gift_widget() from public, anon, authenticated;
