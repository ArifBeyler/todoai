-- On hosted Supabase, pg_net posts after commit. A one-minute cron retries
-- due sends if an immediate wake or a dispatcher invocation is interrupted.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
create extension if not exists supabase_vault with schema vault;

do $$ begin
  if not exists(select 1 from vault.secrets where name='crushdot_dm_worker') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'crushdot_dm_worker');
  end if;
end $$;
create function public.authorize_dm_dispatch(presented text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from vault.decrypted_secrets s where s.name='crushdot_dm_worker'
    and s.decrypted_secret=presented)
$$;
create function public.wake_dm_dispatch() returns void
language plpgsql security definer set search_path='' as $$
declare worker_secret text;
begin
  if not exists(select 1 from public.dm_push_outbox where status in ('pending','sending') and available_at<=now())
  then return; end if;
  select s.decrypted_secret into strict worker_secret from vault.decrypted_secrets s where s.name='crushdot_dm_worker';
  perform net.http_post(
    url:='https://hvcmuxvymnabrcyycskg.supabase.co/functions/v1/dispatch-notifications',
    headers:=jsonb_build_object('Content-Type','application/json','x-worker-secret',worker_secret),
    body:='{}'::jsonb, timeout_milliseconds:=30000);
end $$;
create function public.wake_dm_push_after_insert() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  -- Queueing is atomic with the DM. If network dispatch is unavailable, keep
  -- the message and outbox intact and let the periodic job invoke the worker.
  if exists(select 1 from new_deliveries) then
    begin perform public.wake_dm_dispatch(); exception when others then null; end;
  end if;
  return null;
end $$;
create trigger immediate_dm_dispatch after insert on public.dm_push_outbox
  referencing new table as new_deliveries for each statement execute function public.wake_dm_push_after_insert();
revoke all on function public.authorize_dm_dispatch(text),public.wake_dm_dispatch(),
 public.wake_dm_push_after_insert() from public,anon,authenticated;
grant execute on function public.authorize_dm_dispatch(text) to service_role;
select cron.schedule('crushdot-dm-dispatch','* * * * *','select public.wake_dm_dispatch()');
